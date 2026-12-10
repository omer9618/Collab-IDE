/**
 * @file test/test_arch01_binary_wire_protocol.js
 * @description Automated Verification Suite for ARCH-01:
 *   Canonical 9-Byte Multiplexed Binary Wire Protocol (Channels 0x00–0x0A),
 *   Frame Codec, Tunnel Isolation, 3-Tier Backpressure, Zero-Deflate `/ws/v3`,
 *   and Prometheus/Health Telemetry (`ARCH-01-V1`, `ARCH-01-V2`, `ARCH-01-V3`).
 */

const http = require('http');
const express = require('express');
const WebSocket = require('ws');
const Y = require('yjs');
const syncProtocol = require('y-protocols/sync');
const encoding = require('lib0/encoding');

const { TicketKeyring } = require('../utils/keys');
const { signWsTicket, WS_TICKET_PROTOCOL } = require('../utils/ticketAuth');
const { initWebSocketRelay } = require('../modules/websocket-relay');
const { RoomManager } = require('../services/roomManager');
const { createHealthRouter } = require('../routes/health');
const {
  WIRE_HEADER_SIZE,
  CHANNELS,
  PRIORITY,
  TUNNEL,
  HEARTBEAT_KIND,
  CHANNEL_META_LIST,
  resolveWireConfig,
  getChannelMeta,
  isChannelAllowedOnTunnel,
  encodeFrame,
  decodeFrame,
  encodeFrameBatch,
  decodeFrameBatch,
  encodePingFrame,
  encodePongFrame,
  decodeHeartbeatPayload,
  encodeJsonFrame,
  decodeJsonPayload,
  encodeControlFrame,
  sendFramed,
  FrameMultiplexer,
  defaultWireTelemetry,
} = require('../modules/websocket-relay/wireProtocol');
const { WireTelemetry } = require('../modules/websocket-relay/wireTelemetry');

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

function buildYjsSyncUpdateMessage(ydocUpdate) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0); // messageSync
  syncProtocol.writeUpdate(encoder, ydocUpdate);
  return Buffer.from(encoding.toUint8Array(encoder));
}

function connectWsAndCollect(url, protocols, { waitFirstMs = 150 } = {}) {
  return new Promise((resolve, reject) => {
    const frames = [];
    let upgradeHeaders = null;
    const ws = new WebSocket(url, protocols);

    ws.on('upgrade', (res) => {
      upgradeHeaders = res.headers;
    });

    ws.on('message', (data, isBinary) => {
      frames.push({ data: Buffer.isBuffer(data) ? data : Buffer.from(data), isBinary });
    });

    ws.on('open', () => {
      setTimeout(() => resolve({ ws, frames, upgradeHeaders }), waitFirstMs);
    });

    ws.on('error', reject);
  });
}

