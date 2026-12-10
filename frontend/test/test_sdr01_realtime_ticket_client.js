/**
 * Frontend unit verification for SDR-01 Ticket-Authenticated WebSocket Client (`realtimeClient.js`).
 */
import assert from 'node:assert/strict';
import { createTicketWebSocketClass, WS_CANONICAL_PROTOCOL, WS_AUTH_REJECTED_CODE } from '../src/services/realtimeClient.js';

let passed = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  console.log(`  ✔ PASS: ${msg}`);
  passed++;
}

async function run() {
  console.log('🧪 Frontend SDR-01 realtimeClient.js Verification\n');

  // 1. Negotiates fresh ticket & sends via Sec-WebSocket-Protocol (zero JWT in URL!)
  const openedSockets = [];
  class MockNativeWS {
    constructor(url, protocols) {
      this.url = url;
      this.protocols = protocols;
      this.readyState = 0;
      this.binaryType = 'blob';
      this.protocol = WS_CANONICAL_PROTOCOL;
      this.listeners = new Map();
      this.sent = [];
      openedSockets.push(this);
      setTimeout(() => {
        this.readyState = 1;
        if (this.onopen) this.onopen({ type: 'open' });
      }, 5);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    send(data) {
      this.sent.push(data);
    }
    close(code, reason) {
      this.readyState = 3;
      if (this.onclose) this.onclose({ code, reason });
    }
  }

  let fetchCalls = 0;
  const TicketWS = createTicketWebSocketClass({
    roomUuid: 'ws_demo_1',
    fetchTicket: async (uuid) => {
      fetchCalls++;
      return { ticket: `fake.ticket.${fetchCalls}`, protocol: WS_CANONICAL_PROTOCOL, roomId: uuid };
    },
    NativeWebSocket: MockNativeWS,
  });

  const ws1 = new TicketWS('ws://localhost:3000/ws/ws_demo_1?roomId=ws_demo_1');
  ws1.binaryType = 'arraybuffer';
  let opened1 = false;
  ws1.onopen = () => { opened1 = true; };

  await new Promise((r) => setTimeout(r, 30));
  check(fetchCalls === 1, 'Fetches a fresh Control Plane ticket on initial connect');
  check(opened1 === true, 'Fires onopen once negotiated socket connects');
  check(openedSockets.length === 1, 'Opens underlying native WebSocket');
  check(!openedSockets[0].url.includes('token=') && !openedSockets[0].url.includes('ticket='), 'Zero JWT/ticket leaked in WebSocket URL query string');
  check(
    Array.isArray(openedSockets[0].protocols) &&
    openedSockets[0].protocols[0] === WS_CANONICAL_PROTOCOL &&
    openedSockets[0].protocols[1] === 'ticket.fake.ticket.1',
    'Transmits ticket cleanly via Sec-WebSocket-Protocol subprotocol array'
  );
  check(openedSockets[0].binaryType === 'arraybuffer', 'Propagates binaryType=arraybuffer set prior to ticket resolution');

  // 2. Reconnect mints a brand-new ticket (never reuses stale jti)
  const ws2 = new TicketWS('ws://localhost:3000/ws/ws_demo_1?roomId=ws_demo_1');
  await new Promise((r) => setTimeout(r, 30));
  check(fetchCalls === 2 && openedSockets[1].protocols[1] === 'ticket.fake.ticket.2', 'Subsequent reconnect mints a brand-new unique ticket');
  ws1.close();
  ws2.close();

  // 3. Unmount/close while ticket fetch is in-flight cancels cleanly without opening orphan socket
  const countBeforeAbort = openedSockets.length;
  const SlowTicketWS = createTicketWebSocketClass({
    roomUuid: 'ws_abort',
    fetchTicket: () => new Promise((r) => setTimeout(() => r({ ticket: 'late.ticket.x' }), 40)),
    NativeWebSocket: MockNativeWS,
  });
  const wsAbort = new SlowTicketWS('ws://localhost:3000/ws/ws_abort?roomId=ws_abort');
  wsAbort.close(1000, 'unmounted');
  await new Promise((r) => setTimeout(r, 60));
  check(openedSockets.length === countBeforeAbort, 'Closing before ticket resolves cancels cleanly without leaking an orphan socket');

  // 4. Failed ticket fetch emits error + 4401 close event so y-websocket backs off cleanly
  const FailTicketWS = createTicketWebSocketClass({
    roomUuid: 'ws_fail',
    fetchTicket: async () => { throw new Error('Control plane unavailable'); },
    NativeWebSocket: MockNativeWS,
  });
  let closeCode = null;
  const wsFail = new FailTicketWS('ws://localhost:3000/ws/ws_fail?roomId=ws_fail');
  wsFail.onclose = (ev) => { closeCode = ev.code; };
  await new Promise((r) => setTimeout(r, 20));
  check(closeCode === WS_AUTH_REJECTED_CODE, `Failed ticket fetch emits close code ${WS_AUTH_REJECTED_CODE}`);

  console.log(`\n📊 Frontend SDR-01 Verification: ${passed} passed, 0 failed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
