/**
 * @file test/test_nfr59_sync_coalescing_flusher.js
 * @description Automated Verification Suite for NFR-59:
 *   - NFR-59.1: Tier 1 Hot Owner RAM + 60s empty-room eviction (`conns.size === 0`)
 *   - NFR-59.2 & AC-59.1: Tier 2 Append-Only Delta Log + 10s batched `BulkWrite` (<= 6 DB writes / 60s)
 *   - NFR-59.3: Automatic Zstd Snapshot Compaction (50 flushed deltas OR 5 min) + delta trimming
 *   - NFR-59.4: Singleflight `RequestCoalescer` cold load (1,000 concurrent joiners = 1 DB read)
 *   - NFR-59.5 & AC-59.2: Zero-Loss Graceful Shutdown (`SIGTERM` flush -> 0 lost keystrokes on failover)
 */

const Y = require('yjs');
const WebSocket = require('ws');
const { RoomManager } = require('../services/roomManager');
const { RequestCoalescer } = require('../services/requestCoalescer');
const { SnapshotFlusher, HYDRATE_ORIGIN } = require('../services/snapshotFlusher');
const { detectSnapshotCompression, decompressSnapshot } = require('../services/snapshotCompression');
const { defaultWireTelemetry } = require('../modules/websocket-relay/wireTelemetry');

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✔ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ✘ FAIL: ${label}`);
    failed++;
  }
}

/**
 * In-memory instrumented MongoDB Room & RoomDelta double with exact query/write counters.
 */
function createMockDbStore({ latencyMs = 0 } = {}) {
  const rooms = new Map(); // uuid -> { uuid, files, ydocState, snapshotSeq, lastActiveAt }
  const deltas = []; // { roomUuid, seq, update, bytes, createdAt }
  const counters = {
    roomFindOne: 0,
    roomUpdateOne: 0,
    roomBulkWrite: 0,
    deltaFind: 0,
    deltaBulkWrite: 0,
    deltaDeleteMany: 0,
  };
  let failNextDeltaBulkWrite = false;

  const wait = () => (latencyMs > 0 ? new Promise((r) => setTimeout(r, latencyMs)) : Promise.resolve());

  const RoomModel = {
    async findOne({ uuid }) {
      counters.roomFindOne += 1;
      await wait();
      const doc = rooms.get(uuid);
      return doc ? { ...doc } : null;
    },
    async updateOne({ uuid }, { $set }) {
      counters.roomUpdateOne += 1;
      await wait();
      const existing = rooms.get(uuid) || { uuid, files: [], ydocState: null, snapshotSeq: 0 };
      rooms.set(uuid, { ...existing, ...$set });
      return { modifiedCount: 1 };
    },
    async bulkWrite(ops) {
      counters.roomBulkWrite += 1;
      await wait();
      for (const op of ops) {
        if (op.updateOne) {
          const uuid = op.updateOne.filter.uuid;
          const existing = rooms.get(uuid) || { uuid, files: [], ydocState: null, snapshotSeq: 0 };
          rooms.set(uuid, { ...existing, ...op.updateOne.update.$set });
        }
      }
      return { modifiedCount: ops.length };
    },
  };

  const RoomDeltaModel = {
    find(filter) {
      const exec = async () => {
        counters.deltaFind += 1;
        await wait();
        const gtSeq = filter.seq && typeof filter.seq.$gt === 'number' ? filter.seq.$gt : -1;
        return deltas
          .filter((d) => d.roomUuid === filter.roomUuid && d.seq > gtSeq)
          .sort((a, b) => a.seq - b.seq);
      };
      return {
        sort() {
          return {
            lean: exec,
            then: (res, rej) => exec().then(res, rej),
          };
        },
        then: (res, rej) => exec().then(res, rej),
      };
    },
    async bulkWrite(ops) {
      counters.deltaBulkWrite += 1;
      await wait();
      if (failNextDeltaBulkWrite) {
        failNextDeltaBulkWrite = false;
        throw new Error('SIMULATED_TRANSIENT_MONGO_ERROR');
      }
      for (const op of ops) {
        if (op.insertOne) {
          deltas.push({ ...op.insertOne.document });
        }
      }
      return { insertedCount: ops.length };
    },
    async deleteMany(filter) {
      counters.deltaDeleteMany += 1;
      const lteSeq = filter.seq && typeof filter.seq.$lte === 'number' ? filter.seq.$lte : Infinity;
      let removed = 0;
      for (let i = deltas.length - 1; i >= 0; i--) {
        if (deltas[i].roomUuid === filter.roomUuid && deltas[i].seq <= lteSeq) {
          deltas.splice(i, 1);
          removed += 1;
        }
      }
      return { deletedCount: removed };
    },
  };

  return {
    rooms,
    deltas,
    counters,
    RoomModel,
    RoomDeltaModel,
    setFailNextDeltaBulkWrite: (v) => { failNextDeltaBulkWrite = v; },
  };
}

async function runSuite() {
  console.log('========================================================================');
  console.log('🧪 NFR-59 Verification Suite: Two-Tier Sync, Singleflight & Batch Flusher');
  console.log('========================================================================\n');

  defaultWireTelemetry.reset();

  // ---------------------------------------------------------------------------
  // Suite 1 (NFR-59.4): Singleflight RequestCoalescer — 1,000 Concurrent Joiners = 1 DB Read
  // ---------------------------------------------------------------------------
  console.log('1️⃣  Suite 1 (NFR-59.4): Singleflight Cold Room Stampede Protection (1,000 Joiners)');
  const stampedeDb = createMockDbStore({ latencyMs: 25 });
  const seedRoomId = 'ws_cold_stampede';

  // Seed a base snapshot + 2 tail deltas in DB to prove full Tier-2 hydration
  const seedDoc = new Y.Doc();
  seedDoc.getArray(`${seedRoomId}:files`).push(['app.js']);
  seedDoc.getText(`${seedRoomId}:app.js`).insert(0, 'base();');
  const baseState = Buffer.from(Y.encodeStateAsUpdate(seedDoc));
  const sv0 = Y.encodeStateVector(seedDoc);
  seedDoc.getText(`${seedRoomId}:app.js`).insert(7, ' delta1();');
  const d1 = Buffer.from(Y.encodeStateAsUpdate(seedDoc, sv0));
  const sv1 = Y.encodeStateVector(seedDoc);
  seedDoc.getText(`${seedRoomId}:app.js`).insert(17, ' delta2();');
  const d2 = Buffer.from(Y.encodeStateAsUpdate(seedDoc, sv1));

  stampedeDb.rooms.set(seedRoomId, {
    uuid: seedRoomId,
    files: [{ name: 'app.js', content: 'base();' }],
    ydocState: baseState,
    snapshotSeq: 0,
  });
  stampedeDb.deltas.push(
    { roomUuid: seedRoomId, seq: 1, update: d1, bytes: d1.byteLength },
    { roomUuid: seedRoomId, seq: 2, update: d2, bytes: d2.byteLength }
  );

  const stampedeManager = new RoomManager({
    nodeId: 'pod_stampede',
    Room: stampedeDb.RoomModel,
    RoomDelta: stampedeDb.RoomDeltaModel,
    isDbReady: () => true,
    autoStartFlusher: false,
  });

  // Fire 1,000 simultaneous cold joins at the exact same tick
  const joinPromises = Array.from({ length: 1000 }, () => stampedeManager.getOrCreateRoom(seedRoomId));
  const joinedSessions = await Promise.all(joinPromises);
  const firstSession = joinedSessions[0];
  const allSameInstance = joinedSessions.every((s) => s === firstSession);

  assert(allSameInstance, 'All 1,000 simultaneous joiners received the exact same RoomSession instance');
  assert(
    stampedeDb.counters.roomFindOne === 1 && stampedeDb.counters.deltaFind === 1,
    `1,000 concurrent cold joiners executed EXACTLY 1 DB load (roomFindOne=${stampedeDb.counters.roomFindOne}, deltaFind=${stampedeDb.counters.deltaFind})`
  );
  assert(
    stampedeManager.requestCoalescer.getStats().coalescedHits === 999,
    `Singleflight coalesced 999/1000 redundant reads (coalescedHits=${stampedeManager.requestCoalescer.getStats().coalescedHits})`
  );
  assert(
    firstSession.ydoc.getText(`${seedRoomId}:app.js`).toString() === 'base(); delta1(); delta2();',
    'Cold hydration cleanly applied base snapshot + ordered tail deltas (seq 1, 2)'
  );

  // RequestCoalescer error-recovery & timeout guards
  const errCoalescer = new RequestCoalescer({ timeoutMs: 40 });
  let attempts = 0;
  let failedOnce = false;
  try {
    await errCoalescer.do('flaky', async () => {
      attempts++;
      throw new Error('DB_TEMP_DOWN');
    });
  } catch {
    failedOnce = true;
  }
  const retryResult = await errCoalescer.do('flaky', async () => {
    attempts++;
    return 'recovered';
  });
  assert(failedOnce && attempts === 2 && retryResult === 'recovered', 'RequestCoalescer clears failed flight cleanly so subsequent retries succeed');

  let timedOut = false;
  try {
    await errCoalescer.do('hung_query', () => new Promise(() => {}));
  } catch (err) {
    timedOut = err.message.includes('SINGLEFLIGHT_TIMEOUT');
  }
  assert(timedOut && errCoalescer.inFlight.size === 0, 'RequestCoalescer timeout guard aborts hung loads and cleans up inFlight map');

  await stampedeManager.persistAllRooms();

  // ---------------------------------------------------------------------------
  // Suite 2 (NFR-59.2 & AC-59.1): 60s Continuous Typing by 10 Users -> <= 6 Batched DB Writes
  // ---------------------------------------------------------------------------
  console.log('\n2️⃣  Suite 2 (NFR-59.2, AC-59.1): 60s Typing by 10 Users -> <= 6 Batched DB Writes');
  const typingDb = createMockDbStore();
  const typingRoomId = 'ws_ac59_1_typing';
  typingDb.rooms.set(typingRoomId, { uuid: typingRoomId, files: [{ name: 'main.js', content: '' }], ydocState: null, snapshotSeq: 0 });

  const typingManager = new RoomManager({
    nodeId: 'pod_typing',
    Room: typingDb.RoomModel,
    RoomDelta: typingDb.RoomDeltaModel,
    isDbReady: () => true,
    autoStartFlusher: false,
    flusherConfig: {
      flushIntervalMs: 10000,
      compactDeltaThreshold: 50,
      compactIntervalMs: 300000,
      idleEvictMs: 60000,
      maxPendingBytes: 2 * 1024 * 1024,
    },
  });

  const typingSession = await typingManager.getOrCreateRoom(typingRoomId);
  typingSession.ydoc.getArray(`${typingRoomId}:files`).push(['main.js']);
  const ytext = typingSession.ydoc.getText(`${typingRoomId}:main.js`);

  // Simulate 60 seconds of continuous typing by 10 users (100 edits per 10s tick = 600 edits across 6 ticks)
  const baseNow = 2_000_000;
  for (let tick = 1; tick <= 6; tick++) {
    for (let u = 0; u < 10; u++) {
      for (let k = 0; k < 10; k++) {
        ytext.insert(ytext.length, `${u}`);
      }
    }
    // Zero DB writes before the 10s batch tick fires!
    assert(
      typingDb.counters.deltaBulkWrite === tick - 1,
      `Tick ${tick}: 100 live keystrokes buffered in RAM with 0 hot-path DB writes`
    );
    await typingManager.snapshotFlusher.flushDirtyRooms({ nowMs: baseNow + tick * 10000 });
  }

  const totalDbWrites = typingDb.counters.deltaBulkWrite + typingDb.counters.roomBulkWrite + typingDb.counters.roomUpdateOne;
  assert(
    totalDbWrites <= 6,
    `AC-59.1 SATISFIED: 60s continuous typing by 10 users (600 keystrokes) produced ${totalDbWrites} batched DB writes (<= 6)`
  );
  assert(typingDb.deltas.length === 6, `600 keystrokes merged into 6 ordered append-only RoomDeltas (got ${typingDb.deltas.length})`);

  // Verify transient DB write error rollback preserves 100% of deltas for next retry
  ytext.insert(ytext.length, '_SURVIVED_RETRY');
  typingDb.setFailNextDeltaBulkWrite(true);
  let threwOnTransient = false;
  try {
    await typingManager.snapshotFlusher.flushDirtyRooms({ nowMs: baseNow + 70000 });
  } catch {
    threwOnTransient = true;
  }
  assert(threwOnTransient, 'Transient RoomDelta.bulkWrite failure surfaces loudly');
  await typingManager.snapshotFlusher.flushDirtyRooms({ nowMs: baseNow + 80000 });
  assert(typingDb.deltas.length === 7, 'Rolled-back delta cleanly persisted on retry with zero data loss');

  // Rehydrate from DB deltas alone into fresh Y.Doc to verify 100% convergence
  const verifyDoc = new Y.Doc();
  for (const d of typingDb.deltas) Y.applyUpdate(verifyDoc, d.update);
  assert(
    verifyDoc.getText(`${typingRoomId}:main.js`).toString() === ytext.toString(),
    `Replaying all 7 merged Tier-2 deltas converges exact 615-char document`
  );

  await typingManager.persistAllRooms();

  // ---------------------------------------------------------------------------
  // Suite 3 (NFR-59.3): Automatic Zstd Snapshot Compaction (50 Deltas & 5 Minutes)
  // ---------------------------------------------------------------------------
  console.log('\n3️⃣  Suite 3 (NFR-59.3): Automatic Snapshot Compaction (50 Deltas / 5 Min + Zstd + Trim)');
  const compDb = createMockDbStore();
  const compRoomId = 'ws_compaction';
  compDb.rooms.set(compRoomId, { uuid: compRoomId, files: [{ name: 'big.ts', content: '' }], ydocState: null, snapshotSeq: 0 });

  const compFlusher = new SnapshotFlusher({
    Room: compDb.RoomModel,
    RoomDelta: compDb.RoomDeltaModel,
    isDbReady: () => true,
    autoStart: false,
    telemetry: defaultWireTelemetry,
    config: {
      flushIntervalMs: 10000,
      compactDeltaThreshold: 50,
      compactIntervalMs: 5 * 60 * 1000,
      idleEvictMs: 60000,
      maxPendingBytes: 10 * 1024 * 1024,
    },
  });

  const compDoc = new Y.Doc();
  compFlusher.registerRoom(compRoomId, compDoc, { fallbackFiles: [{ name: 'big.ts' }] });
  compDoc.on('update', (u, o) => compFlusher.recordDelta(compRoomId, u, o));
  compDoc.getArray(`${compRoomId}:files`).push(['big.ts']);
  const bigText = compDoc.getText(`${compRoomId}:big.ts`);

  // Insert >64KB of code across 50 separate flushed deltas so compaction exercises native Zstd too!
  const chunk = 'const line_data = "repeated_compressible_typescript_code_block_1234567890";\n'.repeat(25);
  const tComp0 = 3_000_000;
  for (let i = 1; i <= 49; i++) {
    bigText.insert(bigText.length, chunk);
    await compFlusher.flushDirtyRooms({ nowMs: tComp0 + i * 1000 });
  }
  assert(compFlusher.compactionsExecuted === 0 && compDb.deltas.length === 49, 'At 49 flushed deltas: compaction has not triggered yet');

  // 50th delta triggers automatic compaction + Zstd compression + delta trim!
  bigText.insert(bigText.length, chunk);
  const res50 = await compFlusher.flushDirtyRooms({ nowMs: tComp0 + 50000 });
  const storedRoom50 = compDb.rooms.get(compRoomId);
  assert(
    res50.roomsCompacted === 1 && compFlusher.compactionsExecuted === 1,
    '50th flushed delta triggered automatic snapshot compaction'
  );
  assert(
    storedRoom50.snapshotSeq === 50 && detectSnapshotCompression(storedRoom50.ydocState) === 'zstd',
    `Compacted snapshot stored at snapshotSeq=50 using native Zstd (${storedRoom50.ydocState.byteLength} B)`
  );
  assert(compDb.deltas.length === 0, 'All 50 superseded deltas trimmed from RoomDelta collection post-compaction');

  // Verify 5-minute time-based compaction trigger (even with just 1 new delta)
  bigText.insert(bigText.length, '// edited at +5m\n');
  await compFlusher.flushDirtyRooms({ nowMs: tComp0 + 50000 + 5 * 60 * 1000 + 1000 });
  assert(
    compFlusher.compactionsExecuted === 2 && compDb.deltas.length === 0 && compDb.rooms.get(compRoomId).snapshotSeq === 51,
    '5-minute activity threshold triggered automatic snapshot compaction and trimmed delta #51'
  );

  // Verify decompressed snapshot matches exact in-memory document
  const checkDoc = new Y.Doc();
  Y.applyUpdate(checkDoc, decompressSnapshot(compDb.rooms.get(compRoomId).ydocState).buffer);
  assert(checkDoc.getText(`${compRoomId}:big.ts`).toString() === bigText.toString(), 'Compacted Zstd snapshot round-trips 100% identically');

  // ---------------------------------------------------------------------------
  // Suite 4 (NFR-59.1): Tier 1 Hot RAM 60-Second Empty-Room Eviction
  // ---------------------------------------------------------------------------
  console.log('\n4️⃣  Suite 4 (NFR-59.1): Tier 1 Hot RAM 60s Eviction After conns.size === 0');
  const evictDb = createMockDbStore();
  const evictRoomId = 'ws_idle_evict';
  evictDb.rooms.set(evictRoomId, { uuid: evictRoomId, files: [{ name: 'note.txt', content: '' }], ydocState: null, snapshotSeq: 0 });

  const evictManager = new RoomManager({
    nodeId: 'pod_evict',
    Room: evictDb.RoomModel,
    RoomDelta: evictDb.RoomDeltaModel,
    isDbReady: () => true,
    autoStartFlusher: false,
    flusherConfig: {
      flushIntervalMs: 10000,
      compactDeltaThreshold: 50,
      compactIntervalMs: 300000,
      idleEvictMs: 60000, // exact 60s spec
      maxPendingBytes: 2 * 1024 * 1024,
    },
  });

  const evictSession = await evictManager.getOrCreateRoom(evictRoomId);
  const mockWs = { readyState: WebSocket.OPEN, close() {} };
  evictSession.addClient(mockWs, { _id: 'usr_1' }, 'Editor');
  evictSession.ydoc.getArray(`${evictRoomId}:files`).push(['note.txt']);
  evictSession.ydoc.getText(`${evictRoomId}:note.txt`).insert(0, 'saved_before_evict');

  assert(evictSession.emptySince === null, 'Active room with 1 client has emptySince === null');
  evictSession.removeClient(mockWs);
  assert(typeof evictSession.emptySince === 'number', 'Disconnecting last client stamps emptySince timestamp');

  const tDisconnect = evictSession.emptySince;
  const at30s = await evictManager.sweepIdleRooms(tDisconnect + 30000);
  assert(at30s.length === 0 && evictManager.rooms.has(evictRoomId), 'At 30s empty (< 60s), room stays hot in Tier-1 RAM');

  const at60s = await evictManager.sweepIdleRooms(tDisconnect + 60001);
  assert(at60s.includes(evictRoomId) && !evictManager.rooms.has(evictRoomId), 'At 60s empty, room is evicted from Tier-1 RAM');
  const persistedOnEvict = evictDb.rooms.get(evictRoomId);
  assert(
    persistedOnEvict.files.some((f) => f.name === 'note.txt' && f.content === 'saved_before_evict'),
    'Room state compacted cleanly to DB before Tier-1 RAM eviction (0 data loss)'
  );
  await evictManager.persistAllRooms();

  // ---------------------------------------------------------------------------
  // Suite 5 (NFR-59.5 & AC-59.2): Zero-Loss Graceful Shutdown (SIGTERM) -> Failover Pod
  // ---------------------------------------------------------------------------
  console.log('\n5️⃣  Suite 5 (NFR-59.5, AC-59.2): Zero-Loss SIGTERM Flush & Client Failover to Pod 2');
  const failoverDb = createMockDbStore();
  const roomAlpha = 'ws_failover_alpha';
  const roomBeta = 'ws_failover_beta';
  failoverDb.rooms.set(roomAlpha, { uuid: roomAlpha, files: [{ name: 'a.js', content: '' }], ydocState: null, snapshotSeq: 0 });
  failoverDb.rooms.set(roomBeta, { uuid: roomBeta, files: [{ name: 'b.js', content: '' }], ydocState: null, snapshotSeq: 0 });

  // Pod 1 receives live edits that have NEVER been flushed by the 10s timer yet
  const pod1 = new RoomManager({
    nodeId: 'pod_1_dying',
    Room: failoverDb.RoomModel,
    RoomDelta: failoverDb.RoomDeltaModel,
    isDbReady: () => true,
    autoStartFlusher: false,
  });

  const sAlpha = await pod1.getOrCreateRoom(roomAlpha);
  const sBeta = await pod1.getOrCreateRoom(roomBeta);
  sAlpha.ydoc.getArray(`${roomAlpha}:files`).push(['a.js']);
  sAlpha.ydoc.getText(`${roomAlpha}:a.js`).insert(0, 'const committed_keystrokes_alpha = 99999;');
  sBeta.ydoc.getArray(`${roomBeta}:files`).push(['b.js']);
  sBeta.ydoc.getText(`${roomBeta}:b.js`).insert(0, 'const committed_keystrokes_beta = "zero_loss";');

  // Confirm nothing has touched DB yet (still purely in Tier-1/Tier-2 RAM)
  assert(failoverDb.counters.roomBulkWrite === 0 && failoverDb.counters.deltaBulkWrite === 0, 'Pre-SIGTERM edits live solely in Pod 1 RAM');

  // Execute exact SIGTERM graceful shutdown flush
  const shutRes = await pod1.persistAllRooms();
  assert(shutRes.roomsCompacted === 2 && pod1.rooms.size === 0, 'SIGTERM persistAllRooms synchronously flushed & cleared both dirty rooms');

  // Failover: Clients reconnect to brand-new Pod 2 -> cold load from DB must recover 100% of keystrokes!
  const pod2 = new RoomManager({
    nodeId: 'pod_2_failover',
    Room: failoverDb.RoomModel,
    RoomDelta: failoverDb.RoomDeltaModel,
    isDbReady: () => true,
    autoStartFlusher: false,
  });

  const recoveredAlpha = await pod2.getOrCreateRoom(roomAlpha);
  const recoveredBeta = await pod2.getOrCreateRoom(roomBeta);
  assert(
    recoveredAlpha.ydoc.getText(`${roomAlpha}:a.js`).toString() === 'const committed_keystrokes_alpha = 99999;' &&
    recoveredBeta.ydoc.getText(`${roomBeta}:b.js`).toString() === 'const committed_keystrokes_beta = "zero_loss";',
    'AC-59.2 SATISFIED: 0 committed keystrokes lost upon SIGTERM failover to Pod 2'
  );
  await pod2.persistAllRooms();

  // ---------------------------------------------------------------------------
  // Suite 6: Prometheus & /health Telemetry Verification for NFR-59
  // ---------------------------------------------------------------------------
  console.log('\n6️⃣  Suite 6: Prometheus /metrics & /health Telemetry for NFR-59');
  const prom = defaultWireTelemetry.toPrometheusText();
  const snap = defaultWireTelemetry.getSnapshot();
  assert(prom.includes('collab_sync_coalesced_reads_total 999'), 'Prometheus exports collab_sync_coalesced_reads_total');
  assert(prom.includes('collab_sync_upstream_loads_total'), 'Prometheus exports collab_sync_upstream_loads_total');
  assert(prom.includes('collab_sync_delta_batch_flushes_total'), 'Prometheus exports collab_sync_delta_batch_flushes_total');
  assert(prom.includes('collab_sync_snapshot_compactions_total'), 'Prometheus exports collab_sync_snapshot_compactions_total');
  assert(prom.includes('collab_sync_idle_room_evictions_total 1'), 'Prometheus exports collab_sync_idle_room_evictions_total');
  assert(
    snap.syncPersistence.coalescedReads === 999 &&
    snap.syncPersistence.deltaBatchFlushes >= 50 &&
    snap.syncPersistence.snapshotCompactions >= 2 &&
    snap.syncPersistence.idleRoomEvictions === 1,
    'Health wireProtocol snapshot includes full syncPersistence metrics'
  );

  console.log('\n========================================================================');
  console.log(`📊 NFR-59 Verification Results: ${passed} passed, ${failed} failed`);
  console.log('========================================================================');
  process.exitCode = failed > 0 ? 1 : 0;
}

runSuite().catch((err) => {
  console.error('❌ Unhandled NFR-59 test error:', err);
  process.exit(1);
});
