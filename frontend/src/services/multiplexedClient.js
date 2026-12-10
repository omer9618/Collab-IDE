/**
 * @file services/multiplexedClient.js
 * @module services/multiplexedClient
 * @description ARCH-01 Multiplexed `/ws/v3` & `/sandbox/v3` Browser WebSocket Client.
 *
 * Integrates:
 * - SDR-01 ephemeral 60s ticket negotiation (`createTicketWebSocketClass`, zero JWTs in URLs)
 * - ARCH-01 canonical 9-byte big-endian multiplexed binary framing (Channels 0x00–0x0A)
 * - Automatic Channel 0x00 heartbeat PING/PONG loop with live RTT measurement
 * - Client-side Class 3 (> 64KB `bufferedAmount`) shedding for awareness / screencast bursts
 * - Exponential backoff with jitter (`<= 30s`) on reconnect with fresh ticket re-negotiation
 * - Per-channel and per-`(channelId, streamId)` event subscriptions with isolated error boundaries
 */

import { createTicketWebSocketClass } from './realtimeClient.js';
import { requestRoomTicket } from './api.js';
import {
  CHANNELS,
  PRIORITY,
  TUNNEL,
  BACKPRESSURE_DEFAULTS,
  getChannelMeta,
  encodeFrame,
  decodeFrame,
  encodePingFrame,
  encodePongFrame,
  decodeHeartbeatPayload,
  encodeJsonFrame,
} from './wireProtocol.js';

const DEFAULT_HEARTBEAT_INTERVAL_MS = 15000;
const DEFAULT_BASE_RECONNECT_MS = 500;
const DEFAULT_MAX_RECONNECT_MS = 30000;

/**
 * Multiplexed binary WebSocket client speaking the canonical 9-byte `collabide.v3` wire protocol.
 */
export class MultiplexedWebSocketClient {
  /**
   * @param {object} config
   * @param {string} config.url - Target WebSocket URL (e.g., `wss://host/ws/v3?roomId=<uuid>`)
   * @param {string} config.roomUuid - Target workspace room UUID
   * @param {'realtime'|'sandbox'|'both'} [config.tunnel='realtime']
   * @param {Function} [config.fetchTicket=requestRoomTicket]
   * @param {typeof WebSocket} [config.NativeWebSocket]
   * @param {number} [config.heartbeatIntervalMs=15000] - Set 0 to disable periodic heartbeat pings
   * @param {boolean} [config.autoReconnect=true]
   * @param {number} [config.dropThresholdBytes=65536]
   * @param {number} [config.pauseThresholdBytes=262144]
   * @param {Function} [config.onRtt]
   * @param {Function} [config.onStatusChange]
   * @param {Function} [config.onProtocolError]
   */
  constructor(config) {
    if (!config || !config.url || !config.roomUuid) {
      throw new Error('MultiplexedWebSocketClient requires `url` and `roomUuid`.');
    }

    this.url = config.url;
    this.roomUuid = config.roomUuid;
    this.tunnel = config.tunnel || TUNNEL.REALTIME;
    this.fetchTicket = config.fetchTicket || requestRoomTicket;
    this.NativeWebSocket = config.NativeWebSocket;
    this.heartbeatIntervalMs =
      config.heartbeatIntervalMs !== undefined ? config.heartbeatIntervalMs : DEFAULT_HEARTBEAT_INTERVAL_MS;
    this.autoReconnect = config.autoReconnect !== false;
    this.dropThresholdBytes = config.dropThresholdBytes || BACKPRESSURE_DEFAULTS.dropThresholdBytes;
    this.pauseThresholdBytes = config.pauseThresholdBytes || BACKPRESSURE_DEFAULTS.pauseThresholdBytes;
    this.onRtt = typeof config.onRtt === 'function' ? config.onRtt : null;
    this.onStatusChange = typeof config.onStatusChange === 'function' ? config.onStatusChange : null;
    this.onProtocolError = typeof config.onProtocolError === 'function' ? config.onProtocolError : null;

    this.TicketWebSocket = createTicketWebSocketClass({
      roomUuid: this.roomUuid,
      fetchTicket: this.fetchTicket,
      NativeWebSocket: this.NativeWebSocket,
    });

    this.ws = null;
    this.status = 'disconnected';
    this._destroyed = false;
    this._reconnectAttempts = 0;
    this._reconnectTimer = null;
    this._heartbeatTimer = null;
    this._pingSeq = 1;

    // Telemetry state
    this.lastRttMs = null;
    this.framesSent = 0;
    this.framesReceived = 0;
    this.framesDroppedBackpressure = 0;

    // Channel & stream handlers
    this._channelHandlers = new Map();
    this._streamHandlers = new Map();
  }

