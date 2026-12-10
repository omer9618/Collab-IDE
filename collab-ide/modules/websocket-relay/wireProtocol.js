/**
 * @file modules/websocket-relay/wireProtocol.js
 * @module modules/websocket-relay/wireProtocol
 * @description ARCH-01 Canonical 9-Byte Multiplexed Binary Wire Protocol & Frame Codec (Channels 0x00–0x0A).
 *
 * Implements SRS v3.2 Section 9.4 verbatim:
 *
 *   +---------------+--------------------+--------------------+--------------------------+
 *   | Byte 0 (1 B)  | Bytes 1..4 (4 B)   | Bytes 5..8 (4 B)   | Bytes 9..(9+N-1) (N B)   |
 *   | channelId (u8)| streamId (u32 BE)  | payloadLen (u32 BE)| binary / utf8 payload    |
 *   +---------------+--------------------+--------------------+--------------------------+
 *
 * DESIGN & PERFORMANCE CHARACTERISTICS:
 * - Encoding allocates a single contiguous Buffer (`Buffer.allocUnsafe(9 + N)`), writing the
 *   9-byte big-endian header in 3 native integer ops and copying payload once (`O(N)`).
 * - Decoding is **zero-copy** via `Buffer.prototype.subarray` (`O(1)` time, zero payload copy).
 * - Strict bounds, channel-range, tunnel-isolation, prototype-pollution, and payload-cap guards
 *   treat all incoming wire bytes as hostile.
 * - Priority-aware socket transmission honors SRS v3.2 3-tier backpressure semantics:
 *   - Class 1 (Guaranteed): 0x00 Heartbeat, 0x01 CRDT Sync, 0x03 Chat, 0x09 Control
 *   - Class 2 (Flow-Controlled): 0x04 PTY, 0x05 LSP, 0x06 DAP, 0x07 Agent, 0x0A VFS/ExtHost RPC
 *   - Class 3 (Droppable > 64KB): 0x02 Awareness, 0x08 Browser CDP Screencast
 * - Dual-profile aware (`demo` vs `benchmark`/`prod`) via environment-configurable limits.
 */

const WebSocket = require('ws');
const { defaultWireTelemetry } = require('./wireTelemetry');

const WIRE_HEADER_SIZE = 9;
const WIRE_PROTOCOL_VERSION = 'collabide.v3';
const MAX_UINT32 = 0xffffffff;
const MAX_BATCH_FRAMES = 4096;

/**
 * Priority classes governing backpressure shedding & flow control (SRS v3.2 Section 9.4, NFR-58).
 */
const PRIORITY = Object.freeze({
  GUARANTEED: 1,
  FLOW_CONTROLLED: 2,
  DROPPABLE: 3,
});

/**
 * Tunnel isolation domains (`realtime` = /ws/v3, `sandbox` = /sandbox/v3, `both` = shared).
 */
const TUNNEL = Object.freeze({
  BOTH: 'both',
  REALTIME: 'realtime',
  SANDBOX: 'sandbox',
});

/**
 * Heartbeat sub-types carried in byte 0 of Channel 0x00 payload.
 */
const HEARTBEAT_KIND = Object.freeze({
  PING: 0x01,
  PONG: 0x02,
});

/**
 * Canonical channel registry (Channels 0x00 – 0x0A).
 */
const CHANNELS = Object.freeze({
  HEARTBEAT: 0x00,
  CRDT_SYNC: 0x01,
  AWARENESS: 0x02,
  CHAT: 0x03,
  PTY: 0x04,
  LSP: 0x05,
  DAP: 0x06,
  AGENT: 0x07,
  BROWSER_CDP: 0x08,
  CONTROL: 0x09,
  VFS_RPC: 0x0a,
});

const MAX_CHANNEL_ID = CHANNELS.VFS_RPC;

/**
 * Resolves deployment profile and bounded payload/backpressure thresholds.
 * Supports both Profile A (Hetzner/Local Demo) and Profile B (AWS EKS 100k Benchmark/Prod).
 *
 * @param {object} [env=process.env]
 * @returns {{
 *   profile: string,
 *   perMessageDeflate: boolean,
 *   maxRealtimePayloadBytes: number,
 *   maxSandboxPayloadBytes: number,
 *   dropThresholdBytes: number,
 *   pauseThresholdBytes: number,
 *   killThresholdBytes: number
 * }}
 */
