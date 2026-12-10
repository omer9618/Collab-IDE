/**
 * @file modules/websocket-relay/backpressureGuard.js
 * @module modules/websocket-relay/backpressureGuard
 * @description NFR-58.3 & NFR-58.4 3-Tier Socket Backpressure Guard, Slow-Consumer Terminator (`4408`),
 *   10–15 Hz Awareness Rate-Cap Coalescer, and Class 2 Flow-Control Credit Window.
 *
 * Implements SRS v3.2 NFR-58.3 & NFR-58.4 verbatim:
 * - **Class 1 (Guaranteed):** CRDT deltas (`0x01`), Control (`0x09`), Chat (`0x03`), Heartbeat (`0x00`) — NEVER dropped.
 * - **Class 2 (Flow-Controlled):** PTY (`0x04`), LSP (`0x05`), DAP (`0x06`), Agent (`0x07`), VFS (`0x0A`) —
 *   window-credit flow-controlled (`256KB` default window) with pause/resume signaling.
 * - **Class 3 (Transient / Droppable):** Awareness/cursors (`0x02`), Browser CDP (`0x08`) —
 *   capped at 10–15 Hz via latest-state coalescing and **dropped immediately** whenever `ws.bufferedAmount > 65536` (64KB).
 * - **Slow-Consumer Circuit Breaker (`4408 Slow Consumer`):** If `ws.bufferedAmount > 2097152` (2MB) continuously
 *   for 10 seconds, the zombie socket is cleanly closed with RFC 6455 code `4408` to protect pod RSS.
 *
 * COMPLEXITY & MEMORY:
 * - Every check is O(1); socket metadata stored in `WeakMap` + bounded tracked set removed immediately on disconnect.
 * - Background watchdog sweep interval uses `.unref()` so tests and graceful shutdown never hang.
 */

const WebSocket = require('ws');
const { PRIORITY, resolveWireConfig } = require('./wireProtocol');
const { defaultWireTelemetry } = require('./wireTelemetry');

const SLOW_CONSUMER_CLOSE_CODE = 4408;
const SLOW_CONSUMER_REASON = 'Slow Consumer: socket send buffer exceeded 2MB continuously.';
const DEFAULT_SLOW_CONSUMER_WINDOW_MS = 10 * 1000; // 10 seconds per NFR-58.4
const DEFAULT_AWARENESS_MAX_HZ = 15; // 10–15 Hz per NFR-58.3 & SDR-09
const MIN_AWARENESS_HZ = 10;
const MAX_AWARENESS_HZ = 15;
const DEFAULT_FLOW_WINDOW_BYTES = 256 * 1024; // 256KB Class 2 credit window

/**
 * Resolves NFR-58 backpressure & rate-cap parameters from environment variables.
 *
 * @param {object} [env=process.env]
 * @returns {{
 *   dropThresholdBytes: number,
 *   pauseThresholdBytes: number,
 *   killThresholdBytes: number,
 *   sustainedKillWindowMs: number,
 *   awarenessMaxHz: number,
 *   awarenessMinIntervalMs: number,
 *   flowWindowBytes: number
 * }}
 */