  /**
   * Registers a handler for all frames on a specific channel (`0x00`–`0x0A`).
   *
   * @param {number} channelId
   * @param {(frame: { channelId: number, streamId: number, payload: Uint8Array, meta: object }) => void} handler
   * @returns {() => void} Unsubscribe callback
   */
  onChannel(channelId, handler) {
    if (!this._channelHandlers.has(channelId)) {
      this._channelHandlers.set(channelId, new Set());
    }
    this._channelHandlers.get(channelId).add(handler);
    return () => {
      const set = this._channelHandlers.get(channelId);
      if (set) set.delete(handler);
    };
  }

  /**
   * Registers a handler scoped to a specific `(channelId, streamId)` pair (e.g., terminal tab ID or LSP server ID).
   *
   * @param {number} channelId
   * @param {number} streamId
   * @param {(frame: { channelId: number, streamId: number, payload: Uint8Array, meta: object }) => void} handler
   * @returns {() => void} Unsubscribe callback
   */
  onStream(channelId, streamId, handler) {
    const key = `${channelId}:${streamId}`;
    if (!this._streamHandlers.has(key)) {
      this._streamHandlers.set(key, new Set());
    }
    this._streamHandlers.get(key).add(handler);
    return () => {
      const set = this._streamHandlers.get(key);
      if (set) set.delete(handler);
    };
  }

  _setStatus(next) {
    if (this.status === next) return;
    this.status = next;
    if (this.onStatusChange) {
      try {
        this.onStatusChange(next);
      } catch {
        // isolate consumer callback error
      }
    }
  }

  /**
   * Opens the ticket-authenticated multiplexed WebSocket connection.
   */
  connect() {
    if (this._destroyed) return;
    this._clearTimers();
    this._setStatus('connecting');

    const socket = new this.TicketWebSocket(this.url);
    socket.binaryType = 'arraybuffer';
    this.ws = socket;

    socket.onopen = () => {
      if (this._destroyed || this.ws !== socket) return;
      this._reconnectAttempts = 0;
      this._setStatus('connected');
      this._startHeartbeat();
    };

    socket.onmessage = (event) => {
      if (this._destroyed || this.ws !== socket) return;
      this._handleIncoming(event.data);
    };

    socket.onerror = (err) => {
      if (this._destroyed || this.ws !== socket) return;
      if (this.onProtocolError) {
        this.onProtocolError({ errorCode: 'SOCKET_ERROR', error: err?.message || 'WebSocket error' });
      }
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this._stopHeartbeat();
      this.ws = null;

      if (this._destroyed) {
        this._setStatus('disconnected');
        return;
      }

      this._setStatus('reconnecting');
      if (this.autoReconnect) {
        this._scheduleReconnect();
      } else {
        this._setStatus('disconnected');
      }
    };
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    if (!this.heartbeatIntervalMs || this.heartbeatIntervalMs <= 0) return;
    this._heartbeatTimer = setInterval(() => {
      this.sendPing();
    }, this.heartbeatIntervalMs);
    if (this._heartbeatTimer && typeof this._heartbeatTimer.unref === 'function') {
      this._heartbeatTimer.unref();
    }
  }

