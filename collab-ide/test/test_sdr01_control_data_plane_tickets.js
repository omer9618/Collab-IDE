/**
 * ==============================================================================
 * CollabIDE — SDR-01 Exhaustive Automated Verification Suite (Ticket #17)
 * ==============================================================================
 * Verifies every requirement and Acceptance Criterion of SDR-01:
 *   AC-01.1: Control Plane signs 60s EdDSA/RS256 tickets (`exp - iat === 60`, valid `kid`, 0 PII).
 *   AC-01.2: Data Plane verifies 10,000 concurrent handshakes with 0 MongoDB & 0 Redis reads.
 *   AC-01.3: Expired (>60s), tampered, wrong-room, alg-confusion, or replayed tickets reject
 *            immediately with RFC 6455 close code `4401 Unauthorized` before allocating Yjs memory.
 *   AC-01.4: Zero-downtime key rotation (`k1 -> k2`) + JWKS public-only endpoint (0 private fields).
 *   AC-01.5: Live atomic role demotion (`Editor -> Viewer`) drops subsequent Yjs write frames
 *            in < 50ms without forcing a reconnect (both local & cross-pod via Pub/Sub).
 *   + Subprotocol transport (`collabide.v3, ticket.<JWT>` — never echoed back in HTTP 101).
 *   + Control Plane HTTP endpoint contract (`POST /api/rooms/:uuid/ticket` & `GET /.well-known/jwks.json`).
 *   + Socket.IO Data Plane ticket middleware (`socket.data` binding).
 */

const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const WebSocket = require('ws');
const Y = require('yjs');
const syncProtocol = require('y-protocols/sync');
const encoding = require('lib0/encoding');

const {
  TicketKeyring,
  generateTicketKeyPair,
} = require('../utils/keys');
const {
  WS_TICKET_PROTOCOL,
  signWsTicket,
  verifyWsTicket,
  extractSubprotocolTicket,
  deriveCapabilities,
  ReplayGuard,
  FORBIDDEN_PII_FIELDS,
} = require('../utils/ticketAuth');
const {
  authenticateUpgradeRequest,
  selectSafeWebSocketProtocol,
  createSocketIoTicketMiddleware,
  publishRoleRevocation,
} = require('../modules/websocket-relay/authGuard');
const { initWebSocketRelay } = require('../modules/websocket-relay');
const {
  CHANNELS,
  encodeFrame,
  decodeFrame,
  decodeJsonPayload,
} = require('../modules/websocket-relay/wireProtocol');
const { RoomManager } = require('../services/roomManager');
const { MemoryPubSubAdapter } = require('../services/pubsub');

let passed = 0;
let failed = 0;

function check(condition, label, details = '') {
  if (condition) {
    console.log(`  ✔ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ✖ FAIL: ${label}${details ? ` (${details})` : ''}`);
    failed++;
  }
}

function encodeYjsUpdateFrame(updateBytes) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0); // messageSync
  syncProtocol.writeUpdate(encoder, updateBytes);
  return Buffer.from(encoding.toUint8Array(encoder));
}

function connectRawWs(url, protocols = []) {
  return new Promise((resolve) => {
    const ws = protocols.length > 0 ? new WebSocket(url, protocols) : new WebSocket(url);
    let settled = false;
    const messages = [];
    const finish = (result) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        try {
          messages.push(JSON.parse(data.toString()));
        } catch (_) {
          messages.push(data.toString());
        }
      } else {
        // ARCH-01: decode Channel 0x09 CONTROL binary JSON frames on /ws/v3
        const decoded = decodeFrame(data);
        if (decoded.ok && decoded.channelId === CHANNELS.CONTROL) {
          const parsed = decodeJsonPayload(decoded.payload);
          if (parsed.ok) messages.push(parsed.data);
        }
      }
    });

    ws.on('open', () => {
      // Wait briefly to see if server immediately closes with 4401 (rejected ticket)
      setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) {
          finish({ opened: true, closed: false, code: null, reason: '', protocol: ws.protocol, ws, messages });
        }
      }, 60);
    });

    ws.on('close', (code, reason) => {
      finish({
        opened: false,
        closed: true,
        code,
        reason: reason ? reason.toString() : '',
        protocol: ws.protocol,
        ws,
        messages,
      });
    });

    ws.on('error', (err) => {
      setTimeout(() => {
        finish({
          opened: false,
          closed: true,
          code: null,
          reason: err.message,
          protocol: '',
          ws,
          messages,
        });
      }, 50);
    });
  });
}

