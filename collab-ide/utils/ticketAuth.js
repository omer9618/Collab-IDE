/**
 * @file utils/ticketAuth.js
 * @module utils/ticketAuth
 * @description SDR-01 Control Plane vs. Data Plane Split — Cryptographic WebSocket Ticket Engine.
 *
 * Implements:
 * - Short-lived, zero-PII EdDSA (Ed25519) & RS256 WebSocket tickets (`exp - iat <= 60s`, NFR-24 compliant)
 * - 100% synchronous in-memory cryptographic verification on Data Plane pods (0 MongoDB / 0 Redis calls)
 * - Strict algorithm pinning to registered JWKS `kid` (blocks `alg: none` & HMAC key-confusion attacks)
 * - Bounded O(1) rotating `jti` ReplayGuard preventing ticket replay bursts within the 60s TTL window
 * - Sec-WebSocket-Protocol subprotocol extraction (`collabide.v3, ticket.<JWT>`) so tickets never hit URL logs
 * - Authoritative role -> capability bitmask resolution for atomic live revocation
 */

const crypto = require('crypto');
const { ticketKeyring: defaultKeyring, SUPPORTED_TICKET_ALGS } = require('./keys');

const WS_TICKET_PROTOCOL = 'collabide.v3';
const TICKET_SUBPROTOCOL_PREFIX = 'ticket.';
const TICKET_TYP = 'ws-ticket';
const TICKET_MAX_TTL_SECONDS = 60;
const TICKET_MAX_BYTES = 4096;
const DEFAULT_CLOCK_TOLERANCE_SECONDS = 5;

const VALID_ROLES = new Set(['Owner', 'Room Leader', 'Editor', 'Viewer']);
const VALID_TIERS = new Set(['free', 'pro', 'team', 'enterprise']);

/**
 * Forbidden PII keys that MUST NEVER appear inside Data Plane tickets (NFR-24, SDR-01.2).
 */
const FORBIDDEN_PII_FIELDS = new Set([
  'email',
  'displayName',
  'display_name',
  'name',
  'ip',
  'ipAddress',
  'phone',
  'password',
  'avatarColor',
]);

/**
 * Canonical role -> capability matrix (SDR-01.2, FR-69).
 */
const ROLE_CAPABILITIES = Object.freeze({
  Owner: Object.freeze([
    'crdt:read',
    'crdt:write',
    'chat:send',
    'sfu:publish',
    'pty:attach',
    'pty:write',
    'agent:view',
    'agent:invoke',
    'agent:approve_tools',
    'room:manage',
  ]),
  'Room Leader': Object.freeze([
    'crdt:read',
    'crdt:write',
    'chat:send',
    'sfu:publish',
    'pty:attach',
    'pty:write',
    'agent:view',
    'agent:invoke',
    'agent:approve_tools',
    'room:manage',
  ]),
  Editor: Object.freeze([
    'crdt:read',
    'crdt:write',
    'chat:send',
    'sfu:publish',
    'pty:attach',
    'pty:write',
    'agent:view',
    'agent:invoke',
  ]),
  Viewer: Object.freeze([
    'crdt:read',
    'chat:send',
    'sfu:subscribe',
    'agent:view',
  ]),
});

/**
 * Derives the authoritative capability list for a participant role and live room state.
 *
 * @param {string} role - 'Owner' | 'Room Leader' | 'Editor' | 'Viewer'
 * @param {object} [options={}]
 * @param {boolean} [options.isClosed=false] - Closed rooms strip write/execution capabilities
 * @param {boolean} [options.examMode=false] - Exam mode strips AI agent capabilities
 * @param {string[]|null} [options.overrideCaps=null] - Explicit capability subset override
 * @returns {string[]}
 */
function deriveCapabilities(role, options = {}) {
  if (!VALID_ROLES.has(role)) {
    throw new Error(`Invalid room role "${role}".`);
  }

  let caps = options.overrideCaps && Array.isArray(options.overrideCaps)
    ? Array.from(new Set(options.overrideCaps.filter((c) => typeof c === 'string' && c.length > 0)))
    : [...ROLE_CAPABILITIES[role]];

  if (options.isClosed) {
    caps = caps.filter(
      (c) => c !== 'crdt:write' && c !== 'pty:write' && c !== 'agent:invoke' && c !== 'sfu:publish'
    );
  }

  if (options.examMode) {
    caps = caps.filter((c) => !c.startsWith('agent:'));
  }

  return caps;
}