  _stopHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this._reconnectTimer || this._destroyed) return;
    const expDelay = Math.min(
      DEFAULT_MAX_RECONNECT_MS,
      DEFAULT_BASE_RECONNECT_MS * Math.pow(2, this._reconnectAttempts)
    );
    const jitter = Math.floor(Math.random() * Math.min(1000, expDelay * 0.25));
    this._reconnectAttempts += 1;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this.connect();
    }, expDelay + jitter);
    if (this._reconnectTimer && typeof this._reconnectTimer.unref === 'function') {
      this._reconnectTimer.unref();
    }
  }

  _clearTimers() {
    this._stopHeartbeat();
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  _handleIncoming(rawData) {
    const decoded = decodeFrame(rawData, { tunnel: this.tunnel });
    if (!decoded.ok) {
      if (this.onProtocolError) this.onProtocolError(decoded);
      return;
    }

    this.framesReceived += 1;

    // Built-in Channel 0x00 Heartbeat auto-PONG + RTT telemetry
    if (decoded.channelId === CHANNELS.HEARTBEAT) {
      const hb = decodeHeartbeatPayload(decoded.payload);
      if (hb.ok) {
        if (hb.isPing) {
          const pong = encodePongFrame(hb.timestampMs, decoded.streamId);
          this._rawSend(pong);
        } else if (hb.isPong) {
          const rttMs = Math.max(0, Date.now() - hb.timestampMs);
          this.lastRttMs = rttMs;
          if (this.onRtt) {
            try {
              this.onRtt(rttMs, decoded.streamId);
            } catch {
              // isolate callback failure
            }
          }
        }
      }
    }

    const channelSet = this._channelHandlers.get(decoded.channelId);
    if (channelSet) {
      for (const fn of channelSet) {
        try {
          fn(decoded);
        } catch (err) {
          if (this.onProtocolError) {
            this.onProtocolError({ errorCode: 'HANDLER_ERROR', error: err.message, channelId: decoded.channelId });
          }
        }
      }
    }

    const streamSet = this._streamHandlers.get(`${decoded.channelId}:${decoded.streamId}`);
    if (streamSet) {
      for (const fn of streamSet) {
        try {
          fn(decoded);
        } catch (err) {
          if (this.onProtocolError) {
            this.onProtocolError({ errorCode: 'HANDLER_ERROR', error: err.message, channelId: decoded.channelId });
          }
        }
      }
    }
  }

  _rawSend(bytes) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(bytes);
      this.framesSent += 1;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Sends a Channel 0x00 binary heartbeat PING frame and returns its sequence number.
   *
   * @param {number} [timestampMs=Date.now()]
   * @returns {number|null} Sequence number sent, or null if disconnected
   */
  sendPing(timestampMs = Date.now()) {
    if (!this.ws || this.ws.readyState !== 1) return null;
    const seq = this._pingSeq >>> 0;
    this._pingSeq = (this._pingSeq + 1) >>> 0;
    const frame = encodePingFrame(timestampMs, seq);
    return this._rawSend(frame) ? seq : null;
  }

  /**
   * Sends a binary payload on any canonical channel with priority-aware client backpressure shedding.
   *
   * @param {number} channelId
   * @param {number} [streamId=0]
   * @param {Uint8Array|ArrayBuffer|string} [payload]
   * @returns {{ sent: boolean, dropped: boolean, paused: boolean, reason?: string }}
   */
  sendFrame(channelId, streamId = 0, payload = null) {
    const meta = getChannelMeta(channelId);
    if (!meta) {
      return { sent: false, dropped: true, paused: false, reason: 'unknown_channel' };
    }
    if (!this.ws || this.ws.readyState !== 1) {
      return { sent: false, dropped: true, paused: false, reason: 'socket_not_open' };
    }

    const buffered = typeof this.ws.bufferedAmount === 'number' ? this.ws.bufferedAmount : 0;
    if (meta.priority === PRIORITY.DROPPABLE && buffered > this.dropThresholdBytes) {
      this.framesDroppedBackpressure += 1;
      return { sent: false, dropped: true, paused: true, reason: 'backpressure' };
    }

    const frame = encodeFrame(channelId, streamId, payload, { tunnel: this.tunnel });
    const ok = this._rawSend(frame);
    const paused = meta.flowControlled && buffered + frame.byteLength > this.pauseThresholdBytes;
    return { sent: ok, dropped: !ok, paused };
  }

  /**
   * Sends a JSON object over a canonical wire channel (e.g., 0x03 Chat, 0x05 LSP, 0x07 Agent, 0x09 Control).
   *
   * @param {number} channelId
   * @param {number} streamId
   * @param {object} data
   * @returns {{ sent: boolean, dropped: boolean, paused: boolean, reason?: string }}
   */
  sendJson(channelId, streamId, data) {
    const meta = getChannelMeta(channelId);
    if (!meta || !this.ws || this.ws.readyState !== 1) {
      return { sent: false, dropped: true, paused: false, reason: 'socket_not_open' };
    }
    const frame = encodeJsonFrame(channelId, streamId, data, { tunnel: this.tunnel });
    const ok = this._rawSend(frame);
    return { sent: ok, dropped: !ok, paused: false };
  }

  /**
   * Cleanly shuts down the connection, cancels timers, and releases listener references.
   */
  destroy() {
    this._destroyed = true;
    this._clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // ignore close failure
      }
      this.ws = null;
    }
    this._channelHandlers.clear();
    this._streamHandlers.clear();
    this._setStatus('disconnected');
  }
}
