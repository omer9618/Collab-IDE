/**
 * @file services/realtimeClient.js
 * @module services/realtimeClient
 * @description SDR-01 Client-Side Data Plane Ticket Negotiator for WebSockets.
 *
 * Implements:
 * - Fresh 60-second Control Plane ticket acquisition (`POST /api/rooms/:uuid/ticket`)
 *   before EVERY initial WebSocket connection and EVERY automatic reconnection.
 * - Subprotocol transport (`Sec-WebSocket-Protocol: collabide.v3, ticket.<JWT>`) so
 *   credentials NEVER appear in WebSocket URL query strings or proxy access logs.
 * - Drop-in `WebSocketPolyfill` compatible with `y-websocket` v3 `WebsocketProvider`.
 * - Graceful React unmount cancellation (prevents orphan sockets during fast transitions).
 * - Automatic session refresh hook on `4401 Unauthorized` ticket rejection.
 */

import { requestRoomTicket, refreshSession } from './api.js';

export const WS_CANONICAL_PROTOCOL = 'collabide.v3';
export const WS_AUTH_REJECTED_CODE = 4401;

/**
 * Creates a WebSocket constructor class bound to a specific workspace room that transparently
 * mints a fresh 60s Data Plane ticket before opening the underlying native browser WebSocket.
 *
 * @param {object} config
 * @param {string} config.roomUuid - Target workspace UUID
 * @param {(uuid: string) => Promise<{ ticket: string, protocol?: string }>} [config.fetchTicket=requestRoomTicket]
 * @param {(reason: string) => void} [config.onAuthRejected]
 * @param {typeof WebSocket} [config.NativeWebSocket]
 * @returns {typeof WebSocket}
 */
export function createTicketWebSocketClass({
  roomUuid,
  fetchTicket = requestRoomTicket,
  onAuthRejected = null,
  NativeWebSocket = typeof window !== 'undefined' ? window.WebSocket : globalThis.WebSocket,
}) {
  class TicketAuthenticatedWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    CONNECTING = 0;
    OPEN = 1;
    CLOSING = 2;
    CLOSED = 3;

    constructor(url, protocols = []) {
      this.url = url;
      this.requestedProtocols = Array.isArray(protocols)
        ? protocols.filter(Boolean)
        : protocols
          ? [protocols]
          : [];
      this._binaryType = 'blob';
      this._readyState = TicketAuthenticatedWebSocket.CONNECTING;
      this._inner = null;
      this._aborted = false;
      this._pendingClose = null;
      this._listeners = new Map();

      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;

      this._negotiateAndConnect();
    }

    get readyState() {
      return this._inner ? this._inner.readyState : this._readyState;
    }

    get bufferedAmount() {
      return this._inner ? this._inner.bufferedAmount : 0;
    }

    get protocol() {
      return this._inner ? this._inner.protocol : '';
    }

    get extensions() {
      return this._inner ? this._inner.extensions : '';
    }

    get binaryType() {
      return this._inner ? this._inner.binaryType : this._binaryType;
    }

    set binaryType(val) {
      this._binaryType = val;
      if (this._inner) {
        this._inner.binaryType = val;
      }
    }

    addEventListener(type, listener) {
      if (typeof listener !== 'function') return;
      if (!this._listeners.has(type)) {
        this._listeners.set(type, new Set());
      }
      this._listeners.get(type).add(listener);
      if (this._inner) {
        this._inner.addEventListener(type, listener);
      }
    }

    removeEventListener(type, listener) {
      if (this._listeners.has(type)) {
        this._listeners.get(type).delete(listener);
      }
      if (this._inner) {
        this._inner.removeEventListener(type, listener);
      }
    }

    _emit(type, event) {
      const propHandler = this[`on${type}`];
      if (typeof propHandler === 'function') {
        try {
          propHandler.call(this, event);
        } catch (err) {
          console.error(`[TicketWS] Error in on${type} handler:`, err);
        }
      }
      const set = this._listeners.get(type);
      if (set) {
        for (const fn of set) {
          try {
            fn.call(this, event);
          } catch (err) {
            console.error(`[TicketWS] Error in ${type} listener:`, err);
          }
        }
      }
    }

    async _negotiateAndConnect() {
      try {
        const ticketData = await fetchTicket(roomUuid);
        if (this._aborted) {
          this._readyState = TicketAuthenticatedWebSocket.CLOSED;
          return;
        }

        if (!ticketData || !ticketData.ticket) {
          throw new Error('Control Plane returned an empty connection ticket.');
        }

        const protoName = ticketData.protocol || WS_CANONICAL_PROTOCOL;
        const subprotocols = [protoName, `ticket.${ticketData.ticket}`];

        const inner = new NativeWebSocket(this.url, subprotocols);
        inner.binaryType = this._binaryType;
        this._inner = inner;

        // Replay any event listeners registered while ticket fetch was in flight
        for (const [type, set] of this._listeners.entries()) {
          for (const fn of set) {
            inner.addEventListener(type, fn);
          }
        }

        inner.onopen = (ev) => {
          this._readyState = TicketAuthenticatedWebSocket.OPEN;
          if (typeof this.onopen === 'function') {
            this.onopen.call(this, ev);
          }
        };

        inner.onmessage = (ev) => {
          if (typeof this.onmessage === 'function') {
            this.onmessage.call(this, ev);
          }
        };

        inner.onerror = (ev) => {
          if (typeof this.onerror === 'function') {
            this.onerror.call(this, ev);
          }
        };

        inner.onclose = (ev) => {
          this._readyState = TicketAuthenticatedWebSocket.CLOSED;
          if (ev && ev.code === WS_AUTH_REJECTED_CODE) {
            // Proactively rotate session token before y-websocket's next reconnect attempt
            refreshSession().catch(() => {});
            if (typeof onAuthRejected === 'function') {
              onAuthRejected(ev.reason || 'Workspace connection authorization expired.');
            }
          }
          if (typeof this.onclose === 'function') {
            this.onclose.call(this, ev);
          }
        };

        if (this._pendingClose) {
          const { code, reason } = this._pendingClose;
          inner.close(code, reason);
        }
      } catch (err) {
        if (this._aborted) {
          this._readyState = TicketAuthenticatedWebSocket.CLOSED;
          return;
        }
        this._readyState = TicketAuthenticatedWebSocket.CLOSED;
        const reason = err && err.message ? String(err.message) : 'Ticket negotiation failed';
        this._emit('error', { type: 'error', message: reason, error: err });
        this._emit('close', {
          type: 'close',
          code: WS_AUTH_REJECTED_CODE,
          reason,
          wasClean: false,
        });
      }
    }

    send(data) {
      if (!this._inner || this._inner.readyState !== TicketAuthenticatedWebSocket.OPEN) {
        throw new Error('Cannot send on WebSocket while connection is not OPEN.');
      }
      return this._inner.send(data);
    }

    close(code = 1000, reason = '') {
      this._aborted = true;
      if (this._inner) {
        this._readyState = TicketAuthenticatedWebSocket.CLOSING;
        try {
          this._inner.close(code, reason);
        } catch {
          this._readyState = TicketAuthenticatedWebSocket.CLOSED;
        }
      } else {
        this._pendingClose = { code, reason };
        this._readyState = TicketAuthenticatedWebSocket.CLOSED;
        this._emit('close', { type: 'close', code, reason, wasClean: true });
      }
    }
  }

  return TicketAuthenticatedWebSocket;
}