function resolveWireConfig(env = process.env) {
  const rawProfile = String(env.DEPLOYMENT_PROFILE || 'demo').trim().toLowerCase();
  const profile = rawProfile === 'benchmark' || rawProfile === 'prod' || rawProfile === 'production'
    ? rawProfile
    : 'demo';

  // SRS v3.2 Section 9.4 mandates `perMessageDeflate: false` on /ws/v3 and /sandbox/v3.
  const perMessageDeflate = env.WS_PER_MESSAGE_DEFLATE === 'true';

  const parsePositiveInt = (val, fallback) => {
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

  return {
    profile,
    perMessageDeflate,
    maxRealtimePayloadBytes: parsePositiveInt(env.WS_V3_MAX_REALTIME_PAYLOAD_BYTES, 512 * 1024), // 512KB
    maxSandboxPayloadBytes: parsePositiveInt(env.WS_V3_MAX_SANDBOX_PAYLOAD_BYTES, 4 * 1024 * 1024), // 4MB (CDP/VFS)
    dropThresholdBytes: parsePositiveInt(env.WS_V3_DROP_THRESHOLD_BYTES, 64 * 1024), // 64KB (Class 3 drop)
    pauseThresholdBytes: parsePositiveInt(env.WS_V3_PAUSE_THRESHOLD_BYTES, 256 * 1024), // 256KB (Class 2 pause)
    killThresholdBytes: parsePositiveInt(env.WS_V3_KILL_THRESHOLD_BYTES, 2 * 1024 * 1024), // 2MB (slow consumer cap)
  };
}

/**
 * Authoritative metadata table indexed directly by `channelId` (O(1) array lookup).
 */
const CHANNEL_META_LIST = Object.freeze([
  Object.freeze({
    id: CHANNELS.HEARTBEAT,
    hex: '0x00',
    name: 'heartbeat',
    tunnel: TUNNEL.BOTH,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    wireFormat: 'binary-heartbeat',
    defaultMaxPayloadBytes: 64,
    requiredCapability: null,
  }),
  Object.freeze({
    id: CHANNELS.CRDT_SYNC,
    hex: '0x01',
    name: 'crdt_sync',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    wireFormat: 'yjs-lib0',
    defaultMaxPayloadBytes: 512 * 1024,
    requiredCapability: 'crdt:read',
  }),
  Object.freeze({
    id: CHANNELS.AWARENESS,
    hex: '0x02',
    name: 'awareness',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.DROPPABLE,
    droppable: true,
    flowControlled: false,
    wireFormat: 'awareness-lib0',
    defaultMaxPayloadBytes: 64 * 1024,
    requiredCapability: 'crdt:read',
  }),
  Object.freeze({
    id: CHANNELS.CHAT,
    hex: '0x03',
    name: 'chat',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    wireFormat: 'json-or-msgpack',
    defaultMaxPayloadBytes: 128 * 1024,
    requiredCapability: 'chat:send',
  }),
  Object.freeze({
    id: CHANNELS.PTY,
    hex: '0x04',
    name: 'pty',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    wireFormat: 'raw-pty-ansi',
    defaultMaxPayloadBytes: 256 * 1024,
    requiredCapability: 'pty:attach',
  }),
  Object.freeze({
    id: CHANNELS.LSP,
    hex: '0x05',
    name: 'lsp',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    wireFormat: 'json-rpc-2.0',
    defaultMaxPayloadBytes: 2 * 1024 * 1024,
    requiredCapability: 'crdt:read',
  }),
  Object.freeze({
    id: CHANNELS.DAP,
    hex: '0x06',
    name: 'dap',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    wireFormat: 'json-rpc-2.0',
    defaultMaxPayloadBytes: 1024 * 1024,
    requiredCapability: 'pty:attach',
  }),
  Object.freeze({
    id: CHANNELS.AGENT,
    hex: '0x07',
    name: 'agent',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    wireFormat: 'agent-event-json',
    defaultMaxPayloadBytes: 2 * 1024 * 1024,
    requiredCapability: 'agent:view',
  }),
  Object.freeze({
    id: CHANNELS.BROWSER_CDP,
    hex: '0x08',
    name: 'browser_cdp',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.DROPPABLE,
    droppable: true,
    flowControlled: false,
    wireFormat: 'binary-webp-or-json',
    defaultMaxPayloadBytes: 4 * 1024 * 1024,
    requiredCapability: 'agent:view',
  }),
  Object.freeze({
    id: CHANNELS.CONTROL,
    hex: '0x09',
    name: 'control',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    wireFormat: 'control-json',
    defaultMaxPayloadBytes: 256 * 1024,
    requiredCapability: null,
  }),
  Object.freeze({
    id: CHANNELS.VFS_RPC,
    hex: '0x0A',
    name: 'vfs_rpc',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    wireFormat: 'msgpack-rpc',
    defaultMaxPayloadBytes: 4 * 1024 * 1024,
    requiredCapability: 'crdt:read',
  }),
]);

/**
 * O(1) lookup for channel metadata.
 *
 * @param {number} channelId
 * @returns {object|null}
 */
function getChannelMeta(channelId) {
  if (!Number.isInteger(channelId) || channelId < 0 || channelId > MAX_CHANNEL_ID) {
    return null;
  }
  return CHANNEL_META_LIST[channelId];
}

/**
 * Checks whether a channel is permitted on a given tunnel (`realtime` or `sandbox`).
 *
 * @param {number} channelId
 * @param {'realtime'|'sandbox'|'both'} tunnel
 * @returns {boolean}
 */
function isChannelAllowedOnTunnel(channelId, tunnel) {
  const meta = getChannelMeta(channelId);
  if (!meta) return false;
  if (!tunnel || tunnel === TUNNEL.BOTH) return true;
  return meta.tunnel === TUNNEL.BOTH || meta.tunnel === tunnel;
}

/**
 * Normalizes binary input (`Buffer`, `Uint8Array`, `ArrayBuffer`, `Buffer[]`, or UTF-8 string)
 * to a Node.js `Buffer` without copying when already a `Buffer` or `ArrayBufferView`.
 *
 * @param {Buffer|Uint8Array|ArrayBuffer|Buffer[]|string} input
 * @returns {Buffer|null}
 */
function toBufferView(input) {
  if (Buffer.isBuffer(input)) {
    return input;
  }
  if (ArrayBuffer.isView(input)) {
    return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  }
  if (input instanceof ArrayBuffer) {
    return Buffer.from(input);
  }
  if (Array.isArray(input)) {
    if (input.length === 0) return Buffer.alloc(0);
    if (input.every((chunk) => Buffer.isBuffer(chunk) || ArrayBuffer.isView(chunk))) {
      return Buffer.concat(input.map((c) => (Buffer.isBuffer(c) ? c : Buffer.from(c.buffer, c.byteOffset, c.byteLength))));
    }
    return null;
  }
  if (typeof input === 'string') {
    return Buffer.from(input, 'utf8');
  }
  return null;
}

/**
 * Encodes a single canonical 9-byte big-endian multiplexed binary frame (ARCH-01).
 *
 * Wire layout:
 * - Byte 0:     `channelId` (u8, 0x00–0x0A)
 * - Bytes 1..4: `streamId` (u32 big-endian)
 * - Bytes 5..8: `payloadLen` (u32 big-endian)
 * - Bytes 9..:  `payload` (N bytes)
 *
 * @param {number} channelId
 * @param {number} [streamId=0]
 * @param {Buffer|Uint8Array|ArrayBuffer|string} [payload=Buffer.alloc(0)]
 * @param {object} [options={}]
 * @param {'realtime'|'sandbox'|'both'} [options.tunnel] - Optional tunnel constraint enforcement
 * @param {number} [options.maxPayloadBytes] - Optional explicit payload size ceiling
 * @returns {Buffer}
 */
function encodeFrame(channelId, streamId = 0, payload = Buffer.alloc(0), options = {}) {
  const meta = getChannelMeta(channelId);
  if (!meta) {
    throw new RangeError(`FRAME_UNKNOWN_CHANNEL: channelId "${channelId}" must be an integer in 0x00..0x0A.`);
  }
  if (!Number.isInteger(streamId) || streamId < 0 || streamId > MAX_UINT32) {
    throw new RangeError(`FRAME_INVALID_STREAM_ID: streamId "${streamId}" must be a uint32 (0..${MAX_UINT32}).`);
  }
  if (options.tunnel && !isChannelAllowedOnTunnel(channelId, options.tunnel)) {
    throw new Error(
      `FRAME_WRONG_TUNNEL: channel ${meta.hex} (${meta.name}) belongs to "${meta.tunnel}" tunnel, not "${options.tunnel}".`
    );
  }

  const payloadBuf = payload == null ? Buffer.alloc(0) : toBufferView(payload);
  if (!payloadBuf) {
    throw new TypeError('FRAME_INVALID_PAYLOAD: payload must be Buffer, Uint8Array, ArrayBuffer, or string.');
  }

  const maxBytes = Number.isFinite(options.overrideMaxPayloadBytes) && options.overrideMaxPayloadBytes > 0
    ? options.overrideMaxPayloadBytes
    : Number.isFinite(options.maxPayloadBytes) && options.maxPayloadBytes > 0
      ? Math.min(meta.defaultMaxPayloadBytes, options.maxPayloadBytes)
      : meta.defaultMaxPayloadBytes;

  if (payloadBuf.byteLength > maxBytes) {
    throw new RangeError(
      `FRAME_PAYLOAD_TOO_LARGE: channel ${meta.hex} payload (${payloadBuf.byteLength} B) exceeds limit (${maxBytes} B).`
    );
  }

  const frame = Buffer.allocUnsafe(WIRE_HEADER_SIZE + payloadBuf.byteLength);
  frame.writeUInt8(channelId, 0);
  frame.writeUInt32BE(streamId, 1);
  frame.writeUInt32BE(payloadBuf.byteLength, 5);
  if (payloadBuf.byteLength > 0) {
    payloadBuf.copy(frame, WIRE_HEADER_SIZE);
  }
  return frame;
}

/**
 * Decodes a single canonical 9-byte multiplexed binary frame with **zero-copy** payload slicing.
 * Never throws on malformed or hostile wire input — always returns a structured discriminated result.
 *
 * @param {Buffer|Uint8Array|ArrayBuffer|Buffer[]} rawData
 * @param {object} [options={}]
 * @param {'realtime'|'sandbox'|'both'} [options.tunnel] - Enforces channel tunnel ownership when specified
 * @param {number} [options.maxPayloadBytes] - Optional max payload override
 * @param {boolean} [options.copyPayload=false] - Force defensive copy instead of zero-copy subarray
 * @returns {{
 *   ok: true,
 *   channelId: number,
 *   streamId: number,
 *   payloadLen: number,
 *   payload: Buffer,
 *   totalBytes: number,
 *   meta: object
 * } | {
 *   ok: false,
 *   errorCode: string,
 *   error: string,
 *   channelName: string
 * }}
 */
function decodeFrame(rawData, options = {}) {
  if (rawData == null || typeof rawData === 'string') {
    return {
      ok: false,
      errorCode: 'FRAME_NON_BINARY',
      error: 'Expected binary WebSocket frame.',
      channelName: 'unknown',
    };
  }

  const buf = toBufferView(rawData);
  if (!buf) {
    return {
      ok: false,
      errorCode: 'FRAME_INVALID_BUFFER',
      error: 'Unable to read binary frame buffer.',
      channelName: 'unknown',
    };
  }

  if (buf.byteLength < WIRE_HEADER_SIZE) {
    return {
      ok: false,
      errorCode: 'FRAME_TRUNCATED_HEADER',
      error: `Frame truncated: received ${buf.byteLength} bytes, minimum header is ${WIRE_HEADER_SIZE} bytes.`,
      channelName: 'unknown',
    };
  }

  const channelId = buf.readUInt8(0);
  const meta = getChannelMeta(channelId);
  if (!meta) {
    return {
      ok: false,
      errorCode: 'FRAME_UNKNOWN_CHANNEL',
      error: `Unknown wire channel 0x${channelId.toString(16).padStart(2, '0')}.`,
      channelName: 'unknown',
    };
  }

  if (options.tunnel && !isChannelAllowedOnTunnel(channelId, options.tunnel)) {
    return {
      ok: false,
      errorCode: 'FRAME_WRONG_TUNNEL',
      error: `Channel ${meta.hex} (${meta.name}) is not permitted on "${options.tunnel}" tunnel.`,
      channelName: meta.name,
    };
  }

  const streamId = buf.readUInt32BE(1);
  const payloadLen = buf.readUInt32BE(5);

  const maxBytes = Number.isFinite(options.overrideMaxPayloadBytes) && options.overrideMaxPayloadBytes > 0
    ? options.overrideMaxPayloadBytes
    : Number.isFinite(options.maxPayloadBytes) && options.maxPayloadBytes > 0
      ? Math.min(meta.defaultMaxPayloadBytes, options.maxPayloadBytes)
      : meta.defaultMaxPayloadBytes;

  if (payloadLen > maxBytes) {
    return {
      ok: false,
      errorCode: 'FRAME_PAYLOAD_TOO_LARGE',
      error: `Declared payload length (${payloadLen} B) exceeds channel ${meta.hex} limit (${maxBytes} B).`,
      channelName: meta.name,
    };
  }

  const expectedTotal = WIRE_HEADER_SIZE + payloadLen;
  if (buf.byteLength !== expectedTotal) {
    const errorCode = buf.byteLength < expectedTotal ? 'FRAME_TRUNCATED_PAYLOAD' : 'FRAME_LENGTH_MISMATCH';
    return {
      ok: false,
      errorCode,
      error: `Frame length mismatch: header declares ${payloadLen} payload bytes (total ${expectedTotal} B), received ${buf.byteLength} B.`,
      channelName: meta.name,
    };
  }

  const slice = buf.subarray(WIRE_HEADER_SIZE, expectedTotal);
  const payload = options.copyPayload ? Buffer.from(slice) : slice;

  return {
    ok: true,
    channelId,
    streamId,
    payloadLen,
    payload,
    totalBytes: expectedTotal,
    meta,
  };
}

/**
 * Encodes an array of `{ channelId, streamId, payload }` descriptors into a single coalesced binary Buffer.
 *
 * @param {Array<{ channelId: number, streamId?: number, payload?: Buffer|Uint8Array|string }>} frames
 * @param {object} [options={}]
 * @returns {Buffer}
 */
function encodeFrameBatch(frames, options = {}) {
  if (!Array.isArray(frames) || frames.length === 0) {
    return Buffer.alloc(0);
  }
  if (frames.length > MAX_BATCH_FRAMES) {
    throw new RangeError(`FRAME_BATCH_LIMIT_EXCEEDED: batch size ${frames.length} exceeds cap ${MAX_BATCH_FRAMES}.`);
  }
  const encoded = frames.map((f) => encodeFrame(f.channelId, f.streamId || 0, f.payload, options));
  return Buffer.concat(encoded);
}

/**
 * Decodes a concatenated stream/batch of back-to-back 9-byte binary frames cleanly with zero-copy slicing.
 *
 * @param {Buffer|Uint8Array|ArrayBuffer} rawData
 * @param {object} [options={}]
 * @returns {{ ok: true, frames: Array<object> } | { ok: false, errorCode: string, error: string, framesDecoded: number }}
 */
function decodeFrameBatch(rawData, options = {}) {
  const buf = toBufferView(rawData);
  if (!buf) {
    return { ok: false, errorCode: 'FRAME_INVALID_BUFFER', error: 'Invalid binary batch buffer.', framesDecoded: 0 };
  }
  const frames = [];
  let offset = 0;

  while (offset < buf.byteLength) {
    if (frames.length >= MAX_BATCH_FRAMES) {
      return {
        ok: false,
        errorCode: 'FRAME_BATCH_LIMIT_EXCEEDED',
        error: `Batch exceeds maximum frame count (${MAX_BATCH_FRAMES}).`,
        framesDecoded: frames.length,
      };
    }
    if (buf.byteLength - offset < WIRE_HEADER_SIZE) {
      return {
        ok: false,
        errorCode: 'FRAME_TRUNCATED_HEADER',
        error: `Truncated header at byte offset ${offset}.`,
        framesDecoded: frames.length,
      };
    }
    const payloadLen = buf.readUInt32BE(offset + 5);
    const frameEnd = offset + WIRE_HEADER_SIZE + payloadLen;
    if (frameEnd > buf.byteLength) {
      return {
        ok: false,
        errorCode: 'FRAME_TRUNCATED_PAYLOAD',
        error: `Truncated payload at byte offset ${offset}: need ${frameEnd} B, buffer has ${buf.byteLength} B.`,
        framesDecoded: frames.length,
      };
    }

    const decoded = decodeFrame(buf.subarray(offset, frameEnd), options);
    if (!decoded.ok) {
      return {
        ok: false,
        errorCode: decoded.errorCode,
        error: decoded.error,
        framesDecoded: frames.length,
      };
    }
    frames.push(decoded);
    offset = frameEnd;
  }

  return { ok: true, frames };
}

function toUint64Timestamp(timestampMs) {
  if (typeof timestampMs === 'bigint') {
    return timestampMs < 0n ? 0n : timestampMs;
  }
  const num = Number(timestampMs);
  if (!Number.isFinite(num) || num <= 0) return 0n;
  return BigInt(Math.trunc(num));
}

/**
 * Encodes a Channel 0x00 Binary Heartbeat PING frame (`[kind=0x01, timestampMs: u64 BE]`).
 *
 * @param {number|bigint} [timestampMs=Date.now()]
 * @param {number} [seq=0] - Monotonic sequence identifier placed in `streamId`
 * @returns {Buffer} 18-byte binary frame (9B header + 9B payload)
 */
function encodePingFrame(timestampMs = Date.now(), seq = 0) {
  const payload = Buffer.allocUnsafe(9);
  payload.writeUInt8(HEARTBEAT_KIND.PING, 0);
  payload.writeBigUInt64BE(toUint64Timestamp(timestampMs), 1);
  return encodeFrame(CHANNELS.HEARTBEAT, seq >>> 0, payload);
}

/**
 * Encodes a Channel 0x00 Binary Heartbeat PONG frame (`[kind=0x02, timestampMs: u64 BE]`).
 *
 * @param {number|bigint} timestampMs - Echoed timestamp from original PING
 * @param {number} [seq=0] - Echoed sequence identifier from original PING
 * @returns {Buffer} 18-byte binary frame (9B header + 9B payload)
 */
function encodePongFrame(timestampMs, seq = 0) {
  const payload = Buffer.allocUnsafe(9);
  payload.writeUInt8(HEARTBEAT_KIND.PONG, 0);
  payload.writeBigUInt64BE(toUint64Timestamp(timestampMs), 1);
  return encodeFrame(CHANNELS.HEARTBEAT, seq >>> 0, payload);
}

/**
 * Decodes a Channel 0x00 heartbeat payload.
 * Accepts both the canonical 9-byte `[kind(1B), timestampMs(8B)]` layout AND a raw 8-byte
 * `timestampMs(8B)` payload (treated as PING) for external load-generator interoperability.
 *
 * @param {Buffer|Uint8Array} payload
 * @returns {{ ok: true, kind: number, isPing: boolean, isPong: boolean, timestampMs: number } | { ok: false, errorCode: string, error: string }}
 */
function decodeHeartbeatPayload(payload) {
  const buf = toBufferView(payload);
  if (!buf) {
    return { ok: false, errorCode: 'HEARTBEAT_INVALID_PAYLOAD', error: 'Heartbeat payload is not binary.' };
  }

  if (buf.byteLength === 9) {
    const kind = buf.readUInt8(0);
    if (kind !== HEARTBEAT_KIND.PING && kind !== HEARTBEAT_KIND.PONG) {
      return { ok: false, errorCode: 'HEARTBEAT_UNKNOWN_KIND', error: `Unsupported heartbeat kind 0x${kind.toString(16)}.` };
    }
    const tsBig = buf.readBigUInt64BE(1);
    return {
      ok: true,
      kind,
      isPing: kind === HEARTBEAT_KIND.PING,
      isPong: kind === HEARTBEAT_KIND.PONG,
      timestampMs: Number(tsBig),
    };
  }

  // Interop fallback: bare 8-byte u64 BE timestamp treated as PING
  if (buf.byteLength === 8) {
    const tsBig = buf.readBigUInt64BE(0);
    return {
      ok: true,
      kind: HEARTBEAT_KIND.PING,
      isPing: true,
      isPong: false,
      timestampMs: Number(tsBig),
    };
  }

  return {
    ok: false,
    errorCode: 'HEARTBEAT_INVALID_LENGTH',
    error: `Heartbeat payload must be 9 bytes (kind + 8B timestamp) or 8 bytes; received ${buf.byteLength} bytes.`,
  };
}

/**
 * Prototype-pollution safe JSON reviver stripping dangerous object keys.
 *
 * @param {string} key
 * @param {*} value
 * @returns {*}
 */
function safeJsonReviver(key, value) {
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
    return undefined;
  }
  return value;
}