function resolveBackpressureConfig(env = process.env) {
  const wireCfg = resolveWireConfig(env);
  const parsePosInt = (val, fallback) => {
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

  const rawHz = parsePosInt(env.WS_V3_AWARENESS_MAX_HZ, DEFAULT_AWARENESS_MAX_HZ);
  const awarenessMaxHz = Math.min(MAX_AWARENESS_HZ, Math.max(MIN_AWARENESS_HZ, rawHz));

  return {
    dropThresholdBytes: wireCfg.dropThresholdBytes, // 65536 (64KB)
    pauseThresholdBytes: wireCfg.pauseThresholdBytes, // 262144 (256KB)
    killThresholdBytes: wireCfg.killThresholdBytes, // 2097152 (2MB)
    sustainedKillWindowMs: parsePosInt(env.WS_V3_SLOW_CONSUMER_WINDOW_MS, DEFAULT_SLOW_CONSUMER_WINDOW_MS),
    awarenessMaxHz,
    awarenessMinIntervalMs: Math.floor(1000 / awarenessMaxHz),
    flowWindowBytes: parsePosInt(env.WS_V3_FLOW_WINDOW_BYTES, DEFAULT_FLOW_WINDOW_BYTES),
  };
}

/**
 * Per-socket 3-tier backpressure monitor & sustained >2MB (10s) `4408 Slow Consumer` terminator.
 */
class SocketBackpressureGuard {
  /**
   * @param {object} [options={}]
   * @param {object} [options.config]
   * @param {import('./wireTelemetry').WireTelemetry} [options.telemetry]
   * @param {number} [options.sweepIntervalMs=1000] - Periodic watchdog sweep interval (0 to disable timer)
   * @param {(ws: WebSocket, stats: object) => void} [options.onSlowConsumer]
   */
  constructor(options = {}) {
    this.config = options.config || resolveBackpressureConfig();
    this.telemetry = options.telemetry !== undefined ? options.telemetry : defaultWireTelemetry;
    this.onSlowConsumer = typeof options.onSlowConsumer === 'function' ? options.onSlowConsumer : null;

    this._trackedSockets = new Set();
    this._state = new WeakMap();
    this._sweepTimer = null;

    const sweepMs = options.sweepIntervalMs !== undefined ? options.sweepIntervalMs : 1000;
    if (sweepMs > 0) {
      this._sweepTimer = setInterval(() => this.sweep(Date.now()), sweepMs);
      if (this._sweepTimer.unref) this._sweepTimer.unref();
    }
  }

  /**
   * Registers a socket for sustained high-water watchdog monitoring.
   *
   * @param {WebSocket} ws
   * @param {{ onTerminate?: (ws: WebSocket) => void }} [hooks={}]
   */
  track(ws, hooks = {}) {
    if (!ws) return;
    this._trackedSockets.add(ws);
    if (!this._state.has(ws)) {
      this._state.set(ws, {
        highWaterSince: null,
        terminated: false,
        droppedClass3: 0,
        pausedClass2: 0,
        onTerminate: typeof hooks.onTerminate === 'function' ? hooks.onTerminate : null,
      });
    }
  }

  /**
   * Unregisters a disconnected socket cleanly.
   *
   * @param {WebSocket} ws
   */
  untrack(ws) {
    if (!ws) return;
    this._trackedSockets.delete(ws);
  }

  /**
   * Reads per-socket backpressure state (auto-initializes if untracked).
   *
   * @param {WebSocket} ws
   * @returns {object}
   */
  _getState(ws) {
    let st = this._state.get(ws);
    if (!st) {
      st = {
        highWaterSince: null,
        terminated: false,
        droppedClass3: 0,
        pausedClass2: 0,
        onTerminate: null,
      };
      this._state.set(ws, st);
    }
    return st;
  }

  /**
   * Terminates a sustained slow consumer socket cleanly with RFC 6455 close code `4408`.
   *
   * @param {WebSocket} ws
   * @param {object} st
   * @param {number} bufferedBytes
   * @param {number} durationMs
   */
  _terminateSlowConsumer(ws, st, bufferedBytes, durationMs) {
    if (st.terminated) return;
    st.terminated = true;
    this._trackedSockets.delete(ws);

    if (this.telemetry && typeof this.telemetry.recordSlowConsumerTermination === 'function') {
      this.telemetry.recordSlowConsumerTermination();
    }

    const stats = {
      code: SLOW_CONSUMER_CLOSE_CODE,
      bufferedBytes,
      durationMs,
      droppedClass3: st.droppedClass3,
    };

    try {
      if (typeof ws.close === 'function') {
        ws.close(SLOW_CONSUMER_CLOSE_CODE, SLOW_CONSUMER_REASON);
      }
    } catch {
      // ignore close failure on already-dying socket
    }

    // Hard terminate fallback if the stalled peer ignores the close frame
    if (typeof ws.terminate === 'function') {
      const killTimer = setTimeout(() => {
        try {
          ws.terminate();
        } catch {
          // ignore
        }
      }, 250);
      if (killTimer.unref) killTimer.unref();
    }

    if (st.onTerminate) {
      try {
        st.onTerminate(ws, stats);
      } catch {
        // isolate cleanup hook error
      }
    }
    if (this.onSlowConsumer) {
      try {
        this.onSlowConsumer(ws, stats);
      } catch {
        // isolate observer error
      }
    }
  }

  /**
   * Evaluates socket backpressure state BEFORE writing a frame of `priority` (Class 1 / 2 / 3).
   *
   * @param {WebSocket} ws
   * @param {number} priority - PRIORITY.GUARANTEED (1) | FLOW_CONTROLLED (2) | DROPPABLE (3)
   * @param {number} [nowMs=Date.now()]
   * @returns {{
   *   action: 'send'|'send_paused'|'drop'|'terminate',
   *   paused: boolean,
   *   reason?: string,
   *   code?: number,
   *   bufferedAmount: number
   * }}
   */
  evaluate(ws, priority, nowMs = Date.now()) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return { action: 'drop', paused: false, reason: 'socket_not_open', bufferedAmount: 0 };
    }

    const st = this._getState(ws);
    if (st.terminated) {
      return { action: 'terminate', paused: true, reason: 'slow_consumer', code: SLOW_CONSUMER_CLOSE_CODE, bufferedAmount: 0 };
    }

    const buffered = typeof ws.bufferedAmount === 'number' ? ws.bufferedAmount : 0;

    // ── 1. NFR-58.4 Sustained > 2MB (10s) Slow-Consumer Watchdog ─────────────
    if (buffered > this.config.killThresholdBytes) {
      if (st.highWaterSince === null) {
        st.highWaterSince = nowMs;
      } else if (nowMs - st.highWaterSince >= this.config.sustainedKillWindowMs) {
        this._terminateSlowConsumer(ws, st, buffered, nowMs - st.highWaterSince);
        return {
          action: 'terminate',
          paused: true,
          reason: 'slow_consumer',
          code: SLOW_CONSUMER_CLOSE_CODE,
          bufferedAmount: buffered,
        };
      }
    } else {
      // Brief spike recovered cleanly before 10s window — reset watchdog
      st.highWaterSince = null;
    }

    // ── 2. NFR-58.4 Class 3 Immediate Shedding (> 64KB) ──────────────────────
    if (priority === PRIORITY.DROPPABLE && buffered > this.config.dropThresholdBytes) {
      st.droppedClass3 += 1;
      return {
        action: 'drop',
        paused: true,
        reason: 'backpressure',
        bufferedAmount: buffered,
      };
    }

    // ── 3. NFR-58.3 Class 2 Flow-Control Watermark (> 256KB) ─────────────────
    if (priority === PRIORITY.FLOW_CONTROLLED && buffered > this.config.pauseThresholdBytes) {
      st.pausedClass2 += 1;
      if (this.telemetry && typeof this.telemetry.recordFlowControlPause === 'function') {
        this.telemetry.recordFlowControlPause();
      }
      return {
        action: 'send_paused',
        paused: true,
        bufferedAmount: buffered,
      };
    }

    // ── 4. Class 1 Guaranteed Delivery (Never Dropped Unless Terminated) ─────
    return {
      action: 'send',
      paused: false,
      bufferedAmount: buffered,
    };
  }

  /**
   * Sweeps all tracked sockets to catch idle zombie consumers stuck > 2MB for >= 10s.
   *
   * @param {number} [nowMs=Date.now()]
   * @returns {number} Number of slow consumers terminated in this sweep
   */
  sweep(nowMs = Date.now()) {
    let terminatedCount = 0;
    for (const ws of Array.from(this._trackedSockets)) {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        this._trackedSockets.delete(ws);
        continue;
      }
      const st = this._getState(ws);
      const buffered = typeof ws.bufferedAmount === 'number' ? ws.bufferedAmount : 0;

      if (buffered > this.config.killThresholdBytes) {
        if (st.highWaterSince === null) {
          st.highWaterSince = nowMs;
        } else if (nowMs - st.highWaterSince >= this.config.sustainedKillWindowMs) {
          this._terminateSlowConsumer(ws, st, buffered, nowMs - st.highWaterSince);
          terminatedCount += 1;
        }
      } else {
        st.highWaterSince = null;
      }
    }
    return terminatedCount;
  }

  /**
   * Returns current watchdog diagnostics for tests and observability.
   *
   * @param {WebSocket} ws
   * @returns {object|null}
   */
  getSocketState(ws) {
    return this._state.get(ws) || null;
  }

  /**
   * Stops the watchdog timer and clears tracked sockets.
   */
  destroy() {
    if (this._sweepTimer) {
      clearInterval(this._sweepTimer);
      this._sweepTimer = null;
    }
    this._trackedSockets.clear();
  }
}

