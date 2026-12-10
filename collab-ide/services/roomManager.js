/**
 * @file services/roomManager.js
 * @module services/roomManager
 * @description Room Isolation Engine and Yjs CRDT / WebSocket Session Manager (NFR-52).
 *
 * Implements NFR-52 (Room Isolation):
 * "A crash or resource spike in one room must not affect other rooms.
 * Each room's Yjs document and WebSocket client set must be independently managed."
 *
 * SECURITY & ARCHITECTURAL HIGHLIGHTS:
 * 1. Independent WebSocket Client Sets:
 *    Each room maintains an encapsulated, isolated `Set<WebSocket>`. Relaying, broadcasting,
 *    and presence tracking operate exclusively over the room's client set, preventing cross-room
 *    iteration leaks and resource interference.
 * 2. Independent Yjs Document Management:
 *    Each room owns its own `Y.Doc` CRDT model. Unloading a room performs a clean persistence to
 *    MongoDB and invokes `ydoc.destroy()` to reclaim memory, listeners, and awareness structures.
 * 3. Fault Tolerance & Room Crash Containment:
 *    All frame decoding, write barrier checks, CRDT updates, and relays are guarded by an
 *    isolated room-level error boundary. Corrupted payloads or exceptions in Room A are caught,
 *    logged, and dropped without crashing the Node.js process or degrading Room B.
 * 4. Resource Spike Containment:
 *    - Message Rate Limiter (Token Bucket / Sliding Window): Enforces max 100 messages/sec per client.
 *      Excess messages are dropped, and extreme flooders are severed (close code 1008).
 *    - Payload Size Capping: Frames exceeding 5MB are rejected to protect server heap memory.
 *    - Safe Socket Transmission (`safeSend`): Protects against broken pipe / ECONNRESET socket crashes.
 * 5. Debounced Persistence Isolation:
 *    Each room manages an independent 2000ms debounced persistence timer. Slow or delayed database
 *    operations in Room A never stall or delay persistence in Room B.
 */

const Y = require('yjs');
const syncProtocol = require('y-protocols/sync');
const encoding = require('lib0/encoding');
const decoding = require('lib0/decoding');
const WebSocket = require('ws');
const Room = require('../models/Room');
const RoomDelta = require('../models/RoomDelta');
const logger = require('../utils/logger');
const { evaluateUpdate, trimChatHistory, CHAT_TRIM_ORIGIN } = require('./yjsUpdateGuard');
const { deriveCapabilities } = require('../utils/ticketAuth');
const {
  CHANNELS,
  TUNNEL,
  resolveWireConfig,
  encodeFrame,
  decodeFrame,
  decodeHeartbeatPayload,
  decodeJsonPayload,
  encodePongFrame,
  encodeControlFrame,
  sendFramed,
  defaultWireTelemetry,
} = require('../modules/websocket-relay/wireProtocol');
const {
  SocketBackpressureGuard,
  AwarenessRateLimiter,
  resolveBackpressureConfig,
} = require('../modules/websocket-relay/backpressureGuard');
const {
  compressSnapshotIfLarge,
  decompressSnapshot,
} = require('./snapshotCompression');
const { RequestCoalescer } = require('./requestCoalescer');
const {
  HYDRATE_ORIGIN,
  SnapshotFlusher,
  hydrateRoomDocument,
  resolveFlusherConfig,
} = require('./snapshotFlusher');

// Maximum payload size per WebSocket frame (512KB) to prevent memory allocation spikes
const MAX_WS_FRAME_BYTES = 512 * 1024;

// Maximum messages per second per WebSocket client to prevent CPU / event loop spikes
const MAX_MSGS_PER_SEC_PER_CLIENT = 100;
const FLOOD_THRESHOLD_PER_SEC = 300;

/**
 * Persists live in-memory Yjs document state and files to MongoDB (NFR-26, NFR-52).
 *
 * @async
 * @function saveRoomStateToDB
 * @param {string} roomUuid - Target room UUID
 * @param {Y.Doc} ydoc - In-memory Yjs CRDT document
 * @returns {Promise<void>}
 */
