/**
 * @file frontend/test/test_nfr58_v3_binary_yjs_client.js
 * @description Automated Verification Suite for NFR-58 Browser-Side Native Binary Yjs Adapter:
 *   - AC-58.1: 100% pure binary Uint8Array frames on `/ws/v3?roomId=` (zero JSON on typing hot path)
 *   - NFR-58.3: Client-side <= 15 Hz Class 3 awareness coalescing (retains latest state)
 *   - NFR-58.4: Client-side > 64KB bufferedAmount Class 3 shedding while guaranteeing Class 1 CRDT sync
 *   - 0x00 auto-PONG, 0x09 Control event dispatch, and 4408 Slow Consumer lifecycle hook.
 */

import {
  createV3BinaryYjsWebSocketClass,
  normalizeV3SocketUrl,
  WS_SLOW_CONSUMER_CODE,
} from '../src/services/realtimeClient.js';
import {
  CHANNELS,
  decodeFrame,
  encodeFrame,
  encodePingFrame,
  encodeControlFrame,
} from '../src/services/wireProtocol.js';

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

async function runTests() {
  console.log('🧪 Frontend NFR-58 Native Binary Yjs /ws/v3 Adapter Verification\n');

  // 1. Canonical URL normalization
  assert(
    normalizeV3SocketUrl('ws://localhost:3000/room_123?roomId=room_123', 'room_123') === 'ws://localhost:3000/ws/v3?roomId=room_123',
    'Normalizes Vite dev y-websocket URL cleanly to /ws/v3?roomId='
  );
  assert(
    normalizeV3SocketUrl('wss://ide.example.com/ws/room_123', 'room_123') === 'wss://ide.example.com/ws/v3?roomId=room_123',
    'Normalizes production /ws/:uuid URL cleanly to /ws/v3?roomId='
  );

  // 2. Mock NativeWebSocket capturing every wire frame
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
    close(code = 1000, reason = '') {
      this.readyState = 3;
      if (this.onclose) this.onclose({ type: 'close', code, reason, wasClean: code === 1000 });
    }
    simulateIncoming(bytes) {
      if (this.onmessage) {
        const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        this.onmessage({ data: ab });
      }
    }
  }

  const controlEvents = [];
  let slowConsumerTriggered = false;
  const receivedByYjs = [];

  const V3Ws = createV3BinaryYjsWebSocketClass({
    roomUuid: 'ws_nfr58_fe',
    fetchTicket: async () => ({ ticket: 'ed25519_fe_ticket', protocol: 'collabide.v3' }),
    onControlEvent: (evt) => controlEvents.push(evt),
    onSlowConsumer: () => { slowConsumerTriggered = true; },
    NativeWebSocket: MockNativeWS,
  });

  const ws = new V3Ws('ws://localhost:3000/ws_nfr58_fe?roomId=ws_nfr58_fe');
  ws.onmessage = (ev) => receivedByYjs.push(ev.data);

  await new Promise((r) => setTimeout(r, 25));
  const inner = sockets[0];

  assert(inner.url === 'ws://localhost:3000/ws/v3?roomId=ws_nfr58_fe', 'Connects to canonical /ws/v3?roomId= endpoint');
  assert(inner.binaryType === 'arraybuffer', 'Enforces binaryType="arraybuffer"');
  assert(!inner.url.includes('ticket='), 'Zero ticket leaked in /ws/v3 URL');

  // 3. AC-58.1: Typing Yjs Sync updates transmit 100% as pure binary Uint8Array on Channel 0x01
  const syncFrame1 = new Uint8Array([0, 2, 1, 3, 65, 66, 67]);
  ws.send(syncFrame1);
  assert(inner.sent.length === 1 && inner.sent[0] instanceof Uint8Array, 'Outgoing Yjs Sync frame is pure binary Uint8Array (zero string/JSON)');
  const decSync = decodeFrame(inner.sent[0]);
  assert(decSync.ok && decSync.channelId === CHANNELS.CRDT_SYNC && decSync.payloadLen === syncFrame1.byteLength, 'Outgoing Yjs Sync wrapped cleanly in 9-byte Channel 0x01 frame');

  // 4. NFR-58.3: Client-side 15 Hz awareness coalescing
  inner.sent.length = 0;
  for (let i = 1; i <= 25; i++) {
    ws.send(new Uint8Array([1, i]));
  }
  assert(inner.sent.length === 1, 'First awareness frame sent immediately; burst throttled at <=15 Hz');
  await new Promise((r) => setTimeout(r, 90));
  assert(inner.sent.length === 2, `Coalesced 24 rapid awareness frames into 1 trailing flush (total sent=${inner.sent.length})`);
  const trailingAware = decodeFrame(inner.sent[1]);
  assert(trailingAware.ok && trailingAware.channelId === CHANNELS.AWARENESS && trailingAware.payload[1] === 25, 'Trailing awareness flush carries ONLY the latest state (#25)');

  // 5. NFR-58.4: Client-side >64KB bufferedAmount shedding on Class 3 vs Class 1 guarantee
  inner.sent.length = 0;
  inner.bufferedAmount = 96 * 1024;
  ws.send(new Uint8Array([1, 99])); // Class 3 Awareness -> MUST DROP
  ws.send(new Uint8Array([0, 2, 1, 1, 77])); // Class 1 CRDT Sync -> MUST SEND
  assert(
    inner.sent.length === 1 && decodeFrame(inner.sent[0]).channelId === CHANNELS.CRDT_SYNC && ws.awarenessDroppedCount >= 1,
    'Drops Class 3 awareness above 64KB while guaranteeing Class 1 CRDT sync'
  );
  inner.bufferedAmount = 0;

  // 6. Incoming demux: 0x00 auto-PONG, 0x01 unwrapped ArrayBuffer for y-websocket, 0x09 Control dispatch
  inner.sent.length = 0;
  inner.simulateIncoming(encodePingFrame(1797000001000, 55));
  assert(inner.sent.length === 1 && decodeFrame(inner.sent[0]).channelId === CHANNELS.HEARTBEAT && receivedByYjs.length === 0, 'Auto-responds to server 0x00 PING without leaking into y-websocket');

  inner.simulateIncoming(encodeFrame(CHANNELS.CRDT_SYNC, 0, new Uint8Array([0, 0, 1, 0])));
  assert(receivedByYjs.length === 1 && receivedByYjs[0] instanceof ArrayBuffer && receivedByYjs[0].byteLength === 4, 'Unwraps incoming 0x01 CRDT frame into pure ArrayBuffer for y-websocket');

  inner.simulateIncoming(encodeControlFrame({ type: 'role_update', role: 'Viewer', caps: ['crdt:read'] }));
  assert(controlEvents.length === 1 && controlEvents[0].type === 'role_update' && controlEvents[0].role === 'Viewer', 'Dispatches binary 0x09 Control JSON cleanly to onControlEvent');

  // 7. 4408 Slow Consumer lifecycle hook
  inner.close(WS_SLOW_CONSUMER_CODE, 'Slow Consumer');
  assert(slowConsumerTriggered === true, 'Invokes onSlowConsumer callback cleanly on close code 4408');

  console.log(`\n📊 Frontend NFR-58 Verification: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('❌ Unhandled error:', err);
  process.exit(1);
});