/**
 * Class 3 Awareness Rate-Cap Coalescer (NFR-58.3, SDR-09: strictly capped at 10–15 Hz).
 *
 * When a sender emits cursor/selection bursts faster than `maxHz` (e.g. 60–120 Hz mouse move),
 * this coalescer forwards the first frame immediately, retains ONLY the single latest pending
 * payload during the cooldown window (dropping obsolete intermediate states), and flushes it
 * once the interval expires. Memory per sender is strictly O(1).
 */
class AwarenessRateLimiter {
  /**
   * @param {object} [options={}]
   * @param {number} [options.maxHz=15] - Clamped to [10, 15] Hz per NFR-58.3
   * @param {import('./wireTelemetry').WireTelemetry} [options.telemetry]
   */
  constructor(options = {}) {
    const rawHz = Number.isFinite(options.maxHz) ? options.maxHz : DEFAULT_AWARENESS_MAX_HZ;
    this.maxHz = Math.min(MAX_AWARENESS_HZ, Math.max(MIN_AWARENESS_HZ, rawHz));
    this.minIntervalMs = Math.floor(1000 / this.maxHz);
    this.telemetry = options.telemetry !== undefined ? options.telemetry : defaultWireTelemetry;
    this._buckets = new WeakMap();
    this._activeTimers = new Set();
  }

