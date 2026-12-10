/**
 * @file models/RoomDelta.js
 * @module models/RoomDelta
 * @description NFR-59.2 Tier-2 Append-Only Binary Yjs Delta Log Collection.
 *
 * Stores batched binary Yjs updates (`Y.mergeUpdates`) flushed every 10 seconds via
 * MongoDB `bulkWrite`. Storing deltas in a dedicated append-only collection avoids
 * mutating/relocating the root `Room` document on every flush and avoids the 16MB BSON
 * embedded-array ceiling. Old deltas with `seq <= snapshotSeq` are trimmed atomically
 * during automatic compaction (`NFR-59.3`).
 */

const mongoose = require('mongoose');

const roomDeltaSchema = new mongoose.Schema(
  {
    roomUuid: {
      type: String,
      required: true,
      index: true,
    },
    seq: {
      type: Number,
      required: true,
    },
    update: {
      type: Buffer,
      required: true,
    },
    bytes: {
      type: Number,
      required: true,
      default: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

// Compound unique index guaranteeing strict per-room ordering and O(log N) prefix deletion on compaction
roomDeltaSchema.index({ roomUuid: 1, seq: 1 }, { unique: true });

const RoomDelta = mongoose.models.RoomDelta || mongoose.model('RoomDelta', roomDeltaSchema);

module.exports = RoomDelta;