/**
 * Encodes a JSON object onto a specified wire channel (e.g., 0x03 Chat, 0x05 LSP, 0x07 Agent, 0x09 Control).
 *
 * @param {number} channelId
 * @param {number} streamId
 * @param {object} data
 * @param {object} [options={}]
 * @returns {Buffer}
 */
function encodeJsonFrame(channelId, streamId, data, options = {}) {
  const jsonBytes = Buffer.from(JSON.stringify(data), 'utf8');
  return encodeFrame(channelId, streamId, jsonBytes, options);
}

/**
 * Decodes a UTF-8 JSON binary payload safely (blocking prototype pollution).
 *
 * @param {Buffer|Uint8Array} payload
 * @param {object} [options={}]
 * @param {number} [options.maxBytes=524288]
 * @returns {{ ok: true, data: any } | { ok: false, errorCode: string, error: string }}
 */
function decodeJsonPayload(payload, options = {}) {
  const buf = toBufferView(payload);
  const maxBytes = Number.isFinite(options.maxBytes) ? options.maxBytes : 512 * 1024;
  if (!buf || buf.byteLength === 0) {
    return { ok: false, errorCode: 'JSON_EMPTY_PAYLOAD', error: 'JSON payload is empty.' };
  }
  if (buf.byteLength > maxBytes) {
    return { ok: false, errorCode: 'JSON_PAYLOAD_TOO_LARGE', error: `JSON payload exceeds ${maxBytes} bytes.` };
  }
  try {
    const parsed = JSON.parse(buf.toString('utf8'), safeJsonReviver);
    return { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, errorCode: 'JSON_PARSE_ERROR', error: `Malformed JSON payload: ${err.message}` };
  }
}

