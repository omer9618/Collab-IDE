/**
 * @file modules/websocket-relay/authGuard.js
 * @module modules/websocket-relay/authGuard
 * @description SDR-01 Zero-DB Data Plane Authentication Guard & Live Revocation Listener.
 *
 * Responsibilities:
 * 1. Parse target `roomId` from both Phase 1 (`/ws/:roomUuid`) and Phase 2 (`/ws/v3?roomId=:roomUuid`) URIs.
 * 2. Extract Data Plane tickets from `Sec-WebSocket-Protocol: collabide.v3, ticket.<JWT>` (preferred, zero URL leak)
 *    or `?ticket=<JWT>` (dev/test compatibility).
 * 3. Verify tickets 100% locally in CPU RAM against the public JWKS keyring — ZERO DB / ZERO Redis queries.
 * 4. Provide `handleProtocols` for `ws.Server` ensuring `ticket.<JWT>` is NEVER echoed back in HTTP 101 headers.
 * 5. Provide Socket.IO ticket verification middleware (`createSocketIoTicketMiddleware`) with `socket.data` binding.
 * 6. Bridge atomic Control Plane -> Data Plane role & capability revocations over Pub/Sub (`room:role_update`).
 */

const {
  WS_TICKET_PROTOCOL,
  TICKET_SUBPROTOCOL_PREFIX,
  verifyWsTicket,
  extractSubprotocolTicket,
  ReplayGuard,
} = require('../../utils/ticketAuth');
const { ticketKeyring: defaultKeyring } = require('../../utils/keys');

const ROLE_REVOCATION_CHANNEL_PREFIX = 'room:role_update:';
const ROLE_REVOCATION_GLOBAL_CHANNEL = 'room:role_update';

/**
 * Resolves the target room identifier from an HTTP upgrade request URL.
 * Supports:
 * - Phase 2 Envoy consistent ring-hash URI: `/ws/v3?roomId=<uuid>` or `/ws/<uuid>?roomId=<uuid>`
 * - Phase 1 y-websocket URI: `/ws/<uuid>` or `/<uuid>`
 *
 * @param {URL} parsedUrl
 * @returns {string}
 */
function extractRoomIdFromUrl(parsedUrl) {
  const queryRoomId = parsedUrl.searchParams.get('roomId');
  if (queryRoomId && queryRoomId.trim()) {
    return queryRoomId.trim();
  }
  const cleanPath = parsedUrl.pathname
    .replace(/^\/ws\/v3\/?/, '/')
    .replace(/^\/sandbox\/v3\/?/, '/')
    .replace(/^\/ws\/?/, '/');
  return cleanPath.replace(/^\/+/, '').replace(/\/+$/, '');
}

/**
 * `ws.Server` protocol negotiator ensuring `ticket.<JWT>` is NEVER echoed back in
 * the HTTP 101 `Sec-WebSocket-Protocol` response header.
 *
 * @param {Set<string>} protocols - Set of client-offered subprotocols
 * @returns {string|false}
 */
function selectSafeWebSocketProtocol(protocols) {
  if (!protocols) return false;
  if (typeof protocols.has === 'function') {
    if (protocols.has(WS_TICKET_PROTOCOL)) {
      return WS_TICKET_PROTOCOL;
    }
    for (const proto of protocols) {
      if (!proto.startsWith(TICKET_SUBPROTOCOL_PREFIX)) {
        return proto;
      }
    }
    return false;
  }
  return false;
}

/**
 * Authenticates an incoming HTTP WebSocket Upgrade request.
 *
 * FAST PATH (SDR-01 Data Plane Ticket):
 *   Whenever `Sec-WebSocket-Protocol` carries `collabide.v3` / `ticket.<JWT>` OR `?ticket=<JWT>`
 *   is provided, verification executes 100% locally in CPU RAM with ZERO MongoDB or Redis calls.
 *   Invalid/expired/tampered/wrong-room tickets return `{ valid: false, authMode: 'ticket', closeCode: 4401 }`.
 *
 * LEGACY COMPATIBILITY PATH (Phase 1):
 *   When no ticket is presented and `?token=<accessJWT>` is supplied (and `allowLegacyAccessToken !== false`),
 *   delegates to `legacyVerifier` so Phase 1 clients and existing Phase 1 test suites remain 100% compatible.
 *
 * @async
 * @param {import('http').IncomingMessage} request
 * @param {object} [options={}]
 * @param {import('../../utils/keys').TicketKeyring} [options.keyring]
 * @param {ReplayGuard|null} [options.replayGuard]
 * @param {number} [options.clockToleranceSec=5]
 * @param {boolean} [options.allowQueryTicket=true]
 * @param {boolean} [options.allowLegacyAccessToken=true]
 * @param {Function|null} [options.legacyVerifier=null]
 * @param {object} [options.logger]
 * @returns {Promise<object>}
 */