/**
 * Base64url encoding helper (RFC 7515).
 *
 * @param {Buffer|string} input
 * @returns {string}
 */
function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf.toString('base64url');
}

/**
 * Strict Base64url decoder rejecting malformed characters.
 *
 * @param {string} segment
 * @returns {Buffer}
 */
function base64UrlDecode(segment) {
  if (typeof segment !== 'string' || !/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new Error('Malformed base64url segment.');
  }
  return Buffer.from(segment, 'base64url');
}

/**
 * Generates a cryptographically strong, collision-free ticket identifier (`jti`).
 *
 * @returns {string}
 */
function generateTicketJti() {
  return `tkt_${crypto.randomBytes(18).toString('base64url')}`;
}

/**
 * Bounded O(1) sliding-window `jti` replay protection guard.
 *
 * COMPLEXITY & MEMORY:
 * - Lookup & insert: O(1) average time.
 * - Memory: Strictly bounded by `maxEntries` across two rotating buckets (current + previous).
 *   Buckets flip every `windowMs` (default 65s > 60s ticket TTL + 5s clock tolerance),
 *   guaranteeing zero unbounded memory leaks across 100k+ daily handshakes.
 */
class ReplayGuard {
  /**
   * @param {object} [options={}]
   * @param {number} [options.windowMs=65000] - Rotation interval in ms
   * @param {number} [options.maxEntries=200000] - Hard ceiling per bucket to bound RSS
   */
  constructor(options = {}) {
    this.windowMs = Number.isFinite(options.windowMs) && options.windowMs > 0 ? options.windowMs : 65000;
    this.maxEntries = Number.isFinite(options.maxEntries) && options.maxEntries > 0 ? options.maxEntries : 200000;
    this.current = new Set();
    this.previous = new Set();
    this.lastRotatedAt = Date.now();
  }

  /**
   * Rotates buckets lazily when `windowMs` has elapsed (requires zero background timers!).
   *
   * @private
   * @param {number} nowMs
   */
  _maybeRotate(nowMs) {
    const elapsed = nowMs - this.lastRotatedAt;
    if (elapsed >= this.windowMs * 2) {
      this.previous.clear();
      this.current.clear();
      this.lastRotatedAt = nowMs;
    } else if (elapsed >= this.windowMs) {
      this.previous = this.current;
      this.current = new Set();
      this.lastRotatedAt = nowMs;
    }
  }

  /**
   * Atomically checks whether `jti` has already been consumed and marks it seen if fresh.
   *
   * @param {string} jti
   * @param {number} [nowMs=Date.now()]
   * @returns {boolean} True if fresh and newly recorded; false if replay detected
   */
  consume(jti, nowMs = Date.now()) {
    if (!jti || typeof jti !== 'string') return false;
    this._maybeRotate(nowMs);

    if (this.current.has(jti) || this.previous.has(jti)) {
      return false;
    }

    // Hard memory cap protection under extreme flood
    if (this.current.size >= this.maxEntries) {
      this.previous = this.current;
      this.current = new Set();
      this.lastRotatedAt = nowMs;
    }

    this.current.add(jti);
    return true;
  }

  /**
   * Returns current entry count across active buckets (for telemetry).
   *
   * @returns {number}
   */
  size() {
    return this.current.size + this.previous.size;
  }

  clear() {
    this.current.clear();
    this.previous.clear();
    this.lastRotatedAt = Date.now();
  }
}

/**
 * Signs an ephemeral, zero-PII Control Plane WebSocket Ticket (SDR-01.1, SDR-01.2).
 *
 * @param {object} params
 * @param {string} params.userId - Authenticated user ID (placed in `sub`)
 * @param {string} params.roomId - Target workspace/room UUID
 * @param {string} params.role - Authoritative role ('Owner'|'Room Leader'|'Editor'|'Viewer')
 * @param {string[]} [params.caps] - Capability list (defaults to role-derived capabilities)
 * @param {string} [params.tier='free'] - Tenant tier entitlement ('free'|'pro'|'team'|'enterprise')
 * @param {boolean} [params.isClosed=false] - Whether room is closed
 * @param {boolean} [params.examMode=false] - Whether exam mode is active
 * @param {number} [params.ttlSeconds=60] - Ticket lifetime in seconds (strictly 1..60)
 * @param {number} [params.nowSeconds] - Optional Unix timestamp override (for deterministic tests)
 * @param {import('./keys').TicketKeyring} [params.keyring] - Signing keyring (Control Plane only)
 * @returns {{ ticket: string, claims: object, kid: string, alg: string, expiresIn: number, expiresAt: string }}
 */