/**
 * Convenience encoder for Channel 0x09 Control JSON frames (role updates, exam mode, errors, relocation).
 *
 * @param {object} controlPayload
 * @param {number} [streamId=0]
 * @returns {Buffer}
 */
function encodeControlFrame(controlPayload, streamId = 0) {
  return encodeJsonFrame(CHANNELS.CONTROL, streamId, controlPayload);
}

/**
 * Priority-aware framed WebSocket transmission implementing SRS v3.2 3-Tier Backpressure:
 * - Class 3 (Droppable: 0x02 Awareness, 0x08 Browser CDP): drops cleanly when `ws.bufferedAmount > dropThresholdBytes` (64KB).
 * - Class 2 (Flow-Controlled: 0x04..0x07, 0x0A): transmits and signals `paused: true` when `ws.bufferedAmount > pauseThresholdBytes` (256KB).
 * - Class 1 (Guaranteed: 0x00, 0x01, 0x03, 0x09): always transmitted unless socket is closed or exceeds `killThresholdBytes` (2MB).
 *
 * @param {WebSocket} ws
 * @param {number} channelId
 * @param {number} streamId
 * @param {Buffer|Uint8Array|string} payload
 * @param {object} [options={}]
 * @returns {{ sent: boolean, dropped: boolean, paused: boolean, reason?: string, bytes?: number }}
 */
