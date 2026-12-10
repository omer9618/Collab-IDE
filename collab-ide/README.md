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