function signWsTicket(params) {
  if (!params || typeof params !== 'object') {
    throw new TypeError('signWsTicket requires a parameters object.');
  }

  const {
    userId,
    roomId,
    role,
    caps,
    tier = 'free',
    isClosed = false,
    examMode = false,
    ttlSeconds = TICKET_MAX_TTL_SECONDS,
    nowSeconds,
    keyring = defaultKeyring,
  } = params;

  if (!userId || typeof String(userId) !== 'string' || String(userId).trim() === '') {
    throw new Error('TICKET_SIGN_INVALID: userId is required.');
  }
  if (!roomId || typeof roomId !== 'string' || roomId.trim() === '') {
    throw new Error('TICKET_SIGN_INVALID: roomId is required.');
  }
  if (!VALID_ROLES.has(role)) {
    throw new Error(`TICKET_SIGN_INVALID: unsupported role "${role}".`);
  }
  if (!VALID_TIERS.has(tier)) {
    throw new Error(`TICKET_SIGN_INVALID: unsupported tier "${tier}".`);
  }
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > TICKET_MAX_TTL_SECONDS) {
    throw new RangeError(
      `TICKET_TTL_OUT_OF_BOUNDS: ttlSeconds (${ttlSeconds}) must be an integer between 1 and ${TICKET_MAX_TTL_SECONDS}.`
    );
  }

  // Reject any accidental PII passed in caller object
  for (const forbiddenKey of FORBIDDEN_PII_FIELDS) {
    if (params[forbiddenKey] !== undefined) {
      throw new Error(`TICKET_PII_FORBIDDEN: PII field "${forbiddenKey}" must never be embedded in tickets (NFR-24).`);
    }
  }

  const signingKey = keyring.getSigningKey();
  const iat = Number.isInteger(nowSeconds) ? nowSeconds : Math.floor(Date.now() / 1000);
  const exp = iat + ttlSeconds;
  const resolvedCaps = deriveCapabilities(role, {
    isClosed,
    examMode,
    overrideCaps: Array.isArray(caps) ? caps : null,
  });

  const header = {
    alg: signingKey.alg,
    typ: 'JWT',
    kid: signingKey.kid,
  };

  const claims = {
    jti: generateTicketJti(),
    sub: String(userId),
    roomId: roomId.trim(),
    role,
    caps: resolvedCaps,
    tier,
    typ: TICKET_TYP,
    iat,
    exp,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  let signatureBuf;
  if (signingKey.alg === 'EdDSA') {
    signatureBuf = crypto.sign(null, Buffer.from(signingInput, 'utf8'), signingKey.privateKeyObject);
  } else if (signingKey.alg === 'RS256') {
    signatureBuf = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), signingKey.privateKeyObject);
  } else {
    throw new Error(`Unsupported signing algorithm "${signingKey.alg}".`);
  }

  const ticket = `${signingInput}.${base64UrlEncode(signatureBuf)}`;

  return {
    ticket,
    claims,
    kid: signingKey.kid,
    alg: signingKey.alg,
    expiresIn: ttlSeconds,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

/**
 * Verifies a Data Plane WebSocket Ticket purely in local CPU RAM (SDR-01.3).
 * Performs ZERO database reads and ZERO Redis reads.
 *
 * @param {string} ticket - Compact JWS string
 * @param {object} [options={}]
 * @param {string} [options.expectedRoomId] - Room UUID from request URI; MUST match `claims.roomId`
 * @param {import('./keys').TicketKeyring} [options.keyring] - Public verification keyring
 * @param {number} [options.clockToleranceSec=5] - Allowed clock skew seconds
 * @param {number} [options.nowSeconds] - Optional Unix timestamp override for tests
 * @param {ReplayGuard|null} [options.replayGuard=null] - Optional single-use `jti` replay guard
 * @returns {{ valid: true, claims: object, userId: string, roomId: string, role: string, caps: string[], tier: string, jti: string, kid: string, alg: string, exp: number, iat: number } | { valid: false, code: 4401, errorCode: string, error: string }}
 */
function verifyWsTicket(ticket, options = {}) {
  const {
    expectedRoomId,
    keyring = defaultKeyring,
    clockToleranceSec = DEFAULT_CLOCK_TOLERANCE_SECONDS,
    nowSeconds,
    replayGuard = null,
  } = options;

  const reject = (errorCode, error) => ({
    valid: false,
    code: 4401,
    errorCode,
    error,
  });

  if (typeof ticket !== 'string' || ticket.length === 0) {
    return reject('AUTHENTICATION_TICKET_MISSING', 'Authentication ticket is missing.');
  }
  if (ticket.length > TICKET_MAX_BYTES) {
    return reject('AUTHENTICATION_TICKET_OVERSIZED', 'Authentication ticket exceeds maximum size.');
  }

  const segments = ticket.split('.');
  if (segments.length !== 3) {
    return reject('AUTHENTICATION_TICKET_MALFORMED', 'Authentication ticket structure is invalid.');
  }

  const [encodedHeader, encodedPayload, encodedSig] = segments;

  let header;
  let claims;
  let signatureBuf;
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8'));
    claims = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8'));
    signatureBuf = base64UrlDecode(encodedSig);
  } catch (err) {
    return reject('AUTHENTICATION_TICKET_MALFORMED', 'Unable to decode authentication ticket.');
  }

  if (!header || typeof header !== 'object' || !claims || typeof claims !== 'object') {
    return reject('AUTHENTICATION_TICKET_MALFORMED', 'Ticket header or payload is not an object.');
  }

  // Strict algorithm whitelist (blocks `alg: none` and HMAC key-confusion attacks)
  if (!SUPPORTED_TICKET_ALGS.has(header.alg)) {
    return reject('AUTHENTICATION_TICKET_UNSUPPORTED_ALG', `Unsupported ticket algorithm "${header.alg}".`);
  }

  if (typeof header.kid !== 'string' || header.kid.trim() === '') {
    return reject('AUTHENTICATION_TICKET_MISSING_KID', 'Ticket header is missing key identifier (kid).');
  }

  const verificationKey = keyring.getVerificationKey(header.kid);
  if (!verificationKey) {
    return reject('AUTHENTICATION_TICKET_UNKNOWN_KID', `Unknown or retired signing key "${header.kid}".`);
  }

  // Pin algorithm strictly to the key's registered algorithm
  if (verificationKey.alg !== header.alg) {
    return reject('AUTHENTICATION_TICKET_ALG_MISMATCH', 'Ticket algorithm does not match registered key type.');
  }

  const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, 'utf8');
  let sigValid = false;
  try {
    if (header.alg === 'EdDSA') {
      sigValid = crypto.verify(null, signingInput, verificationKey.publicKeyObject, signatureBuf);
    } else if (header.alg === 'RS256') {
      sigValid = crypto.verify('RSA-SHA256', signingInput, verificationKey.publicKeyObject, signatureBuf);
    }
  } catch (err) {
    sigValid = false;
  }

  if (!sigValid) {
    return reject('AUTHENTICATION_TICKET_INVALID_SIGNATURE', 'Ticket cryptographic signature verification failed.');
  }

  // Validate required ticket claims
  if (claims.typ !== TICKET_TYP) {
    return reject('AUTHENTICATION_TICKET_WRONG_TYPE', 'Token is not a Data Plane WebSocket ticket.');
  }
  if (typeof claims.sub !== 'string' || claims.sub.trim() === '') {
    return reject('AUTHENTICATION_TICKET_INVALID_SUB', 'Ticket subject (sub) is invalid.');
  }
  if (typeof claims.roomId !== 'string' || claims.roomId.trim() === '') {
    return reject('AUTHENTICATION_TICKET_INVALID_ROOM', 'Ticket roomId is missing.');
  }
  if (expectedRoomId && claims.roomId !== expectedRoomId) {
    return reject('AUTHENTICATION_TICKET_ROOM_MISMATCH', 'Ticket is not scoped for the requested room.');
  }
  if (!VALID_ROLES.has(claims.role)) {
    return reject('AUTHENTICATION_TICKET_INVALID_ROLE', 'Ticket role is unrecognized.');
  }
  if (!Array.isArray(claims.caps) || claims.caps.some((c) => typeof c !== 'string')) {
    return reject('AUTHENTICATION_TICKET_INVALID_CAPS', 'Ticket capabilities payload is invalid.');
  }
  if (typeof claims.jti !== 'string' || claims.jti.length < 8) {
    return reject('AUTHENTICATION_TICKET_INVALID_JTI', 'Ticket jti identifier is missing or invalid.');
  }
  if (!Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)) {
    return reject('AUTHENTICATION_TICKET_INVALID_TIMESTAMPS', 'Ticket iat/exp timestamps must be integers.');
  }

  // Enforce strict <= 60s lifetime cap on Data Plane (defense-in-depth against rogue long-lived tickets)
  const lifetime = claims.exp - claims.iat;
  if (lifetime <= 0 || lifetime > TICKET_MAX_TTL_SECONDS) {
    return reject('AUTHENTICATION_TICKET_TTL_EXCEEDED', `Ticket lifetime (${lifetime}s) exceeds 60-second maximum.`);
  }

  const now = Number.isInteger(nowSeconds) ? nowSeconds : Math.floor(Date.now() / 1000);
  const skew = Number.isFinite(clockToleranceSec) && clockToleranceSec >= 0 ? clockToleranceSec : DEFAULT_CLOCK_TOLERANCE_SECONDS;

  if (now > claims.exp + skew) {
    return reject('AUTHENTICATION_TICKET_EXPIRED', 'Authentication ticket has expired.');
  }
  if (claims.iat > now + skew) {
    return reject('AUTHENTICATION_TICKET_NOT_YET_VALID', 'Authentication ticket issued-at timestamp is in the future.');
  }

  // Enforce zero-PII invariant defensively
  for (const forbiddenKey of FORBIDDEN_PII_FIELDS) {
    if (claims[forbiddenKey] !== undefined) {
      return reject('AUTHENTICATION_TICKET_PII_VIOLATION', `Forbidden PII claim "${forbiddenKey}" detected in ticket.`);
    }
  }

  // Optional single-use `jti` replay protection within the 60s window
  if (replayGuard && !replayGuard.consume(claims.jti, now * 1000)) {
    return reject('AUTHENTICATION_TICKET_REPLAYED', 'Authentication ticket has already been consumed.');
  }

  return {
    valid: true,
    claims,
    userId: claims.sub,
    roomId: claims.roomId,
    role: claims.role,
    caps: claims.caps,
    tier: VALID_TIERS.has(claims.tier) ? claims.tier : 'free',
    jti: claims.jti,
    kid: header.kid,
    alg: header.alg,
    exp: claims.exp,
    iat: claims.iat,
  };
}

