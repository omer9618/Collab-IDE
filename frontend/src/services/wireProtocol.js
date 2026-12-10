/**
 * @file services/wireProtocol.js
 * @module services/wireProtocol
 * @description ARCH-01 Browser-Native Canonical 9-Byte Multiplexed Binary Wire Protocol Codec (Channels 0x00–0x0A).
 *
 * Byte-for-byte identical to `collab-ide/modules/websocket-relay/wireProtocol.js` using zero-copy
 * browser-native `Uint8Array` + `DataView` (no Node.js Buffer polyfill required).
 *
 *   +---------------+--------------------+--------------------+--------------------------+
 *   | Byte 0 (1 B)  | Bytes 1..4 (4 B)   | Bytes 5..8 (4 B)   | Bytes 9..(9+N-1) (N B)   |
 *   | channelId (u8)| streamId (u32 BE)  | payloadLen (u32 BE)| binary / utf8 payload    |
 *   +---------------+--------------------+--------------------+--------------------------+
 */

export const WIRE_HEADER_SIZE = 9;
export const WIRE_PROTOCOL_VERSION = 'collabide.v3';
export const MAX_UINT32 = 0xffffffff;
export const MAX_BATCH_FRAMES = 4096;

export const PRIORITY = Object.freeze({
  GUARANTEED: 1,
  FLOW_CONTROLLED: 2,
  DROPPABLE: 3,
});

export const TUNNEL = Object.freeze({
  BOTH: 'both',
  REALTIME: 'realtime',
  SANDBOX: 'sandbox',
});

export const HEARTBEAT_KIND = Object.freeze({
  PING: 0x01,
  PONG: 0x02,
});