async function authenticateUpgradeRequest(request, options = {}) {
  const {
    keyring = defaultKeyring,
    replayGuard = null,
    clockToleranceSec = 5,
    allowQueryTicket = true,
    allowLegacyAccessToken = true,
    legacyVerifier = null,
    logger = null,
  } = options;

  const parsedUrl = new URL(request.url, 'http://localhost');
  const roomUuid = extractRoomIdFromUrl(parsedUrl);

  const subproto = extractSubprotocolTicket(request.headers && request.headers['sec-websocket-protocol']);
  const queryTicket = allowQueryTicket ? parsedUrl.searchParams.get('ticket') : null;
  const legacyToken = parsedUrl.searchParams.get('token');

  // ── 1. SDR-01 ZERO-DB DATA PLANE TICKET PATH ───────────────────────────────
  const isTicketAttempt =
    subproto.hasTicketProtocol ||
    subproto.negotiatedProtocol === WS_TICKET_PROTOCOL ||
    queryTicket !== null;

  if (isTicketAttempt) {
    const rawTicket = subproto.ticket !== null ? subproto.ticket : queryTicket;
    const verified = verifyWsTicket(rawTicket, {
      expectedRoomId: roomUuid || undefined,
      keyring,
      clockToleranceSec,
      replayGuard,
    });

    if (!verified.valid) {
      if (logger && logger.warn) {
        logger.warn('Data Plane ticket rejected', {
          roomId: roomUuid || 'unknown',
          errorCode: verified.errorCode,
        });
      }
      return {
        valid: false,
        authMode: 'ticket',
        status: 401,
        closeCode: 4401,
        errorCode: verified.errorCode,
        error: verified.error,
        roomUuid,
      };
    }

    return {
      valid: true,
      authMode: 'ticket',
      user: { _id: verified.userId }, // Zero-PII minimal identity (0 DB reads!)
      userId: verified.userId,
      roomUuid: verified.roomId,
      role: verified.role,
      caps: verified.caps,
      tier: verified.tier,
      jti: verified.jti,
      kid: verified.kid,
      alg: verified.alg,
      ticketExp: verified.exp,
      ticketIat: verified.iat,
    };
  }

  // ── 2. LEGACY PHASE 1 ACCESS TOKEN FALLBACK ────────────────────────────────
  if (allowLegacyAccessToken && legacyToken && typeof legacyVerifier === 'function') {
    const legacyResult = await legacyVerifier(legacyToken, roomUuid);
    if (!legacyResult.valid) {
      return {
        ...legacyResult,
        authMode: 'legacy',
      };
    }
    return {
      ...legacyResult,
      authMode: 'legacy',
      userId: legacyResult.user && legacyResult.user._id ? legacyResult.user._id.toString() : undefined,
      caps: null, // Derived by RoomSession from role
      tier: 'free',
    };
  }

  return {
    valid: false,
    authMode: 'none',
    status: 401,
    closeCode: 4401,
    errorCode: 'AUTHENTICATION_TICKET_MISSING',
    error: 'Authentication ticket is required.',
    roomUuid,
  };
}

/**
 * Creates a Socket.IO authentication middleware implementing SDR-01.3 & SDR-01.4.
 * Verifies tickets purely in local memory and attaches `{ userId, roomId, role, caps, tier }` to `socket.data`.
 *
 * @param {object} [options={}]
 * @param {import('../../utils/keys').TicketKeyring} [options.keyring]
 * @param {ReplayGuard|null} [options.replayGuard]
 * @param {number} [options.clockToleranceSec=5]
 * @param {string|null} [options.legacyPublicKey=null] - Optional RS256 public key for Phase 1 voice compatibility
 * @returns {(socket: object, next: Function) => void}
 */