function sendFramed(ws, channelId, streamId, payload, options = {}) {
  const meta = getChannelMeta(channelId);
  const telemetry = options.telemetry !== undefined ? options.telemetry : defaultWireTelemetry;
  const cfg = options.config || resolveWireConfig();

  if (!meta) {
    return { sent: false, dropped: true, paused: false, reason: 'unknown_channel' };
  }

  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { sent: false, dropped: true, paused: false, reason: 'socket_not_open' };
  }

  const buffered = typeof ws.bufferedAmount === 'number' ? ws.bufferedAmount : 0;

  // Optional NFR-58.4 SocketBackpressureGuard integration (enforces 64KB drop + 10s >2MB -> 4408)
  if (options.backpressureGuard && typeof options.backpressureGuard.evaluate === 'function') {
    const verdict = options.backpressureGuard.evaluate(ws, meta.priority, options.nowMs);
    if (verdict.action === 'terminate') {
      if (telemetry) telemetry.recordDrop(meta.name, 'backpressure');
      return {
        sent: false,
        dropped: true,
        paused: true,
        terminated: true,
        code: verdict.code || 4408,
        reason: 'slow_consumer',
      };
    }
    if (verdict.action === 'drop') {
      if (telemetry) telemetry.recordDrop(meta.name, 'backpressure');
      return { sent: false, dropped: true, paused: true, reason: verdict.reason || 'backpressure' };
    }
  } else if (meta.priority === PRIORITY.DROPPABLE && buffered > cfg.dropThresholdBytes) {
    // Class 3 (Droppable): shed awareness / adaptive screencast frames when slow consumer > 64KB
    if (telemetry) telemetry.recordDrop(meta.name, 'backpressure');
    return { sent: false, dropped: true, paused: true, reason: 'backpressure' };
  }

  // Pre-encoded frame shortcut (`options.preEncodedFrame`) avoids re-encoding during 1-to-N room fan-out
  const wireFrame = Buffer.isBuffer(options.preEncodedFrame)
    ? options.preEncodedFrame
    : encodeFrame(channelId, streamId, payload, options);

  // Circuit-breaker check for non-guaranteed frames when no sustained-window guard is supplied
  if (!options.backpressureGuard && buffered + wireFrame.byteLength > cfg.killThresholdBytes && meta.priority !== PRIORITY.GUARANTEED) {
    if (telemetry) telemetry.recordDrop(meta.name, 'backpressure');
    return { sent: false, dropped: true, paused: true, reason: 'kill_threshold_exceeded' };
  }

  try {
    ws.send(wireFrame, { binary: true });
    if (telemetry) telemetry.recordFrame('out', meta.name, wireFrame.byteLength, meta.priority);
    const paused = meta.flowControlled && (buffered + wireFrame.byteLength > cfg.pauseThresholdBytes);
    return { sent: true, dropped: false, paused, bytes: wireFrame.byteLength };
  } catch (err) {
    if (telemetry) telemetry.recordDrop(meta.name, 'handler_error');
    return { sent: false, dropped: true, paused: false, reason: err.message };
  }
}

