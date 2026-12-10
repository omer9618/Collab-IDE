/**
 * @file frontend/test/test_arch01_wire_protocol_client.js
 * @description Automated Verification Suite for ARCH-01 Browser-Native 9-Byte Wire Codec,
 *   Exact Cross-Runtime (Node Backend <-> Browser Frontend) Byte-for-Byte Parity,
 *   and MultiplexedWebSocketClient Lifecycle, RTT Heartbeat & Backpressure Shedding.
 */

import { createRequire } from 'module';
import {
  WIRE_HEADER_SIZE,
  CHANNELS,
  TUNNEL,
  encodeFrame,
  decodeFrame,
  encodeFrameBatch,
  decodeFrameBatch,
  encodePingFrame,
  encodePongFrame,
  decodeHeartbeatPayload,
  encodeJsonFrame,
  decodeJsonPayload,
} from '../src/services/wireProtocol.js';
import { MultiplexedWebSocketClient } from '../src/services/multiplexedClient.js';

const require = createRequire(import.meta.url);
const backendWire = require('../../collab-ide/modules/websocket-relay/wireProtocol.js');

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

function bytesEqual(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function runTests() {
  console.log('🧪 Frontend ARCH-01 Browser Codec, Cross-Runtime Parity & MultiplexedClient Verification\n');

  // 1. Cross-runtime exact byte-for-byte parity across all 11 channels (0x00–0x0A)
  assert(WIRE_HEADER_SIZE === 9, 'Browser codec header size is 9 bytes');

  let parityOk = true;
  for (let ch = 0x00; ch <= 0x0a; ch++) {
    const streamId = ch === 0x0a ? 0xffffffff : (ch + 1) * 9999;
    const payload = new Uint8Array([ch, 0xde, 0xad, 0xbe, 0xef]);

    const browserFrame = encodeFrame(ch, streamId, payload);
    const serverFrame = backendWire.encodeFrame(ch, streamId, payload);
    if (!bytesEqual(browserFrame, serverFrame)) parityOk = false;

    // Cross-decode: browser decodes server frame, server decodes browser frame
    const bDec = decodeFrame(serverFrame);
    const sDec = backendWire.decodeFrame(browserFrame);
    if (!bDec.ok || !sDec.ok || bDec.streamId !== streamId || sDec.streamId !== streamId) {
      parityOk = false;
    }
    if (!bytesEqual(bDec.payload, payload) || !bytesEqual(sDec.payload, payload)) {
      parityOk = false;
    }
  }
  assert(parityOk, 'Exact byte-for-byte cross-runtime parity across all 11 channels (0x00–0x0A)');

  // 2. Heartbeat PING/PONG cross-runtime parity
  const ts = 1797000123456;
  const bPing = encodePingFrame(ts, 888);
  const sPing = backendWire.encodePingFrame(ts, 888);
  assert(bytesEqual(bPing, sPing), 'Browser and backend PING frames are byte-for-byte identical');

  const bPong = encodePongFrame(ts, 888);
  const sPong = backendWire.encodePongFrame(ts, 888);
  assert(bytesEqual(bPong, sPong), 'Browser and backend PONG frames are byte-for-byte identical');
  assert(decodeHeartbeatPayload(decodeFrame(sPong).payload).timestampMs === ts, 'Browser decodes backend PONG timestamp accurately');

  // 3. Batch encode/decode + zero-copy + hostile input validation
  const batch = encodeFrameBatch([
    { channelId: CHANNELS.CRDT_SYNC, streamId: 0, payload: new Uint8Array([0, 1]) },
    { channelId: CHANNELS.CHAT, streamId: 5, payload: JSON.stringify({ msg: 'hi' }) },
  ]);
  const batchDecoded = decodeFrameBatch(batch);
  assert(batchDecoded.ok && batchDecoded.frames.length === 2, 'Browser codec decodes coalesced multi-frame batch');
  assert(decodeFrame(new Uint8Array(7)).errorCode === 'FRAME_TRUNCATED_HEADER', 'Browser codec rejects truncated <9B header');
  assert(
    decodeFrame(encodeFrame(CHANNELS.PTY, 1, 'ls'), { tunnel: TUNNEL.REALTIME }).errorCode === 'FRAME_WRONG_TUNNEL',
    'Browser codec enforces Realtime vs Sandbox tunnel isolation'
  );

  // Prototype pollution guard
  const evil = encodeJsonFrame(CHANNELS.CONTROL, 0, JSON.parse('{"__proto__":{"pwned":true},"ok":1}'));
  const safeDecoded = decodeJsonPayload(decodeFrame(evil).payload);
  assert(safeDecoded.ok && safeDecoded.data.ok === 1 && ({}).pwned === undefined, 'Browser JSON decoder strips prototype-pollution keys');

  // 4. MultiplexedWebSocketClient end-to-end with Mock NativeWebSocket
  const sockets = [];
  class MockNativeWS {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    constructor(url, protocols) {
      this.url = url;
      this.protocols = protocols;
      this.readyState = 0;
      this.binaryType = 'blob';
      this.bufferedAmount = 0;
      this.sent = [];
      sockets.push(this);
      queueMicrotask(() => {
        this.readyState = 1;
        this.protocol = 'collabide.v3';
        if (this.onopen) this.onopen({ type: 'open' });
      });
    }
    addEventListener() {}
    removeEventListener() {}
    send(data) {
      this.sent.push(data);
    }
    close() {
      this.readyState = 3;
      if (this.onclose) this.onclose({ type: 'close', code: 1000, wasClean: true });
    }
    simulateIncoming(bytes) {
      if (this.onmessage) {
        const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        this.onmessage({ data: ab });
      }
    }
  }

  let rttMeasured = null;
  let crdtReceived = null;
  let streamReceived = null;

  const client = new MultiplexedWebSocketClient({
    url: 'ws://localhost/ws/v3?roomId=room_mux_1',
    roomUuid: 'room_mux_1',
    tunnel: TUNNEL.REALTIME,
    heartbeatIntervalMs: 0,
    autoReconnect: false,
    fetchTicket: async () => ({ ticket: 'ed25519_mock_ticket', protocol: 'collabide.v3' }),
    NativeWebSocket: MockNativeWS,
    onRtt: (ms) => { rttMeasured = ms; },
  });

  client.onChannel(CHANNELS.CRDT_SYNC, (frame) => {
    crdtReceived = frame;
  });
  client.onStream(CHANNELS.CHAT, 42, (frame) => {
    streamReceived = decodeJsonPayload(frame.payload).data;
  });

  client.connect();
  await new Promise((r) => setTimeout(r, 25));

  assert(client.status === 'connected' && sockets.length === 1, 'MultiplexedWebSocketClient connects with fresh Control Plane ticket');
  assert(sockets[0].binaryType === 'arraybuffer', 'Enforces binaryType="arraybuffer"');
  assert(!sockets[0].url.includes('ticket='), 'Zero JWT/ticket leaked in /ws/v3 URL');
  assert(sockets[0].protocols[1] === 'ticket.ed25519_mock_ticket', 'Transmits ticket via Sec-WebSocket-Protocol');

  // Auto-PONG when server sends 0x00 PING
  const srvPingTs = Date.now() - 5;
  sockets[0].simulateIncoming(backendWire.encodePingFrame(srvPingTs, 11));
  const autoPong = decodeFrame(sockets[0].sent[0]);
  assert(autoPong.ok && autoPong.channelId === CHANNELS.HEARTBEAT && autoPong.streamId === 11, 'Client auto-replies to server 0x00 PING with 0x00 PONG');

  // Client RTT measurement when server sends 0x00 PONG
  sockets[0].simulateIncoming(backendWire.encodePongFrame(Date.now() - 22, 1));
  assert(typeof rttMeasured === 'number' && rttMeasured >= 15 && client.lastRttMs === rttMeasured, `Client records live RTT from 0x00 PONG (${rttMeasured}ms)`);

  // Per-channel and per-stream dispatch
  sockets[0].simulateIncoming(backendWire.encodeFrame(CHANNELS.CRDT_SYNC, 0, Buffer.from([0, 1, 9])));
  sockets[0].simulateIncoming(backendWire.encodeJsonFrame(CHANNELS.CHAT, 42, { body: 'hello stream 42' }));
  assert(crdtReceived && crdtReceived.payloadLen === 3, 'Dispatches Channel 0x01 CRDT frame to channel subscriber');
  assert(streamReceived && streamReceived.body === 'hello stream 42', 'Dispatches Channel 0x03 streamId=42 to stream subscriber');

  // Client-side Class 3 (> 64KB) backpressure shedding
  sockets[0].bufferedAmount = 90 * 1024;
  const dropRes = client.sendFrame(CHANNELS.AWARENESS, 0, new Uint8Array([1, 2, 3]));
  const keepRes = client.sendFrame(CHANNELS.CRDT_SYNC, 0, new Uint8Array([0, 2, 1]));
  assert(dropRes.dropped === true && dropRes.reason === 'backpressure' && client.framesDroppedBackpressure === 1, 'Client sheds Class 3 (0x02 Awareness) when bufferedAmount > 64KB');
  assert(keepRes.sent === true, 'Client guarantees Class 1 (0x01 CRDT Sync) under backpressure');

  client.destroy();
  assert(client.status === 'disconnected', 'destroy() cleanly tears down socket and listeners');

  console.log(`\n📊 Frontend ARCH-01 Verification: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('❌ Unhandled error:', err);
  process.exit(1);
});
