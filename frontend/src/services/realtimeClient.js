/**
 * @file services/realtimeClient.js
 * @module services/realtimeClient
 * @description SDR-01 & NFR-58 Client-Side Data Plane Ticket Negotiator + Native Binary `/ws/v3` Yjs Adapter.
 *
 * Implements:
 * - Fresh 60-second Control Plane ticket acquisition (`POST /api/rooms/:uuid/ticket`)
 *   before EVERY initial WebSocket connection and EVERY automatic reconnection.
 * - Subprotocol transport (`Sec-WebSocket-Protocol: collabide.v3, ticket.<JWT>`) so
 *   credentials NEVER appear in WebSocket URL query strings or proxy access logs.
 * - Optional canonical `/ws/v3` 9-byte binary framing mode (`wireMode: 'v3'`, NFR-58.1 / ARCH-01):
 *   - 100% pure binary `Uint8Array` frames (`opcode 0x2`) on typing sync — zero JSON on hot path.
 *   - Routes Yjs sync (`messageSync = 0`) over Class 1 Channel `0x01` (Guaranteed).
 *   - Routes Awareness (`messageAwareness = 1 | 3`) over Class 3 Channel `0x02` with 15 Hz coalescing
 *     and immediate client-side shedding when `bufferedAmount > 64KB` (NFR-58.3, NFR-58.4).
 *   - Auto-responds to `0x00` PING heartbeats and dispatches `0x09` Control JSON events cleanly.
 * - Graceful React unmount cancellation & `4401` / `4408` lifecycle hooks.
 */

import { requestRoomTicket, refreshSession } from './api.js';
import {
  CHANNELS,
  BACKPRESSURE_DEFAULTS,
  encodeFrame,
  decodeFrame,
  encodePongFrame,
  decodeHeartbeatPayload,
  decodeJsonPayload,
  toUint8ArrayView,
} from './wireProtocol.js';

export const WS_CANONICAL_PROTOCOL = 'collabide.v3';
export const WS_AUTH_REJECTED_CODE = 4401;
export const WS_SLOW_CONSUMER_CODE = 4408;

/**
 * Normalizes a `y-websocket` URL (e.g. `ws://host:3000/<uuid>?roomId=<uuid>` or
 * `wss://host/ws/<uuid>?roomId=<uuid>`) into the canonical `/ws/v3?roomId=<uuid>` endpoint.
 *
 * @param {string} rawUrl
 * @param {string} roomUuid
 * @returns {string}
 */
