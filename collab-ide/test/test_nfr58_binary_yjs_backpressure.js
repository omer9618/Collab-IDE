/**
 * @file test/test_nfr58_binary_yjs_backpressure.js
 * @description Automated Verification Suite for NFR-58:
 *   Native Binary Yjs Protocol (NFR-58.1), Zero-Deflate & Zstd Cold Snapshots >64KB (NFR-58.2),
 *   3-Tier Priority Traffic Classification + 10-15 Hz Awareness Cap + Class 2 Credits (NFR-58.3),
 *   Socket Backpressure Guard: >64KB Drop & Sustained 10s >2MB -> 4408 Slow Consumer (NFR-58.4),
 *   plus AC-58.1 & AC-58.2 (64 Kbps throttled client simulation).
 */

const http = require('http');
const WebSocket = require('ws');
const Y = require('yjs');
const syncProtocol = require('y-protocols/sync');
const encoding = require('lib0/encoding');

const { TicketKeyring } = require('../utils/keys');
const { signWsTicket, WS_TICKET_PROTOCOL } = require('../utils/ticketAuth');
const { initWebSocketRelay } = require('../modules/websocket-relay');
const { RoomManager } = require('../services/roomManager');
const {
  CHANNELS,
  PRIORITY,
  encodeFrame,
  decodeFrame,
  decodeJsonPayload,
  sendFramed,
  defaultWireTelemetry,
} = require('../modules/websocket-relay/wireProtocol');
const {
  SLOW_CONSUMER_CLOSE_CODE,
  resolveBackpressureConfig,
  SocketBackpressureGuard,
  AwarenessRateLimiter,
  FlowControlWindow,
} = require('../modules/websocket-relay/backpressureGuard');
const {
  HAS_NATIVE_ZSTD,
  MAGIC_ZSTD_ENVELOPE,
  compressSnapshotIfLarge,
  decompressSnapshot,
  detectSnapshotCompression,
} = require('../services/snapshotCompression');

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

function buildYjsSyncUpdateMessage(updateBytes) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0); // messageSync
  syncProtocol.writeUpdate(encoder, updateBytes);
  return Buffer.from(encoding.toUint8Array(encoder));
}

function connectWs(url, protocols) {
  return new Promise((resolve, reject) => {
    const frames = [];
    let upgradeHeaders = null;
    let closeEvent = null;
    const ws = new WebSocket(url, protocols);

    ws.on('upgrade', (res) => { upgradeHeaders = res.headers; });
    ws.on('message', (data, isBinary) => {
      frames.push({ data: Buffer.isBuffer(data) ? data : Buffer.from(data), isBinary });
    });
    ws.on('close', (code, reason) => {
      closeEvent = { code, reason: reason ? reason.toString() : '' };
    });
    ws.on('open', () => {
      setTimeout(() => resolve({ ws, frames, upgradeHeaders, getClose: () => closeEvent }), 60);
    });
    ws.on('error', reject);
  });
}

function closeHttpServer(srv) {
  return new Promise((resolve) => {
    try {
      if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
      srv.close(() => resolve());
    } catch {
      resolve();
    }
  });
}

