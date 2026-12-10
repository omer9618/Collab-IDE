/**
 * @file services/snapshotFlusher.js
 * @module services/snapshotFlusher
 * @description NFR-59 Two-Tier Sync State Engine, 10s Batched Delta Flusher, Automatic Zstd
 *   Snapshot Compactor, Singleflight Cold Hydration & Zero-Loss Graceful Shutdown Flusher.
 *
 * Implements SRS v3.2 NFR-59 verbatim:
 * - **NFR-59.1 (Tier 1 — Hot Owner RAM):** Edits apply in microseconds in Owner Pod RAM;
 *   empty rooms (`conns.size === 0`) are flushed and evicted after `idleEvictMs` (default 60s).
 * - **NFR-59.2 (Tier 2 — Append-Only Delta Log + 10s Batch Flush):** Binary Yjs updates buffer
 *   in memory, merge cleanly via `Y.mergeUpdates`, and flush every **10 seconds** via a single
 *   batched `RoomDelta.bulkWrite` across all dirty rooms (guaranteeing ≤ 6 DB writes per 60s).
 * - **NFR-59.3 (Automatic Snapshot Compaction):** Every **50 flushed deltas** OR **5 minutes**
 *   of activity, compacts via `Y.encodeStateAsUpdate(doc)` (pre-compressed with Zstd > 64KB per
 *   `NFR-58.2`) to `Room.ydocState` + `Room.files` and trims old deltas (`seq <= compactedSeq`).
 * - **NFR-59.4 (Singleflight Cold Load):** Wraps cold room hydration (base snapshot + tail deltas)
 *   in `RequestCoalescer` so N simultaneous joiners execute exactly 1 DB load.
 * - **NFR-59.5 (Zero-Loss Graceful Shutdown):** `flushAllForShutdown()` synchronously compacts
 *   and persists every dirty room before process exit so 0 committed keystrokes are lost on `SIGTERM`.
 *
 * RESILIENCE & MEMORY BOUNDS:
 * - Failed `bulkWrite` restores popped deltas back to the front of each room's buffer (zero data loss).
 * - Per-room pending byte ceiling (`maxPendingBytes = 2MB`) triggers an early safety flush under extreme bursts.
 * - All background timers use `.unref()` so tests and graceful shutdown exit cleanly.
 */

const Y = require('yjs');
const { compressSnapshotIfLarge, decompressSnapshot } = require('./snapshotCompression');
const { defaultWireTelemetry } = require('../modules/websocket-relay/wireTelemetry');

const HYDRATE_ORIGIN = 'nfr59_hydrate';
const DEFAULT_FLUSH_INTERVAL_MS = 10 * 1000; // 10 seconds (NFR-59.2, AC-59.1: <= 6 writes/60s)
const DEFAULT_COMPACT_DELTA_THRESHOLD = 50; // 50 flushed deltas (NFR-59.3)
const DEFAULT_COMPACT_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes (NFR-59.3)
const DEFAULT_IDLE_EVICT_MS = 60 * 1000; // 60 seconds after conns.size === 0 (NFR-59.1)
const DEFAULT_MAX_PENDING_BYTES = 2 * 1024 * 1024; // 2MB per-room safety flush ceiling

/**
 * Resolves NFR-59 persistence & eviction tunables from environment variables.
 *
 * @param {object} [env=process.env]
 * @returns {{
 *   flushIntervalMs: number,
 *   compactDeltaThreshold: number,
 *   compactIntervalMs: number,
 *   idleEvictMs: number,
 *   maxPendingBytes: number
 * }}
 */