function createSocketIoTicketMiddleware(options = {}) {
  const {
    keyring = defaultKeyring,
    replayGuard = null,
    clockToleranceSec = 5,
    legacyPublicKey = null,
  } = options;

  return (socket, next) => {
    const handshake = socket.handshake || {};
    const authObj = handshake.auth || {};
    const queryObj = handshake.query || {};

    const ticket = authObj.ticket || queryObj.ticket || null;
    const expectedRoomId = authObj.roomId || queryObj.roomId || undefined;

    if (ticket) {
      const result = verifyWsTicket(ticket, {
        expectedRoomId,
        keyring,
        clockToleranceSec,
        replayGuard,
      });

      if (!result.valid) {
        const err = new Error(result.errorCode || 'AUTHENTICATION_TICKET_INVALID');
        err.data = { code: 4401, errorCode: result.errorCode, message: result.error };
        return next(err);
      }

      socket.data = {
        ...(socket.data || {}),
        userId: result.userId,
        roomId: result.roomId,
        role: result.role,
        caps: result.caps,
        tier: result.tier,
        jti: result.jti,
        ticketExp: result.exp,
        authMode: 'ticket',
      };
      return next();
    }

    // Legacy Phase 1 Socket.IO access token compatibility
    const legacyToken = authObj.token || queryObj.token || null;
    if (legacyToken && legacyPublicKey) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(legacyToken, legacyPublicKey, { algorithms: ['RS256'] });
        socket.data = {
          ...(socket.data || {}),
          userId: decoded.userId ? String(decoded.userId) : undefined,
          authMode: 'legacy',
        };
        return next();
      } catch (err) {
        const authErr = new Error('AUTHENTICATION_TOKEN_INVALID');
        authErr.data = { code: 4401, message: 'Invalid or expired access token.' };
        return next(authErr);
      }
    }

    const missingErr = new Error('AUTHENTICATION_TICKET_MISSING');
    missingErr.data = { code: 4401, message: 'Authentication ticket is missing.' };
    return next(missingErr);
  };
}

/**
 * Publishes an immediate atomic role/capability invalidation event from Control Plane to Data Plane pods (SDR-01.5).
 *
 * @param {object} pubsubAdapter
 * @param {{ roomId: string, userId: string, newRole: string, caps?: string[], originNodeId?: string }} event
 */
function publishRoleRevocation(pubsubAdapter, event) {
  if (!pubsubAdapter || typeof pubsubAdapter.publish !== 'function') return;
  const payload = {
    type: 'role_update',
    roomId: event.roomId,
    userId: String(event.userId),
    newRole: event.newRole,
    caps: Array.isArray(event.caps) ? event.caps : null,
    originNodeId: event.originNodeId || 'control_plane',
    ts: Date.now(),
  };
  pubsubAdapter.publish(`${ROLE_REVOCATION_CHANNEL_PREFIX}${event.roomId}`, payload);
  pubsubAdapter.publish(ROLE_REVOCATION_GLOBAL_CHANNEL, payload);
}

/**
 * Subscribes a Data Plane pod's `roomManager` to live Control Plane role/capability revocations (SDR-01.5).
 *
 * @param {object} options
 * @param {object} options.pubsubAdapter
 * @param {object} options.roomManager
 * @returns {() => void} Unsubscribe cleanup function
 */
function subscribeRoleRevocations({ pubsubAdapter, roomManager }) {
  if (!pubsubAdapter || typeof pubsubAdapter.subscribe !== 'function' || !roomManager) {
    return () => {};
  }

  const handler = (_channel, msg) => {
    if (!msg || msg.type !== 'role_update' || !msg.roomId || !msg.userId || !msg.newRole) {
      return;
    }
    if (msg.originNodeId && msg.originNodeId === roomManager.nodeId) {
      return;
    }
    const session = roomManager.getRoom(msg.roomId);
    if (session && typeof session.updateUserRole === 'function') {
      session.updateUserRole(msg.userId, msg.newRole, msg.caps);
    }
  };

  pubsubAdapter.subscribe(ROLE_REVOCATION_GLOBAL_CHANNEL, handler);

  return () => {
    if (typeof pubsubAdapter.unsubscribe === 'function') {
      pubsubAdapter.unsubscribe(ROLE_REVOCATION_GLOBAL_CHANNEL, handler);
    }
  };
}

module.exports = {
  ROLE_REVOCATION_CHANNEL_PREFIX,
  ROLE_REVOCATION_GLOBAL_CHANNEL,
  extractRoomIdFromUrl,
  selectSafeWebSocketProtocol,
  authenticateUpgradeRequest,
  createSocketIoTicketMiddleware,
  publishRoleRevocation,
  subscribeRoleRevocations,
  ReplayGuard,
};