/**
 * Channel-dispatching binary frame multiplexer for both `/ws/v3` (Realtime) and `/sandbox/v3` (Sandbox).
 * Handles automatic `0x00` PING -> PONG echo, RTT telemetry recording, tunnel enforcement, and
 * isolated error boundaries per channel handler.
 */
class FrameMultiplexer {
  /**
   * @param {object} [options={}]
   * @param {'realtime'|'sandbox'|'both'} [options.tunnel='realtime']
   * @param {import('./wireTelemetry').WireTelemetry} [options.telemetry]
   * @param {object} [options.config]
   * @param {Function} [options.onError]
   */
  constructor(options = {}) {
    this.tunnel = options.tunnel || TUNNEL.REALTIME;
    this.telemetry = options.telemetry || defaultWireTelemetry;
    this.config = options.config || resolveWireConfig();
    this.onError = typeof options.onError === 'function' ? options.onError : null;
    this.handlers = new Map();
  }

  /**
   * Registers a handler for a specific canonical channel ID (`0x00`–`0x0A`).
   *
   * @param {number} channelId
   * @param {(ctx: { ws: WebSocket, channelId: number, streamId: number, payload: Buffer, meta: object }) => void} handler
   * @returns {this}
   */
  on(channelId, handler) {
    const meta = getChannelMeta(channelId);
    if (!meta) {
      throw new RangeError(`Cannot register handler for unknown channel ${channelId}.`);
    }
    if (typeof handler !== 'function') {
      throw new TypeError('Channel handler must be a function.');
    }
    this.handlers.set(channelId, handler);
    return this;
  }

