/**
 * @file services/requestCoalescer.js
 * @module services/requestCoalescer
 * @description NFR-59.4 / SDR-08.3 Singleflight Request Coalescer (Anti-Stampede Guard).
 *
 * Patterned after Discord's Rust Request Coalescer & Go's `singleflight`:
 * When N simultaneous collaborators join a cold room (e.g. 2,000 students at lecture start),
 * `RequestCoalescer.do(key, loaderFn)` guarantees that ONLY 1 upstream MongoDB / S3 read
 * executes while the other (N - 1) concurrent callers await the exact same in-flight Promise.
 *
 * RESILIENCE GUARANTEES:
 * - Guaranteed `inFlight.delete(key)` cleanup in `finally` on both fulfillment and rejection
 *   (transient upstream failures never poison subsequent retry attempts).
 * - Optional per-flight watchdog timeout (`timeoutMs`) so a stalled DB socket cannot deadlock
 *   future callers indefinitely.
 * - O(1) lookup, strictly bounded memory (`inFlight.size <= distinct concurrent cold loads`).
 */

/**
 * Singleflight coalescer deduplicating concurrent async loads by string key.
 */
class RequestCoalescer {
  /**
   * @param {object} [options={}]
   * @param {number} [options.timeoutMs=0] - Optional per-load timeout in ms (0 = disabled)
   * @param {import('../modules/websocket-relay/wireTelemetry').WireTelemetry|null} [options.telemetry=null]
   */
  constructor(options = {}) {
    this.timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 0;
    this.telemetry = options.telemetry || null;

    /** @type {Map<string, Promise<any>>} */
    this.inFlight = new Map();

    // O(1) diagnostics
    this.totalRequests = 0;
    this.upstreamExecutions = 0;
    this.coalescedHits = 0;
    this.errors = 0;
  }

  /**
   * Executes `loaderFn()` once per unique `key` across all concurrent overlapping callers.
   *
   * @template T
   * @param {string} key - Deterministic deduplication key (e.g., `roomUuid`)
   * @param {() => Promise<T>} loaderFn - Async upstream fetch function
   * @returns {Promise<T>}
   */
  do(key, loaderFn) {
    if (typeof key !== 'string' || key.length === 0) {
      return Promise.reject(new TypeError('RequestCoalescer.do requires a non-empty string key.'));
    }
    if (typeof loaderFn !== 'function') {
      return Promise.reject(new TypeError('RequestCoalescer.do requires a loader function.'));
    }

    this.totalRequests += 1;

    const existing = this.inFlight.get(key);
    if (existing) {
      this.coalescedHits += 1;
      if (this.telemetry && typeof this.telemetry.recordCoalescedRead === 'function') {
        this.telemetry.recordCoalescedRead();
      }
      return existing;
    }

    this.upstreamExecutions += 1;
    if (this.telemetry && typeof this.telemetry.recordUpstreamLoad === 'function') {
      this.telemetry.recordUpstreamLoad();
    }

    let timeoutHandle = null;
    const runPromise = (async () => {
      try {
        if (this.timeoutMs > 0) {
          const timeoutPromise = new Promise((_, reject) => {
            timeoutHandle = setTimeout(() => {
              reject(new Error(`SINGLEFLIGHT_TIMEOUT: Coalesced load for "${key}" exceeded ${this.timeoutMs}ms.`));
            }, this.timeoutMs);
          });
          return await Promise.race([Promise.resolve().then(() => loaderFn()), timeoutPromise]);
        }
        return await loaderFn();
      } catch (err) {
        this.errors += 1;
        throw err;
      } finally {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
          timeoutHandle = null;
        }
        if (this.inFlight.get(key) === runPromise) {
          this.inFlight.delete(key);
        }
      }
    })();

    this.inFlight.set(key, runPromise);
    return runPromise;
  }

  /**
   * Evicts an in-flight key so subsequent callers initiate a fresh load
   * (useful during explicit room deletion or snapshot restore).
   *
   * @param {string} key
   * @returns {boolean}
   */
  forget(key) {
    return this.inFlight.delete(key);
  }

  /**
   * Returns live Singleflight telemetry snapshot.
   *
   * @returns {{ totalRequests: number, upstreamExecutions: number, coalescedHits: number, inFlightCount: number, errors: number }}
   */
  getStats() {
    return {
      totalRequests: this.totalRequests,
      upstreamExecutions: this.upstreamExecutions,
      coalescedHits: this.coalescedHits,
      inFlightCount: this.inFlight.size,
      errors: this.errors,
    };
  }
}

module.exports = {
  RequestCoalescer,
};
