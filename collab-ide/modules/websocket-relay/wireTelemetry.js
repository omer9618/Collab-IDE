/**
 * @file modules/websocket-relay/wireTelemetry.js
 * @module modules/websocket-relay/wireTelemetry
 * @description ARCH-01 Wire Protocol Telemetry & Prometheus Exposition Collector.
 *
 * Tracks zero-allocation, O(1) bounded operational metrics for the canonical 9-byte
 * multiplexed binary wire protocol (Channels 0x00–0x0A):
 * - `collab_sync_roundtrip_latency_ms` histogram (buckets: 1..5000ms +Inf)
 * - `collab_wire_frames_total{direction,channel,priority}`
 * - `collab_wire_bytes_total{direction,channel}`
 * - `collab_wire_frames_dropped_total{channel,reason}`
 * - `collab_wire_active_v3_sockets`
 *
 * COMPLEXITY & MEMORY:
 * - Every counter & histogram update executes in O(1) time with fixed-size typed structures.
 * - Strictly bounded memory footprint (zero dynamic label cardinality explosion across 100k sockets).
 */

const RTT_HISTOGRAM_BUCKETS_MS = Object.freeze([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000]);

const KNOWN_CHANNEL_NAMES = Object.freeze([
  'heartbeat',
  'crdt_sync',
  'awareness',
  'chat',
  'pty',
  'lsp',
  'dap',
  'agent',
  'browser_cdp',
  'control',
  'vfs_rpc',
  'unknown',
]);

const KNOWN_DROP_REASONS = Object.freeze([
  'backpressure',
  'malformed',
  'wrong_tunnel',
  'oversized',
  'unauthorized',
  'rate_limit',
  'handler_error',
]);

/**
 * Bounded wire-protocol telemetry recorder supporting both JSON snapshots (for `/health`)
 * and Prometheus 0.0.4 text exposition (for `/metrics`).
 */
class WireTelemetry {
  constructor() {
    this.reset();
  }

  /**
   * Resets all counters and histogram buckets to zero (useful for isolated tests).
   */
  reset() {
    this.activeV3Sockets = 0;
    this.totalV3Connections = 0;

    // NFR-58 backpressure, coalescing & cold snapshot compression telemetry
    this.slowConsumerTerminations = 0;
    this.awarenessCoalesced = 0;
    this.flowControlPauses = 0;
    this.snapshotCompressions = { zstd: 0, gzip: 0, none: 0 };
    this.snapshotRawBytesTotal = 0;
    this.snapshotStoredBytesTotal = 0;

    // NFR-59 two-tier sync, singleflight request coalescing & debounced flusher telemetry
    this.coalescedReads = 0;
    this.upstreamLoads = 0;
    this.deltaBatchFlushes = 0;
    this.snapshotCompactions = 0;
    this.idleRoomEvictions = 0;

    // Fixed-size histogram buckets for `collab_sync_roundtrip_latency_ms`
    this.rttBucketCounts = new Float64Array(RTT_HISTOGRAM_BUCKETS_MS.length + 1); // last slot = +Inf
    this.rttSumMs = 0;
    this.rttCount = 0;
    this.rttMinMs = null;
    this.rttMaxMs = null;

    // Bounded per-channel counters (fixed 12 channel slots)
    this.channels = Object.create(null);
    for (const name of KNOWN_CHANNEL_NAMES) {
      this.channels[name] = {
        inFrames: 0,
        outFrames: 0,
        inBytes: 0,
        outBytes: 0,
        priority: 0,
      };
    }

    // Bounded drop counters: key = `${channel}|${reason}`
    this.drops = Object.create(null);
  }

  /**
   * Resolves a safe bounded channel label name.
   *
   * @param {string} channelName
   * @returns {string}
   */
  _safeChannel(channelName) {
    return Object.prototype.hasOwnProperty.call(this.channels, channelName)
      ? channelName
      : 'unknown';
  }

  /**
   * Resolves a safe bounded drop reason label.
   *
   * @param {string} reason
   * @returns {string}
   */
  _safeReason(reason) {
    return KNOWN_DROP_REASONS.includes(reason) ? reason : 'malformed';
  }

  /**
   * Tracks active v3 multiplexed WebSocket connections.
   *
   * @param {number} delta - +1 on connect, -1 on disconnect
   */
  adjustActiveV3Sockets(delta) {
    if (delta > 0) {
      this.totalV3Connections += delta;
    }
    this.activeV3Sockets = Math.max(0, this.activeV3Sockets + delta);
  }

