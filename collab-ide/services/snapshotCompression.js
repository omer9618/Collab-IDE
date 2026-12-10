/**
 * @file services/snapshotCompression.js
 * @module services/snapshotCompression
 * @description NFR-58.2 Cold Snapshot Zstd Pre-Compression & Safe Decompression Codec.
 *
 * Implements NFR-58.2:
 * "Large cold initial snapshots (> 64KB) are pre-compressed once with `zstd` at storage time
 * and served as compressed blobs."
 *
 * ENVELOPE FORMAT (100% collision-free with legacy uncompressed Yjs `Uint8Array` buffers):
 * - Zstd envelope: 4-byte ASCII magic `CSZ1` (`0x43 0x53 0x5A 0x31`) + RFC 8878 Zstd payload
 * - Gzip fallback envelope (only if Node < 22.15 lacks zstd): `CSG1` (`0x43 0x53 0x47 0x31`) + Gzip payload
 * - Raw RFC 8878 Zstd frame (`0x28 0xB5 0x2F 0xFD`) is also recognized transparently on read.
 * - Uncompressed legacy Phase 1 Yjs state buffers pass through untouched on read.
 *
 * SECURITY:
 * - Enforces a strict decompression output cap (`MAX_DECOMPRESSED_SNAPSHOT_BYTES = 64MB`)
 *   to protect pod memory against decompression bomb attacks.
 */

const zlib = require('zlib');

const DEFAULT_COMPRESS_THRESHOLD_BYTES = 64 * 1024; // 64KB per NFR-58.2
const MAX_DECOMPRESSED_SNAPSHOT_BYTES = 64 * 1024 * 1024; // 64MB decompression bomb ceiling

const MAGIC_ZSTD_ENVELOPE = Buffer.from('CSZ1', 'ascii'); // CollabIDE Snapshot Zstd v1
const MAGIC_GZIP_ENVELOPE = Buffer.from('CSG1', 'ascii'); // CollabIDE Snapshot Gzip v1
const RAW_ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]); // RFC 8878 Zstd frame magic

const HAS_NATIVE_ZSTD =
  typeof zlib.zstdCompressSync === 'function' &&
  typeof zlib.zstdDecompressSync === 'function';

/**
 * Resolves the cold snapshot compression threshold in bytes (default 64KB).
 *
 * @param {object} [env=process.env]
 * @returns {number}
 */
