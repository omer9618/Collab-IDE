# CollabIDE — FYP Proof of Concept

Real-time collaborative code editor using Monaco Editor + Yjs CRDT + WebSockets.

## Quick start (2 minutes)

```bash
npm install
node server.js
```

Then open **http://localhost:3000** in two browser tabs.

- Enter different names in each tab
- Use the same Room ID (default: `demo-room`)
- Click Join — start typing in one tab and watch it sync instantly in the other

## What this demo proves to your supervisor

1. **Real-time CRDT sync** — Yjs handles conflict-free simultaneous editing
2. **Live cursor presence** — each user's avatar appears in the header
3. **Multi-file support** — switch between main.js, utils.js, README.md
4. **In-room chat** — click the Chat tab
5. **Code execution** — click ▶ Run (JS runs in browser sandbox for demo)

## Stack

| Layer | Technology |
|---|---|
| Editor | Monaco Editor (VS Code engine) |
| Real-time sync | Yjs (CRDT) + y-websocket |
| Editor binding | y-monaco |
| Server | Node.js + Express + ws |
| Execution (demo) | Browser sandbox (production: Judge0) |

## For production FYP

- Replace browser `new Function()` execution with Judge0 API calls
- Add MongoDB for user auth and room persistence  
- Add JWT middleware to protect room access
- Deploy server to Railway or Render (free tier)

## Phase 2 Architecture — Control Plane vs. Data Plane Ticket Auth (`SDR-01`)

To survive 100k-scale reconnect storms without saturating MongoDB or Redis, WebSocket handshakes are decoupled from database queries:

- **Ticket Issuance (Control Plane):** `POST /api/rooms/:uuid/ticket` (aliased at `POST /api/workspaces/:uuid/ticket`) verifies the primary access JWT and MongoDB room membership once, then mints a 60-second zero-PII `EdDSA` (Ed25519) or `RS256` ticket (`Cache-Control: no-store`).
- **JWKS Discovery:** `GET /.well-known/jwks.json` serves the RFC 7517 public verification keyset (active + retiring keys during rotation windows; zero private key material).
- **Zero-DB Data Plane Handshake:** Clients negotiate a fresh ticket on every connect/reconnect (`frontend/src/services/realtimeClient.js`) and transmit it via `Sec-WebSocket-Protocol: collabide.v3, ticket.<JWT>` so credentials never appear in URLs or proxy logs. Data Plane pods verify signatures purely in local RAM (`collab-ide/modules/websocket-relay/authGuard.js`) with bounded O(1) `jti` replay protection and close invalid/expired/wrong-room connections immediately with `4401 Unauthorized` prior to allocating Yjs room memory.
- **Atomic Live Revocation:** Room Leader role mutations publish `room:role_update` over Pub/Sub, stripping `crdt:write` and updating `ws.role` / `ws.caps` in memory (< 50ms) without forcing reconnects.
- **Configuration:** See `collab-ide/.env.example` (`TICKET_SIGNING_ALG`, `TICKET_CLOCK_TOLERANCE_SECONDS`, `DATA_PLANE_ONLY`, `TICKET_JWKS_PATH`, `ALLOW_QUERY_TICKET`). POSIX pods hot-reload `TICKET_JWKS_PATH` on `SIGHUP`.
- **Verification Suites:** `node collab-ide/test/test_sdr01_control_data_plane_tickets.js` and `node frontend/test/test_sdr01_realtime_ticket_client.js`.

## Phase 2 Architecture — Canonical 9-Byte Multiplexed Binary Wire Protocol (`ARCH-01`)

All `/ws/v3` (Realtime Sync Tunnel) and `/sandbox/v3` (Workspace Compute Tunnel) traffic uses a fixed 9-byte big-endian binary header with `perMessageDeflate: false`:

```text
[ Byte 0: channelId (u8 0x00–0x0A) | Bytes 1..4: streamId (u32 BE) | Bytes 5..8: payloadLen (u32 BE) | Bytes 9..: payload ]
```