  /**
   * Records an inbound or outbound binary wire frame in O(1).
   *
   * @param {'in'|'out'} direction
   * @param {string} channelName
   * @param {number} byteLength - Total wire bytes (header + payload)
   * @param {number} [priority=1] - Channel priority class (1|2|3)
   */
  recordFrame(direction, channelName, byteLength, priority = 1) {
    const ch = this.channels[this._safeChannel(channelName)];
    const bytes = Number.isFinite(byteLength) && byteLength > 0 ? byteLength : 0;
    if (priority) ch.priority = priority;

    if (direction === 'in') {
      ch.inFrames += 1;
      ch.inBytes += bytes;
    } else {
      ch.outFrames += 1;
      ch.outBytes += bytes;
    }
  }

  /**
   * Records a dropped or rejected wire frame in O(1).
   *
   * @param {string} channelName
   * @param {string} reason
   */
  recordDrop(channelName, reason) {
    const safeCh = this._safeChannel(channelName);
    const safeReason = this._safeReason(reason);
    const key = `${safeCh}|${safeReason}`;
    this.drops[key] = (this.drops[key] || 0) + 1;
  }

  /**
   * Records a sustained >2MB (10s) slow-consumer termination (`4408`, NFR-58.4).
   */
  recordSlowConsumerTermination() {
    this.slowConsumerTerminations += 1;
  }

  /**
   * Records a superseded Class 3 awareness frame coalesced by the 10–15 Hz cap (NFR-58.3).
   */
  recordAwarenessCoalesced() {
    this.awarenessCoalesced += 1;
  }

  /**
   * Records a Class 2 flow-control watermark pause event (NFR-58.3).
   */
  recordFlowControlPause() {
    this.flowControlPauses += 1;
  }

  /**
   * Records a cold snapshot pre-compression outcome (NFR-58.2).
   *
   * @param {'zstd'|'gzip'|'none'} algorithm
   * @param {number} rawBytes
   * @param {number} storedBytes
   */
  recordSnapshotCompression(algorithm, rawBytes, storedBytes) {
    const alg = algorithm === 'zstd' || algorithm === 'gzip' ? algorithm : 'none';
    this.snapshotCompressions[alg] += 1;
    if (Number.isFinite(rawBytes) && rawBytes > 0) this.snapshotRawBytesTotal += rawBytes;
    if (Number.isFinite(storedBytes) && storedBytes > 0) this.snapshotStoredBytesTotal += storedBytes;
  }

  /**
   * Records a Singleflight coalesced cold-load cache hit (NFR-59.4).
   */
  recordCoalescedRead() {
    this.coalescedReads += 1;
  }

  /**
   * Records an actual upstream DB cold load executed by RequestCoalescer (NFR-59.4).
   */
  recordUpstreamLoad() {
    this.upstreamLoads += 1;
  }

  /**
   * Records a 10s batched Tier-2 RoomDelta.bulkWrite flush (NFR-59.2).
   */
  recordDeltaBatchFlush() {
    this.deltaBatchFlushes += 1;
  }

  /**
   * Records an automatic or shutdown Zstd snapshot compaction (NFR-59.3, NFR-59.5).
   */
  recordSnapshotCompaction() {
    this.snapshotCompactions += 1;
  }

  /**
   * Records a 60s Tier-1 idle room RAM eviction (NFR-59.1).
   */
  recordIdleRoomEviction() {
    this.idleRoomEvictions += 1;
  }