  /**
   * Submits an incoming Class 3 awareness frame for a sender.
   * Either invokes `flushFn(payload)` immediately or schedules a single coalesced flush.
   *
   * @param {object} senderKey - WebSocket or sender object key
   * @param {Buffer|Uint8Array} payload - Latest binary awareness payload
   * @param {(payload: Buffer|Uint8Array) => void} flushFn - Relay callback
   * @param {number} [nowMs=Date.now()]
   * @returns {{ immediate: boolean, coalesced: boolean }}
   */
  submit(senderKey, payload, flushFn, nowMs = Date.now()) {
    let bucket = this._buckets.get(senderKey);
    if (!bucket) {
      bucket = { lastSentAt: 0, pendingPayload: null, timer: null };
      this._buckets.set(senderKey, bucket);
    }

    const elapsed = nowMs - bucket.lastSentAt;
    if (elapsed >= this.minIntervalMs && !bucket.timer) {
      bucket.lastSentAt = nowMs;
      flushFn(payload);
      return { immediate: true, coalesced: false };
    }

    // Overwrite stale pending payload with latest state (O(1) bounded memory)
    if (bucket.pendingPayload !== null && this.telemetry && typeof this.telemetry.recordAwarenessCoalesced === 'function') {
      this.telemetry.recordAwarenessCoalesced();
    }
    bucket.pendingPayload = payload;

    if (!bucket.timer) {
      const waitMs = Math.max(1, this.minIntervalMs - elapsed);
      bucket.timer = setTimeout(() => {
        this._activeTimers.delete(bucket.timer);
        bucket.timer = null;
        const latest = bucket.pendingPayload;
        bucket.pendingPayload = null;
        if (latest !== null) {
          bucket.lastSentAt = Date.now();
          flushFn(latest);
        }
      }, waitMs);
      if (bucket.timer.unref) bucket.timer.unref();
      this._activeTimers.add(bucket.timer);
    }

    return { immediate: false, coalesced: true };
  }

  /**
   * Cancels any pending coalesced flush timer for a disconnecting sender.
   *
   * @param {object} senderKey
   */
  clearSender(senderKey) {
    const bucket = this._buckets.get(senderKey);
    if (bucket && bucket.timer) {
      clearTimeout(bucket.timer);
      this._activeTimers.delete(bucket.timer);
      bucket.timer = null;
      bucket.pendingPayload = null;
    }
  }

  /**
   * Clears all active flush timers (called on room destroy).
   */
  destroy() {
    for (const t of this._activeTimers) {
      clearTimeout(t);
    }
    this._activeTimers.clear();
  }
}

/**
 * Class 2 Window-Credit Flow Control Manager (NFR-58.3: PTY `0x04`, Agent `0x07`, LSP/DAP/VFS).
 * Prevents high-throughput sandbox output from overwhelming slow browser clients.
 */