function waitForFrame(frames, predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const poll = () => {
      for (let i = 0; i < frames.length; i++) {
        if (predicate(frames[i])) return resolve(frames[i]);
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error('Timed out waiting for expected frame'));
      }
      setTimeout(poll, 10);
    };
    poll();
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
  console.log('🧪 ARCH-01 Verification Suite: 9-Byte Multiplexed Binary Wire Protocol');
  console.log('========================================================================\n');

  // ---------------------------------------------------------------------------
  // Suite 1: Header & Exact Byte Layout Across All 11 Channels (0x00–0x0A)
  // ---------------------------------------------------------------------------
  console.log('1️⃣  Suite 1: Exact 9-Byte Big-Endian Framing Across Channels 0x00–0x0A');
  assert(WIRE_HEADER_SIZE === 9, 'Canonical header size is exactly 9 bytes');
  assert(CHANNEL_META_LIST.length === 11, 'Exactly 11 canonical channels registered (0x00–0x0A)');

  // Exact byte-by-byte header test
  const samplePayload = Buffer.from('hello-utf8-🚀', 'utf8');
  const testStreamId = 0x12345678;
  const encodedSample = encodeFrame(CHANNELS.PTY, testStreamId, samplePayload);
  assert(encodedSample.byteLength === 9 + samplePayload.byteLength, 'Encoded length equals 9 + payloadLen');
  assert(encodedSample[0] === 0x04, 'Byte 0 encodes channelId 0x04 (PTY)');
  assert(
    encodedSample[1] === 0x12 && encodedSample[2] === 0x34 && encodedSample[3] === 0x56 && encodedSample[4] === 0x78,
    'Bytes 1..4 encode streamId in big-endian u32 (0x12345678)'
  );
  assert(
    encodedSample.readUInt32BE(5) === samplePayload.byteLength,
    `Bytes 5..8 encode payloadLen in big-endian u32 (${samplePayload.byteLength})`
  );

  const decodedSample = decodeFrame(encodedSample);
  assert(decodedSample.ok === true, 'Decoded sample frame cleanly');
  assert(decodedSample.channelId === CHANNELS.PTY, 'Decoded channelId === 0x04');
  assert(decodedSample.streamId === testStreamId, 'Decoded streamId === 0x12345678');
  assert(decodedSample.payload.equals(samplePayload), 'Decoded UTF-8 payload matches byte-for-byte');
  assert(decodedSample.payload.buffer === encodedSample.buffer, 'Decode uses zero-copy Buffer.subarray');

  // Round-trip every single channel 0x00–0x0A and verify priority + tunnel mapping
  let allChannelsOk = true;
  for (let ch = 0x00; ch <= 0x0a; ch++) {
    const meta = getChannelMeta(ch);
    const streamVal = ch === 0x0a ? 0xffffffff : ch * 1000 + 7;
    const body = Buffer.from([ch, 0xaa, 0xbb, 0xcc]);
    const f = encodeFrame(ch, streamVal, body);
    const d = decodeFrame(f);
    if (!meta || !d.ok || d.channelId !== ch || d.streamId !== streamVal || !d.payload.equals(body)) {
      allChannelsOk = false;
    }
  }
  assert(allChannelsOk, 'All 11 channels (0x00–0x0A) round-trip cleanly including max uint32 streamId (0xFFFFFFFF)');

  // Verify exact Priority Classes & Tunnel mapping per SRS v3.2 Section 9.4
  assert(getChannelMeta(0x00).priority === PRIORITY.GUARANTEED && getChannelMeta(0x00).tunnel === TUNNEL.BOTH, '0x00 Heartbeat = Both / Class 1');
  assert(getChannelMeta(0x01).priority === PRIORITY.GUARANTEED && getChannelMeta(0x01).tunnel === TUNNEL.REALTIME, '0x01 CRDT Sync = Realtime / Class 1');
  assert(getChannelMeta(0x02).priority === PRIORITY.DROPPABLE && getChannelMeta(0x02).tunnel === TUNNEL.REALTIME, '0x02 Awareness = Realtime / Class 3 Droppable');
  assert(getChannelMeta(0x03).priority === PRIORITY.GUARANTEED && getChannelMeta(0x03).tunnel === TUNNEL.REALTIME, '0x03 Chat = Realtime / Class 1');
  assert(getChannelMeta(0x04).priority === PRIORITY.FLOW_CONTROLLED && getChannelMeta(0x04).tunnel === TUNNEL.SANDBOX, '0x04 PTY = Sandbox / Class 2 Flow-Controlled');
  assert(getChannelMeta(0x05).priority === PRIORITY.FLOW_CONTROLLED && getChannelMeta(0x05).tunnel === TUNNEL.SANDBOX, '0x05 LSP = Sandbox / Class 2');
  assert(getChannelMeta(0x06).priority === PRIORITY.FLOW_CONTROLLED && getChannelMeta(0x06).tunnel === TUNNEL.SANDBOX, '0x06 DAP = Sandbox / Class 2');
  assert(getChannelMeta(0x07).priority === PRIORITY.FLOW_CONTROLLED && getChannelMeta(0x07).tunnel === TUNNEL.SANDBOX, '0x07 Agent = Sandbox / Class 2');
  assert(getChannelMeta(0x08).priority === PRIORITY.DROPPABLE && getChannelMeta(0x08).tunnel === TUNNEL.SANDBOX, '0x08 Browser CDP = Sandbox / Class 3 Adaptive/Droppable');
  assert(getChannelMeta(0x09).priority === PRIORITY.GUARANTEED && getChannelMeta(0x09).tunnel === TUNNEL.REALTIME, '0x09 Control = Realtime / Class 1');
  assert(getChannelMeta(0x0a).priority === PRIORITY.FLOW_CONTROLLED && getChannelMeta(0x0a).tunnel === TUNNEL.SANDBOX, '0x0A VFS RPC = Sandbox / Class 2');

  // 0-byte payload round-trip
  const emptyFrame = encodeFrame(CHANNELS.CONTROL, 0, Buffer.alloc(0));
  const decodedEmpty = decodeFrame(emptyFrame);
  assert(decodedEmpty.ok && decodedEmpty.payloadLen === 0 && emptyFrame.byteLength === 9, 'Zero-byte payload frame encodes to exactly 9 bytes');

  // Batch encode & decode
  const batchBuf = encodeFrameBatch([
    { channelId: CHANNELS.CRDT_SYNC, streamId: 1, payload: Buffer.from([1, 2, 3]) },
    { channelId: CHANNELS.AWARENESS, streamId: 2, payload: Buffer.from([4, 5]) },
    { channelId: CHANNELS.CONTROL, streamId: 3, payload: JSON.stringify({ ok: true }) },
  ]);
  const decodedBatch = decodeFrameBatch(batchBuf);
  assert(decodedBatch.ok && decodedBatch.frames.length === 3, 'Coalesced 3-frame batch decodes cleanly');
  assert(decodedBatch.frames[2].channelId === CHANNELS.CONTROL && decodedBatch.frames[2].streamId === 3, 'Batch preserves per-frame channelId & streamId');

  // Heartbeat PING/PONG + 8-byte raw interop
  const pingTs = 1797000012345;
  const pingFrame = encodePingFrame(pingTs, 77);
  const decPing = decodeFrame(pingFrame);
  const hbPing = decodeHeartbeatPayload(decPing.payload);
  assert(pingFrame.byteLength === 18 && hbPing.ok && hbPing.isPing && hbPing.timestampMs === pingTs && decPing.streamId === 77, 'PING frame encodes 9B header + 1B kind + 8B u64 BE timestamp');

  const pongFrame = encodePongFrame(pingTs, 77);
  const hbPong = decodeHeartbeatPayload(decodeFrame(pongFrame).payload);
  assert(hbPong.ok && hbPong.isPong && hbPong.timestampMs === pingTs, 'PONG frame preserves exact timestamp');

  const raw8B = Buffer.alloc(8);
  raw8B.writeBigUInt64BE(BigInt(pingTs), 0);
  const hbInterop = decodeHeartbeatPayload(raw8B);
  assert(hbInterop.ok && hbInterop.isPing && hbInterop.timestampMs === pingTs, 'Heartbeat decoder supports bare 8-byte u64 BE timestamp interop');

  // ---------------------------------------------------------------------------
  // Suite 2: Security & Hostile Input Fuzzing
  // ---------------------------------------------------------------------------
  console.log('\n2️⃣  Suite 2: Security Hardening & Hostile Frame Fuzzing');
  assert(decodeFrame(Buffer.alloc(0)).errorCode === 'FRAME_TRUNCATED_HEADER', '0-byte buffer rejected as FRAME_TRUNCATED_HEADER');
  assert(decodeFrame(Buffer.alloc(8)).errorCode === 'FRAME_TRUNCATED_HEADER', '8-byte partial header rejected as FRAME_TRUNCATED_HEADER');
  assert(decodeFrame('raw-text-frame').errorCode === 'FRAME_NON_BINARY', 'Non-binary text rejected as FRAME_NON_BINARY');

  const badCh = Buffer.alloc(9);
  badCh[0] = 0x0b;
  assert(decodeFrame(badCh).errorCode === 'FRAME_UNKNOWN_CHANNEL', 'Unknown channel 0x0B rejected');
  badCh[0] = 0xff;
  assert(decodeFrame(badCh).errorCode === 'FRAME_UNKNOWN_CHANNEL', 'Unknown channel 0xFF rejected');

  // Declared payloadLen > actual bytes
  const truncPayload = Buffer.alloc(12);
  truncPayload.writeUInt8(CHANNELS.CRDT_SYNC, 0);
  truncPayload.writeUInt32BE(1, 1);
  truncPayload.writeUInt32BE(100, 5);
  assert(decodeFrame(truncPayload).errorCode === 'FRAME_TRUNCATED_PAYLOAD', 'Truncated payload (declared 100B, actual 3B) rejected');

  // Trailing garbage bytes
  const trailingFrame = Buffer.concat([encodeFrame(CHANNELS.CRDT_SYNC, 1, Buffer.from([1, 2])), Buffer.from([0x99])]);
  assert(decodeFrame(trailingFrame).errorCode === 'FRAME_LENGTH_MISMATCH', 'Trailing extra bytes rejected as FRAME_LENGTH_MISMATCH');

  // Oversized payload DoS (including channel-specific cap on 0x00 Heartbeat!)
  const oversizedHeartbeat = Buffer.alloc(9 + 128);
  oversizedHeartbeat.writeUInt8(CHANNELS.HEARTBEAT, 0);
  oversizedHeartbeat.writeUInt32BE(0, 1);
  oversizedHeartbeat.writeUInt32BE(128, 5);
  assert(
    decodeFrame(oversizedHeartbeat, { tunnel: TUNNEL.REALTIME, maxPayloadBytes: 512 * 1024 }).errorCode === 'FRAME_PAYLOAD_TOO_LARGE',
    'Channel-specific 64B cap rejects 128B Heartbeat DoS even under 512KB tunnel cap'
  );

  // Tunnel isolation enforcement
  const ptyFrame = encodeFrame(CHANNELS.PTY, 1, Buffer.from('ls -la\n'));
  assert(decodeFrame(ptyFrame, { tunnel: TUNNEL.REALTIME }).errorCode === 'FRAME_WRONG_TUNNEL', 'Sandbox channel 0x04 PTY rejected on Realtime tunnel');
  assert(decodeFrame(ptyFrame, { tunnel: TUNNEL.SANDBOX }).ok === true, 'Sandbox channel 0x04 PTY accepted on Sandbox tunnel');

  const crdtFrame = encodeFrame(CHANNELS.CRDT_SYNC, 0, Buffer.from([0, 0]));
  assert(decodeFrame(crdtFrame, { tunnel: TUNNEL.SANDBOX }).errorCode === 'FRAME_WRONG_TUNNEL', 'Realtime channel 0x01 CRDT rejected on Sandbox tunnel');
  assert(isChannelAllowedOnTunnel(CHANNELS.HEARTBEAT, TUNNEL.REALTIME) && isChannelAllowedOnTunnel(CHANNELS.HEARTBEAT, TUNNEL.SANDBOX), '0x00 Heartbeat permitted on both tunnels');

  // Prototype pollution JSON defense
  const evilJsonBuf = Buffer.from('{"__proto__":{"polluted":true},"constructor":{"prototype":{"hacked":1}},"msg":"hi"}', 'utf8');
  const parsedSafe = decodeJsonPayload(evilJsonBuf);
  assert(parsedSafe.ok && parsedSafe.data.msg === 'hi', 'Safe JSON payload decoded');
  assert(({}).polluted === undefined && ({}).hacked === undefined, 'Prototype pollution completely blocked');
  assert(!Object.prototype.hasOwnProperty.call(parsedSafe.data, '__proto__') && !Object.prototype.hasOwnProperty.call(parsedSafe.data, 'constructor'), 'Dangerous prototype keys stripped from decoded JSON');

  // FrameMultiplexer sandbox dispatch & error boundary test
  const muxTelemetry = new WireTelemetry();
  let muxReceivedPty = null;
  let muxErrorCount = 0;
  const sandboxMux = new FrameMultiplexer({
    tunnel: TUNNEL.SANDBOX,
    telemetry: muxTelemetry,
    onError: () => { muxErrorCount++; },
  });
  sandboxMux.on(CHANNELS.PTY, ({ streamId, payload }) => {
    muxReceivedPty = { streamId, text: payload.toString('utf8') };
  });
  sandboxMux.on(CHANNELS.LSP, () => {
    throw new Error('simulated lsp handler crash');
  });

  const dummyWs = { readyState: WebSocket.OPEN, bufferedAmount: 0, sent: [], send(d) { this.sent.push(d); } };
  sandboxMux.dispatch(dummyWs, ptyFrame);
  assert(muxReceivedPty && muxReceivedPty.streamId === 1 && muxReceivedPty.text === 'ls -la\n', 'FrameMultiplexer dispatches 0x04 PTY cleanly on Sandbox tunnel');

  const lspCrashFrame = encodeJsonFrame(CHANNELS.LSP, 9, { jsonrpc: '2.0', method: 'textDocument/hover' });
  const crashRes = sandboxMux.dispatch(dummyWs, lspCrashFrame);
  assert(crashRes.ok === false && crashRes.errorCode === 'FRAME_HANDLER_ERROR' && muxErrorCount === 1, 'FrameMultiplexer contains handler crashes without throwing');

  // ---------------------------------------------------------------------------
  // Suite 3: Live `/ws/v3` Server Integration + Zero-Deflate + Backpressure
  // ---------------------------------------------------------------------------
  console.log('\n3️⃣  Suite 3: Live /ws/v3 Integration, Zero-Deflate, Backpressure & Cross-Version Interop');
  defaultWireTelemetry.reset();

  const controlKeyring = new TicketKeyring({ defaultAlg: 'EdDSA' });
  controlKeyring.rotateKey('EdDSA');
  const dataPlaneKeyring = new TicketKeyring({ publicOnly: true });
  dataPlaneKeyring.reloadFromJwks(controlKeyring.getPublicJwks());
  const manager = new RoomManager({ nodeId: 'arch01_test_node' });
  const httpServer = http.createServer();

  const relay = initWebSocketRelay({
    server: httpServer,
    roomManager: manager,
    ticketKeyring: dataPlaneKeyring,
    skipDbActivityTouch: true,
    allowLegacyAccessToken: false,
    logger: { info() {}, warn() {}, error() {}, audit() {} },
  });

  assert(relay.perMessageDeflate === false, 'WebSocket relay enforces perMessageDeflate: false by default (SRS Section 9.4)');

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const port = httpServer.address().port;
  const roomId = 'ws_arch01_live';

  // Mint Editor, Viewer, and Legacy Peer tickets
  const editorTicket = signWsTicket({ userId: 'usr_editor_v3', roomId, role: 'Editor', keyring: controlKeyring }).ticket;
  const viewerTicket = signWsTicket({ userId: 'usr_viewer_v3', roomId, role: 'Viewer', keyring: controlKeyring }).ticket;
  const peerTicket = signWsTicket({ userId: 'usr_legacy_peer', roomId, role: 'Editor', keyring: controlKeyring }).ticket;

  const editorConn = await connectWsAndCollect(
    `ws://127.0.0.1:${port}/ws/v3?roomId=${roomId}`,
    [WS_TICKET_PROTOCOL, `ticket.${editorTicket}`]
  );
  const viewerConn = await connectWsAndCollect(
    `ws://127.0.0.1:${port}/ws/v3?roomId=${roomId}`,
    [WS_TICKET_PROTOCOL, `ticket.${viewerTicket}`]
  );
  // Legacy `/ws/<roomId>` client in same room to prove seamless v3 <-> legacy interop
  const legacyConn = await connectWsAndCollect(
    `ws://127.0.0.1:${port}/ws/${roomId}`,
    [WS_TICKET_PROTOCOL, `ticket.${peerTicket}`]
  );

  // Verify HTTP 101 zero-deflate header
  const extHeader = String(editorConn.upgradeHeaders['sec-websocket-extensions'] || '');
  assert(!extHeader.includes('permessage-deflate'), `HTTP 101 negotiates zero permessage-deflate (header="${extHeader}")`);

  // Verify initial SyncStep1 arrived framed on Channel 0x01
  const firstFrameDecoded = editorConn.frames.length > 0 ? decodeFrame(editorConn.frames[0].data) : { ok: false };
  assert(firstFrameDecoded.ok && firstFrameDecoded.channelId === CHANNELS.CRDT_SYNC, 'Server sends initial SyncStep1 framed on Channel 0x01');
  assert(defaultWireTelemetry.activeV3Sockets === 2, `Wire telemetry tracks exact active v3 socket count (got ${defaultWireTelemetry.activeV3Sockets})`);

  // Verify Channel 0x00 PING -> PONG round-trip
  const clientPingTs = Date.now() - 12;
  editorConn.ws.send(encodePingFrame(clientPingTs, 4242));
  const pongWire = await waitForFrame(editorConn.frames, (f) => {
    const d = decodeFrame(f.data);
    return d.ok && d.channelId === CHANNELS.HEARTBEAT && d.streamId === 4242;
  });
  const pongDecoded = decodeHeartbeatPayload(decodeFrame(pongWire.data).payload);
  assert(pongDecoded.ok && pongDecoded.isPong && pongDecoded.timestampMs === clientPingTs, 'Server replies to 0x00 PING with exact 0x00 PONG (streamId + timestampMs)');

  // Send a 0x00 PONG back to server to verify server-side RTT histogram recording (`collab_sync_roundtrip_latency_ms`)
  editorConn.ws.send(encodePongFrame(Date.now() - 15, 1));
  await new Promise((r) => setTimeout(r, 40));
  assert(defaultWireTelemetry.rttCount >= 1, `Server records RTT into collab_sync_roundtrip_latency_ms histogram (count=${defaultWireTelemetry.rttCount})`);

  // Verify Channel 0x01 CRDT Sync from Editor -> v3 Viewer AND legacy Peer
  const clientDoc = new Y.Doc();
  clientDoc.getText(`${roomId}:main.js`).insert(0, 'const v3 = "multiplexed";');
  const yjsMsg = buildYjsSyncUpdateMessage(Y.encodeStateAsUpdate(clientDoc));
  editorConn.ws.send(encodeFrame(CHANNELS.CRDT_SYNC, 0, yjsMsg));

  const viewerCrdt = await waitForFrame(viewerConn.frames, (f) => {
    const d = decodeFrame(f.data);
    return d.ok && d.channelId === CHANNELS.CRDT_SYNC && d.payload.length >= yjsMsg.length;
  });
  assert(viewerCrdt !== null, 'Channel 0x01 CRDT update relayed to v3 peer framed on 0x01');

  const legacyCrdt = await waitForFrame(legacyConn.frames, (f) => f.isBinary && f.data[0] === 0 && f.data.length === yjsMsg.length);
  assert(legacyCrdt !== null, 'Channel 0x01 CRDT update bridges seamlessly to legacy /ws/:uuid peer');

  const liveSession = manager.getRoom(roomId);
  assert(liveSession.ydoc.getText(`${roomId}:main.js`).toString() === 'const v3 = "multiplexed";', 'Server Y.Doc applied 0x01 CRDT update cleanly');

  // Verify Viewer write on 0x01 is dropped by write barrier
  const viewerEvilDoc = new Y.Doc();
  viewerEvilDoc.getText(`${roomId}:main.js`).insert(0, 'HACKED_BY_VIEWER');
  viewerConn.ws.send(encodeFrame(CHANNELS.CRDT_SYNC, 0, buildYjsSyncUpdateMessage(Y.encodeStateAsUpdate(viewerEvilDoc))));
  await new Promise((r) => setTimeout(r, 40));
  assert(liveSession.ydoc.getText(`${roomId}:main.js`).toString() === 'const v3 = "multiplexed";', 'Viewer 0x01 CRDT write blocked by write barrier');

  // Verify Channel 0x02 Awareness relay + Class 3 (> 64KB) backpressure shedding!
  const awarenessPayload = Buffer.from([1, 2, 3, 4, 5, 6]);
  editorConn.ws.send(encodeFrame(CHANNELS.AWARENESS, 0, awarenessPayload));
  const viewerAware = await waitForFrame(viewerConn.frames, (f) => {
    const d = decodeFrame(f.data);
    return d.ok && d.channelId === CHANNELS.AWARENESS && d.payload.equals(awarenessPayload);
  });
  assert(viewerAware !== null, 'Channel 0x02 Awareness relayed cleanly when socket buffer < 64KB');

  // Simulate slow consumer on `sendFramed` (> 64KB bufferedAmount)
  const slowWs = { readyState: WebSocket.OPEN, bufferedAmount: 80 * 1024, sent: [], send(buf) { this.sent.push(buf); } };
  const dropAwareRes = sendFramed(slowWs, CHANNELS.AWARENESS, 0, awarenessPayload);
  assert(dropAwareRes.dropped === true && dropAwareRes.reason === 'backpressure' && slowWs.sent.length === 0, 'Class 3 (0x02 Awareness) dropped when bufferedAmount (80KB) > 64KB');
  const dropCdpRes = sendFramed(slowWs, CHANNELS.BROWSER_CDP, 1, Buffer.from([0xff, 0xd8]));
  assert(dropCdpRes.dropped === true && dropCdpRes.reason === 'backpressure', 'Class 3 (0x08 Browser CDP) dropped when bufferedAmount (80KB) > 64KB');
  const keepCrdtRes = sendFramed(slowWs, CHANNELS.CRDT_SYNC, 0, Buffer.from([0, 1, 2]));
  assert(keepCrdtRes.sent === true && slowWs.sent.length === 1, 'Class 1 (0x01 CRDT Sync) GUARANTEED even when bufferedAmount is 80KB');
  const keepCtrlRes = sendFramed(slowWs, CHANNELS.CONTROL, 0, JSON.stringify({ type: 'role_update', role: 'Viewer' }));
  assert(keepCtrlRes.sent === true && slowWs.sent.length === 2, 'Class 1 (0x09 Control) GUARANTEED even when bufferedAmount is 80KB');

  // Class 2 flow-control watermark (> 256KB sets paused: true while delivering)
  const busyWs = { readyState: WebSocket.OPEN, bufferedAmount: 300 * 1024, sent: [], send(buf) { this.sent.push(buf); } };
  const ptyFlowRes = sendFramed(busyWs, CHANNELS.PTY, 5, Buffer.from('stdout chunk'));
  assert(ptyFlowRes.sent === true && ptyFlowRes.paused === true, 'Class 2 (0x04 PTY) signals flow-control pause above 256KB watermark');

  // Verify Channel 0x03 Chat with authoritative server senderId stamping (anti-spoofing)
  editorConn.ws.send(encodeJsonFrame(CHANNELS.CHAT, 10, { text: 'hello team', senderId: 'SPOOFED_ADMIN' }));
  const viewerChatWire = await waitForFrame(viewerConn.frames, (f) => {
    const d = decodeFrame(f.data);
    return d.ok && d.channelId === CHANNELS.CHAT && d.streamId === 10;
  });
  const viewerChatObj = decodeJsonPayload(decodeFrame(viewerChatWire.data).payload);
  assert(
    viewerChatObj.ok && viewerChatObj.data.text === 'hello team' && viewerChatObj.data.senderId === 'usr_editor_v3',
    'Channel 0x03 Chat relays message and overwrites spoofed senderId with authoritative ticket sub'
  );

  // Verify Channel 0x09 Control delivery on live atomic role demotion
  manager.updateClientRole(roomId, 'usr_editor_v3', 'Viewer');
  const demoteWire = await waitForFrame(editorConn.frames, (f) => {
    const d = decodeFrame(f.data);
    if (!d.ok || d.channelId !== CHANNELS.CONTROL) return false;
    const j = decodeJsonPayload(d.payload);
    return j.ok && j.data.type === 'role_update' && j.data.role === 'Viewer';
  });
  assert(demoteWire !== null, 'Live role demotion delivers Channel 0x09 CONTROL binary JSON frame to v3 client');

  // Verify wrong-tunnel frame (0x04 PTY on /ws/v3) returns 0x09 error without crashing connection
  editorConn.ws.send(encodeFrame(CHANNELS.PTY, 1, Buffer.from('echo hi')));
  const wrongTunnelErr = await waitForFrame(editorConn.frames, (f) => {
    const d = decodeFrame(f.data);
    if (!d.ok || d.channelId !== CHANNELS.CONTROL) return false;
    const j = decodeJsonPayload(d.payload);
    return j.ok && j.data.code === 'FRAME_WRONG_TUNNEL';
  });
  assert(wrongTunnelErr !== null, 'Sending Sandbox 0x04 PTY on Realtime /ws/v3 returns 0x09 FRAME_WRONG_TUNNEL without crash');

  // Verify spoofed server-only Control frame from client is blocked
  editorConn.ws.send(encodeControlFrame({ type: 'role_update', role: 'Owner' }));
  const spoofCtrlErr = await waitForFrame(editorConn.frames, (f) => {
    const d = decodeFrame(f.data);
    if (!d.ok || d.channelId !== CHANNELS.CONTROL) return false;
    const j = decodeJsonPayload(d.payload);
    return j.ok && j.data.code === 'CONTROL_UNAUTHORIZED';
  });
  assert(spoofCtrlErr !== null, 'Client-spoofed 0x09 role_update control frame blocked with CONTROL_UNAUTHORIZED');

  // Close live sockets cleanly and confirm activeV3Sockets returns to 0
  editorConn.ws.close();
  viewerConn.ws.close();
  legacyConn.ws.close();
  await new Promise((r) => setTimeout(r, 80));
  assert(defaultWireTelemetry.activeV3Sockets === 0, `activeV3Sockets cleanly decremented to 0 on disconnect (got ${defaultWireTelemetry.activeV3Sockets})`);

  // Destroy test room session & close relay server
  for (const session of manager.rooms.values()) {
    await session.destroy(false);
  }
  manager.rooms.clear();
  await relay.close();
  await closeHttpServer(httpServer);

  // ---------------------------------------------------------------------------
  // Suite 4: High-Throughput Performance Benchmark (100,000 Frames)
  // ---------------------------------------------------------------------------
  console.log('\n4️⃣  Suite 4: 100,000-Frame Codec Throughput Benchmark');
  const benchCount = 100000;
  const benchPayload = Buffer.from([0, 2, 1, 20, 104, 101, 108, 108, 111, 32, 119, 111, 114, 108, 100]);
  const t0 = process.hrtime.bigint();
  let okBench = 0;
  for (let i = 0; i < benchCount; i++) {
    const f = encodeFrame(CHANNELS.CRDT_SYNC, i, benchPayload);
    const d = decodeFrame(f, { tunnel: TUNNEL.REALTIME });
    if (d.ok && d.streamId === i) okBench++;
  }
  const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const fps = Math.round((benchCount / elapsedMs) * 1000);
  assert(
    okBench === benchCount && fps >= 100000,
    `100,000 encode+decode cycles succeeded in ${elapsedMs.toFixed(1)}ms (~${fps.toLocaleString()} frames/sec, ${(elapsedMs * 1000 / benchCount).toFixed(2)} µs/frame)`
  );

  // ---------------------------------------------------------------------------
  // Suite 5: Telemetry & Prometheus `/metrics` + `/health` (ARCH-01-V3)
  // ---------------------------------------------------------------------------
  console.log('\n5️⃣  Suite 5 (ARCH-01-V3): Prometheus /metrics & /health Telemetry Exposition');
  const obsApp = express();
  obsApp.use('/health', createHealthRouter({
    getIsShuttingDown: () => false,
    roomManager: manager,
    getMaxWsPerRoom: () => 20,
    mongooseInstance: { connection: { readyState: 1, getClient: () => null } },
  }));
  obsApp.get('/metrics', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(defaultWireTelemetry.toPrometheusText());
  });

  const obsSrv = http.createServer(obsApp);
  await new Promise((resolve) => obsSrv.listen(0, '127.0.0.1', resolve));
  const obsPort = obsSrv.address().port;

  const metricsRes = await fetch(`http://127.0.0.1:${obsPort}/metrics`, { headers: { Connection: 'close' } });
  const metricsText = await metricsRes.text();
  assert(metricsRes.status === 200, 'GET /metrics returns HTTP 200');
  assert(metricsRes.headers.get('content-type').includes('text/plain'), 'GET /metrics returns Prometheus text/plain content-type');
  assert(metricsText.includes('collab_sync_roundtrip_latency_ms_bucket{le="50"}'), 'Prometheus output exports collab_sync_roundtrip_latency_ms_bucket histogram');
  assert(metricsText.includes('collab_sync_roundtrip_latency_ms_count 1'), 'Prometheus output exports exact RTT observation count');
  assert(metricsText.includes('collab_wire_frames_total{direction="in",channel="crdt_sync",priority="1"}'), 'Prometheus output exports per-channel frame counters');
  assert(metricsText.includes('collab_wire_frames_dropped_total{channel="awareness",reason="backpressure"} 1'), 'Prometheus output exports backpressure drop counter');

  const healthRes = await fetch(`http://127.0.0.1:${obsPort}/health`, { headers: { Connection: 'close' } });
  const healthJson = await healthRes.json();
  assert(
    healthRes.status === 200 &&
    healthJson.wireProtocol &&
    healthJson.wireProtocol.protocol === 'collabide.v3' &&
    healthJson.wireProtocol.headerSizeBytes === 9 &&
    healthJson.wireProtocol.totals.framesIn > 0,
    'GET /health exports structured wireProtocol telemetry snapshot'
  );

  await closeHttpServer(obsSrv);

  // ---------------------------------------------------------------------------
  // Suite 6: Dual-Profile Config Verification (Profile A Demo vs Profile B 100k)
  // ---------------------------------------------------------------------------
  console.log('\n6️⃣  Suite 6: Dual-Profile Deployment Config Compatibility');
  const demoCfg = resolveWireConfig({ DEPLOYMENT_PROFILE: 'demo' });
  const benchCfg = resolveWireConfig({
    DEPLOYMENT_PROFILE: 'benchmark',
    WS_V3_DROP_THRESHOLD_BYTES: '65536',
    WS_V3_MAX_SANDBOX_PAYLOAD_BYTES: '8388608',
  });
  assert(demoCfg.profile === 'demo' && demoCfg.perMessageDeflate === false && demoCfg.dropThresholdBytes === 65536, 'Profile A (demo) enforces perMessageDeflate=false & 64KB Class 3 drop watermark');
  assert(benchCfg.profile === 'benchmark' && benchCfg.perMessageDeflate === false && benchCfg.maxSandboxPayloadBytes === 8388608, 'Profile B (benchmark/prod) supports tunable env overrides with zero-deflate hot path');

  console.log('\n========================================================================');
  console.log(`📊 ARCH-01 Backend Verification Results: ${passed} passed, ${failed} failed`);
  console.log('========================================================================');

  // Let Node exit naturally once all handles close (avoids Windows Node v24 libuv async.c assertion)
  process.exitCode = failed > 0 ? 1 : 0;
}

runSuite().catch((err) => {
  console.error('❌ Unhandled error in ARCH-01 test suite:', err);
  process.exit(1);
});