async function saveRoomStateToDB(roomUuid, ydoc) {
  try {
    const mongoose = require('mongoose');
    if (!mongoose.connection || mongoose.connection.readyState !== 1) {
      return;
    }

    if (process.env.TEST_SIMULATE_SLOW_ROOM && roomUuid.includes(process.env.TEST_SIMULATE_SLOW_ROOM)) {
      const delay = parseInt(process.env.TEST_PERSISTENCE_DELAY_MS, 10) || 30000;
      console.log(`[TEST HOOK] Artificially delaying persistence of room ${roomUuid} for ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    const room = await Room.findOne({ uuid: roomUuid });
    if (!room) return;

    // Extract files list from Yjs shared files array
    const yfiles = ydoc.getArray(`${roomUuid}:files`);
    const fileNames = yfiles.length > 0 ? yfiles.toArray() : (room.files || []).map((f) => f.name);
    const uniqueFileNames = Array.from(new Set(fileNames));

    const updatedFiles = uniqueFileNames.map((name) => {
      const ytext = ydoc.getText(`${roomUuid}:${name}`);
      return {
        name,
        content: ytext.toString(),
      };
    });

    const ydocStateUpdate = Y.encodeStateAsUpdate(ydoc);
    // NFR-58.2: Pre-compress cold snapshots > 64KB once with native Zstd at storage time
    const compressed = compressSnapshotIfLarge(ydocStateUpdate, {
      telemetry: defaultWireTelemetry,
    });
    const ydocStateBuffer = compressed.buffer;

    await Room.updateOne(
      { uuid: roomUuid },
      {
        $set: {
          files: updatedFiles,
          ydocState: ydocStateBuffer,
          lastActiveAt: new Date(),
        },
      }
    );
    logger.info('Persisted room state to MongoDB', {
      roomId: roomUuid,
      snapshotAlgorithm: compressed.algorithm,
      rawBytes: compressed.rawBytes,
      storedBytes: compressed.storedBytes,
    });
  } catch (err) {
    logger.error('Error saving room state to DB: ' + err.message, { roomId: roomUuid });
  }
}

/**
 * Isolated Room Session representing a single collaborative workspace.
 * Encapsulates its own Yjs document, independent WebSocket client set,
 * rate limiting state, error metrics, and persistence timer.
 */
class RoomSession {
  /**
   * @constructor
   * @param {string} roomUuid - UUID identifier of the room
   * @param {Y.Doc} ydoc - Room's independent Yjs document
   * @param {object} [options={}] - Optional configuration including pubsubAdapter and nodeId (NFR-53)
   */
  constructor(roomUuid, ydoc = null, options = {}) {
    this.roomUuid = roomUuid;
    this.ydoc = ydoc || new Y.Doc();
    
    // NFR-52: Independent WebSocket client set strictly scoped to this room
    this.clients = new Set();

    // NFR-53: Distributed Pub/Sub Adapter & Horizontal Scaling Readiness
    this.pubsubAdapter = options.pubsubAdapter || null;
    this.nodeId = options.nodeId || 'default_node';
    this.pubsubChannel = `collab:room:${roomUuid}`;
    this._pubsubHandler = (channel, msg) => this.handlePubSubMessage(channel, msg);

    if (this.pubsubAdapter && typeof this.pubsubAdapter.subscribe === 'function') {
      this.pubsubAdapter.subscribe(this.pubsubChannel, this._pubsubHandler);
    }

    // Debounced persistence state
    this.saveTimer = null;
    this.isSaving = false;
    this.lastSaveTime = Date.now();

    // FR-37: Automatic Snapshots every 10 minutes (unref so shutdown/tests never hang)
    this.snapshotTimer = setInterval(() => {
      if (!this.isSaving) this.saveToDB();
    }, 10 * 60 * 1000);
    if (this.snapshotTimer.unref) this.snapshotTimer.unref();

    // Room-level diagnostics & telemetry
    this.createdAt = new Date();
    this.lastActiveAt = new Date();
    this.emptySince = Date.now(); // NFR-59.1: tracks continuous empty duration for 60s RAM eviction
    this.messageCount = 0;
    this.bytesReceived = 0;
    this.errorCount = 0;
    this.rateLimitDrops = 0;
    this.isDestroyed = false;

    // Per-client rate limit tracking (WeakMap ensures automatic GC on client disconnect)
    this.clientRateMap = new WeakMap();

    // NFR-58.3 & NFR-58.4: 10-15 Hz Class 3 awareness coalescer & socket backpressure guard
    const bpConfig = options.backpressureConfig || resolveBackpressureConfig();
    this.backpressureGuard = options.backpressureGuard || null;
    this.awarenessLimiter = new AwarenessRateLimiter({
      maxHz: bpConfig.awarenessMaxHz,
      telemetry: defaultWireTelemetry,
    });

    // NFR-59.2: Tier-2 debounced batch delta flusher (replaces per-room 2s DB write storms)
    this.snapshotFlusher = options.snapshotFlusher || null;

    // Auto-save / Tier-2 delta capture on document modification
    this.ydoc.on('update', (update, origin) => {
      if (origin === HYDRATE_ORIGIN) return;
      if (this.snapshotFlusher) {
        this.snapshotFlusher.recordDelta(this.roomUuid, update, origin);
      } else {
        this.scheduleSave();
      }
    });

    // Server-originated chat trims (FR-34) are not relayed client frames, so they must be
    // encoded and broadcast explicitly to local clients and other cluster nodes.
    this.ydoc.on('update', (update, origin) => {
      if (origin !== CHAT_TRIM_ORIGIN || this.isDestroyed) return;
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0); // messageSync
      syncProtocol.writeUpdate(encoder, update);
      const frame = encoding.toUint8Array(encoder);
      this.relay(null, frame, true);
      if (this.pubsubAdapter) {
        this.pubsubAdapter.publish(this.pubsubChannel, {
          originNodeId: this.nodeId,
          type: 'yjs_update',
          payload: frame,
        });
      }
    });
  }

  /**
   * Dynamically configures or updates the Pub/Sub adapter for this room session (NFR-53).
   *
   * @param {import('./pubsub').PubSubAdapter|null} adapter
   */
  setPubSubAdapter(adapter) {
    if (this.pubsubAdapter && this._pubsubHandler && typeof this.pubsubAdapter.unsubscribe === 'function') {
      try {
        this.pubsubAdapter.unsubscribe(this.pubsubChannel, this._pubsubHandler);
      } catch (_) {}
    }
    this.pubsubAdapter = adapter || null;
    if (this.pubsubAdapter && this._pubsubHandler && !this.isDestroyed && typeof this.pubsubAdapter.subscribe === 'function') {
      this.pubsubAdapter.subscribe(this.pubsubChannel, this._pubsubHandler);
    }
  }

  /**
   * Processes distributed room messages received via the Pub/Sub adapter (NFR-53).
   * Routes cross-node CRDT edits, broadcasts, role mutations, and presence without single-process limits.
   *
   * @param {string} channel - Channel name
   * @param {object} msg - Deserialized pub/sub payload
   */
  handlePubSubMessage(channel, msg) {
    if (this.isDestroyed || !msg) return;
    if (msg.originNodeId === this.nodeId) return; // Drop echo loop from self

    if (msg.type === 'yjs_update' && msg.payload) {
      let updateBytes;
      if (msg.payload.__binary && msg.payload.data) {
        updateBytes = Buffer.from(msg.payload.data, 'base64');
      } else if (msg.payload instanceof Uint8Array || Buffer.isBuffer(msg.payload)) {
        updateBytes = new Uint8Array(msg.payload);
      } else if (typeof msg.payload === 'object') {
        updateBytes = new Uint8Array(Object.values(msg.payload));
      }
      if (updateBytes && updateBytes.length > 0) {
        try {
          if (updateBytes[0] === 0) {
            // Decodes Yjs syncProtocol binary message (messageSync = 0)
            const decoder = decoding.createDecoder(updateBytes);
            decoding.readVarUint(decoder); // skip messageSync (0)
            const encoder = encoding.createEncoder();
            encoding.writeVarUint(encoder, 0);
            syncProtocol.readSyncMessage(decoder, encoder, this.ydoc, 'pubsub');
          } else {
            // Raw Yjs update
            Y.applyUpdate(this.ydoc, updateBytes, 'pubsub');
          }
          // Relay binary update to local connected clients
          this.relay(null, updateBytes, true);
        } catch (err) {
          logger.error('Error applying pubsub Yjs update: ' + err.message, { roomId: this.roomUuid });
        }
      }
    } else if (msg.type === 'broadcast_text') {
      this.broadcastText(msg.payload);
    } else if (msg.type === 'role_update') {
      this.updateUserRole(msg.userId, msg.newRole, msg.caps);
    } else if (msg.type === 'participants_update' && msg.payload) {
      this.broadcastText(msg.payload);
    }
  }

  /**
   * Adds an authenticated WebSocket client to this room's isolated client set.
   * Attaches authoritative role, capability bitmask (`ws.caps`), and ticket metadata (`ws.data`)
   * for zero-DB in-memory enforcement (SDR-01.4, SDR-01.5).
   *
   * @param {WebSocket} ws - Client WebSocket instance
   * @param {object} user - User document or minimal zero-PII `{ _id }` ticket identity
   * @param {string} role - User role in room
   * @param {object} [meta={}] - Optional SDR-01 ticket metadata (`caps`, `tier`, `jti`, `ticketExp`, `authMode`)
   */
  addClient(ws, user, role, meta = {}) {
    ws.roomUuid = this.roomUuid;
    ws.userId = user._id.toString();
    // Authoritative display name used to bind chat messages to the sender (FR-34).
    // Ticket connections intentionally omit PII; yjsUpdateGuard handles `undefined` safely.
    ws.displayName = typeof user.displayName === 'string' ? user.displayName : undefined;
    ws.role = role;
    const resolvedCaps = Array.isArray(meta.caps) ? meta.caps : deriveCapabilities(role);
    ws.caps = new Set(resolvedCaps);
    ws.tier = meta.tier || 'free';
    ws.authMode = meta.authMode || 'legacy';
    ws.wireMode = meta.wireMode || 'legacy';
    ws.tunnel = meta.tunnel || TUNNEL.REALTIME;
    ws.ticketJti = meta.jti || null;
    ws.ticketExp = meta.ticketExp || null;
    ws.data = {
      userId: ws.userId,
      roomId: this.roomUuid,
      role: ws.role,
      caps: resolvedCaps,
      tier: ws.tier,
      jti: ws.ticketJti,
      exp: ws.ticketExp,
      authMode: ws.authMode,
      wireMode: ws.wireMode,
      tunnel: ws.tunnel,
    };
    ws.isAlive = true;

    this.clients.add(ws);
    this.emptySince = null;
    if (this.backpressureGuard && typeof this.backpressureGuard.track === 'function') {
      this.backpressureGuard.track(ws, {
        onTerminate: (slowWs) => {
          logger.warn('Terminated slow consumer socket (4408)', {
            roomId: this.roomUuid,
            userId: slowWs.userId,
          });
          this.removeClient(slowWs);
        },
      });
    }
    this.touchActivity();
  }

  /**
   * Removes a WebSocket client from this room's client set.
   *
   * @param {WebSocket} ws - Client WebSocket instance
   * @returns {number} Remaining active client count in this room
   */
  removeClient(ws) {
    this.clients.delete(ws);
    if (this.awarenessLimiter) {
      this.awarenessLimiter.clearSender(ws);
    }
    if (this.backpressureGuard && typeof this.backpressureGuard.untrack === 'function') {
      this.backpressureGuard.untrack(ws);
    }
    const remaining = this.getConnectionCount();
    if (remaining === 0 && this.emptySince === null) {
      this.emptySince = Date.now();
    }
    this.touchActivity();
    return remaining;
  }

  /**
   * Gets the count of connected or connecting clients in this room.
   *
   * @param {WebSocket|null} [excludeWs=null] - Optional socket to exclude from count
   * @returns {number} Active connection count
   */
  getConnectionCount(excludeWs = null) {
    let count = 0;
    for (const client of this.clients) {
      if (
        client !== excludeWs &&
        (client.readyState === WebSocket.OPEN || client.readyState === WebSocket.CONNECTING)
      ) {
        count++;
      }
    }
    return count;
  }

  /**
   * Updates last activity timestamp.
   */
  touchActivity() {
    this.lastActiveAt = new Date();
  }

  /**
   * Safely transmits data to a WebSocket client with comprehensive error trapping.
   * Prevents broken pipe or disconnected socket errors from crashing the room or server.
   *
   * @param {WebSocket} ws - Destination WebSocket
   * @param {string|Buffer|Uint8Array} data - Payload
   * @param {boolean} [isBinary=false] - Whether payload is binary
   * @returns {boolean} Whether transmission succeeded
   */
  safeSend(ws, data, isBinary = false) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      ws.send(data, { binary: isBinary });
      return true;
    } catch (err) {
      logger.error('Safe send error: ' + err.message, {
        roomId: this.roomUuid,
        userId: ws.userId,
      });
      // Remove dead socket from room set to prevent repeated failures
      this.clients.delete(ws);
      try {
        ws.terminate();
      } catch (termErr) {
        // Socket already closed
      }
      return false;
    }
  }

  /**
   * Relays data strictly to other clients within this room's client set.
   * NFR-52: Never loops over clients from any other room.
   * ARCH-01: Seamlessly bridges legacy raw lib0 frames to v3 9-byte multiplexed peers.
   *
   * @param {WebSocket} senderWs - Source WebSocket to exclude from relay
   * @param {string|Buffer|Uint8Array} data - Payload to relay
   * @param {boolean} [isBinary=false] - Whether payload is binary
   */
  relay(senderWs, data, isBinary = false) {
    let v3ChannelId = null;
    let preEncodedV3 = null;
    const wireCfg = resolveWireConfig();

    if (isBinary && data && (data.length || data.byteLength) > 0) {
      const firstByte = data[0];
      v3ChannelId = firstByte === 1 ? CHANNELS.AWARENESS : CHANNELS.CRDT_SYNC;
    }

    for (const client of this.clients) {
      if (client !== senderWs && client.readyState === WebSocket.OPEN) {
        if (client.wireMode === 'v3' && v3ChannelId !== null) {
          if (!preEncodedV3) {
            preEncodedV3 = encodeFrame(v3ChannelId, 0, data);
          }
          sendFramed(client, v3ChannelId, 0, null, {
            preEncodedFrame: preEncodedV3,
            telemetry: defaultWireTelemetry,
            config: wireCfg,
            backpressureGuard: this.backpressureGuard,
          });
        } else {
          this.safeSend(client, data, isBinary);
        }
      }
    }
  }

  /**
   * Relays a canonical 9-byte multiplexed binary frame across room peers (ARCH-01).
   * Pre-encodes the v3 frame once for O(1) framing overhead across 1-to-N fan-out,
   * enforces Class 3 (> 64KB) backpressure shedding on Awareness, and bridges
   * CRDT/Awareness payloads cleanly to any legacy `/ws/:uuid` peers in the same room.
   *
   * @param {WebSocket|null} senderWs
   * @param {number} channelId
   * @param {number} streamId
   * @param {Buffer|Uint8Array} payload
   * @param {object} [options={}]
   */
  relayWire(senderWs, channelId, streamId, payload, options = {}) {
    const wireCfg = options.config || resolveWireConfig();
    const telemetry = options.telemetry !== undefined ? options.telemetry : defaultWireTelemetry;
    const preEncoded = encodeFrame(channelId, streamId, payload);
    const canBridgeToLegacy =
      channelId === CHANNELS.CRDT_SYNC || channelId === CHANNELS.AWARENESS;

    for (const client of this.clients) {
      if (client === senderWs || client.readyState !== WebSocket.OPEN) continue;
      if (client.wireMode === 'v3') {
        sendFramed(client, channelId, streamId, null, {
          preEncodedFrame: preEncoded,
          telemetry,
          config: wireCfg,
          backpressureGuard: options.backpressureGuard !== undefined ? options.backpressureGuard : this.backpressureGuard,
        });
      } else if (canBridgeToLegacy) {
        this.safeSend(client, payload, true);
      }
    }
  }

  /**
   * Broadcasts a text control message (e.g. JSON) to all connected clients in this room.
   * V3 clients receive the payload framed on Channel 0x09 (CONTROL).
   *
   * @param {string} message - JSON string to broadcast
   */
  broadcastText(message) {
    let preEncodedControl = null;
    const wireCfg = resolveWireConfig();
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        if (client.wireMode === 'v3') {
          if (!preEncodedControl) {
            preEncodedControl = encodeFrame(CHANNELS.CONTROL, 0, message);
          }
          sendFramed(client, CHANNELS.CONTROL, 0, null, {
            preEncodedFrame: preEncodedControl,
            telemetry: defaultWireTelemetry,
            config: wireCfg,
          });
        } else {
          this.safeSend(client, message, false);
        }
      }
    }
  }

  /**
   * Dynamically updates a user's role & capabilities across all active WebSockets in this room (NFR-19, SDR-01.5).
   * Atomically mutates in-memory `client.role`, `client.caps`, and `client.data` BEFORE broadcasting.
   *
   * @param {string} userId - User ID to update
   * @param {string} newRole - New role ('Owner' | 'Room Leader' | 'Editor' | 'Viewer')
   * @param {string[]|null} [explicitCaps=null] - Optional explicit capability override
   */
  updateUserRole(userId, newRole, explicitCaps = null) {
    const targetId = userId.toString();
    const nextCaps = Array.isArray(explicitCaps) ? explicitCaps : deriveCapabilities(newRole);
    const controlEvent = { type: 'role_update', role: newRole, caps: nextCaps };
    let v3Frame = null;
    const wireCfg = resolveWireConfig();

    for (const client of this.clients) {
      if (client.userId === targetId) {
        client.role = newRole;
        client.caps = new Set(nextCaps);
        if (client.data) {
          client.data.role = newRole;
          client.data.caps = [...nextCaps];
        }
        if (client.wireMode === 'v3') {
          if (!v3Frame) v3Frame = encodeControlFrame(controlEvent, 0);
          sendFramed(client, CHANNELS.CONTROL, 0, null, {
            preEncodedFrame: v3Frame,
            telemetry: defaultWireTelemetry,
            config: wireCfg,
          });
        } else {
          this.safeSend(client, JSON.stringify(controlEvent));
        }
        logger.audit('ROLE_UPDATED', { userId: targetId, roomId: this.roomUuid, newRole });
      }
    }
  }

  /**
   * Enforces per-client message rate limiting to prevent resource starvation (NFR-52).
   *
   * @param {WebSocket} ws - Incoming WebSocket client
   * @returns {boolean} True if allowed; false if throttled/dropped
   */
  checkRateLimit(ws) {
    if (ws._rateLimitKilled) {
      return false;
    }

    const now = Date.now();
    let clientRate = this.clientRateMap.get(ws);

    if (!clientRate || now - clientRate.windowStart > 1000) {
      clientRate = { count: 1, windowStart: now };
      this.clientRateMap.set(ws, clientRate);
      return true;
    }

    clientRate.count++;

    // Extreme flooding threshold: terminate offending socket immediately
    if (clientRate.count > FLOOD_THRESHOLD_PER_SEC) {
      ws._rateLimitKilled = true;
      logger.warn('Client terminated due to extreme message flood', {
        roomId: this.roomUuid,
        userId: ws.userId,
        rate: clientRate.count,
      });
      this.clients.delete(ws);
      try {
        ws.close(1008, 'Message rate limit exceeded.');
      } catch (e) {
        // ignore
      }
      try {
        ws.terminate();
      } catch (e) {
        // ignore
      }
      return false;
    }

    // Rate limit drop threshold
    if (clientRate.count > MAX_MSGS_PER_SEC_PER_CLIENT) {
      this.rateLimitDrops++;
      if (clientRate.count === MAX_MSGS_PER_SEC_PER_CLIENT + 1) {
        logger.warn('Client message rate limit exceeded; throttling frames', {
          roomId: this.roomUuid,
          userId: ws.userId,
        });
      }
      return false;
    }

    return true;
  }

  /**
   * Room Message Processing Boundary (NFR-18, NFR-52).
   * Traps all errors and prevents any room crash or resource spike from leaking outward.
   *
   * @param {WebSocket} ws - Source WebSocket
   * @param {Buffer|ArrayBuffer|Buffer[]} rawData - Message data
   * @param {boolean} isBinary - Whether message is binary
   */
  handleMessage(ws, rawData, isBinary) {
    try {
      this.messageCount++;
      const dataLength = rawData ? (rawData.length || rawData.byteLength || 0) : 0;
      this.bytesReceived += dataLength;
      this.touchActivity();

      // Dispatch canonical 9-byte multiplexed binary protocol connections (ARCH-01)
      if (ws.wireMode === 'v3') {
        this.handleV3Message(ws, rawData, isBinary);
        return;
      }

      // Non-binary frames reserved for future text control messages
      if (!isBinary) {
        return;
      }

      // ─── 1. PAYLOAD SIZE SPIKE PROTECTION (NFR-52) ──────────────────────────
      if (dataLength > MAX_WS_FRAME_BYTES) {
        logger.warn('Rejected oversized WebSocket frame', {
          roomId: this.roomUuid,
          userId: ws.userId,
          bytes: dataLength,
          limit: MAX_WS_FRAME_BYTES,
        });
        this.safeSend(
          ws,
          JSON.stringify({
            type: 'error',
            code: 'FRAME_TOO_LARGE',
            message: 'Message payload exceeds maximum allowable size (512KB).',
          })
        );
        return;
      }

      // ─── 2. CPU / MESSAGE RATE SPIKE PROTECTION (NFR-52) ───────────────────
      if (!this.checkRateLimit(ws)) {
        return;
      }

      // Clean memory slice to prevent Node.js Buffer pool alignment corruption
      const cleanData = new Uint8Array(dataLength);
      cleanData.set(rawData);

      // ─── 3. WRITE BARRIER: VIEWER READ-ONLY (NFR-18) + CHAT INTEGRITY (FR-34) ─
      // Every SyncStep2 (1) / Update (2) frame is resolved against the server document so that
      // Viewers can only append chat entries and chat entries are bound to the sender's identity.
      let touchesChat = false;
      const isWrite =
        cleanData.length > 1 && cleanData[0] === 0 && (cleanData[1] === 1 || cleanData[1] === 2);

      if (isWrite) {
        // Malformed frames throw here and are handled by the room error boundary below (NFR-52).
        const decoder = decoding.createDecoder(cleanData);
        decoding.readVarUint(decoder); // skip messageSync (0)
        decoding.readVarUint(decoder); // skip sync message type (1 | 2)
        const extractedUpdate = decoding.readVarUint8Array(decoder);
        // Enforce both role AND live capability set (SDR-01.5): if `crdt:write` was revoked
        // (e.g. room closed or capability stripped), treat socket as read-only Viewer for doc writes.
        const effectiveRole =
          ws.caps instanceof Set && !ws.caps.has('crdt:write') ? 'Viewer' : ws.role;
        const verdict = evaluateUpdate(extractedUpdate, this.ydoc, {
          roomUuid: this.roomUuid,
          role: effectiveRole,
          userId: ws.userId,
          displayName: ws.displayName,
        });

        if (!verdict.allowed) {
          // Dropped without relay or persistence; legitimate clients never produce these frames.
          logger.warn('Rejected collaborative update: ' + verdict.reason, {
            userId: ws.userId,
            roomId: this.roomUuid,
            role: ws.role,
          });
          return;
        }
        touchesChat = verdict.touchesChat;
      }

      // ─── 4. CRDT DOCUMENT UPDATE & RELAY ───────────────────────────────────
      if (cleanData[0] === 0) {
        const decoder = decoding.createDecoder(cleanData);
        decoding.readVarUint(decoder); // skip messageSync (0)

        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, 0);

        // Reads sync message and applies to this room's Y.Doc (triggers debounced save)
        syncProtocol.readSyncMessage(decoder, encoder, this.ydoc, ws);

        // If server produced a reply (e.g. SyncStep2 response), send back to requester
        if (encoding.length(encoder) > 1) {
          this.safeSend(ws, encoding.toUint8Array(encoder), true);
        }
      }

      // Relay frame strictly within this room's client set (NFR-52)
      this.relay(ws, rawData, isBinary);

      // NFR-53: Publish collaborative update to all cluster nodes via Pub/Sub adapter
      if (this.pubsubAdapter && cleanData && cleanData.length > 0) {
        this.pubsubAdapter.publish(this.pubsubChannel, {
          originNodeId: this.nodeId,
          type: 'yjs_update',
          payload: cleanData,
        });
      }

      // FR-34: bound persisted chat history (relayed after the triggering frame to keep ordering)
      if (touchesChat) {
        trimChatHistory(this.ydoc, this.roomUuid);
      }
    } catch (err) {
      this.errorCount++;
      logger.error('Room message processing error (contained): ' + err.message, {
        roomId: this.roomUuid,
        userId: ws?.userId,
        error: err.stack,
      });

      // Transmit error feedback to offending socket without crashing room or server
      const errObj = {
        type: 'error',
        code: 'SYNC_PROCESSING_ERROR',
        message: 'Unable to process collaborative update. Please try again.',
      };
      if (ws && ws.wireMode === 'v3') {
        sendFramed(ws, CHANNELS.CONTROL, 0, null, {
          preEncodedFrame: encodeControlFrame(errObj, 0),
          telemetry: defaultWireTelemetry,
          config: resolveWireConfig(),
        });
      } else {
        this.safeSend(ws, JSON.stringify(errObj));
      }
    }
  }

  /**
   * Canonical 9-Byte Multiplexed Binary Wire Protocol handler (`/ws/v3`, ARCH-01).
   * Enforces tunnel isolation, channel caps, 0x00 heartbeat PING/PONG + RTT telemetry,
   * write-barrier RBAC on 0x01 CRDT Sync, Class 3 (> 64KB) backpressure shedding on 0x02 Awareness,
   * capability-checked 0x03 Chat, and 0x09 Control error reporting.
   *
   * @param {WebSocket} ws
   * @param {Buffer|ArrayBuffer|Buffer[]} rawData
   * @param {boolean} isBinary
   */
  handleV3Message(ws, rawData, isBinary) {
    const wireCfg = resolveWireConfig();

    const sendV3Error = (code, message) => {
      sendFramed(ws, CHANNELS.CONTROL, 0, null, {
        preEncodedFrame: encodeControlFrame({ type: 'error', code, message }, 0),
        telemetry: defaultWireTelemetry,
        config: wireCfg,
      });
    };

    if (!isBinary) {
      defaultWireTelemetry.recordDrop('unknown', 'malformed');
      sendV3Error('FRAME_NON_BINARY', 'Canonical /ws/v3 connections require 9-byte binary frames.');
      return;
    }

    if (!this.checkRateLimit(ws)) {
      defaultWireTelemetry.recordDrop('unknown', 'rate_limit');
      return;
    }

    const tunnel = ws.tunnel || TUNNEL.REALTIME;
    const maxBytes = tunnel === TUNNEL.SANDBOX
      ? wireCfg.maxSandboxPayloadBytes
      : wireCfg.maxRealtimePayloadBytes;

    const decoded = decodeFrame(rawData, { tunnel, maxPayloadBytes: maxBytes });
    if (!decoded.ok) {
      const reason =
        decoded.errorCode === 'FRAME_WRONG_TUNNEL' ? 'wrong_tunnel'
        : decoded.errorCode === 'FRAME_PAYLOAD_TOO_LARGE' ? 'oversized'
        : 'malformed';
      defaultWireTelemetry.recordDrop(decoded.channelName || 'unknown', reason);
      sendV3Error(decoded.errorCode, decoded.error);
      return;
    }

    defaultWireTelemetry.recordFrame('in', decoded.meta.name, decoded.totalBytes, decoded.meta.priority);

    // ── Channel 0x00: Binary Heartbeat PING/PONG & RTT Telemetry ─────────────
    if (decoded.channelId === CHANNELS.HEARTBEAT) {
      const hb = decodeHeartbeatPayload(decoded.payload);
      if (!hb.ok) {
        defaultWireTelemetry.recordDrop('heartbeat', 'malformed');
        sendV3Error(hb.errorCode, hb.error);
        return;
      }
      if (hb.isPing) {
        const pongFrame = encodePongFrame(hb.timestampMs, decoded.streamId);
        sendFramed(ws, CHANNELS.HEARTBEAT, decoded.streamId, null, {
          preEncodedFrame: pongFrame,
          telemetry: defaultWireTelemetry,
          config: wireCfg,
        });
      } else if (hb.isPong) {
        const rttMs = Math.max(0, Date.now() - hb.timestampMs);
        defaultWireTelemetry.recordRttMs(rttMs);
      }
      return;
    }

    // ── Channel 0x01: Guaranteed Raw Yjs CRDT Sync ───────────────────────────
    if (decoded.channelId === CHANNELS.CRDT_SYNC) {
      if (decoded.payloadLen === 0) return;

      // Aligned Uint8Array copy for safe lib0 decoding & Yjs mutation
      const cleanData = new Uint8Array(decoded.payloadLen);
      cleanData.set(decoded.payload);

      let touchesChat = false;
      const isWrite =
        cleanData.length > 1 && cleanData[0] === 0 && (cleanData[1] === 1 || cleanData[1] === 2);

      if (isWrite) {
        const decoder = decoding.createDecoder(cleanData);
        decoding.readVarUint(decoder); // messageSync (0)
        decoding.readVarUint(decoder); // sync type (1 | 2)
        const extractedUpdate = decoding.readVarUint8Array(decoder);
        const effectiveRole =
          ws.caps instanceof Set && !ws.caps.has('crdt:write') ? 'Viewer' : ws.role;
        const verdict = evaluateUpdate(extractedUpdate, this.ydoc, {
          roomUuid: this.roomUuid,
          role: effectiveRole,
          userId: ws.userId,
          displayName: ws.displayName,
        });

        if (!verdict.allowed) {
          defaultWireTelemetry.recordDrop('crdt_sync', 'unauthorized');
          logger.warn('Rejected v3 collaborative update: ' + verdict.reason, {
            userId: ws.userId,
            roomId: this.roomUuid,
            role: ws.role,
          });
          return;
        }
        touchesChat = verdict.touchesChat;
      }

      if (cleanData[0] === 0) {
        const decoder = decoding.createDecoder(cleanData);
        decoding.readVarUint(decoder);

        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, 0);
        syncProtocol.readSyncMessage(decoder, encoder, this.ydoc, ws);

        if (encoding.length(encoder) > 1) {
          sendFramed(ws, CHANNELS.CRDT_SYNC, decoded.streamId, encoding.toUint8Array(encoder), {
            telemetry: defaultWireTelemetry,
            config: wireCfg,
          });
        }
      }

      this.relayWire(ws, CHANNELS.CRDT_SYNC, decoded.streamId, cleanData, { config: wireCfg });

      if (this.pubsubAdapter && cleanData.length > 0) {
        this.pubsubAdapter.publish(this.pubsubChannel, {
          originNodeId: this.nodeId,
          type: 'yjs_update',
          payload: cleanData,
        });
      }

      if (touchesChat) {
        trimChatHistory(this.ydoc, this.roomUuid);
      }
      return;
    }

    // ── Channel 0x02: Droppable (> 64KB) & 10-15 Hz Coalesced Binary Awareness ─
    if (decoded.channelId === CHANNELS.AWARENESS) {
      if (decoded.payloadLen === 0) return;
      const awareCopy = Buffer.from(decoded.payload);
      const targetStreamId = decoded.streamId;
      if (this.awarenessLimiter) {
        this.awarenessLimiter.submit(ws, awareCopy, (latestPayload) => {
          if (!this.isDestroyed) {
            this.relayWire(ws, CHANNELS.AWARENESS, targetStreamId, latestPayload, { config: wireCfg });
          }
        });
      } else {
        this.relayWire(ws, CHANNELS.AWARENESS, targetStreamId, awareCopy, { config: wireCfg });
      }
      return;
    }

    // ── Channel 0x03: Guaranteed Persistent Chat / Comment Envelopes ─────────
    if (decoded.channelId === CHANNELS.CHAT) {
      if (ws.caps instanceof Set && !ws.caps.has('chat:send')) {
        defaultWireTelemetry.recordDrop('chat', 'unauthorized');
        sendV3Error('CHAT_UNAUTHORIZED', 'You do not have permission to send chat messages in this workspace.');
        return;
      }
      const parsed = decodeJsonPayload(decoded.payload, { maxBytes: decoded.meta.defaultMaxPayloadBytes });
      if (!parsed.ok || !parsed.data || typeof parsed.data !== 'object') {
        defaultWireTelemetry.recordDrop('chat', 'malformed');
        sendV3Error(parsed.errorCode || 'CHAT_INVALID_PAYLOAD', parsed.error || 'Malformed chat payload.');
        return;
      }
      // Enforce authoritative server sender identity to prevent client spoofing
      const sanitizedChat = {
        ...parsed.data,
        senderId: ws.userId,
        roomId: this.roomUuid,
        serverTs: Date.now(),
      };
      const outBuf = Buffer.from(JSON.stringify(sanitizedChat), 'utf8');
      this.relayWire(ws, CHANNELS.CHAT, decoded.streamId, outBuf, { config: wireCfg });
      return;
    }

    // ── Channel 0x09: Control Channel (Client ACK / Reject Spoofed Server Ops)
    if (decoded.channelId === CHANNELS.CONTROL) {
      const parsed = decodeJsonPayload(decoded.payload, { maxBytes: decoded.meta.defaultMaxPayloadBytes });
      if (!parsed.ok || !parsed.data || typeof parsed.data !== 'object') {
        defaultWireTelemetry.recordDrop('control', 'malformed');
        sendV3Error(parsed.errorCode || 'CONTROL_INVALID_PAYLOAD', parsed.error || 'Malformed control payload.');
        return;
      }
      const serverOnlyTypes = new Set(['role_update', 'exam_mode', 'pod_draining', 'room_relocate']);
      if (serverOnlyTypes.has(parsed.data.type)) {
        defaultWireTelemetry.recordDrop('control', 'unauthorized');
        sendV3Error('CONTROL_UNAUTHORIZED', `Control event "${parsed.data.type}" may only be issued by the server.`);
        return;
      }
      return;
    }
  }

  /**
   * Schedules a debounced database write for this room document (NFR-26).
   * Incorporates a max-wait throttle to prevent starvation if activity is continuous (NFR-08).
   */
  scheduleSave() {
    if (this.isDestroyed) return;

    const now = Date.now();
    
    // Force a save if 10 seconds have passed since the last save, even if activity never stops
    if (now - this.lastSaveTime > 10000 && !this.isSaving) {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveToDB();
      return;
    }

    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }

    this.saveTimer = setTimeout(() => {
      if (!this.isSaving) this.saveToDB();
    }, 2000);
  }

  /**
   * Persists this room's current state to MongoDB.
   *
   * @async
   * @returns {Promise<void>}
   */
  async saveToDB() {
    if (this.isDestroyed || this.isSaving) return;
    this.isSaving = true;
    try {
      if (this.snapshotFlusher) {
        await this.snapshotFlusher.compactRoomNow(this.roomUuid, this.ydoc);
      } else {
        await saveRoomStateToDB(this.roomUuid, this.ydoc);
      }
      this.lastSaveTime = Date.now();
    } finally {
      this.isSaving = false;
    }
  }

  /**
   * Cleanly destroys this room session, purging clients and reclaiming Yjs CRDT memory.
   *
   * @async
   * @returns {Promise<void>}
   */
  async destroy(skipPersistence = false) {
    this.isDestroyed = true;

    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (this.snapshotTimer) {
      clearInterval(this.snapshotTimer);
      this.snapshotTimer = null;
    }

    // Perform final state persistence unless explicitly skipped (e.g. unit tests)
    if (!skipPersistence && this.ydoc) {
      try {
        if (this.snapshotFlusher) {
          await this.snapshotFlusher.compactRoomNow(this.roomUuid, this.ydoc);
        } else {
          await saveRoomStateToDB(this.roomUuid, this.ydoc);
        }
      } catch (err) {
        logger.error('Final save error on room destroy: ' + err.message, { roomId: this.roomUuid });
      }
    }

    if (this.snapshotFlusher) {
      this.snapshotFlusher.unregisterRoom(this.roomUuid);
    }

    // Close any remaining sockets in this room
    if (this.awarenessLimiter) {
      this.awarenessLimiter.destroy();
    }
    for (const client of this.clients) {
      if (this.backpressureGuard && typeof this.backpressureGuard.untrack === 'function') {
        this.backpressureGuard.untrack(client);
      }
      try {
        client.close(1001, 'Room session ended.');
      } catch (e) {
        // Socket closed
      }
    }
    this.clients.clear();

    // Unsubscribe from Pub/Sub channel (NFR-53)
    if (this.pubsubAdapter && this._pubsubHandler && typeof this.pubsubAdapter.unsubscribe === 'function') {
      try {
        this.pubsubAdapter.unsubscribe(this.pubsubChannel, this._pubsubHandler);
      } catch (_) {}
    }

    // Free Yjs CRDT document structures and awareness handlers
    try {
      if (this.ydoc) {
        this.ydoc.destroy();
        this.ydoc = null;
      }
    } catch (err) {
      logger.error('Error destroying Y.Doc: ' + err.message, { roomId: this.roomUuid });
    }
  }
}

/**
 * RoomManager: Global Singleton managing isolated RoomSession instances.
 */
class RoomManager {
  constructor(options = {}) {
    /**
     * Active room registry mapping roomUuid -> RoomSession.
     * @type {Map<string, RoomSession>}
     */
    this.rooms = new Map();

    // NFR-53: Horizontal Scaling Readiness
    this.nodeId = options.nodeId || process.env.NODE_ID || 'node_' + Math.random().toString(36).substring(2, 9);
    this.pubsubAdapter = options.pubsubAdapter || null;

    // Injectable DB models & readiness hook for isolated testing (NFR-48, NFR-59)
    this.RoomModel = options.Room || Room;
    this.RoomDeltaModel = options.RoomDelta || RoomDelta;
    this.isDbReady = typeof options.isDbReady === 'function'
      ? options.isDbReady
      : () => {
          const mongoose = require('mongoose');
          return Boolean(mongoose.connection && mongoose.connection.readyState === 1);
        };

    // NFR-58.4: Shared per-pod socket backpressure watchdog (64KB Class 3 drop + 2MB/10s 4408 terminator)
    this.backpressureConfig = options.backpressureConfig || resolveBackpressureConfig();
    this.backpressureGuard = options.backpressureGuard || new SocketBackpressureGuard({
      config: this.backpressureConfig,
      telemetry: defaultWireTelemetry,
    });

    // NFR-59.4: Singleflight Request Coalescer eliminating cold-room DB read stampedes
    this.requestCoalescer = options.requestCoalescer || new RequestCoalescer({
      timeoutMs: options.coalescerTimeoutMs || 15000,
      telemetry: defaultWireTelemetry,
    });

    // NFR-59.1–NFR-59.5: Two-Tier Debounced Batch Flusher & Automatic Zstd Snapshot Compactor
    this.flusherConfig = options.flusherConfig || resolveFlusherConfig();
    this.snapshotFlusher = options.snapshotFlusher || new SnapshotFlusher({
      Room: this.RoomModel,
      RoomDelta: this.RoomDeltaModel,
      isDbReady: this.isDbReady,
      config: this.flusherConfig,
      telemetry: defaultWireTelemetry,
      logger,
      autoStart: options.autoStartFlusher !== false,
    });

    // NFR-59.1 & NFR-37: Evict Tier-1 Hot RAM rooms 60s after `conns.size === 0`
    const sweepIntervalMs = Math.min(10000, Math.max(50, Math.floor(this.flusherConfig.idleEvictMs / 2)));
    this.inactiveRoomSweepTimer = setInterval(() => {
      this.sweepIdleRooms(Date.now()).catch((err) => {
        logger.error('Error sweeping idle rooms: ' + err.message);
      });
    }, sweepIntervalMs);
    if (this.inactiveRoomSweepTimer.unref) this.inactiveRoomSweepTimer.unref();
  }

  /**
   * Evicts Tier-1 Hot RAM rooms that have remained empty (`conns.size === 0`) for >= `idleEvictMs` (default 60s, NFR-59.1).
   * Persists/compacts dirty state before freeing `Y.Doc` memory.
   *
   * @async
   * @param {number} [nowMs=Date.now()]
   * @returns {Promise<string[]>} List of evicted room UUIDs
   */
  async sweepIdleRooms(nowMs = Date.now()) {
    const evicted = [];
    for (const [roomUuid, session] of Array.from(this.rooms.entries())) {
      if (
        !session.isDestroyed &&
        session.clients.size === 0 &&
        session.emptySince !== null &&
        nowMs - session.emptySince >= this.flusherConfig.idleEvictMs
      ) {
        await this.unloadRoom(roomUuid);
        evicted.push(roomUuid);
        if (defaultWireTelemetry && typeof defaultWireTelemetry.recordIdleRoomEviction === 'function') {
          defaultWireTelemetry.recordIdleRoomEviction();
        }
      }
    }
    return evicted;
  }

  /**
   * Sets or replaces the Pub/Sub adapter across all active rooms (NFR-53).
   *
   * @param {import('./pubsub').PubSubAdapter|null} adapter
   */
  setPubSubAdapter(adapter) {
    this.pubsubAdapter = adapter || null;
    for (const session of this.rooms.values()) {
      session.setPubSubAdapter(this.pubsubAdapter);
    }
  }

  /**
   * Retrieves an existing RoomSession or loads and hydrates one from MongoDB.
   *
   * @async
   * @param {string} roomUuid - Target room UUID
   * @returns {Promise<RoomSession>}
   */
  async getOrCreateRoom(roomUuid) {
    let session = this.rooms.get(roomUuid);

    // If a session is currently being destroyed (e.g. from a recent disconnect),
    // wait for it to finish and be removed from the map so we don't connect to a dying session.
    if (session && session.isDestroyed) {
      while (this.rooms.has(roomUuid)) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      session = null;
    }

    if (session) {
      return session;
    }

    // NFR-59.4: Singleflight Request Coalescer ensures N simultaneous cold joiners trigger EXACTLY 1 DB load
    return this.requestCoalescer.do(roomUuid, async () => {
      const existing = this.rooms.get(roomUuid);
      if (existing && !existing.isDestroyed) {
        return existing;
      }

      let ydoc = new Y.Doc();
      let room = null;
      let lastSeq = 0;
      let tailDeltaCount = 0;
      let bootstrapUpdate = null;

      if (this.isDbReady()) {
        try {
          const hydrated = await hydrateRoomDocument(roomUuid, {
            Room: this.RoomModel,
            RoomDelta: this.RoomDeltaModel,
            logger,
          });
          ydoc = hydrated.ydoc;
          room = hydrated.room;
          lastSeq = hydrated.lastSeq;
          tailDeltaCount = hydrated.tailDeltaCount;
          bootstrapUpdate = hydrated.bootstrapUpdate || null;
        } catch (err) {
          logger.error('Cold room hydration failed, falling back to empty Y.Doc: ' + err.message, {
            roomId: roomUuid,
          });
        }
      }

      this.snapshotFlusher.registerRoom(roomUuid, ydoc, {
        initialSeq: lastSeq,
        initialTailCount: tailDeltaCount,
        bootstrapUpdate,
        fallbackFiles: room && Array.isArray(room.files) ? room.files : [],
      });

      const created = new RoomSession(roomUuid, ydoc, {
        pubsubAdapter: this.pubsubAdapter,
        nodeId: this.nodeId,
        backpressureGuard: this.backpressureGuard,
        backpressureConfig: this.backpressureConfig,
        snapshotFlusher: this.snapshotFlusher,
      });
      this.rooms.set(roomUuid, created);
      return created;
    });
  }

  /**
   * Gets an active RoomSession by UUID, if currently in memory.
   *
   * @param {string} roomUuid - Target room UUID
   * @returns {RoomSession|null}
   */
  getRoom(roomUuid) {
    return this.rooms.get(roomUuid) || null;
  }

  /**
   * Unloads and destroys an inactive RoomSession from memory.
   *
   * @async
   * @param {string} roomUuid - Target room UUID
   * @returns {Promise<void>}
   */
  async unloadRoom(roomUuid) {
    const session = this.rooms.get(roomUuid);
    if (!session) return;

    logger.info('Room is inactive. Performing final save and unloading...', { roomId: roomUuid });
    await session.destroy();
    this.rooms.delete(roomUuid);
    logger.info('Unloaded room from server memory', { roomId: roomUuid });
  }

  /**
   * Gets connection count for a specific room.
   *
   * @param {string} roomUuid - Target room UUID
   * @param {WebSocket|null} [excludeWs=null] - Sockets to exclude
   * @returns {number}
   */
  getRoomConnectionCount(roomUuid, excludeWs = null) {
    const session = this.rooms.get(roomUuid);
    return session ? session.getConnectionCount(excludeWs) : 0;
  }

  /**
   * Gets live presence map of active users per room (FR-14).
   * Keyed by roomUuid; value is a Set of userIds.
   *
   * @returns {Map<string, Set<string>>}
   */
  getPresenceMap() {
    const presence = new Map();
    for (const [roomUuid, session] of this.rooms.entries()) {
      const userSet = new Set();
      for (const client of session.clients) {
        if (client.readyState === WebSocket.OPEN && client.userId) {
          userSet.add(client.userId);
        }
      }
      if (userSet.size > 0) {
        presence.set(roomUuid, userSet);
      }
    }
    return presence;
  }

  /**
   * Broadcasts a JSON string to all clients in a specific room.
   * Relays locally and publishes to cluster nodes via Pub/Sub adapter (NFR-53).
   *
   * @param {string} roomUuid - Target room UUID
   * @param {string} message - JSON string to broadcast
   */
  broadcastToRoom(roomUuid, message) {
    const session = this.rooms.get(roomUuid);
    if (session) {
      session.broadcastText(message);
    }
    if (this.pubsubAdapter && typeof this.pubsubAdapter.publish === 'function') {
      this.pubsubAdapter.publish(`collab:room:${roomUuid}`, {
        originNodeId: this.nodeId,
        type: 'broadcast_text',
        payload: message,
      });
    }
  }

  /**
   * Updates a user's role and capabilities across their active WebSockets in a room (NFR-19, SDR-01.5).
   * Relays locally and publishes to cluster nodes via Pub/Sub adapter (NFR-53).
   *
   * @param {string} roomUuid - Target room UUID
   * @param {string} userId - User ID
   * @param {string} newRole - New role
   * @param {string[]|null} [explicitCaps=null] - Optional explicit capability override
   */
  updateClientRole(roomUuid, userId, newRole, explicitCaps = null) {
    const nextCaps = Array.isArray(explicitCaps) ? explicitCaps : deriveCapabilities(newRole);
    const session = this.rooms.get(roomUuid);
    if (session) {
      session.updateUserRole(userId, newRole, nextCaps);
    }
    if (this.pubsubAdapter && typeof this.pubsubAdapter.publish === 'function') {
      this.pubsubAdapter.publish(`collab:room:${roomUuid}`, {
        originNodeId: this.nodeId,
        type: 'role_update',
        roomId: roomUuid,
        userId,
        newRole,
        caps: nextCaps,
      });
    }
  }

  /**
   * Broadcasts updated participant list to all clients in a room (FR-44).
   * Relays locally and publishes to cluster nodes via Pub/Sub adapter (NFR-53).
   *
   * @async
   * @param {string} roomUuid - Target room UUID
   * @returns {Promise<void>}
   */
  async broadcastRoomParticipants(roomUuid) {
    const session = this.rooms.get(roomUuid);
    let payload = null;

    try {
      const room = await Room.findOne({ uuid: roomUuid }).populate(
        'participants.user',
        'displayName email avatarColor'
      );
      if (room) {
        payload = JSON.stringify({
          type: 'participants_update',
          participants: room.participants.map((p) => ({
            userId: p.user._id,
            displayName: p.user.displayName,
            avatarColor: p.user.avatarColor,
            role: p.role,
          })),
        });
      }
    } catch (err) {
      logger.error('Error broadcasting participants: ' + err.message, { roomId: roomUuid });
    }

    if (payload) {
      if (session && session.clients.size > 0) {
        session.broadcastText(payload);
      }
      if (this.pubsubAdapter && typeof this.pubsubAdapter.publish === 'function') {
        this.pubsubAdapter.publish(`collab:room:${roomUuid}`, {
          originNodeId: this.nodeId,
          type: 'participants_update',
          payload,
        });
      }
    }
  }

  /**
   * Persists all active rooms synchronously during graceful shutdown (NFR-38, NFR-59.5, AC-59.2).
   * Compacts all Tier-1 hot rooms + Tier-2 pending delta buffers into MongoDB before process exit.
   *
   * @async
   * @returns {Promise<{ roomsCompacted: number, elapsedMs: number }>}
   */
  async persistAllRooms() {
    if (this.inactiveRoomSweepTimer) {
      clearInterval(this.inactiveRoomSweepTimer);
      this.inactiveRoomSweepTimer = null;
    }

    for (const session of this.rooms.values()) {
      if (session.saveTimer) {
        clearTimeout(session.saveTimer);
        session.saveTimer = null;
      }
      if (session.snapshotTimer) {
        clearInterval(session.snapshotTimer);
        session.snapshotTimer = null;
      }
    }

    let result = { roomsCompacted: 0, elapsedMs: 0 };
    if (this.snapshotFlusher) {
      try {
        result = await this.snapshotFlusher.flushAllForShutdown();
      } catch (err) {
        logger.error('Batch shutdown flush failed; falling back to per-room persistence: ' + err.message);
        const fallbacks = [];
        for (const [roomUuid, session] of this.rooms.entries()) {
          if (session.ydoc) {
            fallbacks.push(saveRoomStateToDB(roomUuid, session.ydoc).catch(() => {}));
          }
        }
        await Promise.allSettled(fallbacks);
      }
    } else {
      const promises = [];
      for (const [roomUuid, session] of this.rooms.entries()) {
        promises.push(
          saveRoomStateToDB(roomUuid, session.ydoc).catch((err) => {
            logger.error(`Error persisting room ${roomUuid} during shutdown: ` + err.message, {
              roomId: roomUuid,
            });
          })
        );
      }
      await Promise.allSettled(promises);
    }

    for (const session of this.rooms.values()) {
      await session.destroy(true);
    }
    this.rooms.clear();

    if (this.backpressureGuard && typeof this.backpressureGuard.destroy === 'function') {
      this.backpressureGuard.destroy();
    }
    return result;
  }

  /**
   * Total number of active WebSockets across all rooms.
   *
   * @returns {number}
   */
  getTotalActiveWebSockets() {
    let total = 0;
    for (const session of this.rooms.values()) {
      for (const client of session.clients) {
        if (client.readyState === WebSocket.OPEN) {
          total++;
        }
      }
    }
    return total;
  }

  /**
   * Returns diagnostic stats for all active rooms (NFR-52).
   *
   * @returns {Array<{ roomId: string, clientCount: number, messageCount: number, errorCount: number, rateLimitDrops: number }>}
   */
  getDiagnostics() {
    const stats = [];
    for (const [roomUuid, session] of this.rooms.entries()) {
      stats.push({
        roomId: roomUuid,
        clientCount: session.clients.size,
        messageCount: session.messageCount,
        bytesReceived: session.bytesReceived,
        errorCount: session.errorCount,
        rateLimitDrops: session.rateLimitDrops,
        lastActiveAt: session.lastActiveAt,
      });
    }
    return stats;
  }
}

const roomManager = new RoomManager();

roomManager.roomManager = roomManager;
roomManager.RoomSession = RoomSession;
roomManager.RoomManager = RoomManager;
roomManager.saveRoomStateToDB = saveRoomStateToDB;
roomManager.RequestCoalescer = RequestCoalescer;
roomManager.SnapshotFlusher = SnapshotFlusher;
roomManager.MAX_WS_FRAME_BYTES = MAX_WS_FRAME_BYTES;
roomManager.MAX_MSGS_PER_SEC_PER_CLIENT = MAX_MSGS_PER_SEC_PER_CLIENT;
roomManager.FLOOD_THRESHOLD_PER_SEC = FLOOD_THRESHOLD_PER_SEC;

module.exports = roomManager;