class FlowControlWindow {
  /**
   * @param {object} [options={}]
   * @param {number} [options.windowBytes=262144] - Initial byte credits per stream (256KB)
   * @param {import('./wireTelemetry').WireTelemetry} [options.telemetry]
   */
  constructor(options = {}) {
    this.windowBytes = Number.isFinite(options.windowBytes) && options.windowBytes > 0
      ? options.windowBytes
      : DEFAULT_FLOW_WINDOW_BYTES;
    this.telemetry = options.telemetry !== undefined ? options.telemetry : defaultWireTelemetry;
    this._streams = new Map();
  }

  _key(channelId, streamId) {
    return `${channelId}:${streamId}`;
  }

  _getStream(channelId, streamId) {
    const k = this._key(channelId, streamId);
    let st = this._streams.get(k);
    if (!st) {
      st = { credits: this.windowBytes, paused: false, onResume: null };
      this._streams.set(k, st);
    }
    return st;
  }

  /**
   * Deducts `byteLength` credits when sending a Class 2 frame.
   *
   * @param {number} channelId
   * @param {number} streamId
   * @param {number} byteLength
   * @returns {{ allowed: boolean, paused: boolean, remainingCredits: number }}
   */
  consume(channelId, streamId, byteLength) {
    const st = this._getStream(channelId, streamId);
    const cost = Math.max(0, Number(byteLength) || 0);
    if (st.credits <= 0) {
      st.paused = true;
      if (this.telemetry && typeof this.telemetry.recordFlowControlPause === 'function') {
        this.telemetry.recordFlowControlPause();
      }
      return { allowed: false, paused: true, remainingCredits: 0 };
    }
    st.credits = Math.max(0, st.credits - cost);
    if (st.credits === 0) {
      st.paused = true;
      if (this.telemetry && typeof this.telemetry.recordFlowControlPause === 'function') {
        this.telemetry.recordFlowControlPause();
      }
    }
    return { allowed: true, paused: st.paused, remainingCredits: st.credits };
  }

  /**
   * Replenishes byte credits upon receiving a client `flow_credit` control acknowledgement.
   * Automatically triggers the `onResume` callback if the stream was previously paused.
   *
   * @param {number} channelId
   * @param {number} streamId
   * @param {number} ackBytes
   * @returns {{ resumed: boolean, remainingCredits: number }}
   */
  replenish(channelId, streamId, ackBytes) {
    const st = this._getStream(channelId, streamId);
    const add = Math.max(0, Number(ackBytes) || 0);
    st.credits = Math.min(this.windowBytes, st.credits + add);
    const wasPaused = st.paused;
    if (wasPaused && st.credits > 0) {
      st.paused = false;
      if (typeof st.onResume === 'function') {
        try {
          st.onResume({ channelId, streamId, remainingCredits: st.credits });
        } catch {
          // isolate producer callback failure
        }
      }
      return { resumed: true, remainingCredits: st.credits };
    }
    return { resumed: false, remainingCredits: st.credits };
  }

  /**
   * Registers a resume callback for a paused Class 2 stream producer.
   *
   * @param {number} channelId
   * @param {number} streamId
   * @param {Function} onResume
   */
  setResumeHandler(channelId, streamId, onResume) {
    const st = this._getStream(channelId, streamId);
    st.onResume = typeof onResume === 'function' ? onResume : null;
  }

  /**
   * Removes stream state cleanly on stream close.
   *
   * @param {number} channelId
   * @param {number} streamId
   */
  deleteStream(channelId, streamId) {
    this._streams.delete(this._key(channelId, streamId));
  }

  clear() {
    this._streams.clear();
  }
}

module.exports = {
  SLOW_CONSUMER_CLOSE_CODE,
  SLOW_CONSUMER_REASON,
  DEFAULT_SLOW_CONSUMER_WINDOW_MS,
  DEFAULT_AWARENESS_MAX_HZ,
  MIN_AWARENESS_HZ,
  MAX_AWARENESS_HZ,
  DEFAULT_FLOW_WINDOW_BYTES,
  resolveBackpressureConfig,
  SocketBackpressureGuard,
  AwarenessRateLimiter,
  FlowControlWindow,
};