/**
 * Extracts a Data Plane ticket and clean negotiated protocol from `Sec-WebSocket-Protocol`.
 *
 * SECURITY REASONING (SDR-01.4):
 * Transporting tickets via `Sec-WebSocket-Protocol: collabide.v3, ticket.<JWT>` keeps
 * credentials completely out of HTTP request URIs and reverse proxy access logs.
 * The server negotiates ONLY `collabide.v3` back to the client and NEVER echoes `ticket.<JWT>`.
 *
 * @param {string|string[]|undefined} headerValue - Raw `Sec-WebSocket-Protocol` request header
 * @returns {{ ticket: string|null, hasTicketProtocol: boolean, offeredProtocols: string[], negotiatedProtocol: string|false }}
 */
function extractSubprotocolTicket(headerValue) {
  if (!headerValue) {
    return {
      ticket: null,
      hasTicketProtocol: false,
      offeredProtocols: [],
      negotiatedProtocol: false,
    };
  }

  const rawStr = Array.isArray(headerValue) ? headerValue.join(',') : String(headerValue);
  const offeredProtocols = rawStr
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  let ticket = null;
  let hasTicketProtocol = false;
  let hasCanonicalProtocol = false;

  for (const proto of offeredProtocols) {
    if (proto === WS_TICKET_PROTOCOL) {
      hasCanonicalProtocol = true;
    } else if (proto.startsWith(TICKET_SUBPROTOCOL_PREFIX)) {
      hasTicketProtocol = true;
      ticket = proto.slice(TICKET_SUBPROTOCOL_PREFIX.length);
    }
  }

  return {
    ticket,
    hasTicketProtocol,
    offeredProtocols,
    negotiatedProtocol: hasCanonicalProtocol ? WS_TICKET_PROTOCOL : false,
  };
}

module.exports = {
  WS_TICKET_PROTOCOL,
  TICKET_SUBPROTOCOL_PREFIX,
  TICKET_TYP,
  TICKET_MAX_TTL_SECONDS,
  DEFAULT_CLOCK_TOLERANCE_SECONDS,
  VALID_ROLES,
  VALID_TIERS,
  FORBIDDEN_PII_FIELDS,
  ROLE_CAPABILITIES,
  deriveCapabilities,
  signWsTicket,
  verifyWsTicket,
  extractSubprotocolTicket,
  ReplayGuard,
  generateTicketJti,
};