export function normalizeV3SocketUrl(rawUrl, roomUuid) {
  try {
    const parsed = new URL(rawUrl);
    parsed.pathname = '/ws/v3';
    if (roomUuid && !parsed.searchParams.get('roomId')) {
      parsed.searchParams.set('roomId', roomUuid);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Creates a WebSocket constructor class bound to a specific workspace room that transparently
 * mints a fresh 60s Data Plane ticket before opening the underlying native browser WebSocket.
 * When `wireMode: 'v3'` is set, transparently speaks the canonical 9-byte binary protocol
 * (`0x00` Heartbeat, `0x01` CRDT Sync, `0x02` Awareness @ <=15Hz, `0x09` Control) for `y-websocket`.
 *
 * @param {object} config
 * @param {string} config.roomUuid - Target workspace UUID
 * @param {(uuid: string) => Promise<{ ticket: string, protocol?: string }>} [config.fetchTicket=requestRoomTicket]
 * @param {'legacy'|'v3'} [config.wireMode='legacy']
 * @param {number} [config.awarenessMaxHz=15] - Client-side Class 3 awareness cap (10–15 Hz)
 * @param {number} [config.dropThresholdBytes=65536] - Client-side Class 3 drop watermark (64KB)
 * @param {(eventObj: object) => void} [config.onControlEvent] - Invoked for Channel 0x09 Control frames
 * @param {(reason: string) => void} [config.onAuthRejected]
 * @param {(reason: string) => void} [config.onSlowConsumer]
 * @param {typeof WebSocket} [config.NativeWebSocket]
 * @returns {typeof WebSocket}
 */
export function createTicketWebSocketClass({
  roomUuid,
  fetchTicket = requestRoomTicket,
  wireMode = 'legacy',
  awarenessMaxHz = 15,
  dropThresholdBytes = BACKPRESSURE_DEFAULTS.dropThresholdBytes,
  onControlEvent = null,
  onAuthRejected = null,
  onSlowConsumer = null,
  NativeWebSocket = typeof window !== 'undefined' ? window.WebSocket : globalThis.WebSocket,
}) {
  const isV3Wire = wireMode === 'v3';
  const clampedHz = Math.min(15, Math.max(10, Number(awarenessMaxHz) || 15));
  const awarenessIntervalMs = Math.floor(1000 / clampedHz);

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
      this.url = isV3Wire ? normalizeV3SocketUrl(url, roomUuid) : url;
      this.requestedProtocols = Array.isArray(protocols)
        ? protocols.filter(Boolean)
        : protocols
          ? [protocols]
          : [];
      this._binaryType = isV3Wire ? 'arraybuffer' : 'blob';
      this._readyState = TicketAuthenticatedWebSocket.CONNECTING;
      this._inner = null;
      this._aborted = false;
      this._pendingClose = null;
      this._listeners = new Map();

      // Client-side Class 3 awareness rate-cap coalescing state (NFR-58.3)
      this._lastAwarenessSentAt = 0;
      this._pendingAwarenessBytes = null;
      this._awarenessTimer = null;
      this.awarenessDroppedCount = 0;
      this.awarenessCoalescedCount = 0;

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
      // In legacy mode attach directly; in v3 mode `_dispatchEvent` handles demuxed delivery
      if (this._inner && !isV3Wire) {
        this._inner.addEventListener(type, listener);
      }
    }

    removeEventListener(type, listener) {
      if (this._listeners.has(type)) {
        this._listeners.get(type).delete(listener);
      }
      if (this._inner && !isV3Wire) {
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

    _clearAwarenessTimer() {
      if (this._awarenessTimer) {
        clearTimeout(this._awarenessTimer);
        this._awarenessTimer = null;
      }
      this._pendingAwarenessBytes = null;
    }

    _handleV3Incoming(inner, ev) {
      const decoded = decodeFrame(ev.data);
      if (!decoded.ok) {
        return;
      }

      // Channel 0x00: auto-reply to server PING with exact PONG (never leaks into y-websocket)
      if (decoded.channelId === CHANNELS.HEARTBEAT) {
        const hb = decodeHeartbeatPayload(decoded.payload);
        if (hb.ok && hb.isPing && inner.readyState === TicketAuthenticatedWebSocket.OPEN) {
          try {
            inner.send(encodePongFrame(hb.timestampMs, decoded.streamId));
          } catch {
            // ignore closing socket
          }
        }
        return;
      }

      // Channel 0x09: binary JSON Control plane event (role_update, room_closed, capacity, etc.)
      if (decoded.channelId === CHANNELS.CONTROL) {
        const parsed = decodeJsonPayload(decoded.payload);
        if (parsed.ok && parsed.data && typeof onControlEvent === 'function') {
          try {
            onControlEvent(parsed.data);
          } catch (err) {
            console.error('[TicketWS] Error in onControlEvent:', err);
          }
        }
        return;
      }

      // Channels 0x01 (CRDT Sync) & 0x02 (Awareness): unwrap pure Yjs Uint8Array ArrayBuffer for y-websocket
      if (decoded.channelId === CHANNELS.CRDT_SYNC || decoded.channelId === CHANNELS.AWARENESS) {
        const unwrapped = decoded.payload.buffer.slice(
          decoded.payload.byteOffset,
          decoded.payload.byteOffset + decoded.payload.byteLength
        );
        this._emit('message', { type: 'message', data: unwrapped });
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
        inner.binaryType = isV3Wire ? 'arraybuffer' : this._binaryType;
        this._inner = inner;

        // Replay any event listeners registered while ticket fetch was in flight (legacy mode only)
        if (!isV3Wire) {
          for (const [type, set] of this._listeners.entries()) {
            for (const fn of set) {
              inner.addEventListener(type, fn);
            }
          }
        }

        inner.onopen = (ev) => {
          this._readyState = TicketAuthenticatedWebSocket.OPEN;
          if (isV3Wire) {
            this._emit('open', ev);
          } else if (typeof this.onopen === 'function') {
            this.onopen.call(this, ev);
          }
        };

        inner.onmessage = (ev) => {
          if (isV3Wire) {
            this._handleV3Incoming(inner, ev);
          } else if (typeof this.onmessage === 'function') {
            this.onmessage.call(this, ev);
          }
        };

        inner.onerror = (ev) => {
          if (isV3Wire) {
            this._emit('error', ev);
          } else if (typeof this.onerror === 'function') {
            this.onerror.call(this, ev);
          }
        };

        inner.onclose = (ev) => {
          this._clearAwarenessTimer();
          this._readyState = TicketAuthenticatedWebSocket.CLOSED;
          if (ev && ev.code === WS_AUTH_REJECTED_CODE) {
            // Proactively rotate session token before y-websocket's next reconnect attempt
            refreshSession().catch(() => {});
            if (typeof onAuthRejected === 'function') {
              onAuthRejected(ev.reason || 'Workspace connection authorization expired.');
            }
          } else if (ev && ev.code === WS_SLOW_CONSUMER_CODE) {
            if (typeof onSlowConsumer === 'function') {
              onSlowConsumer(ev.reason || 'Connection reset due to slow network buffer congestion.');
            }
          }
          if (isV3Wire) {
            this._emit('close', ev);
          } else if (typeof this.onclose === 'function') {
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

    _sendV3Awareness(bytes) {
      if (!this._inner || this._inner.readyState !== TicketAuthenticatedWebSocket.OPEN) return;

      // NFR-58.4: drop Class 3 awareness immediately if socket send buffer > 64KB
      const buffered = typeof this._inner.bufferedAmount === 'number' ? this._inner.bufferedAmount : 0;
      if (buffered > dropThresholdBytes) {
        this.awarenessDroppedCount += 1;
        return;
      }

      const now = Date.now();
      const elapsed = now - this._lastAwarenessSentAt;

      if (elapsed >= awarenessIntervalMs && !this._awarenessTimer) {
        this._lastAwarenessSentAt = now;
        this._inner.send(encodeFrame(CHANNELS.AWARENESS, 0, bytes));
        return;
      }

      // NFR-58.3: coalesce rapid bursts to 10-15 Hz keeping ONLY the latest cursor state
      if (this._pendingAwarenessBytes !== null) {
        this.awarenessCoalescedCount += 1;
      }
      this._pendingAwarenessBytes = bytes.slice();

      if (!this._awarenessTimer) {
        const waitMs = Math.max(1, awarenessIntervalMs - elapsed);
        this._awarenessTimer = setTimeout(() => {
          this._awarenessTimer = null;
          const latest = this._pendingAwarenessBytes;
          this._pendingAwarenessBytes = null;
          if (!latest || !this._inner || this._inner.readyState !== TicketAuthenticatedWebSocket.OPEN) return;
          const currentBuf = typeof this._inner.bufferedAmount === 'number' ? this._inner.bufferedAmount : 0;
          if (currentBuf > dropThresholdBytes) {
            this.awarenessDroppedCount += 1;
            return;
          }
          this._lastAwarenessSentAt = Date.now();
          this._inner.send(encodeFrame(CHANNELS.AWARENESS, 0, latest));
        }, waitMs);
        if (this._awarenessTimer && typeof this._awarenessTimer.unref === 'function') {
          this._awarenessTimer.unref();
        }
      }
    }

    send(data) {
      if (!this._inner || this._inner.readyState !== TicketAuthenticatedWebSocket.OPEN) {
        throw new Error('Cannot send on WebSocket while connection is not OPEN.');
      }

      if (!isV3Wire) {
        return this._inner.send(data);
      }

      // NFR-58.1: 100% pure binary Uint8Array framing (zero JSON serialization on typing hot path)
      const bytes = toUint8ArrayView(data);
      if (!bytes || bytes.byteLength === 0) return;

      // y-websocket lib0 message types: 0 = messageSync (Class 1), 1/3 = awareness (Class 3)
      if (bytes[0] === 1 || bytes[0] === 3) {
        this._sendV3Awareness(bytes);
        return;
      }

      const framed = encodeFrame(CHANNELS.CRDT_SYNC, 0, bytes);
      return this._inner.send(framed);
    }

    close(code = 1000, reason = '') {
      this._aborted = true;
      this._clearAwarenessTimer();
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

/**
 * Convenience factory creating a canonical `/ws/v3` pure-binary Yjs WebSocket class (NFR-58.1).
 *
 * @param {object} config
 * @returns {typeof WebSocket}
 */
export function createV3BinaryYjsWebSocketClass(config) {
  return createTicketWebSocketClass({ ...config, wireMode: 'v3' });
}