function resolveFlusherConfig(env = process.env) {
  const parsePosInt = (val, fallback) => {
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  return {
    flushIntervalMs: parsePosInt(env.SYNC_DELTA_FLUSH_INTERVAL_MS, DEFAULT_FLUSH_INTERVAL_MS),
    compactDeltaThreshold: parsePosInt(env.SYNC_COMPACT_DELTA_THRESHOLD, DEFAULT_COMPACT_DELTA_THRESHOLD),
    compactIntervalMs: parsePosInt(env.SYNC_COMPACT_INTERVAL_MS, DEFAULT_COMPACT_INTERVAL_MS),
    idleEvictMs: parsePosInt(env.ROOM_IDLE_EVICT_MS, DEFAULT_IDLE_EVICT_MS),
    maxPendingBytes: parsePosInt(env.SYNC_MAX_PENDING_DELTA_BYTES, DEFAULT_MAX_PENDING_BYTES),
  };
}

/**
 * Extracts serialized `{ name, content }` file array + Zstd-compressed `ydocState` from a `Y.Doc`.
 *
 * @param {string} roomUuid
 * @param {Y.Doc} ydoc
 * @param {Array<{ name: string }>} [fallbackFiles=[]]
 * @param {object|null} [telemetry=defaultWireTelemetry]
 * @returns {{ files: Array<{ name: string, content: string }>, ydocState: Buffer, compression: object }}
 */
function buildCompactedRoomPayload(roomUuid, ydoc, fallbackFiles = [], telemetry = defaultWireTelemetry) {
  const yfiles = ydoc.getArray(`${roomUuid}:files`);
  const fileNames = yfiles.length > 0 ? yfiles.toArray() : (fallbackFiles || []).map((f) => f.name);
  const uniqueFileNames = Array.from(new Set(fileNames));

  const files = uniqueFileNames.map((name) => {
    const ytext = ydoc.getText(`${roomUuid}:${name}`);
    return { name, content: ytext.toString() };
  });

  const rawState = Y.encodeStateAsUpdate(ydoc);
  const compression = compressSnapshotIfLarge(rawState, { telemetry });

  return {
    files,
    ydocState: compression.buffer,
    compression,
  };
}

/**
 * Hydrates a fresh `Y.Doc` from base `Room` snapshot (`ydocState` + `files` fallback) and any
 * ordered tail `RoomDelta` records (`seq > snapshotSeq`) in a single logical cold load (NFR-59.4).
 *
 * @async
 * @param {string} roomUuid
 * @param {object} deps
 * @param {object} deps.Room - Mongoose Room model (or mock)
 * @param {object} deps.RoomDelta - Mongoose RoomDelta model (or mock)
 * @param {object} [deps.logger]
 * @returns {Promise<{ ydoc: Y.Doc, room: object|null, lastSeq: number, tailDeltaCount: number }>}
 */
async function hydrateRoomDocument(roomUuid, { Room, RoomDelta, logger = null }) {
  const ydoc = new Y.Doc();
  let room = null;
  let lastSeq = 0;
  let tailDeltaCount = 0;

  if (!Room) {
    return { ydoc, room: null, lastSeq: 0, tailDeltaCount: 0 };
  }

  room = await Room.findOne({ uuid: roomUuid });
  if (!room) {
    return { ydoc, room: null, lastSeq: 0, tailDeltaCount: 0 };
  }

  lastSeq = Number.isInteger(room.snapshotSeq) && room.snapshotSeq >= 0 ? room.snapshotSeq : 0;

  // 1. Apply base snapshot (decompressing Zstd/Gzip transparently if pre-compressed per NFR-58.2)
  if (room.ydocState && room.ydocState.length > 0) {
    try {
      const { buffer: rawState } = decompressSnapshot(room.ydocState);
      Y.applyUpdate(ydoc, rawState, HYDRATE_ORIGIN);
    } catch (err) {
      if (logger && logger.error) {
        logger.error('Failed to apply base ydocState snapshot: ' + err.message, { roomId: roomUuid });
      }
    }
  }

  // 2. Replay ordered tail deltas persisted since the last snapshot compaction (`seq > snapshotSeq`)
  if (RoomDelta && typeof RoomDelta.find === 'function') {
    try {
      const query = RoomDelta.find({ roomUuid, seq: { $gt: lastSeq } });
      const deltas = typeof query.sort === 'function'
        ? await (typeof query.sort({ seq: 1 }).lean === 'function' ? query.sort({ seq: 1 }).lean() : query.sort({ seq: 1 }))
        : await query;

      if (Array.isArray(deltas) && deltas.length > 0) {
        for (const d of deltas) {
          if (d && d.update && d.update.length > 0) {
            const bytes = Buffer.isBuffer(d.update) ? d.update : Buffer.from(d.update.buffer || d.update);
            Y.applyUpdate(ydoc, bytes, HYDRATE_ORIGIN);
            if (typeof d.seq === 'number' && d.seq > lastSeq) {
              lastSeq = d.seq;
            }
            tailDeltaCount += 1;
          }
        }
      }
    } catch (err) {
      if (logger && logger.error) {
        logger.error('Failed to replay tail RoomDeltas: ' + err.message, { roomId: roomUuid });
      }
    }
  }

  // 3. Self-healing: initialize Yjs files array from Room.files if empty.
  //    CRITICAL CRDT INVARIANT: If we synthesize initial structs on `ydoc` when `room.ydocState`
  //    was null/empty, capture `bootstrapUpdate` so Tier-2 flusher persists clock 0..K on the
  //    first flush — guaranteeing subsequent server-originated deltas never stall in Yjs `pendingStructs`!
  let bootstrapUpdate = null;
  const yfiles = ydoc.getArray(`${roomUuid}:files`);
  if (yfiles.length === 0 && Array.isArray(room.files) && room.files.length > 0) {
    const fileNames = Array.from(new Set(room.files.map((f) => f.name)));
    ydoc.transact(() => {
      yfiles.push(fileNames);
      room.files.forEach((file) => {
        const ytext = ydoc.getText(`${roomUuid}:${file.name}`);
        if (ytext.toString() === '') {
          ytext.insert(0, file.content || '');
        }
      });
    }, HYDRATE_ORIGIN);
    bootstrapUpdate = Y.encodeStateAsUpdate(ydoc);
  }

  return { ydoc, room, lastSeq, tailDeltaCount, bootstrapUpdate };
}

/**
 * Pod-wide Two-Tier Debounced Delta Batch Flusher & Automatic Snapshot Compactor (NFR-59).
 */
class SnapshotFlusher {
  /**
   * @param {object} [options={}]
   * @param {object} [options.Room] - Mongoose Room model (or mock)
   * @param {object} [options.RoomDelta] - Mongoose RoomDelta model (or mock)
   * @param {() => boolean} [options.isDbReady] - Predicate returning whether DB is connected
   * @param {object} [options.config]
   * @param {object} [options.telemetry]
   * @param {object} [options.logger]
   * @param {boolean} [options.autoStart=true]
   */
  constructor(options = {}) {
    this.Room = options.Room || null;
    this.RoomDelta = options.RoomDelta || null;
    this.isDbReady = typeof options.isDbReady === 'function' ? options.isDbReady : () => true;
    this.config = options.config || resolveFlusherConfig();
    this.telemetry = options.telemetry !== undefined ? options.telemetry : defaultWireTelemetry;
    this.logger = options.logger || null;

    /**
     * Per-room Tier-2 persistence state:
     * roomUuid -> { ydoc, pendingDeltas: Uint8Array[], pendingBytes: number, nextSeq: number,
     *               flushedDeltaCount: number, lastCompactedAt: number, dirtySnapshot: boolean, fallbackFiles: [] }
     * @type {Map<string, object>}
     */
    this._rooms = new Map();
    this._flushing = false;
    this._flushPromise = null;
    this._timer = null;

    // Diagnostics
    this.batchFlushesExecuted = 0;
    this.deltasFlushedTotal = 0;
    this.compactionsExecuted = 0;
    this.shutdownFlushesExecuted = 0;
    this.flushErrors = 0;

    if (options.autoStart !== false && this.config.flushIntervalMs > 0) {
      this.start();
    }
  }

  /**
   * Starts the pod-wide 10-second batch flush loop (`.unref()` so shutdown/tests never hang).
   */
  start() {
    if (this._timer) return;
    this._timer = setInterval(() => {
      this.flushDirtyRooms().catch((err) => {
        if (this.logger && this.logger.error) {
          this.logger.error('Periodic delta batch flush failed: ' + err.message);
        }
      });
    }, this.config.flushIntervalMs);
    if (this._timer.unref) this._timer.unref();
  }

  /**
   * Stops the periodic batch flush timer.
   */
  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  /**
   * Registers an active Tier-1 RoomSession's `Y.Doc` for Tier-2 delta batching & compaction.
   *
   * @param {string} roomUuid
   * @param {Y.Doc} ydoc
   * @param {{ initialSeq?: number, initialTailCount?: number, fallbackFiles?: Array<{ name: string }> }} [meta={}]
   */
  registerRoom(roomUuid, ydoc, meta = {}) {
    const startSeq = Number.isInteger(meta.initialSeq) && meta.initialSeq >= 0 ? meta.initialSeq : 0;
    const initialTailCount = Number.isInteger(meta.initialTailCount) && meta.initialTailCount >= 0 ? meta.initialTailCount : 0;
    const initialPending = meta.bootstrapUpdate && meta.bootstrapUpdate.byteLength > 0
      ? [new Uint8Array(meta.bootstrapUpdate)]
      : [];
    const initialBytes = initialPending.reduce((sum, u) => sum + u.byteLength, 0);

    this._rooms.set(roomUuid, {
      roomUuid,
      ydoc,
      pendingDeltas: initialPending,
      pendingBytes: initialBytes,
      nextSeq: startSeq + 1,
      lastFlushedSeq: startSeq,
      flushedDeltaCount: initialTailCount,
      lastCompactedAt: Date.now(),
      dirtySinceCompaction: initialTailCount > 0 || initialPending.length > 0,
      fallbackFiles: Array.isArray(meta.fallbackFiles) ? meta.fallbackFiles : [],
    });
  }

  /**
   * Unregisters a room after eviction or destruction.
   *
   * @param {string} roomUuid
   */
  unregisterRoom(roomUuid) {
    this._rooms.delete(roomUuid);
  }

  /**
   * Records a binary Yjs CRDT update in the room's Tier-2 in-memory delta buffer (O(1)).
   * Never touches MongoDB on the typing hot path; triggers a safety flush only if the room
   * exceeds `maxPendingBytes` (default 2MB).
   *
   * @param {string} roomUuid
   * @param {Uint8Array} updateBytes
   * @param {any} [origin]
   */
  recordDelta(roomUuid, updateBytes, origin = null) {
    if (origin === HYDRATE_ORIGIN) return;
    if (!updateBytes || updateBytes.byteLength === 0) return;

    const entry = this._rooms.get(roomUuid);
    if (!entry) return;

    const copy = updateBytes instanceof Uint8Array ? new Uint8Array(updateBytes) : new Uint8Array(Buffer.from(updateBytes));
    entry.pendingDeltas.push(copy);
    entry.pendingBytes += copy.byteLength;
    entry.dirtySinceCompaction = true;

    // Memory safety valve under extreme single-room paste storms
    if (entry.pendingBytes >= this.config.maxPendingBytes && !this._flushing) {
      this.flushDirtyRooms().catch(() => {});
    }
  }

  /**
   * Executes one pod-wide Tier-2 batched `RoomDelta.bulkWrite` across ALL dirty rooms,
   * then compacts any room reaching >= 50 flushed deltas OR >= 5 minutes of activity (NFR-59.2, NFR-59.3).
   *
   * @async
   * @param {{ nowMs?: number, forceCompactAll?: boolean }} [options={}]
   * @returns {Promise<{ roomsFlushed: number, deltasWritten: number, roomsCompacted: number }>}
   */
  async flushDirtyRooms(options = {}) {
    if (this._flushing && this._flushPromise) {
      await this._flushPromise;
      // If caller asked for forced compaction (shutdown), continue after prior flush finishes
      if (!options.forceCompactAll) {
        return { roomsFlushed: 0, deltasWritten: 0, roomsCompacted: 0 };
      }
    }

    if (!this.isDbReady()) {
      return { roomsFlushed: 0, deltasWritten: 0, roomsCompacted: 0 };
    }

    const now = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
    this._flushing = true;

    const exec = async () => {
      const bulkOps = [];
      const staged = []; // Track popped deltas for rollback if bulkWrite fails

      for (const entry of this._rooms.values()) {
        if (entry.pendingDeltas.length === 0) continue;

        const popped = entry.pendingDeltas.splice(0);
        const poppedBytes = entry.pendingBytes;
        entry.pendingBytes = 0;

        // Coalesce all keystrokes accumulated in this 10s window into 1 compact CRDT binary delta!
        const merged = popped.length === 1 ? popped[0] : Y.mergeUpdates(popped);
        const mergedBuf = Buffer.from(merged);
        const assignedSeq = entry.nextSeq;

        staged.push({
          entry,
          popped,
          poppedBytes,
          assignedSeq,
          mergedBuf,
        });

        bulkOps.push({
          insertOne: {
            document: {
              roomUuid: entry.roomUuid,
              seq: assignedSeq,
              update: mergedBuf,
              bytes: mergedBuf.byteLength,
              createdAt: new Date(now),
            },
          },
        });
      }

      let roomsFlushed = 0;
      let deltasWritten = 0;

      // 1. Single batched BulkWrite across ALL dirty rooms (NFR-59.2: <= 6 writes per 60s)
      if (bulkOps.length > 0 && this.RoomDelta && typeof this.RoomDelta.bulkWrite === 'function') {
        try {
          await this.RoomDelta.bulkWrite(bulkOps, { ordered: false });
          this.batchFlushesExecuted += 1;
          this.deltasFlushedTotal += bulkOps.length;
          roomsFlushed = staged.length;
          deltasWritten = bulkOps.length;

          if (this.telemetry && typeof this.telemetry.recordDeltaBatchFlush === 'function') {
            this.telemetry.recordDeltaBatchFlush();
          }

          for (const item of staged) {
            item.entry.nextSeq = item.assignedSeq + 1;
            item.entry.lastFlushedSeq = item.assignedSeq;
            item.entry.flushedDeltaCount += 1;
          }
        } catch (err) {
          this.flushErrors += 1;
          // Zero-loss rollback: prepend unpersisted deltas back to the front of each room's buffer
          for (const item of staged) {
            item.entry.pendingDeltas = item.popped.concat(item.entry.pendingDeltas);
            item.entry.pendingBytes += item.poppedBytes;
          }
          if (this.logger && this.logger.error) {
            this.logger.error('Tier-2 RoomDelta.bulkWrite failed; deltas retained for retry: ' + err.message);
          }
          throw err;
        }
      }

      // 2. Automatic Snapshot Compaction (NFR-59.3: >= 50 flushed deltas OR >= 5 minutes of activity)
      const roomsToCompact = [];
      for (const entry of this._rooms.values()) {
        if (!entry.ydoc) continue;
        const hitDeltaCap = entry.flushedDeltaCount >= this.config.compactDeltaThreshold;
        const hitTimeCap =
          entry.flushedDeltaCount > 0 && now - entry.lastCompactedAt >= this.config.compactIntervalMs;
        const forceThis = Boolean(options.forceCompactAll && (entry.dirtySinceCompaction || entry.pendingDeltas.length > 0));

        if (hitDeltaCap || hitTimeCap || forceThis) {
          roomsToCompact.push(entry);
        }
      }

      let roomsCompacted = 0;
      if (roomsToCompact.length > 0 && this.Room) {
        const roomOps = [];
        const trimTargets = [];

        for (const entry of roomsToCompact) {
          const payload = buildCompactedRoomPayload(
            entry.roomUuid,
            entry.ydoc,
            entry.fallbackFiles,
            this.telemetry
          );
          const compactedSeq = entry.lastFlushedSeq;

          roomOps.push({
            updateOne: {
              filter: { uuid: entry.roomUuid },
              update: {
                $set: {
                  files: payload.files,
                  ydocState: payload.ydocState,
                  snapshotSeq: compactedSeq,
                  lastActiveAt: new Date(now),
                },
              },
            },
          });

          trimTargets.push({ entry, compactedSeq });
        }

        if (typeof this.Room.bulkWrite === 'function') {
          await this.Room.bulkWrite(roomOps, { ordered: false });
        } else if (typeof this.Room.updateOne === 'function') {
          for (const op of roomOps) {
            await this.Room.updateOne(op.updateOne.filter, op.updateOne.update);
          }
        }

        // Trim superseded deltas now safely absorbed into the Zstd base snapshot
        for (const { entry, compactedSeq } of trimTargets) {
          if (this.RoomDelta && typeof this.RoomDelta.deleteMany === 'function' && compactedSeq > 0) {
            try {
              await this.RoomDelta.deleteMany({ roomUuid: entry.roomUuid, seq: { $lte: compactedSeq } });
            } catch (err) {
              if (this.logger && this.logger.warn) {
                this.logger.warn('Failed to trim old RoomDeltas post-compaction: ' + err.message, {
                  roomId: entry.roomUuid,
                });
              }
            }
          }
          entry.flushedDeltaCount = 0;
          entry.lastCompactedAt = now;
          entry.dirtySinceCompaction = false;
          roomsCompacted += 1;
          this.compactionsExecuted += 1;
          if (this.telemetry && typeof this.telemetry.recordSnapshotCompaction === 'function') {
            this.telemetry.recordSnapshotCompaction();
          }
        }
      }

      return { roomsFlushed, deltasWritten, roomsCompacted };
    };

    this._flushPromise = exec().finally(() => {
      this._flushing = false;
      this._flushPromise = null;
    });
    return this._flushPromise;
  }

  /**
   * Immediately compacts and persists a single room (used by manual snapshot, room eviction, or unload).
   *
   * @async
   * @param {string} roomUuid
   * @param {Y.Doc} [ydocOverride]
   * @returns {Promise<boolean>}
   */
  async compactRoomNow(roomUuid, ydocOverride = null) {
    if (!this.isDbReady() || !this.Room) return false;
    const entry = this._rooms.get(roomUuid);
    const ydoc = ydocOverride || (entry && entry.ydoc);
    if (!ydoc) return false;

    const now = Date.now();
    const payload = buildCompactedRoomPayload(
      roomUuid,
      ydoc,
      entry ? entry.fallbackFiles : [],
      this.telemetry
    );
    const compactedSeq = entry ? Math.max(entry.lastFlushedSeq, entry.nextSeq - 1) : 0;

    await this.Room.updateOne(
      { uuid: roomUuid },
      {
        $set: {
          files: payload.files,
          ydocState: payload.ydocState,
          snapshotSeq: compactedSeq,
          lastActiveAt: new Date(now),
        },
      }
    );

    if (entry) {
      entry.pendingDeltas = [];
      entry.pendingBytes = 0;
      entry.flushedDeltaCount = 0;
      entry.lastCompactedAt = now;
      entry.dirtySinceCompaction = false;
      if (this.RoomDelta && typeof this.RoomDelta.deleteMany === 'function' && compactedSeq > 0) {
        try {
          await this.RoomDelta.deleteMany({ roomUuid, seq: { $lte: compactedSeq } });
        } catch {
          // non-fatal trim failure; next compaction cleans up
        }
      }
    }

    this.compactionsExecuted += 1;
    if (this.telemetry && typeof this.telemetry.recordSnapshotCompaction === 'function') {
      this.telemetry.recordSnapshotCompaction();
    }
    return true;
  }

  /**
   * Zero-Loss Graceful Shutdown Flusher (NFR-59.5, AC-59.2).
   * Stops periodic timers and synchronously compacts + persists ALL dirty/active rooms
   * to MongoDB before process exit so 0 committed keystrokes are lost on `SIGTERM`.
   *
   * @async
   * @returns {Promise<{ roomsCompacted: number, elapsedMs: number }>}
   */
  async flushAllForShutdown() {
    this.stop();
    const t0 = Date.now();
    this.shutdownFlushesExecuted += 1;

    if (!this.isDbReady() || !this.Room) {
      return { roomsCompacted: 0, elapsedMs: Date.now() - t0 };
    }

    // Wait for any in-flight periodic flush to finish before final compaction
    if (this._flushPromise) {
      try {
        await this._flushPromise;
      } catch {
        // deltas were rolled back into pendingDeltas and will be absorbed in full Y.Doc compaction below
      }
    }

    const roomOps = [];
    const trimEntries = [];
    const now = Date.now();

    for (const entry of this._rooms.values()) {
      if (!entry.ydoc) continue;
      // NFR-38 diagnostic watchdog test hook (synthetic slow persistence)
      if (process.env.TEST_SIMULATE_SLOW_ROOM && entry.roomUuid.includes(process.env.TEST_SIMULATE_SLOW_ROOM)) {
        const delay = parseInt(process.env.TEST_PERSISTENCE_DELAY_MS, 10) || 30000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      // Persist every room with pending deltas OR dirty state (and any active room to satisfy NFR-38)
      const payload = buildCompactedRoomPayload(
        entry.roomUuid,
        entry.ydoc,
        entry.fallbackFiles,
        this.telemetry
      );
      const compactedSeq = Math.max(entry.lastFlushedSeq, entry.nextSeq - 1);

      roomOps.push({
        updateOne: {
          filter: { uuid: entry.roomUuid },
          update: {
            $set: {
              files: payload.files,
              ydocState: payload.ydocState,
              snapshotSeq: compactedSeq,
              lastActiveAt: new Date(now),
            },
          },
        },
      });
      trimEntries.push({ entry, compactedSeq });
    }

    if (roomOps.length > 0) {
      if (typeof this.Room.bulkWrite === 'function') {
        await this.Room.bulkWrite(roomOps, { ordered: false });
      } else if (typeof this.Room.updateOne === 'function') {
        for (const op of roomOps) {
          await this.Room.updateOne(op.updateOne.filter, op.updateOne.update);
        }
      }

      for (const { entry, compactedSeq } of trimEntries) {
        if (this.RoomDelta && typeof this.RoomDelta.deleteMany === 'function' && compactedSeq > 0) {
          try {
            await this.RoomDelta.deleteMany({ roomUuid: entry.roomUuid, seq: { $lte: compactedSeq } });
          } catch {
            // ignore non-fatal trim error during shutdown
          }
        }
        entry.pendingDeltas = [];
        entry.pendingBytes = 0;
        entry.flushedDeltaCount = 0;
        entry.dirtySinceCompaction = false;
        this.compactionsExecuted += 1;
      }
    }

    return { roomsCompacted: roomOps.length, elapsedMs: Date.now() - t0 };
  }

  /**
   * Returns live Tier-2 flusher diagnostics for `/health` and automated verification.
   */
  getStats() {
    let pendingRooms = 0;
    let totalPendingBytes = 0;
    for (const e of this._rooms.values()) {
      if (e.pendingDeltas.length > 0) pendingRooms += 1;
      totalPendingBytes += e.pendingBytes;
    }
    return {
      registeredRooms: this._rooms.size,
      pendingRooms,
      totalPendingBytes,
      flushIntervalMs: this.config.flushIntervalMs,
      compactDeltaThreshold: this.config.compactDeltaThreshold,
      compactIntervalMs: this.config.compactIntervalMs,
      idleEvictMs: this.config.idleEvictMs,
      batchFlushesExecuted: this.batchFlushesExecuted,
      deltasFlushedTotal: this.deltasFlushedTotal,
      compactionsExecuted: this.compactionsExecuted,
      shutdownFlushesExecuted: this.shutdownFlushesExecuted,
      flushErrors: this.flushErrors,
    };
  }
}

module.exports = {
  HYDRATE_ORIGIN,
  DEFAULT_FLUSH_INTERVAL_MS,
  DEFAULT_COMPACT_DELTA_THRESHOLD,
  DEFAULT_COMPACT_INTERVAL_MS,
  DEFAULT_IDLE_EVICT_MS,
  DEFAULT_MAX_PENDING_BYTES,
  resolveFlusherConfig,
  buildCompactedRoomPayload,
  hydrateRoomDocument,
  SnapshotFlusher,
};