export const CHANNELS = Object.freeze({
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

export const MAX_CHANNEL_ID = CHANNELS.VFS_RPC;

export const BACKPRESSURE_DEFAULTS = Object.freeze({
  dropThresholdBytes: 64 * 1024,
  pauseThresholdBytes: 256 * 1024,
  killThresholdBytes: 2 * 1024 * 1024,
});

export const CHANNEL_META_LIST = Object.freeze([
  Object.freeze({
    id: CHANNELS.HEARTBEAT,
    hex: '0x00',
    name: 'heartbeat',
    tunnel: TUNNEL.BOTH,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    defaultMaxPayloadBytes: 64,
  }),
  Object.freeze({
    id: CHANNELS.CRDT_SYNC,
    hex: '0x01',
    name: 'crdt_sync',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    defaultMaxPayloadBytes: 512 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.AWARENESS,
    hex: '0x02',
    name: 'awareness',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.DROPPABLE,
    droppable: true,
    flowControlled: false,
    defaultMaxPayloadBytes: 64 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.CHAT,
    hex: '0x03',
    name: 'chat',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    defaultMaxPayloadBytes: 128 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.PTY,
    hex: '0x04',
    name: 'pty',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    defaultMaxPayloadBytes: 256 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.LSP,
    hex: '0x05',
    name: 'lsp',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    defaultMaxPayloadBytes: 2 * 1024 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.DAP,
    hex: '0x06',
    name: 'dap',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    defaultMaxPayloadBytes: 1024 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.AGENT,
    hex: '0x07',
    name: 'agent',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    defaultMaxPayloadBytes: 2 * 1024 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.BROWSER_CDP,
    hex: '0x08',
    name: 'browser_cdp',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.DROPPABLE,
    droppable: true,
    flowControlled: false,
    defaultMaxPayloadBytes: 4 * 1024 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.CONTROL,
    hex: '0x09',
    name: 'control',
    tunnel: TUNNEL.REALTIME,
    priority: PRIORITY.GUARANTEED,
    droppable: false,
    flowControlled: false,
    defaultMaxPayloadBytes: 256 * 1024,
  }),
  Object.freeze({
    id: CHANNELS.VFS_RPC,
    hex: '0x0A',
    name: 'vfs_rpc',
    tunnel: TUNNEL.SANDBOX,
    priority: PRIORITY.FLOW_CONTROLLED,
    droppable: false,
    flowControlled: true,
    defaultMaxPayloadBytes: 4 * 1024 * 1024,
  }),
]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

/**
 * O(1) lookup for channel metadata.
 *
 * @param {number} channelId
 * @returns {object|null}
 */
export function getChannelMeta(channelId) {
  if (!Number.isInteger(channelId) || channelId < 0 || channelId > MAX_CHANNEL_ID) {
    return null;
  }
  return CHANNEL_META_LIST[channelId];
}

/**
 * Validates whether a channel is permitted on a given tunnel (`realtime` | `sandbox` | `both`).
 *
 * @param {number} channelId
 * @param {'realtime'|'sandbox'|'both'} tunnel
 * @returns {boolean}
 */
export function isChannelAllowedOnTunnel(channelId, tunnel) {
  const meta = getChannelMeta(channelId);
  if (!meta) return false;
  if (!tunnel || tunnel === TUNNEL.BOTH) return true;
  return meta.tunnel === TUNNEL.BOTH || meta.tunnel === tunnel;
}

/**
 * Converts `Uint8Array`, `ArrayBuffer`, `ArrayBufferView`, or `string` into a `Uint8Array` view.
 *
 * @param {Uint8Array|ArrayBuffer|ArrayBufferView|string} input
 * @returns {Uint8Array|null}
 */
export function toUint8ArrayView(input) {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (typeof input === 'string') {
    return textEncoder.encode(input);
  }
  return null;
}

/**
 * Encodes a single canonical 9-byte big-endian multiplexed binary frame.
 *
 * @param {number} channelId
 * @param {number} [streamId=0]
 * @param {Uint8Array|ArrayBuffer|ArrayBufferView|string} [payload]
 * @param {object} [options={}]
 * @returns {Uint8Array}
 */
export function encodeFrame(channelId, streamId = 0, payload = null, options = {}) {
  const meta = getChannelMeta(channelId);
  if (!meta) {
    throw new RangeError(`FRAME_UNKNOWN_CHANNEL: channelId "${channelId}" must be in 0x00..0x0A.`);
  }
  if (!Number.isInteger(streamId) || streamId < 0 || streamId > MAX_UINT32) {
    throw new RangeError(`FRAME_INVALID_STREAM_ID: streamId "${streamId}" must be a uint32.`);
  }
  if (options.tunnel && !isChannelAllowedOnTunnel(channelId, options.tunnel)) {
    throw new Error(`FRAME_WRONG_TUNNEL: channel ${meta.hex} (${meta.name}) not allowed on "${options.tunnel}".`);
  }

  const payloadBytes = payload == null ? new Uint8Array(0) : toUint8ArrayView(payload);
  if (!payloadBytes) {
    throw new TypeError('FRAME_INVALID_PAYLOAD: payload must be Uint8Array, ArrayBuffer, or string.');
  }

  const maxBytes = Number.isFinite(options.overrideMaxPayloadBytes) && options.overrideMaxPayloadBytes > 0
    ? options.overrideMaxPayloadBytes
    : Number.isFinite(options.maxPayloadBytes) && options.maxPayloadBytes > 0
      ? Math.min(meta.defaultMaxPayloadBytes, options.maxPayloadBytes)
      : meta.defaultMaxPayloadBytes;

  if (payloadBytes.byteLength > maxBytes) {
    throw new RangeError(
      `FRAME_PAYLOAD_TOO_LARGE: channel ${meta.hex} payload (${payloadBytes.byteLength} B) exceeds limit (${maxBytes} B).`
    );
  }

  const frame = new Uint8Array(WIRE_HEADER_SIZE + payloadBytes.byteLength);
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  view.setUint8(0, channelId);
  view.setUint32(1, streamId, false); // Big-Endian
  view.setUint32(5, payloadBytes.byteLength, false); // Big-Endian
  if (payloadBytes.byteLength > 0) {
    frame.set(payloadBytes, WIRE_HEADER_SIZE);
  }
  return frame;
}

/**
 * Zero-copy decoder for a single canonical 9-byte multiplexed binary frame.
 * Never throws on hostile or corrupted frames.
 *
 * @param {Uint8Array|ArrayBuffer|ArrayBufferView} rawData
 * @param {object} [options={}]
 * @returns {object}
 */
export function decodeFrame(rawData, options = {}) {
  if (rawData == null || typeof rawData === 'string') {
    return { ok: false, errorCode: 'FRAME_NON_BINARY', error: 'Expected binary frame.', channelName: 'unknown' };
  }

  const bytes = toUint8ArrayView(rawData);
  if (!bytes) {
    return { ok: false, errorCode: 'FRAME_INVALID_BUFFER', error: 'Invalid binary buffer.', channelName: 'unknown' };
  }

  if (bytes.byteLength < WIRE_HEADER_SIZE) {
    return {
      ok: false,
      errorCode: 'FRAME_TRUNCATED_HEADER',
      error: `Frame truncated: received ${bytes.byteLength} B, need >= ${WIRE_HEADER_SIZE} B.`,
      channelName: 'unknown',
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channelId = view.getUint8(0);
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
      error: `Channel ${meta.hex} (${meta.name}) not permitted on "${options.tunnel}".`,
      channelName: meta.name,
    };
  }

  const streamId = view.getUint32(1, false);
  const payloadLen = view.getUint32(5, false);

  const maxBytes = Number.isFinite(options.overrideMaxPayloadBytes) && options.overrideMaxPayloadBytes > 0
    ? options.overrideMaxPayloadBytes
    : Number.isFinite(options.maxPayloadBytes) && options.maxPayloadBytes > 0
      ? Math.min(meta.defaultMaxPayloadBytes, options.maxPayloadBytes)
      : meta.defaultMaxPayloadBytes;

  if (payloadLen > maxBytes) {
    return {
      ok: false,
      errorCode: 'FRAME_PAYLOAD_TOO_LARGE',
      error: `Declared payload (${payloadLen} B) exceeds channel ${meta.hex} limit (${maxBytes} B).`,
      channelName: meta.name,
    };
  }

  const expectedTotal = WIRE_HEADER_SIZE + payloadLen;
  if (bytes.byteLength !== expectedTotal) {
    return {
      ok: false,
      errorCode: bytes.byteLength < expectedTotal ? 'FRAME_TRUNCATED_PAYLOAD' : 'FRAME_LENGTH_MISMATCH',
      error: `Header declares ${payloadLen} B payload (total ${expectedTotal} B), received ${bytes.byteLength} B.`,
      channelName: meta.name,
    };
  }

  const slice = bytes.subarray(WIRE_HEADER_SIZE, expectedTotal);
  const payload = options.copyPayload ? slice.slice() : slice;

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
 * Packs an array of frame descriptors into a single coalesced Uint8Array.
 *
 * @param {Array<{ channelId: number, streamId?: number, payload?: Uint8Array|ArrayBuffer|string }>} frames
 * @param {object} [options={}]
 * @returns {Uint8Array}
 */
export function encodeFrameBatch(frames, options = {}) {
  if (!Array.isArray(frames) || frames.length === 0) return new Uint8Array(0);
  if (frames.length > MAX_BATCH_FRAMES) {
    throw new RangeError(`FRAME_BATCH_LIMIT_EXCEEDED: batch size ${frames.length} exceeds cap ${MAX_BATCH_FRAMES}.`);
  }

  const encoded = frames.map((f) => encodeFrame(f.channelId, f.streamId || 0, f.payload, options));
  let total = 0;
  for (const part of encoded) total += part.byteLength;

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of encoded) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}

/**
 * Zero-copy decoder for concatenated batches of 9-byte frames.
 *
 * @param {Uint8Array|ArrayBuffer} rawData
 * @param {object} [options={}]
 * @returns {object}
 */
export function decodeFrameBatch(rawData, options = {}) {
  const bytes = toUint8ArrayView(rawData);
  if (!bytes) {
    return { ok: false, errorCode: 'FRAME_INVALID_BUFFER', error: 'Invalid binary batch.', framesDecoded: 0 };
  }

  const frames = [];
  let offset = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  while (offset < bytes.byteLength) {
    if (frames.length >= MAX_BATCH_FRAMES) {
      return {
        ok: false,
        errorCode: 'FRAME_BATCH_LIMIT_EXCEEDED',
        error: `Batch exceeds maximum frame count (${MAX_BATCH_FRAMES}).`,
        framesDecoded: frames.length,
      };
    }
    if (bytes.byteLength - offset < WIRE_HEADER_SIZE) {
      return {
        ok: false,
        errorCode: 'FRAME_TRUNCATED_HEADER',
        error: `Truncated header at byte offset ${offset}.`,
        framesDecoded: frames.length,
      };
    }
    const payloadLen = view.getUint32(offset + 5, false);
    const frameEnd = offset + WIRE_HEADER_SIZE + payloadLen;
    if (frameEnd > bytes.byteLength) {
      return {
        ok: false,
        errorCode: 'FRAME_TRUNCATED_PAYLOAD',
        error: `Truncated payload at byte offset ${offset}.`,
        framesDecoded: frames.length,
      };
    }
    const decoded = decodeFrame(bytes.subarray(offset, frameEnd), options);
    if (!decoded.ok) {
      return { ok: false, errorCode: decoded.errorCode, error: decoded.error, framesDecoded: frames.length };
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
 * @param {number} [seq=0]
 * @returns {Uint8Array}
 */
export function encodePingFrame(timestampMs = Date.now(), seq = 0) {
  const payload = new Uint8Array(9);
  const view = new DataView(payload.buffer);
  view.setUint8(0, HEARTBEAT_KIND.PING);
  view.setBigUint64(1, toUint64Timestamp(timestampMs), false);
  return encodeFrame(CHANNELS.HEARTBEAT, seq >>> 0, payload);
}

/**
 * Encodes a Channel 0x00 Binary Heartbeat PONG frame (`[kind=0x02, timestampMs: u64 BE]`).
 *
 * @param {number|bigint} timestampMs
 * @param {number} [seq=0]
 * @returns {Uint8Array}
 */
export function encodePongFrame(timestampMs, seq = 0) {
  const payload = new Uint8Array(9);
  const view = new DataView(payload.buffer);
  view.setUint8(0, HEARTBEAT_KIND.PONG);
  view.setBigUint64(1, toUint64Timestamp(timestampMs), false);
  return encodeFrame(CHANNELS.HEARTBEAT, seq >>> 0, payload);
}

/**
 * Decodes a Channel 0x00 Heartbeat payload (canonical 9-byte or interop 8-byte raw timestamp).
 *
 * @param {Uint8Array|ArrayBuffer} payload
 * @returns {object}
 */
export function decodeHeartbeatPayload(payload) {
  const bytes = toUint8ArrayView(payload);
  if (!bytes) {
    return { ok: false, errorCode: 'HEARTBEAT_INVALID_PAYLOAD', error: 'Heartbeat payload is not binary.' };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength === 9) {
    const kind = view.getUint8(0);
    if (kind !== HEARTBEAT_KIND.PING && kind !== HEARTBEAT_KIND.PONG) {
      return { ok: false, errorCode: 'HEARTBEAT_UNKNOWN_KIND', error: `Unsupported heartbeat kind 0x${kind.toString(16)}.` };
    }
    return {
      ok: true,
      kind,
      isPing: kind === HEARTBEAT_KIND.PING,
      isPong: kind === HEARTBEAT_KIND.PONG,
      timestampMs: Number(view.getBigUint64(1, false)),
    };
  }

  if (bytes.byteLength === 8) {
    return {
      ok: true,
      kind: HEARTBEAT_KIND.PING,
      isPing: true,
      isPong: false,
      timestampMs: Number(view.getBigUint64(0, false)),
    };
  }

  return {
    ok: false,
    errorCode: 'HEARTBEAT_INVALID_LENGTH',
    error: `Heartbeat payload must be 9 or 8 bytes; received ${bytes.byteLength} bytes.`,
  };
}

function safeJsonReviver(key, value) {
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
    return undefined;
  }
  return value;
}

/**
 * Encodes a JSON value onto a specified wire channel.
 *
 * @param {number} channelId
 * @param {number} streamId
 * @param {any} data
 * @param {object} [options={}]
 * @returns {Uint8Array}
 */
export function encodeJsonFrame(channelId, streamId, data, options = {}) {
  return encodeFrame(channelId, streamId, textEncoder.encode(JSON.stringify(data)), options);
}

/**
 * Prototype-pollution safe JSON payload decoder.
 *
 * @param {Uint8Array|ArrayBuffer} payload
 * @param {object} [options={}]
 * @returns {{ ok: true, data: any } | { ok: false, errorCode: string, error: string }}
 */
export function decodeJsonPayload(payload, options = {}) {
  const bytes = toUint8ArrayView(payload);
  const maxBytes = Number.isFinite(options.maxBytes) ? options.maxBytes : 512 * 1024;
  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, errorCode: 'JSON_EMPTY_PAYLOAD', error: 'JSON payload is empty.' };
  }
  if (bytes.byteLength > maxBytes) {
    return { ok: false, errorCode: 'JSON_PAYLOAD_TOO_LARGE', error: `JSON payload exceeds ${maxBytes} bytes.` };
  }
  try {
    const parsed = JSON.parse(textDecoder.decode(bytes), safeJsonReviver);
    return { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, errorCode: 'JSON_PARSE_ERROR', error: `Malformed JSON payload: ${err.message}` };
  }
}

/**
 * Convenience encoder for Channel 0x09 Control JSON frames.
 *
 * @param {object} controlPayload
 * @param {number} [streamId=0]
 * @returns {Uint8Array}
 */
export function encodeControlFrame(controlPayload, streamId = 0) {
  return encodeJsonFrame(CHANNELS.CONTROL, streamId, controlPayload);
}