async function runSuite() {
  console.log('========================================================================');
  console.log('🧪 NFR-58 Verification Suite: Native Binary Yjs, Zstd & 3-Tier Backpressure');
  console.log('========================================================================\n');

  defaultWireTelemetry.reset();

  // ---------------------------------------------------------------------------
  // Suite 1 (NFR-58.1 & AC-58.1): 100% Pure Binary Typing Hot Path, Zero Deflate
  // ---------------------------------------------------------------------------
  console.log('1️⃣  Suite 1 (NFR-58.1, AC-58.1): 100% Binary Keystroke Sync & Zero-Deflate');
  const controlKeyring = new TicketKeyring({ defaultAlg: 'EdDSA' });
  controlKeyring.rotateKey('EdDSA');
  const dpKeyring = new TicketKeyring({ publicOnly: true });
  dpKeyring.reloadFromJwks(controlKeyring.getPublicJwks());

  const manager = new RoomManager({
    nodeId: 'nfr58_node',
    backpressureConfig: {
      ...resolveBackpressureConfig(),
      sustainedKillWindowMs: 200, // Fast deterministic window for live 4408 test below
    },
  });
  const httpServer = http.createServer();
  const relay = initWebSocketRelay({
    server: httpServer,
    roomManager: manager,
    ticketKeyring: dpKeyring,
    skipDbActivityTouch: true,
    allowLegacyAccessToken: false,
    logger: { info() {}, warn() {}, error() {}, audit() {} },
  });

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const port = httpServer.address().port;
  const roomId = 'ws_nfr58_room';

  const t1 = signWsTicket({ userId: 'usr_typist', roomId, role: 'Editor', keyring: controlKeyring }).ticket;
  const t2 = signWsTicket({ userId: 'usr_observer', roomId, role: 'Viewer', keyring: controlKeyring }).ticket;

  const typist = await connectWs(`ws://127.0.0.1:${port}/ws/v3?roomId=${roomId}`, [WS_TICKET_PROTOCOL, `ticket.${t1}`]);
  const observer = await connectWs(`ws://127.0.0.1:${port}/ws/v3?roomId=${roomId}`, [WS_TICKET_PROTOCOL, `ticket.${t2}`]);

  const ext = String(typist.upgradeHeaders['sec-websocket-extensions'] || '');
  assert(relay.perMessageDeflate === false && !ext.includes('permessage-deflate'), 'perMessageDeflate strictly disabled on /ws/v3 (NFR-58.2)');

  // Fire 50 incremental binary Yjs keystrokes (zero JSON on hot path!)
  const typistDoc = new Y.Doc();
  const typistText = typistDoc.getText(`${roomId}:index.ts`);
  const observerFrameStart = observer.frames.length;

  for (let i = 0; i < 50; i++) {
    const svBefore = Y.encodeStateVector(typistDoc);
    typistText.insert(typistText.length, 'x');
    const delta = Y.encodeStateAsUpdate(typistDoc, svBefore);
    typist.ws.send(encodeFrame(CHANNELS.CRDT_SYNC, 0, buildYjsSyncUpdateMessage(delta)));
  }

  await new Promise((r) => setTimeout(r, 120));

  const receivedSyncFrames = observer.frames.slice(observerFrameStart);
  const allBinary = receivedSyncFrames.length === 50 && receivedSyncFrames.every((f) => f.isBinary === true);
  const allCrdtChannel = receivedSyncFrames.every((f) => {
    const d = decodeFrame(f.data);
    return d.ok && d.channelId === CHANNELS.CRDT_SYNC;
  });
  assert(allBinary, `100% of typing frames are pure binary opcode 0x2 (count=${receivedSyncFrames.length}, textFrames=0)`);
  assert(allCrdtChannel, '100% of typing frames transmitted cleanly over Channel 0x01 CRDT Sync');
  assert(
    manager.getRoom(roomId).ydoc.getText(`${roomId}:index.ts`).toString().length === 50,
    'Server Y.Doc converged all 50 binary keystrokes with zero loss'
  );

  // Reject raw JSON text frame on /ws/v3
  const errIdxBefore = typist.frames.length;
  typist.ws.send(JSON.stringify({ type: 'crdt_update', text: 'forbidden-json-hot-path' }));
  await new Promise((r) => setTimeout(r, 40));
  const rejectFrame = typist.frames.slice(errIdxBefore).find((f) => {
    const d = decodeFrame(f.data);
    if (!d.ok || d.channelId !== CHANNELS.CONTROL) return false;
    const j = decodeJsonPayload(d.payload);
    return j.ok && j.data.code === 'FRAME_NON_BINARY';
  });
  assert(Boolean(rejectFrame), 'Raw JSON text frames on /ws/v3 strictly rejected with FRAME_NON_BINARY');

  // ---------------------------------------------------------------------------
  // Suite 2 (NFR-58.2): Native Zstd Cold Snapshot Pre-Compression (> 64KB)
  // ---------------------------------------------------------------------------
  console.log('\n2️⃣  Suite 2 (NFR-58.2): Native Zstd Pre-Compression for Cold Snapshots (> 64KB)');
  assert(HAS_NATIVE_ZSTD === true, `Node.js ${process.version} provides native Zstandard (zlib.zstdCompressSync)`);

  // Small snapshot (<= 64KB) remains uncompressed
  const smallDoc = new Y.Doc();
  smallDoc.getText('small:a.js').insert(0, 'console.log("hello");');
  const smallRaw = Y.encodeStateAsUpdate(smallDoc);
  const smallRes = compressSnapshotIfLarge(smallRaw, { telemetry: defaultWireTelemetry });
  assert(
    smallRes.compressed === false && smallRes.algorithm === 'none' && smallRes.storedBytes === smallRaw.byteLength,
    `Small snapshot (${smallRaw.byteLength} B <= 64KB) stored uncompressed without CPU overhead`
  );

  // Large snapshot (> 64KB) compressed once with native Zstd
  const largeDoc = new Y.Doc();
  const largeCode = 'export function compute(x: number): number { return x * 42 + Math.sin(x); }\n'.repeat(2000);
  largeDoc.getText('large:big.ts').insert(0, largeCode);
  const largeRaw = Y.encodeStateAsUpdate(largeDoc);
  assert(largeRaw.byteLength > 64 * 1024, `Large cold snapshot exceeds 64KB (${largeRaw.byteLength} B)`);

  const largeRes = compressSnapshotIfLarge(largeRaw, { telemetry: defaultWireTelemetry });
  assert(
    largeRes.compressed === true && largeRes.algorithm === 'zstd' && largeRes.buffer.subarray(0, 4).equals(MAGIC_ZSTD_ENVELOPE),
    `Large snapshot compressed with native Zstd (${largeRes.rawBytes} B -> ${largeRes.storedBytes} B, ${largeRes.ratio}x ratio)`
  );
  assert(detectSnapshotCompression(largeRes.buffer) === 'zstd', 'detectSnapshotCompression identifies CSZ1 Zstd blob');

  // Transparent round-trip decompression into fresh Y.Doc
  const restored = decompressSnapshot(largeRes.buffer);
  const hydratedDoc = new Y.Doc();
  Y.applyUpdate(hydratedDoc, restored.buffer);
  assert(
    restored.wasCompressed === true && restored.algorithm === 'zstd' && hydratedDoc.getText('large:big.ts').toString() === largeCode,
    'Zstd cold snapshot decompresses cleanly and restores 100% identical Y.Doc state'
  );

  // Backward compatibility: legacy uncompressed Phase 1 Y.Doc snapshot passes through untouched
  const legacyHydrate = decompressSnapshot(Buffer.from(smallRaw));
  assert(legacyHydrate.wasCompressed === false && legacyHydrate.algorithm === 'none', 'Legacy uncompressed Phase 1 snapshot hydrates cleanly');

  // Decompression bomb protection
  let bombBlocked = false;
  try {
    decompressSnapshot(largeRes.buffer, { maxOutputLength: 1024 });
  } catch {
    bombBlocked = true;
  }
  assert(bombBlocked, 'Decompression bomb guard rejects snapshots exceeding maxOutputLength ceiling');

  // ---------------------------------------------------------------------------
  // Suite 3 (NFR-58.3): 10-15 Hz Class 3 Awareness Coalescing + Class 2 Credits
  // ---------------------------------------------------------------------------
  console.log('\n3️⃣  Suite 3 (NFR-58.3): 10–15 Hz Awareness Coalescing & Class 2 Flow Credits');
  const clampedHigh = new AwarenessRateLimiter({ maxHz: 120, telemetry: defaultWireTelemetry });
  const clampedLow = new AwarenessRateLimiter({ maxHz: 2, telemetry: defaultWireTelemetry });
  assert(clampedHigh.maxHz === 15 && clampedLow.maxHz === 10, 'AwarenessRateLimiter strictly clamps rate within [10, 15] Hz');
  clampedHigh.destroy();
  clampedLow.destroy();

  const limiter = new AwarenessRateLimiter({ maxHz: 15, telemetry: defaultWireTelemetry });
  const fakeSender = { id: 'mouse_flooder' };
  const flushedPayloads = [];

  // Blast 60 awareness frames in a tight synchronous burst (< 5ms)
  for (let i = 1; i <= 60; i++) {
    limiter.submit(fakeSender, Buffer.from([1, i]), (payload) => {
      flushedPayloads.push(payload[1]);
    });
  }
  assert(flushedPayloads.length === 1 && flushedPayloads[0] === 1, 'First awareness frame relayed immediately');
  await new Promise((r) => setTimeout(r, 90));
  assert(
    flushedPayloads.length === 2 && flushedPayloads[1] === 60,
    `58 stale intermediate frames coalesced; ONLY latest frame (#60) flushed after 66ms window (flushed=[${flushedPayloads.join(',')}])`
  );
  limiter.destroy();

  // Class 2 window-credit flow control (PTY/Agent)
  const fc = new FlowControlWindow({ windowBytes: 1024, telemetry: defaultWireTelemetry });
  let resumedStream = null;
  fc.setResumeHandler(CHANNELS.PTY, 1, (info) => { resumedStream = info; });

  const c1 = fc.consume(CHANNELS.PTY, 1, 600);
  const c2 = fc.consume(CHANNELS.PTY, 1, 424);
  const c3 = fc.consume(CHANNELS.PTY, 1, 100);
  assert(c1.allowed && !c1.paused && c1.remainingCredits === 424, 'Class 2 stream consumes credits smoothly under window');
  assert(c2.allowed && c2.paused && c2.remainingCredits === 0, 'Class 2 stream pauses cleanly when window credits reach 0');
  assert(!c3.allowed && c3.paused, 'Class 2 producer blocked while credits remain exhausted');

  const rep = fc.replenish(CHANNELS.PTY, 1, 512);
  assert(rep.resumed && rep.remainingCredits === 512 && resumedStream && resumedStream.streamId === 1, 'Class 2 credit replenishment immediately resumes paused stream producer');

  // ---------------------------------------------------------------------------
  // Suite 4 (NFR-58.4): Socket Backpressure Guard (64KB Drop & 10s >2MB -> 4408)
  // ---------------------------------------------------------------------------
  console.log('\n4️⃣  Suite 4 (NFR-58.4): 64KB Shedding & Sustained 10s >2MB -> 4408 Slow Consumer');
  let terminatedStats = null;
  const bpGuard = new SocketBackpressureGuard({
    config: {
      dropThresholdBytes: 65536,
      pauseThresholdBytes: 262144,
      killThresholdBytes: 2 * 1024 * 1024, // 2,097,152 B
      sustainedKillWindowMs: 10000, // exact 10s spec
    },
    telemetry: defaultWireTelemetry,
    sweepIntervalMs: 0,
    onSlowConsumer: (_ws, stats) => { terminatedStats = stats; },
  });

  const mockZombie = {
    readyState: WebSocket.OPEN,
    bufferedAmount: 0,
    closedCode: null,
    closedReason: '',
    terminated: false,
    sent: [],
    send(d) { this.sent.push(d); },
    close(code, reason) { this.closedCode = code; this.closedReason = reason; this.readyState = WebSocket.CLOSING; },
    terminate() { this.terminated = true; this.readyState = WebSocket.CLOSED; },
  };
  bpGuard.track(mockZombie);

  // Brief >2MB spike for 5 seconds, then recovery -> MUST NOT terminate
  mockZombie.bufferedAmount = 2.5 * 1024 * 1024;
  const tStart = 1_000_000;
  bpGuard.evaluate(mockZombie, PRIORITY.GUARANTEED, tStart);
  const at5s = bpGuard.evaluate(mockZombie, PRIORITY.GUARANTEED, tStart + 5000);
  assert(at5s.action === 'send' && mockZombie.closedCode === null, 'Brief >2MB spike (5s < 10s) does NOT prematurely close socket');

  // Recover below 2MB -> watchdog resets
  mockZombie.bufferedAmount = 32 * 1024;
  bpGuard.evaluate(mockZombie, PRIORITY.GUARANTEED, tStart + 6000);
  assert(bpGuard.getSocketState(mockZombie).highWaterSince === null, 'Buffer recovery <=2MB resets 10s slow-consumer watchdog');

  // Sustained >2MB continuously for >= 10s -> MUST terminate with 4408 Slow Consumer
  mockZombie.bufferedAmount = 2.5 * 1024 * 1024;
  bpGuard.evaluate(mockZombie, PRIORITY.GUARANTEED, tStart + 10000);
  const at9_9s = bpGuard.evaluate(mockZombie, PRIORITY.GUARANTEED, tStart + 19999);
  assert(at9_9s.action === 'send' && mockZombie.closedCode === null, 'At 9.999s continuous >2MB, socket still open');
  const at10s = bpGuard.evaluate(mockZombie, PRIORITY.GUARANTEED, tStart + 20000);
  assert(
    at10s.action === 'terminate' &&
    at10s.code === SLOW_CONSUMER_CLOSE_CODE &&
    mockZombie.closedCode === 4408 &&
    terminatedStats &&
    terminatedStats.durationMs >= 10000,
    'Continuous >2MB for 10.0s cleanly closes socket with RFC 6455 code 4408 Slow Consumer'
  );
  bpGuard.destroy();

  // Live TCP WebSocket 4408 termination test through RoomManager's live backpressureGuard
  const tZombie = signWsTicket({ userId: 'usr_zombie', roomId, role: 'Viewer', keyring: controlKeyring }).ticket;
  const zombieConn = await connectWs(`ws://127.0.0.1:${port}/ws/v3?roomId=${roomId}`, [WS_TICKET_PROTOCOL, `ticket.${tZombie}`]);
  const serverRoom = manager.getRoom(roomId);
  let serverZombieWs = null;
  for (const c of serverRoom.clients) {
    if (c.userId === 'usr_zombie') serverZombieWs = c;
  }
  // Simulate stalled TCP send queue > 2MB on the server-side socket object
  Object.defineProperty(serverZombieWs, 'bufferedAmount', { get: () => 3 * 1024 * 1024, configurable: true });
  manager.backpressureGuard.sweep(Date.now());
  await new Promise((r) => setTimeout(r, 260));
  manager.backpressureGuard.sweep(Date.now());
  await new Promise((r) => setTimeout(r, 100));
  const liveClose = zombieConn.getClose();
  assert(liveClose && liveClose.code === 4408, `Live slow-consumer WebSocket closed over TCP with code 4408 (got ${liveClose?.code})`);

  // ---------------------------------------------------------------------------
  // Suite 5 (AC-58.2): 64 Kbps Throttled Client Simulation — 100% Keystrokes, 0 RSS Bloat
  // ---------------------------------------------------------------------------
  console.log('\n5️⃣  Suite 5 (AC-58.2): 64 Kbps Throttled Link — 100% Class 1 Keystrokes, Class 3 Shed');
  const simGuard = new SocketBackpressureGuard({
    config: {
      dropThresholdBytes: 65536, // 64KB
      pauseThresholdBytes: 262144,
      killThresholdBytes: 2 * 1024 * 1024,
      sustainedKillWindowMs: 10000,
    },
    telemetry: defaultWireTelemetry,
    sweepIntervalMs: 0,
  });

  // Simulated 64 Kbps (8,000 bytes/sec) throttled socket:
  // Every send adds to bufferedAmount; link drains 800 B per 100ms tick.
  let simBuffered = 0;
  const deliveredClass1 = [];
  const deliveredClass3 = [];
  let droppedClass3 = 0;

  const throttled64kSocket = {
    readyState: WebSocket.OPEN,
    get bufferedAmount() { return simBuffered; },
    send(frame) {
      simBuffered += frame.byteLength;
      const d = decodeFrame(frame);
      if (d.ok && d.channelId === CHANNELS.CRDT_SYNC) deliveredClass1.push(d);
      if (d.ok && d.channelId === CHANNELS.AWARENESS) deliveredClass3.push(d);
    },
    close() { this.readyState = WebSocket.CLOSED; },
    terminate() { this.readyState = WebSocket.CLOSED; },
  };
  simGuard.track(throttled64kSocket);

  const rssBefore = process.memoryUsage().rss;
  const cursorPayload = Buffer.alloc(1024, 0xaa); // 1KB cursor batch
  const keystrokePayload = Buffer.from([0, 2, 1, 4, 97, 98, 99, 100]); // Class 1 CRDT delta

  // Pump 500 awareness frames + 50 keystrokes across 50 ticks (5 seconds of simulated 64 Kbps traffic)
  let simTime = 5_000_000;
  for (let tick = 0; tick < 50; tick++) {
    // 10 Class 3 awareness updates per tick (10KB/tick >> 800B/tick drain!)
    for (let j = 0; j < 10; j++) {
      const r = sendFramed(throttled64kSocket, CHANNELS.AWARENESS, 0, cursorPayload, {
        backpressureGuard: simGuard,
        telemetry: defaultWireTelemetry,
        nowMs: simTime,
      });
      if (r.dropped) droppedClass3++;
    }
    // 1 Class 1 CRDT keystroke delta per tick
    sendFramed(throttled64kSocket, CHANNELS.CRDT_SYNC, tick, keystrokePayload, {
      backpressureGuard: simGuard,
      telemetry: defaultWireTelemetry,
      nowMs: simTime,
    });
    // Simulate 100ms of 64 Kbps TCP drain (800 bytes)
    simBuffered = Math.max(0, simBuffered - 800);
    simTime += 100;
  }

  const rssDeltaMB = (process.memoryUsage().rss - rssBefore) / (1024 * 1024);
  assert(deliveredClass1.length === 50, `100% of Class 1 keystrokes delivered under 64 Kbps throttle (${deliveredClass1.length}/50)`);
  assert(droppedClass3 >= 390, `Excess Class 3 cursor frames cleanly shed above 64KB (${droppedClass3}/500 dropped, keeping buffer capped at ${Math.round(simBuffered / 1024)} KB)`);
  assert(simBuffered < 128 * 1024, `Socket send buffer bounded well below OOM (${Math.round(simBuffered / 1024)} KB)`);
  assert(rssDeltaMB < 20, `Server RSS remained stable during throttled storm (delta=${rssDeltaMB.toFixed(2)} MB)`);
  simGuard.destroy();

  // ---------------------------------------------------------------------------
  // Suite 6: Prometheus & /health Telemetry Verification for NFR-58
  // ---------------------------------------------------------------------------
  console.log('\n6️⃣  Suite 6: Prometheus & Health Telemetry for NFR-58 Metrics');
  const prom = defaultWireTelemetry.toPrometheusText();
  const snap = defaultWireTelemetry.getSnapshot();
  assert(prom.includes('collab_wire_slow_consumer_terminations_total 2'), 'Prometheus exports collab_wire_slow_consumer_terminations_total');
  assert(prom.includes('collab_wire_awareness_coalesced_total'), 'Prometheus exports collab_wire_awareness_coalesced_total');
  assert(prom.includes('collab_wire_flow_control_pauses_total'), 'Prometheus exports collab_wire_flow_control_pauses_total');
  assert(prom.includes('collab_snapshot_compressions_total{algorithm="zstd"} 1'), 'Prometheus exports collab_snapshot_compressions_total{algorithm="zstd"}');
  assert(
    snap.backpressure.slowConsumerTerminations >= 2 &&
    snap.backpressure.awarenessCoalesced >= 50 &&
    snap.snapshots.compressions.zstd === 1,
    'Health wireProtocol snapshot includes backpressure & Zstd snapshot metrics'
  );

  // Clean teardown (natural Node exit -> zero handle leaks)
  typist.ws.close();
  observer.ws.close();
  for (const session of manager.rooms.values()) {
    await session.destroy(true);
  }
  manager.rooms.clear();
  manager.backpressureGuard.destroy();
  clearInterval(manager.inactiveRoomSweepTimer);
  await relay.close();
  await closeHttpServer(httpServer);

  console.log('\n========================================================================');
  console.log(`📊 NFR-58 Backend Verification Results: ${passed} passed, ${failed} failed`);
  console.log('========================================================================');
  process.exitCode = failed > 0 ? 1 : 0;
}

runSuite().catch((err) => {
  console.error('❌ Unhandled NFR-58 error:', err);
  process.exit(1);
});