  /**
   * Records an application-level 0x00 heartbeat RTT observation in milliseconds.
   * Clamps negative clock-skew artifacts to 0ms.
   *
   * @param {number} latencyMs
   */
  recordRttMs(latencyMs) {
    if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs)) return;
    const clamped = Math.max(0, latencyMs);

    this.rttCount += 1;
    this.rttSumMs += clamped;
    if (this.rttMinMs === null || clamped < this.rttMinMs) this.rttMinMs = clamped;
    if (this.rttMaxMs === null || clamped > this.rttMaxMs) this.rttMaxMs = clamped;

    // Cumulative Prometheus histogram bucket increment
    for (let i = 0; i < RTT_HISTOGRAM_BUCKETS_MS.length; i++) {
      if (clamped <= RTT_HISTOGRAM_BUCKETS_MS[i]) {
        this.rttBucketCounts[i] += 1;
      }
    }
    this.rttBucketCounts[RTT_HISTOGRAM_BUCKETS_MS.length] += 1; // +Inf
  }

  /**
   * Computes an approximate upper-bound percentile from the RTT histogram buckets.
   *
   * @param {number} quantile - Value in (0, 1], e.g. 0.5, 0.99
   * @returns {number}
   */
  estimateRttPercentileMs(quantile) {
    if (this.rttCount === 0) return 0;
    const target = Math.ceil(this.rttCount * quantile);
    for (let i = 0; i < RTT_HISTOGRAM_BUCKETS_MS.length; i++) {
      if (this.rttBucketCounts[i] >= target) {
        return RTT_HISTOGRAM_BUCKETS_MS[i];
      }
    }
    return this.rttMaxMs || RTT_HISTOGRAM_BUCKETS_MS[RTT_HISTOGRAM_BUCKETS_MS.length - 1];
  }

  /**
   * Returns a JSON snapshot suitable for `GET /health` and automated verification.
   *
   * @returns {object}
   */
  getSnapshot() {
    let totalFramesIn = 0;
    let totalFramesOut = 0;
    let totalBytesIn = 0;
    let totalBytesOut = 0;
    let totalDrops = 0;

    const channelSummary = {};
    for (const name of KNOWN_CHANNEL_NAMES) {
      const c = this.channels[name];
      totalFramesIn += c.inFrames;
      totalFramesOut += c.outFrames;
      totalBytesIn += c.inBytes;
      totalBytesOut += c.outBytes;
      if (c.inFrames > 0 || c.outFrames > 0) {
        channelSummary[name] = {
          inFrames: c.inFrames,
          outFrames: c.outFrames,
          inBytes: c.inBytes,
          outBytes: c.outBytes,
        };
      }
    }

    const dropsSummary = {};
    for (const [key, count] of Object.entries(this.drops)) {
      totalDrops += count;
      dropsSummary[key] = count;
    }

    return {
      protocol: 'collabide.v3',
      headerSizeBytes: 9,
      activeV3Sockets: this.activeV3Sockets,
      totalV3Connections: this.totalV3Connections,
      totals: {
        framesIn: totalFramesIn,
        framesOut: totalFramesOut,
        bytesIn: totalBytesIn,
        bytesOut: totalBytesOut,
        drops: totalDrops,
      },
      rttMs: {
        count: this.rttCount,
        avg: this.rttCount > 0 ? Number((this.rttSumMs / this.rttCount).toFixed(3)) : 0,
        min: this.rttMinMs ?? 0,
        max: this.rttMaxMs ?? 0,
        p50UpperBound: this.estimateRttPercentileMs(0.5),
        p99UpperBound: this.estimateRttPercentileMs(0.99),
      },
      channels: channelSummary,
      drops: dropsSummary,
      backpressure: {
        slowConsumerTerminations: this.slowConsumerTerminations,
        awarenessCoalesced: this.awarenessCoalesced,
        flowControlPauses: this.flowControlPauses,
      },
      snapshots: {
        compressions: { ...this.snapshotCompressions },
        rawBytesTotal: this.snapshotRawBytesTotal,
        storedBytesTotal: this.snapshotStoredBytesTotal,
        avgCompressionRatio:
          this.snapshotStoredBytesTotal > 0
            ? Number((this.snapshotRawBytesTotal / this.snapshotStoredBytesTotal).toFixed(3))
            : 1,
      },
      syncPersistence: {
        coalescedReads: this.coalescedReads,
        upstreamLoads: this.upstreamLoads,
        deltaBatchFlushes: this.deltaBatchFlushes,
        snapshotCompactions: this.snapshotCompactions,
        idleRoomEvictions: this.idleRoomEvictions,
      },
    };
  }

  /**
   * Serializes telemetry in standard Prometheus text exposition format (version 0.0.4).
   *
   * @returns {string}
   */
  toPrometheusText() {
    const lines = [];

    lines.push('# HELP collab_wire_active_v3_sockets Active WebSocket connections using the canonical 9-byte v3 wire protocol');
    lines.push('# TYPE collab_wire_active_v3_sockets gauge');
    lines.push(`collab_wire_active_v3_sockets ${this.activeV3Sockets}`);

    lines.push('# HELP collab_sync_roundtrip_latency_ms Application heartbeat & sync round-trip latency in milliseconds');
    lines.push('# TYPE collab_sync_roundtrip_latency_ms histogram');
    for (let i = 0; i < RTT_HISTOGRAM_BUCKETS_MS.length; i++) {
      lines.push(`collab_sync_roundtrip_latency_ms_bucket{le="${RTT_HISTOGRAM_BUCKETS_MS[i]}"} ${this.rttBucketCounts[i]}`);
    }
    lines.push(`collab_sync_roundtrip_latency_ms_bucket{le="+Inf"} ${this.rttBucketCounts[RTT_HISTOGRAM_BUCKETS_MS.length]}`);
    lines.push(`collab_sync_roundtrip_latency_ms_sum ${Number(this.rttSumMs.toFixed(3))}`);
    lines.push(`collab_sync_roundtrip_latency_ms_count ${this.rttCount}`);

    lines.push('# HELP collab_wire_frames_total Total canonical 9-byte binary frames processed per channel');
    lines.push('# TYPE collab_wire_frames_total counter');
    lines.push('# HELP collab_wire_bytes_total Total canonical 9-byte binary wire bytes processed per channel');
    lines.push('# TYPE collab_wire_bytes_total counter');

    for (const name of KNOWN_CHANNEL_NAMES) {
      const c = this.channels[name];
      if (c.inFrames > 0 || c.outFrames > 0) {
        const prio = c.priority || 1;
        lines.push(`collab_wire_frames_total{direction="in",channel="${name}",priority="${prio}"} ${c.inFrames}`);
        lines.push(`collab_wire_frames_total{direction="out",channel="${name}",priority="${prio}"} ${c.outFrames}`);
        lines.push(`collab_wire_bytes_total{direction="in",channel="${name}"} ${c.inBytes}`);
        lines.push(`collab_wire_bytes_total{direction="out",channel="${name}"} ${c.outBytes}`);
      }
    }

    lines.push('# HELP collab_wire_frames_dropped_total Total wire frames dropped or rejected by reason');
    lines.push('# TYPE collab_wire_frames_dropped_total counter');
    for (const [key, count] of Object.entries(this.drops)) {
      const [channel, reason] = key.split('|');
      lines.push(`collab_wire_frames_dropped_total{channel="${channel}",reason="${reason}"} ${count}`);
    }

    lines.push('# HELP collab_wire_slow_consumer_terminations_total Total sockets closed with 4408 after >2MB buffer for 10s');
    lines.push('# TYPE collab_wire_slow_consumer_terminations_total counter');
    lines.push(`collab_wire_slow_consumer_terminations_total ${this.slowConsumerTerminations}`);

    lines.push('# HELP collab_wire_awareness_coalesced_total Total Class 3 awareness frames coalesced by the 10-15 Hz cap');
    lines.push('# TYPE collab_wire_awareness_coalesced_total counter');
    lines.push(`collab_wire_awareness_coalesced_total ${this.awarenessCoalesced}`);

    lines.push('# HELP collab_wire_flow_control_pauses_total Total Class 2 flow-control watermark/credit pause events');
    lines.push('# TYPE collab_wire_flow_control_pauses_total counter');
    lines.push(`collab_wire_flow_control_pauses_total ${this.flowControlPauses}`);

    lines.push('# HELP collab_snapshot_compressions_total Total cold snapshots processed by compression algorithm');
    lines.push('# TYPE collab_snapshot_compressions_total counter');
    lines.push(`collab_snapshot_compressions_total{algorithm="zstd"} ${this.snapshotCompressions.zstd}`);
    lines.push(`collab_snapshot_compressions_total{algorithm="gzip"} ${this.snapshotCompressions.gzip}`);
    lines.push(`collab_snapshot_compressions_total{algorithm="none"} ${this.snapshotCompressions.none}`);

    lines.push('# HELP collab_sync_coalesced_reads_total Total concurrent cold-room loads deduplicated by Singleflight RequestCoalescer');
    lines.push('# TYPE collab_sync_coalesced_reads_total counter');
    lines.push(`collab_sync_coalesced_reads_total ${this.coalescedReads}`);

    lines.push('# HELP collab_sync_upstream_loads_total Total upstream cold-room database loads executed');
    lines.push('# TYPE collab_sync_upstream_loads_total counter');
    lines.push(`collab_sync_upstream_loads_total ${this.upstreamLoads}`);

    lines.push('# HELP collab_sync_delta_batch_flushes_total Total 10s batched Tier-2 RoomDelta bulkWrite flushes');
    lines.push('# TYPE collab_sync_delta_batch_flushes_total counter');
    lines.push(`collab_sync_delta_batch_flushes_total ${this.deltaBatchFlushes}`);

    lines.push('# HELP collab_sync_snapshot_compactions_total Total automatic or shutdown Zstd snapshot compactions');
    lines.push('# TYPE collab_sync_snapshot_compactions_total counter');
    lines.push(`collab_sync_snapshot_compactions_total ${this.snapshotCompactions}`);

    lines.push('# HELP collab_sync_idle_room_evictions_total Total Tier-1 hot RAM rooms evicted after 60s empty');
    lines.push('# TYPE collab_sync_idle_room_evictions_total counter');
    lines.push(`collab_sync_idle_room_evictions_total ${this.idleRoomEvictions}`);

    return lines.join('\n') + '\n';
  }
}

const defaultWireTelemetry = new WireTelemetry();

module.exports = {
  RTT_HISTOGRAM_BUCKETS_MS,
  KNOWN_CHANNEL_NAMES,
  KNOWN_DROP_REASONS,
  WireTelemetry,
  defaultWireTelemetry,
};