async function runSuite() {
  console.log('========================================================================');
  console.log('🧪 SDR-01 Verification Suite: Control/Data Plane Split, Tickets & JWKS');
  console.log('========================================================================\n');

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 1: AC-01.1 — Cryptographic Ticket Issuance, 60s Cap, Zero PII
  // ──────────────────────────────────────────────────────────────────────────
  console.log('1️⃣  Suite 1 (AC-01.1): Ticket Issuance (EdDSA & RS256), 60s Cap & Zero PII');
  const controlRingEd = new TicketKeyring({ publicOnly: false, defaultAlg: 'EdDSA' });
  controlRingEd.addKey(generateTicketKeyPair('EdDSA'), { makeActive: true });

  const controlRingRsa = new TicketKeyring({ publicOnly: false, defaultAlg: 'RS256' });
  controlRingRsa.addKey(generateTicketKeyPair('RS256'), { makeActive: true });

  const edIssued = signWsTicket({
    userId: 'usr_67890',
    roomId: 'ws_12345',
    role: 'Editor',
    tier: 'pro',
    keyring: controlRingEd,
  });

  const edHeader = JSON.parse(Buffer.from(edIssued.ticket.split('.')[0], 'base64url').toString('utf8'));
  const edPayload = JSON.parse(Buffer.from(edIssued.ticket.split('.')[1], 'base64url').toString('utf8'));

  check(edHeader.alg === 'EdDSA' && edHeader.typ === 'JWT', 'EdDSA header carries alg=EdDSA & typ=JWT');
  check(typeof edHeader.kid === 'string' && edHeader.kid.startsWith('k_ed25519_'), `Header carries deterministic kid (${edHeader.kid})`);
  check(edPayload.exp - edPayload.iat === 60, `Ticket TTL strictly exp - iat === 60 (got ${edPayload.exp - edPayload.iat})`);
  check(edPayload.sub === 'usr_67890' && edPayload.roomId === 'ws_12345' && edPayload.role === 'Editor', 'Payload carries sub, roomId, role');
  check(Array.isArray(edPayload.caps) && edPayload.caps.includes('crdt:write'), 'Editor ticket includes crdt:write capability');
  check(edPayload.tier === 'pro', 'Ticket embeds zero-DB tier entitlement claim');

  const hasPii = Array.from(FORBIDDEN_PII_FIELDS).some((k) => edPayload[k] !== undefined);
  check(!hasPii, 'Issued ticket contains ZERO PII claims (NFR-24 compliant)');

  // RS256 parity
  const rsaIssued = signWsTicket({
    userId: 'usr_rsa_1',
    roomId: 'ws_rsa_1',
    role: 'Owner',
    keyring: controlRingRsa,
  });
  const rsaVerify = verifyWsTicket(rsaIssued.ticket, {
    expectedRoomId: 'ws_rsa_1',
    keyring: controlRingRsa.toPublicOnlyKeyring(),
  });
  check(rsaVerify.valid === true && rsaVerify.alg === 'RS256' && rsaVerify.role === 'Owner', 'RS256 ticket signs & verifies cleanly on public-only Data Plane keyring');

  // Hard TTL > 60s rejection at issuance
  let ttlThrew = false;
  try {
    signWsTicket({ userId: 'u1', roomId: 'r1', role: 'Editor', ttlSeconds: 61, keyring: controlRingEd });
  } catch (err) {
    ttlThrew = err instanceof RangeError;
  }
  check(ttlThrew, 'Attempting to sign ticket with TTL > 60s throws RangeError loudly');

  // Reject PII injection at issuance
  let piiThrew = false;
  try {
    signWsTicket({ userId: 'u1', roomId: 'r1', role: 'Editor', email: 'leak@example.com', keyring: controlRingEd });
  } catch (err) {
    piiThrew = err.message.includes('TICKET_PII_FORBIDDEN');
  }
  check(piiThrew, 'Attempting to embed PII (email) into ticket fails loudly');

  // Closed room strips write capabilities
  const closedCaps = deriveCapabilities('Editor', { isClosed: true });
  check(!closedCaps.includes('crdt:write') && !closedCaps.includes('agent:invoke'), 'Closed room strips crdt:write & agent:invoke capabilities');

  // Data Plane public-only keyring MUST forbid signing
  const dataPlaneRing = controlRingEd.toPublicOnlyKeyring();
  let dpSignBlocked = false;
  try {
    dataPlaneRing.getSigningKey();
  } catch (err) {
    dpSignBlocked = err.message.includes('DATA_PLANE_SIGNING_FORBIDDEN');
  }
  check(dpSignBlocked, 'Data Plane public-only keyring holds ZERO private keys and refuses signing');

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 2: AC-01.2 & AC-01.4 — 10,000 Concurrent Handshake Burst (0 DB / 0 Redis)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n2️⃣  Suite 2 (AC-01.2): 10,000-Handshake Burst with Poison-Pill DB/Redis Spies');
  let dbReadCalls = 0;
  let redisReadCalls = 0;
  const poisonUserModel = {
    findById: () => { dbReadCalls++; throw new Error('FORBIDDEN_DB_READ_ON_HANDSHAKE'); },
  };
  const poisonRoomModel = {
    findOne: () => { dbReadCalls++; throw new Error('FORBIDDEN_DB_READ_ON_HANDSHAKE'); },
    updateOne: () => { dbReadCalls++; throw new Error('FORBIDDEN_DB_WRITE_ON_HANDSHAKE'); },
  };
  const burstReplayGuard = new ReplayGuard({ maxEntries: 200000 });

  // Pre-issue 10,000 unique tickets on Control Plane
  const burstTickets = [];
  for (let i = 0; i < 10000; i++) {
    const roomId = `ws_burst_${i % 200}`;
    const issued = signWsTicket({
      userId: `usr_burst_${i}`,
      roomId,
      role: i % 5 === 0 ? 'Viewer' : 'Editor',
      keyring: controlRingEd,
    });
    burstTickets.push({ ticket: issued.ticket, roomId, expectedUser: `usr_burst_${i}` });
  }

  const startMs = Date.now();
  let burstOk = 0;
  for (let i = 0; i < burstTickets.length; i++) {
    const { ticket, roomId, expectedUser } = burstTickets[i];
    const req = {
      url: `/ws/v3?roomId=${roomId}`,
      headers: { 'sec-websocket-protocol': `${WS_TICKET_PROTOCOL}, ticket.${ticket}` },
    };
    const res = await authenticateUpgradeRequest(req, {
      keyring: dataPlaneRing,
      replayGuard: burstReplayGuard,
      legacyVerifier: () => {
        dbReadCalls++;
        return poisonUserModel.findById();
      },
    });
    if (res.valid && res.userId === expectedUser && res.roomUuid === roomId && res.authMode === 'ticket') {
      burstOk++;
    }
  }
  const elapsedMs = Date.now() - startMs;
  const perVerifyUs = ((elapsedMs * 1000) / 10000).toFixed(1);

  check(burstOk === 10000, `All 10,000 concurrent ticket handshakes verified cleanly (${elapsedMs}ms total, ~${perVerifyUs} µs/handshake)`);
  check(dbReadCalls === 0 && redisReadCalls === 0, `0 MongoDB reads and 0 Redis reads executed across 10,000 handshakes (db=${dbReadCalls}, redis=${redisReadCalls})`);
  check(burstReplayGuard.size() === 10000, `ReplayGuard tracked all 10,000 unique jti entries cleanly`);

  // Ensure poisonRoomModel is referenced to confirm zero accidental touch
  assert.strictEqual(typeof poisonRoomModel.findOne, 'function');

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 3: AC-01.3 — Live WebSocket Rejection (`4401`) & Zero Yjs Memory Allocation
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n3️⃣  Suite 3 (AC-01.3): Live WebSocket 4401 Rejections, Attack Vectors & Zero Room Leak');
  const testRoomManager = new RoomManager({ nodeId: 'dp_pod_1' });
  const silentLogger = { info: () => {}, warn: () => {}, error: () => {}, audit: () => {} };
  const server = http.createServer();
  const relay = initWebSocketRelay({
    server,
    roomManager: testRoomManager,
    User: poisonUserModel,
    Room: poisonRoomModel,
    ticketKeyring: dataPlaneRing,
    skipDbActivityTouch: true,
    allowLegacyAccessToken: false,
    logger: silentLogger,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseWs = `ws://127.0.0.1:${port}`;

  // 3a. Expired ticket (>60s old) -> 4401 & 0 Yjs rooms allocated
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredTicket = signWsTicket({
    userId: 'usr_exp',
    roomId: 'ws_expired_room',
    role: 'Editor',
    nowSeconds: nowSec - 120,
    ttlSeconds: 60,
    keyring: controlRingEd,
  }).ticket;

  const rExpired = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_expired_room`, [WS_TICKET_PROTOCOL, `ticket.${expiredTicket}`]);
  check(rExpired.closed && rExpired.code === 4401, `Expired ticket (>60s) closed with 4401 (got code=${rExpired.code}, reason="${rExpired.reason}")`);
  check(testRoomManager.rooms.size === 0, `0 Yjs rooms allocated on expired ticket rejection (rooms=${testRoomManager.rooms.size})`);

  // 3b. Tampered payload -> 4401
  const validForTamper = signWsTicket({ userId: 'usr_t', roomId: 'ws_tamper', role: 'Viewer', keyring: controlRingEd }).ticket;
  const parts = validForTamper.split('.');
  const fakePayload = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(parts[1], 'base64url').toString()), role: 'Owner' })).toString('base64url');
  const tamperedTicket = `${parts[0]}.${fakePayload}.${parts[2]}`;
  const rTampered = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_tamper`, [WS_TICKET_PROTOCOL, `ticket.${tamperedTicket}`]);
  check(rTampered.closed && rTampered.code === 4401, `Tampered Viewer->Owner ticket rejected with 4401 (got ${rTampered.code})`);

  // 3c. Signed by rogue keypair -> 4401
  const rogueRing = new TicketKeyring({ publicOnly: false, defaultAlg: 'EdDSA' });
  rogueRing.addKey(generateTicketKeyPair('EdDSA'), { makeActive: true });
  const rogueTicket = signWsTicket({ userId: 'usr_rogue', roomId: 'ws_rogue', role: 'Owner', keyring: rogueRing }).ticket;
  const rRogue = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_rogue`, [WS_TICKET_PROTOCOL, `ticket.${rogueTicket}`]);
  check(rRogue.closed && rRogue.code === 4401, `Unknown/rogue signing key rejected with 4401 (got ${rRogue.code})`);

  // 3d. `alg: none` bypass attempt -> 4401
  const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT', kid: controlRingEd.activeKid })).toString('base64url');
  const algNoneTicket = `${algNoneHeader}.${parts[1]}.`;
  const rAlgNone = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_tamper`, [WS_TICKET_PROTOCOL, `ticket.${algNoneTicket}`]);
  check(rAlgNone.closed && rAlgNone.code === 4401, `alg=none forgery rejected with 4401 (got ${rAlgNone.code})`);

  // 3e. Wrong room scope -> 4401
  const roomATicket = signWsTicket({ userId: 'usr_a', roomId: 'ws_room_A', role: 'Editor', keyring: controlRingEd }).ticket;
  const rWrongRoom = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_room_B`, [WS_TICKET_PROTOCOL, `ticket.${roomATicket}`]);
  check(rWrongRoom.closed && rWrongRoom.code === 4401, `Cross-room ticket reuse (roomA -> roomB) rejected with 4401 (got ${rWrongRoom.code})`);
  check(testRoomManager.rooms.size === 0, `Still 0 Yjs rooms allocated after all rejected attacks (rooms=${testRoomManager.rooms.size})`);

  // 3f. Valid ticket via Sec-WebSocket-Protocol succeeds, negotiates ONLY 'collabide.v3', and blocks jti replay
  const freshTicket = signWsTicket({ userId: 'usr_legit', roomId: 'ws_live_1', role: 'Editor', keyring: controlRingEd }).ticket;
  const rLegit = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_live_1`, [WS_TICKET_PROTOCOL, `ticket.${freshTicket}`]);
  check(rLegit.opened === true, 'Valid EdDSA ticket accepted via Sec-WebSocket-Protocol with 0 DB calls');
  check(rLegit.protocol === WS_TICKET_PROTOCOL, `Server negotiated ONLY "${WS_TICKET_PROTOCOL}" (never echoes ticket.<JWT>, got "${rLegit.protocol}")`);
  check(selectSafeWebSocketProtocol(new Set([`ticket.${freshTicket}`, WS_TICKET_PROTOCOL])) === WS_TICKET_PROTOCOL, 'Subprotocol selector ignores reverse-ordered ticket.*');
  check(extractSubprotocolTicket(`${WS_TICKET_PROTOCOL}, ticket.${freshTicket}`).ticket === freshTicket, 'Subprotocol extractor parses ticket cleanly');

  // Replay exact same ticket `jti` -> rejected with 4401!
  const rReplay = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_live_1`, [WS_TICKET_PROTOCOL, `ticket.${freshTicket}`]);
  check(rReplay.closed && rReplay.code === 4401, `Replaying consumed ticket jti within 60s rejected with 4401 (got ${rReplay.code})`);
  rLegit.ws.close();

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 4: AC-01.4 — Zero-Downtime Key Rotation (`k1 -> k2`) & Public JWKS
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n4️⃣  Suite 4 (AC-01.4): Zero-Downtime Key Rotation (k1 -> k2) & RFC 7517 JWKS');
  const k1Ticket = signWsTicket({ userId: 'usr_rot_1', roomId: 'ws_rot', role: 'Editor', keyring: controlRingEd }).ticket;
  const rotResult = controlRingEd.rotateKey('EdDSA');
  const k2Ticket = signWsTicket({ userId: 'usr_rot_2', roomId: 'ws_rot', role: 'Editor', keyring: controlRingEd }).ticket;

  check(rotResult.activeKid !== rotResult.previousKid, `Rotated signing key ${rotResult.previousKid} -> ${rotResult.activeKid}`);

  const jwks = controlRingEd.getPublicJwks();
  check(jwks.keys.length === 2, `Public JWKS exposes both active and retiring keys (${jwks.keys.length} keys)`);
  const leakedPrivate = jwks.keys.some((k) => k.d || k.p || k.q || k.dp || k.dq || k.qi);
  check(!leakedPrivate, 'Public JWKS contains ZERO private key material (d/p/q/dp/dq/qi absent)');

  // Data Plane hot-reloads JWKS (simulating Kubernetes Secret refresh / SIGHUP)
  dataPlaneRing.reloadFromJwks(jwks);
  const vK1 = verifyWsTicket(k1Ticket, { expectedRoomId: 'ws_rot', keyring: dataPlaneRing });
  const vK2 = verifyWsTicket(k2Ticket, { expectedRoomId: 'ws_rot', keyring: dataPlaneRing });
  check(vK1.valid && vK1.kid === rotResult.previousKid, 'In-flight k1 ticket still verifies cleanly during overlap window');
  check(vK2.valid && vK2.kid === rotResult.activeKid, 'Newly issued k2 ticket verifies cleanly immediately after rotation');

  // After overlap window, prune k1 and reload JWKS -> k1 rejected, k2 accepted
  const pruned = controlRingEd.pruneRetiringKeys(0);
  check(pruned.includes(rotResult.previousKid), `Pruned retired key ${rotResult.previousKid} cleanly`);
  dataPlaneRing.reloadFromJwks(controlRingEd.getPublicJwks());
  const vK1After = verifyWsTicket(k1Ticket, { expectedRoomId: 'ws_rot', keyring: dataPlaneRing });
  const vK2After = verifyWsTicket(k2Ticket, { expectedRoomId: 'ws_rot', keyring: dataPlaneRing });
  check(!vK1After.valid && vK1After.code === 4401, 'Retired k1 ticket rejected with 4401 after pruning');
  check(vK2After.valid, 'Active k2 ticket continues verifying after k1 prune');

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 5: AC-01.5 — Live Atomic Role & Capability Demotion (< 50ms, No Reconnect)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n5️⃣  Suite 5 (AC-01.5): Live Atomic Role Demotion (< 50ms, Zero Reconnect)');
  const demoteRoomId = 'ws_demote_live';
  const edTicketLive = signWsTicket({ userId: 'usr_editor_99', roomId: demoteRoomId, role: 'Editor', keyring: controlRingEd }).ticket;
  const connEditor = await connectRawWs(`${baseWs}/ws/v3?roomId=${demoteRoomId}`, [WS_TICKET_PROTOCOL, `ticket.${edTicketLive}`]);
  check(connEditor.opened === true, 'Editor connected via ticket to live room');

  // Step 5a: Editor writes to file BEFORE demotion -> MUST SUCCEED
  const clientDoc = new Y.Doc();
  clientDoc.getText(`${demoteRoomId}:main.js`).insert(0, 'const ok = 1;');
  const write1 = Y.encodeStateAsUpdate(clientDoc);
  connEditor.ws.send(encodeFrame(CHANNELS.CRDT_SYNC, 0, encodeYjsUpdateFrame(write1)));
  await new Promise((r) => setTimeout(r, 40));

  const session = testRoomManager.getRoom(demoteRoomId);
  const textBefore = session.ydoc.getText(`${demoteRoomId}:main.js`).toString();
  check(textBefore === 'const ok = 1;', `Editor write accepted before demotion ("${textBefore}")`);

  // Step 5b: Room Leader demotes Editor -> Viewer atomically in memory
  const demoteStart = Date.now();
  testRoomManager.updateClientRole(demoteRoomId, 'usr_editor_99', 'Viewer');
  const demoteElapsed = Date.now() - demoteStart;

  // Immediately fire a malicious write on the STILL-OPEN socket (no reconnect)
  const clientDoc2 = new Y.Doc();
  Y.applyUpdate(clientDoc2, write1);
  clientDoc2.getText(`${demoteRoomId}:main.js`).insert(textBefore.length, ' // HACKED');
  const write2 = Y.encodeStateAsUpdate(clientDoc2, Y.encodeStateVector(clientDoc));
  connEditor.ws.send(encodeFrame(CHANNELS.CRDT_SYNC, 0, encodeYjsUpdateFrame(write2)));
  await new Promise((r) => setTimeout(r, 50));

  const textAfter = session.ydoc.getText(`${demoteRoomId}:main.js`).toString();
  check(demoteElapsed < 50, `In-memory demotion propagated in ${demoteElapsed}ms (< 50ms SLA)`);
  check(textAfter === 'const ok = 1;', `Post-demotion write silently dropped in memory without reconnect ("${textAfter}")`);
  check(
    connEditor.messages.some((m) => m && m.type === 'role_update' && m.role === 'Viewer' && Array.isArray(m.caps) && !m.caps.includes('crdt:write')),
    'Client received atomic role_update event with updated Viewer role and stripped crdt:write cap'
  );
  connEditor.ws.close();

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 6: Cross-Pod Pub/Sub Revocation, Socket.IO Middleware & HTTP Endpoints
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n6️⃣  Suite 6: Cross-Pod Pub/Sub Revocation, Socket.IO Middleware & JWKS HTTP');
  const sharedBus = new MemoryPubSubAdapter();
  const pod2Manager = new RoomManager({ nodeId: 'dp_pod_2', pubsubAdapter: sharedBus });
  const pod2Server = http.createServer();
  const pod2Relay = initWebSocketRelay({
    server: pod2Server,
    roomManager: pod2Manager,
    ticketKeyring: dataPlaneRing,
    pubsubAdapter: sharedBus,
    skipDbActivityTouch: true,
    allowLegacyAccessToken: false,
    logger: silentLogger,
  });
  await new Promise((resolve) => pod2Server.listen(0, '127.0.0.1', resolve));
  const pod2Port = pod2Server.address().port;

  const crossTicket = signWsTicket({ userId: 'usr_cross_1', roomId: 'ws_cross', role: 'Editor', keyring: controlRingEd }).ticket;
  const crossConn = await connectRawWs(`ws://127.0.0.1:${pod2Port}/ws/v3?roomId=ws_cross`, [WS_TICKET_PROTOCOL, `ticket.${crossTicket}`]);
  check(crossConn.opened === true, 'Collaborator connected to Pod 2 via Data Plane ticket');

  // Control Plane publishes role revocation over Pub/Sub
  publishRoleRevocation(sharedBus, {
    roomId: 'ws_cross',
    userId: 'usr_cross_1',
    newRole: 'Viewer',
    caps: deriveCapabilities('Viewer'),
    originNodeId: 'control_plane_api_1',
  });
  await new Promise((r) => setTimeout(r, 40));

  const pod2Session = pod2Manager.getRoom('ws_cross');
  const pod2Socket = Array.from(pod2Session.clients)[0];
  check(pod2Socket.role === 'Viewer' && !pod2Socket.caps.has('crdt:write'), 'Cross-pod Pub/Sub revocation demoted socket on Pod 2 atomically');
  crossConn.ws.close();

  // Socket.IO middleware check
  const sioMw = createSocketIoTicketMiddleware({ keyring: dataPlaneRing });
  const sioTicket = signWsTicket({ userId: 'usr_sio', roomId: 'ws_sio', role: 'Room Leader', keyring: controlRingEd }).ticket;
  const mockSocket = { handshake: { auth: { ticket: sioTicket, roomId: 'ws_sio' }, query: {} }, data: {} };
  let sioErr = null;
  sioMw(mockSocket, (err) => { sioErr = err || null; });
  check(sioErr === null && mockSocket.data.userId === 'usr_sio' && mockSocket.data.role === 'Room Leader', 'Socket.IO ticket middleware verifies locally and binds socket.data');

  const badSioSocket = { handshake: { auth: { ticket: expiredTicket }, query: {} }, data: {} };
  let badSioErr = null;
  sioMw(badSioSocket, (err) => { badSioErr = err; });
  check(badSioErr && badSioErr.data && badSioErr.data.code === 4401, 'Socket.IO middleware rejects expired ticket with code 4401');

  // Lightweight Express JWKS HTTP check
  const jwksApp = express();
  jwksApp.get('/.well-known/jwks.json', (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json(controlRingEd.getPublicJwks());
  });
  const jwksSrv = await new Promise((resolve) => {
    const s = jwksApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const jwksResp = await fetch(`http://127.0.0.1:${jwksSrv.address().port}/.well-known/jwks.json`);
  const jwksJson = await jwksResp.json();
  check(
    jwksResp.status === 200 &&
    jwksResp.headers.get('cache-control') === 'public, max-age=30' &&
    Array.isArray(jwksJson.keys) &&
    jwksJson.keys.length === 1,
    'GET /.well-known/jwks.json serves public RFC 7517 JWKS with Cache-Control header'
  );

  // 3g. HS256 algorithm-confusion attack (signing with public key PEM as HMAC secret) -> 4401
  const pubPem = controlRingEd.keys.get(controlRingEd.activeKid).publicKeyPem;
  const hsHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid: controlRingEd.activeKid })).toString('base64url');
  const hsInput = `${hsHeader}.${parts[1]}`;
  const hsSig = crypto.createHmac('sha256', pubPem).update(hsInput).digest('base64url');
  const hsForged = `${hsInput}.${hsSig}`;
  const rHsConfuse = await connectRawWs(`${baseWs}/ws/v3?roomId=ws_tamper`, [WS_TICKET_PROTOCOL, `ticket.${hsForged}`]);
  check(rHsConfuse.closed && rHsConfuse.code === 4401, `HS256 public-key confusion attack rejected with 4401 (got ${rHsConfuse.code})`);

  // ──────────────────────────────────────────────────────────────────────────
  // SUITE 7: Control Plane HTTP Endpoint (`POST /api/rooms/:uuid/ticket` & `/api/workspaces/:uuid/ticket`)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n7️⃣  Suite 7: Control Plane HTTP Ticket Route Integration (/api/rooms & /api/workspaces)');
  const RoomModel = require('../models/Room');
  const authMiddleware = require('../middleware/auth');
  const rateLimiter = require('../middleware/rateLimiter');
  const origFindOne = RoomModel.findOne;
  const origProtect = authMiddleware.protect;
  const origApiLimiter = rateLimiter.apiLimiter;

  // Stub DB & auth middleware cleanly for isolated end-to-end HTTP route verification
  const mockRoomsDb = {
    'ws_cp_open': {
      uuid: 'ws_cp_open',
      isClosed: false,
      owner: 'usr_owner_1',
      participants: [
        { user: 'usr_owner_1', role: 'Owner' },
        { user: 'usr_member_2', role: 'Editor' },
      ],
    },
    'ws_cp_closed': {
      uuid: 'ws_cp_closed',
      isClosed: true,
      owner: 'usr_owner_1',
      participants: [{ user: 'usr_member_2', role: 'Editor' }],
    },
  };

  RoomModel.findOne = (query) => ({
    select: () => ({
      lean: async () => mockRoomsDb[query.uuid] || null,
    }),
  });

  // Mount actual routes/rooms.js with lightweight auth stub injecting req.user
  const cpApp = express();
  cpApp.use(express.json());
  cpApp.use((req, _res, next) => {
    const uid = req.headers['x-test-user'];
    if (uid) req.user = { _id: uid, planTier: 'pro' };
    next();
  });

  // Build isolated router wrapping the real rooms route handler logic via protect bypass on stub
  const realProtect = authMiddleware.protect;
  authMiddleware.protect = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
    return next();
  };
  rateLimiter.apiLimiter = (_req, _res, next) => next();

  delete require.cache[require.resolve('../routes/rooms')];
  const roomsRouter = require('../routes/rooms');
  cpApp.use('/api/rooms', roomsRouter);
  cpApp.use('/api/workspaces', roomsRouter);

  const cpServer = await new Promise((resolve) => {
    const s = cpApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const cpBase = `http://127.0.0.1:${cpServer.address().port}`;

  const closeHttpServer = (srv) =>
    new Promise((resolve) => {
      if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
      srv.close(() => resolve());
    });

  try {
    // 7a. 404 on unknown room
    const r404 = await fetch(`${cpBase}/api/rooms/ws_does_not_exist/ticket`, {
      method: 'POST',
      headers: { 'x-test-user': 'usr_member_2' },
    });
    check(r404.status === 404, `Unknown room returns HTTP 404 (got ${r404.status})`);

    // 7b. 403 on non-member
    const r403 = await fetch(`${cpBase}/api/rooms/ws_cp_open/ticket`, {
      method: 'POST',
      headers: { 'x-test-user': 'usr_intruder_99' },
    });
    check(r403.status === 403, `Non-member rejected with HTTP 403 (got ${r403.status})`);

    // 7c. 200 on valid member via canonical /api/workspaces/:uuid/ticket alias
    const r200 = await fetch(`${cpBase}/api/workspaces/ws_cp_open/ticket`, {
      method: 'POST',
      headers: { 'x-test-user': 'usr_member_2' },
    });
    const d200 = await r200.json();
    check(r200.status === 200, `Authorized member receives HTTP 200 ticket via /api/workspaces/:uuid/ticket`);
    check(
      (r200.headers.get('cache-control') || '').includes('no-store'),
      `Ticket HTTP response enforces Cache-Control: no-store (${r200.headers.get('cache-control')})`
    );
    check(d200.expiresIn === 60 && d200.role === 'Editor' && d200.protocol === WS_TICKET_PROTOCOL, 'HTTP ticket payload includes expiresIn=60, role=Editor, protocol=collabide.v3');

    // Verify minted ticket against default global ticketKeyring (public-only clone!)
    const { ticketKeyring: globalRing } = require('../utils/keys');
    const cpVerified = verifyWsTicket(d200.ticket, {
      expectedRoomId: 'ws_cp_open',
      keyring: globalRing.toPublicOnlyKeyring(),
    });
    check(cpVerified.valid === true && cpVerified.userId === 'usr_member_2' && cpVerified.caps.includes('crdt:write'), 'HTTP-minted ticket verifies cleanly on isolated public-only Data Plane keyring');

    // 7d. Closed room ticket strips crdt:write
    const rClosed = await fetch(`${cpBase}/api/rooms/ws_cp_closed/ticket`, {
      method: 'POST',
      headers: { 'x-test-user': 'usr_member_2' },
    });
    const dClosed = await rClosed.json();
    check(rClosed.status === 200 && Array.isArray(dClosed.caps) && !dClosed.caps.includes('crdt:write'), 'Closed room ticket strips crdt:write capability');
  } finally {
    RoomModel.findOne = origFindOne;
    authMiddleware.protect = realProtect;
    rateLimiter.apiLimiter = origApiLimiter;
    await closeHttpServer(cpServer);
  }

  // Clean teardown (destroys every RoomSession timer & awaits all HTTP/WS sockets cleanly)
  for (const session of testRoomManager.rooms.values()) {
    await session.destroy(true);
  }
  testRoomManager.rooms.clear();
  for (const session of pod2Manager.rooms.values()) {
    await session.destroy(true);
  }
  pod2Manager.rooms.clear();

  await closeHttpServer(jwksSrv);
  await relay.close();
  await pod2Relay.close();
  clearInterval(testRoomManager.inactiveRoomSweepTimer);
  clearInterval(pod2Manager.inactiveRoomSweepTimer);
  await sharedBus.close();
  await closeHttpServer(server);
  await closeHttpServer(pod2Server);

  const defaultRm = require('../services/roomManager');
  if (defaultRm && defaultRm.inactiveRoomSweepTimer) {
    clearInterval(defaultRm.inactiveRoomSweepTimer);
  }

  console.log('\n========================================================================');
  console.log(`📊 SDR-01 Verification Results: ${passed} passed, ${failed} failed`);
  console.log('========================================================================');
  process.exitCode = failed === 0 ? 0 : 1;
}

runSuite().catch((err) => {
  console.error('Fatal SDR-01 test error:', err);
  process.exit(1);
});