function resolveSnapshotThresholdBytes(env = process.env) {
  const n = parseInt(env.SNAPSHOT_COMPRESS_THRESHOLD_BYTES, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_COMPRESS_THRESHOLD_BYTES;
}

/**
 * Checks whether a buffer starts with a 4-byte magic signature.
 *
 * @param {Buffer} buf
 * @param {Buffer} magic
 * @returns {boolean}
 */
function hasMagic(buf, magic) {
  return (
    buf.byteLength >= magic.byteLength &&
    buf[0] === magic[0] &&
    buf[1] === magic[1] &&
    buf[2] === magic[2] &&
    buf[3] === magic[3]
  );
}

/**
 * Pre-compresses cold Yjs snapshots strictly larger than `thresholdBytes` (default 64KB)
 * once at storage time using native Zstd (with Gzip fallback if zstd is unavailable).
 *
 * @param {Buffer|Uint8Array} rawSnapshot
 * @param {object} [options={}]
 * @param {number} [options.thresholdBytes]
 * @param {number} [options.zstdLevel=3]
 * @param {import('../modules/websocket-relay/wireTelemetry').WireTelemetry|null} [options.telemetry=null]
 * @returns {{
 *   buffer: Buffer,
 *   compressed: boolean,
 *   algorithm: 'zstd'|'gzip'|'none',
 *   rawBytes: number,
 *   storedBytes: number,
 *   ratio: number
 * }}
 */
function compressSnapshotIfLarge(rawSnapshot, options = {}) {
  const rawBuf = Buffer.isBuffer(rawSnapshot) ? rawSnapshot : Buffer.from(rawSnapshot);
  const threshold = Number.isFinite(options.thresholdBytes) && options.thresholdBytes > 0
    ? options.thresholdBytes
    : resolveSnapshotThresholdBytes();
  const telemetry = options.telemetry || null;

  if (rawBuf.byteLength <= threshold) {
    if (telemetry && typeof telemetry.recordSnapshotCompression === 'function') {
      telemetry.recordSnapshotCompression('none', rawBuf.byteLength, rawBuf.byteLength);
    }
    return {
      buffer: rawBuf,
      compressed: false,
      algorithm: 'none',
      rawBytes: rawBuf.byteLength,
      storedBytes: rawBuf.byteLength,
      ratio: 1,
    };
  }

  let compressedPayload;
  let envelope;
  let algorithm;

  if (HAS_NATIVE_ZSTD) {
    const level = Number.isInteger(options.zstdLevel) ? options.zstdLevel : 3;
    const zstdParams = zlib.constants && zlib.constants.ZSTD_c_compressionLevel !== undefined
      ? { [zlib.constants.ZSTD_c_compressionLevel]: level }
      : undefined;
    compressedPayload = zstdParams
      ? zlib.zstdCompressSync(rawBuf, { params: zstdParams })
      : zlib.zstdCompressSync(rawBuf);
    envelope = Buffer.concat([MAGIC_ZSTD_ENVELOPE, compressedPayload]);
    algorithm = 'zstd';
  } else {
    compressedPayload = zlib.gzipSync(rawBuf, { level: 6 });
    envelope = Buffer.concat([MAGIC_GZIP_ENVELOPE, compressedPayload]);
    algorithm = 'gzip';
  }

  // Only store compressed blob if it actually saves space
  if (envelope.byteLength >= rawBuf.byteLength) {
    if (telemetry && typeof telemetry.recordSnapshotCompression === 'function') {
      telemetry.recordSnapshotCompression('none', rawBuf.byteLength, rawBuf.byteLength);
    }
    return {
      buffer: rawBuf,
      compressed: false,
      algorithm: 'none',
      rawBytes: rawBuf.byteLength,
      storedBytes: rawBuf.byteLength,
      ratio: 1,
    };
  }

  const ratio = Number((rawBuf.byteLength / envelope.byteLength).toFixed(3));
  if (telemetry && typeof telemetry.recordSnapshotCompression === 'function') {
    telemetry.recordSnapshotCompression(algorithm, rawBuf.byteLength, envelope.byteLength);
  }

  return {
    buffer: envelope,
    compressed: true,
    algorithm,
    rawBytes: rawBuf.byteLength,
    storedBytes: envelope.byteLength,
    ratio,
  };
}

/**
 * Transparently decompresses a stored cold snapshot blob (Zstd `CSZ1`, raw Zstd, Gzip `CSG1`,
 * or uncompressed legacy Phase 1 Yjs state) with strict output-size bomb protection.
 *
 * @param {Buffer|Uint8Array} storedBlob
 * @param {object} [options={}]
 * @param {number} [options.maxOutputLength=MAX_DECOMPRESSED_SNAPSHOT_BYTES]
 * @returns {{ buffer: Buffer, wasCompressed: boolean, algorithm: 'zstd'|'gzip'|'none' }}
 */
function decompressSnapshot(storedBlob, options = {}) {
  const buf = Buffer.isBuffer(storedBlob) ? storedBlob : Buffer.from(storedBlob);
  const maxOutputLength = Number.isFinite(options.maxOutputLength) && options.maxOutputLength > 0
    ? options.maxOutputLength
    : MAX_DECOMPRESSED_SNAPSHOT_BYTES;

  if (hasMagic(buf, MAGIC_ZSTD_ENVELOPE)) {
    if (!HAS_NATIVE_ZSTD) {
      throw new Error('SNAPSHOT_ZSTD_UNSUPPORTED: This Node.js runtime does not support native Zstd decompression.');
    }
    const payload = buf.subarray(MAGIC_ZSTD_ENVELOPE.byteLength);
    const out = zlib.zstdDecompressSync(payload, { maxOutputLength });
    return { buffer: out, wasCompressed: true, algorithm: 'zstd' };
  }

  if (hasMagic(buf, RAW_ZSTD_MAGIC)) {
    if (!HAS_NATIVE_ZSTD) {
      throw new Error('SNAPSHOT_ZSTD_UNSUPPORTED: This Node.js runtime does not support native Zstd decompression.');
    }
    const out = zlib.zstdDecompressSync(buf, { maxOutputLength });
    return { buffer: out, wasCompressed: true, algorithm: 'zstd' };
  }

  if (hasMagic(buf, MAGIC_GZIP_ENVELOPE)) {
    const payload = buf.subarray(MAGIC_GZIP_ENVELOPE.byteLength);
    const out = zlib.gunzipSync(payload, { maxOutputLength });
    return { buffer: out, wasCompressed: true, algorithm: 'gzip' };
  }

  return { buffer: buf, wasCompressed: false, algorithm: 'none' };
}

/**
 * Inspects whether a stored snapshot buffer is pre-compressed and returns its algorithm.
 *
 * @param {Buffer|Uint8Array} storedBlob
 * @returns {'zstd'|'gzip'|'none'}
 */
function detectSnapshotCompression(storedBlob) {
  if (!storedBlob) return 'none';
  const buf = Buffer.isBuffer(storedBlob) ? storedBlob : Buffer.from(storedBlob);
  if (hasMagic(buf, MAGIC_ZSTD_ENVELOPE) || hasMagic(buf, RAW_ZSTD_MAGIC)) return 'zstd';
  if (hasMagic(buf, MAGIC_GZIP_ENVELOPE)) return 'gzip';
  return 'none';
}

module.exports = {
  DEFAULT_COMPRESS_THRESHOLD_BYTES,
  MAX_DECOMPRESSED_SNAPSHOT_BYTES,
  MAGIC_ZSTD_ENVELOPE,
  MAGIC_GZIP_ENVELOPE,
  RAW_ZSTD_MAGIC,
  HAS_NATIVE_ZSTD,
  resolveSnapshotThresholdBytes,
  compressSnapshotIfLarge,
  decompressSnapshot,
  detectSnapshotCompression,
};