- **Channels (`0x00`–`0x0A`):** `0x00` Heartbeat PING/PONG + 8B timestamp (`collab_sync_roundtrip_latency_ms`), `0x01` CRDT Sync (Class 1 Guaranteed), `0x02` Awareness (Class 3 Droppable > 64KB), `0x03` Chat (Class 1), `0x04` PTY (Class 2), `0x05` LSP (Class 2), `0x06` DAP (Class 2), `0x07` Agent Events (Class 2), `0x08` Browser CDP (Class 3), `0x09` Control (Class 1), `0x0A` VFS/ExtHost RPC (Class 2).
- **Codecs & Clients:** Backend zero-copy codec ([wireProtocol.js](modules/websocket-relay/wireProtocol.js)), Prometheus telemetry collector ([wireTelemetry.js](modules/websocket-relay/wireTelemetry.js)), browser-native `DataView` codec (`frontend/src/services/wireProtocol.js`), and multiplexed client (`frontend/src/services/multiplexedClient.js`).
- **Observability:** `GET /metrics` exports Prometheus 0.0.4 counters and the `collab_sync_roundtrip_latency_ms` histogram; `GET /health` includes live `wireProtocol` diagnostics.
- **Verification Suites:** `node collab-ide/test/test_arch01_binary_wire_protocol.js` and `node frontend/test/test_arch01_wire_protocol_client.js`.

## Phase 2 Architecture — Native Binary Yjs, Zero-Deflate & 3-Tier Backpressure (`NFR-58`)

- **100% Pure Binary Typing Hot Path (`NFR-58.1`):** `WorkspaceView` connects via `createV3BinaryYjsWebSocketClass` to `/ws/v3?roomId=<uuid>`, transmitting all Yjs updates and awareness as binary `opcode 0x2` frames with zero JSON serialization on the typing hot path.
- **Zero-Deflate & Zstd Cold Snapshots (`NFR-58.2`):** Realtime WebSockets enforce `perMessageDeflate: false`, while cold snapshots `> 64KB` are pre-compressed once at storage time using native Node.js Zstandard (`CSZ1` envelope in `collab-ide/services/snapshotCompression.js`, 64MB decompression bomb cap) and transparently hydrated on room load.
- **3-Tier Priority, 10–15 Hz Awareness Cap & `4408 Slow Consumer` (`NFR-58.3`, `NFR-58.4`):** `collab-ide/modules/websocket-relay/backpressureGuard.js` enforces 10–15 Hz latest-state awareness coalescing, immediate Class 3 dropping when `bufferedAmount > 64KB`, Class 2 window-credit flow control (`256KB`), and automatic `4408 Slow Consumer` termination if `bufferedAmount > 2MB` continuously for 10s.
- **Verification Suites:** `node collab-ide/test/test_nfr58_binary_yjs_backpressure.js` and `node frontend/test/test_nfr58_v3_binary_yjs_client.js`.

## Phase 2 Architecture — Two-Tier Sync State, Request Coalescing & Batch Flusher (`NFR-59`)

- **Tier 1 Hot Owner RAM (`NFR-59.1`):** Active `Y.Doc` sessions run purely in RAM and are cleanly compacted and evicted **60s** after `conns.size === 0` (`ROOM_IDLE_EVICT_MS`).
- **Tier 2 Append-Only Delta Log + 10s `BulkWrite` (`NFR-59.2`, `AC-59.1`):** Edits accumulate in memory, coalesce via `Y.mergeUpdates`, and flush every **10s** via a single batched `RoomDelta.bulkWrite` (`<= 6` writes per 60s of continuous typing) with automatic rollback on transient DB failure.
- **Automatic Zstd Compaction (`NFR-59.3`):** Every **50 flushed deltas** or **5 minutes** of activity, compacts `Y.Doc` via Zstd (`CSZ1`) into `Room.ydocState` + `Room.files` and trims superseded deltas (`seq <= snapshotSeq`).
- **Singleflight Cold Load (`NFR-59.4`):** `RequestCoalescer` deduplicates concurrent cold room joins so `N` simultaneous joiners trigger **exactly 1** upstream DB read.
- **Zero-Loss Graceful Shutdown (`NFR-59.5`, `AC-59.2`):** `SIGTERM`/`SIGINT` broadcasts `0x09` `pod_draining` to `/ws/v3` peers and flushes/compacts all dirty rooms synchronously via `SnapshotFlusher.flushAllForShutdown()` before exit (`0` lost keystrokes).
- **Verification Suite:** `node collab-ide/test/test_nfr59_sync_coalescing_flusher.js`.