  /**
   * Decodes, validates, records telemetry for, and dispatches an incoming binary WebSocket frame.
   *
   * @param {WebSocket} ws
   * @param {Buffer|Uint8Array|ArrayBuffer|Buffer[]} rawData
   * @returns {{ ok: boolean, channelId?: number, errorCode?: string, rttMs?: number }}
   */
  dispatch(ws, rawData) {
    const maxBytes = this.tunnel === TUNNEL.SANDBOX
      ? this.config.maxSandboxPayloadBytes
      : this.config.maxRealtimePayloadBytes;

    const decoded = decodeFrame(rawData, {
      tunnel: this.tunnel,
      maxPayloadBytes: maxBytes,
    });

    if (!decoded.ok) {
      const reason =
        decoded.errorCode === 'FRAME_WRONG_TUNNEL' ? 'wrong_tunnel'
        : decoded.errorCode === 'FRAME_PAYLOAD_TOO_LARGE' ? 'oversized'
        : 'malformed';
      if (this.telemetry) {
        this.telemetry.recordDrop(decoded.channelName || 'unknown', reason);
      }
      if (this.onError) {
        this.onError(ws, decoded);
      }
      return { ok: false, errorCode: decoded.errorCode };
    }

    if (this.telemetry) {
      this.telemetry.recordFrame('in', decoded.meta.name, decoded.totalBytes, decoded.meta.priority);
    }

    // Built-in Channel 0x00 Heartbeat PING/PONG & RTT telemetry
    if (decoded.channelId === CHANNELS.HEARTBEAT) {
      const hb = decodeHeartbeatPayload(decoded.payload);
      if (!hb.ok) {
        if (this.telemetry) this.telemetry.recordDrop('heartbeat', 'malformed');
        if (this.onError) this.onError(ws, hb);
        return { ok: false, errorCode: hb.errorCode };
      }

      if (hb.isPing) {
        const pongFrame = encodePongFrame(hb.timestampMs, decoded.streamId);
        sendFramed(ws, CHANNELS.HEARTBEAT, decoded.streamId, null, {
          preEncodedFrame: pongFrame,
          telemetry: this.telemetry,
          config: this.config,
        });
      } else if (hb.isPong) {
        const rttMs = Math.max(0, Date.now() - hb.timestampMs);
        if (this.telemetry) this.telemetry.recordRttMs(rttMs);
        const handler = this.handlers.get(CHANNELS.HEARTBEAT);
        if (handler) {
          try {
            handler({ ws, ...decoded, heartbeat: hb, rttMs });
          } catch (err) {
            if (this.telemetry) this.telemetry.recordDrop('heartbeat', 'handler_error');
          }
        }
        return { ok: true, channelId: CHANNELS.HEARTBEAT, rttMs };
      }

      const handler = this.handlers.get(CHANNELS.HEARTBEAT);
      if (handler) {
        try {
          handler({ ws, ...decoded, heartbeat: hb });
        } catch (err) {
          if (this.telemetry) this.telemetry.recordDrop('heartbeat', 'handler_error');
        }
      }
      return { ok: true, channelId: CHANNELS.HEARTBEAT };
    }

    const handler = this.handlers.get(decoded.channelId);
    if (!handler) {
      if (this.telemetry) this.telemetry.recordDrop(decoded.meta.name, 'handler_error');
      return { ok: false, errorCode: 'FRAME_UNHANDLED_CHANNEL', channelId: decoded.channelId };
    }

    try {
      handler({ ws, ...decoded });
      return { ok: true, channelId: decoded.channelId };
    } catch (err) {
      if (this.telemetry) this.telemetry.recordDrop(decoded.meta.name, 'handler_error');
      if (this.onError) {
        this.onError(ws, {
          ok: false,
          errorCode: 'FRAME_HANDLER_ERROR',
          error: err.message,
          channelId: decoded.channelId,
          channelName: decoded.meta.name,
        });
      }
      return { ok: false, errorCode: 'FRAME_HANDLER_ERROR', channelId: decoded.channelId };
    }
  }
}

module.exports = {
  WIRE_HEADER_SIZE,
  WIRE_PROTOCOL_VERSION,
  MAX_UINT32,
  MAX_BATCH_FRAMES,
  MAX_CHANNEL_ID,
  PRIORITY,
  TUNNEL,
  HEARTBEAT_KIND,
  CHANNELS,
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
};
