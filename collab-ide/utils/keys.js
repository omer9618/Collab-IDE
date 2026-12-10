/**
 * @file utils/keys.js
 * @module utils/keys
 * @description Cryptographic key management for CollabIDE:
 *   1. Phase 1 RS256 RSA-2048 keypair (`privateKey`, `publicKey`) for primary access JWTs (NFR-11, NFR-17).
 *   2. Phase 2 SDR-01 `TicketKeyring` supporting EdDSA (Ed25519) & RS256 Data Plane ticket signing,
 *      deterministic `kid` key identifiers, zero-downtime key rotation, public-only Data Plane mode,
 *      and RFC 7517 JWKS serialization (`GET /.well-known/jwks.json`).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const keysDir = path.join(__dirname, '..', '.keys');
const privateKeyPath = path.join(keysDir, 'private.pem');
const publicKeyPath = path.join(keysDir, 'public.pem');
const ticketKeyringPath = path.join(keysDir, 'ticket-keyring.json');

const SUPPORTED_TICKET_ALGS = new Set(['EdDSA', 'RS256']);
const PRIVATE_JWK_FIELDS = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth'];

/**
 * Computes a deterministic, collision-resistant Key ID (`kid`) from a public KeyObject's SPKI DER bytes.
 *
 * @param {crypto.KeyObject} publicKeyObject
 * @param {'EdDSA'|'RS256'} alg
 * @returns {string}
 */
function computeKeyId(publicKeyObject, alg) {
  const spkiDer = publicKeyObject.export({ type: 'spki', format: 'der' });
  const digest = crypto.createHash('sha256').update(spkiDer).digest('hex').slice(0, 16);
  const prefix = alg === 'EdDSA' ? 'ed25519' : 'rs256';
  return `k_${prefix}_${digest}`;
}

/**
 * Generates an asymmetric signing keypair for Data Plane WebSocket tickets.
 *
 * @param {'EdDSA'|'RS256'} [alg='EdDSA']
 * @returns {{ kid: string, alg: 'EdDSA'|'RS256', privateKeyObject: crypto.KeyObject, publicKeyObject: crypto.KeyObject, privateKeyPem: string, publicKeyPem: string, createdAt: number, status: 'active' }}
 */
function generateTicketKeyPair(alg = 'EdDSA') {
  if (!SUPPORTED_TICKET_ALGS.has(alg)) {
    throw new Error(`Unsupported ticket signing algorithm "${alg}". Allowed: EdDSA, RS256.`);
  }

  let pair;
  if (alg === 'EdDSA') {
    pair = crypto.generateKeyPairSync('ed25519');
  } else {
    pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  }

  const kid = computeKeyId(pair.publicKey, alg);
  const privateKeyPem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const publicKeyPem = pair.publicKey.export({ type: 'spki', format: 'pem' }).toString();

  return {
    kid,
    alg,
    privateKeyObject: pair.privateKey,
    publicKeyObject: pair.publicKey,
    privateKeyPem,
    publicKeyPem,
    createdAt: Date.now(),
    status: 'active',
  };
}

/**
 * Strips any private JWK fields and builds a standards-compliant public JWK entry (RFC 7517).
 *
 * @param {{ kid: string, alg: string, publicKeyObject: crypto.KeyObject }} entry
 * @returns {object}
 */
function toPublicJwk(entry) {
  const raw = entry.publicKeyObject.export({ format: 'jwk' });
  const clean = { ...raw };
  for (const secretField of PRIVATE_JWK_FIELDS) {
    delete clean[secretField];
  }
  return {
    ...clean,
    kid: entry.kid,
    alg: entry.alg,
    use: 'sig',
  };
}

/**
 * Converts an incoming public JWK (from `GET /.well-known/jwks.json` or a K8s Secret)
 * into a pre-parsed `crypto.KeyObject` verification entry.
 *
 * @param {object} jwk
 * @returns {{ kid: string, alg: 'EdDSA'|'RS256', publicKeyObject: crypto.KeyObject, status: string, createdAt: number }}
 */
function fromPublicJwk(jwk) {
  if (!jwk || typeof jwk !== 'object') {
    throw new Error('Invalid JWK entry: expected object.');
  }
  const alg = jwk.alg || (jwk.kty === 'OKP' && jwk.crv === 'Ed25519' ? 'EdDSA' : jwk.kty === 'RSA' ? 'RS256' : null);
  if (!alg || !SUPPORTED_TICKET_ALGS.has(alg)) {
    throw new Error(`Unsupported JWK algorithm "${jwk.alg}" / key type "${jwk.kty}".`);
  }

  // Strip private parameters defensively even if a caller mistakenly supplied a full JWK
  const publicOnlyJwk = { ...jwk };
  for (const secretField of PRIVATE_JWK_FIELDS) {
    delete publicOnlyJwk[secretField];
  }

  const publicKeyObject = crypto.createPublicKey({ key: publicOnlyJwk, format: 'jwk' });
  const kid = typeof jwk.kid === 'string' && jwk.kid.trim() ? jwk.kid.trim() : computeKeyId(publicKeyObject, alg);

  return {
    kid,
    alg,
    publicKeyObject,
    privateKeyObject: null,
    status: 'verify-only',
    createdAt: Date.now(),
  };
}

/**
 * Multi-key asymmetric keyring for SDR-01 Control Plane / Data Plane ticket auth.
 *
 * SECURITY REASONING:
 * - Control Plane instantiates with private+public keys (`publicOnly: false`).
 * - Data Plane pods instantiate with `publicOnly: true` (holding ONLY public KeyObjects),
 *   so compromising a Realtime pod NEVER exposes private ticket signing keys.
 * - Pre-parsed `crypto.KeyObject` instances eliminate PEM parsing allocations during 100k storms.
 * - Supports zero-downtime key rotation (`rotateKey`) and hot reload (`reloadFromJwks`).
 */
class TicketKeyring {
  /**
   * @param {object} [options={}]
   * @param {boolean} [options.publicOnly=false] - When true, holds no private signing keys
   * @param {'EdDSA'|'RS256'} [options.defaultAlg='EdDSA'] - Default signing algorithm
   * @param {string|null} [options.persistPath=null] - Optional local file path for dev key persistence
   */
  constructor(options = {}) {
    this.publicOnly = Boolean(options.publicOnly);
    this.defaultAlg = SUPPORTED_TICKET_ALGS.has(options.defaultAlg) ? options.defaultAlg : 'EdDSA';
    this.persistPath = options.persistPath || null;

    /** @type {Map<string, object>} kid -> key entry */
    this.keys = new Map();
    /** @type {string|null} */
    this.activeKid = null;
  }

  /**
   * Registers a full signing keypair or public-only verification key.
   *
   * @param {object} entry
   * @param {{ makeActive?: boolean }} [opts={}]
   */
  addKey(entry, opts = {}) {
    if (!entry || !entry.kid || !entry.alg || !entry.publicKeyObject) {
      throw new Error('TicketKeyring.addKey requires { kid, alg, publicKeyObject }.');
    }
    if (!SUPPORTED_TICKET_ALGS.has(entry.alg)) {
      throw new Error(`Unsupported key algorithm: ${entry.alg}`);
    }

    const stored = {
      kid: entry.kid,
      alg: entry.alg,
      publicKeyObject: entry.publicKeyObject,
      privateKeyObject: this.publicOnly ? null : (entry.privateKeyObject || null),
      privateKeyPem: this.publicOnly ? null : (entry.privateKeyPem || null),
      publicKeyPem: entry.publicKeyPem || entry.publicKeyObject.export({ type: 'spki', format: 'pem' }).toString(),
      createdAt: entry.createdAt || Date.now(),
      retiredAt: entry.retiredAt || null,
      status: opts.makeActive ? 'active' : (entry.status || (this.publicOnly ? 'verify-only' : 'retiring')),
    };

    if (opts.makeActive) {
      if (this.publicOnly || !stored.privateKeyObject) {
        throw new Error('Cannot set active signing key on a public-only keyring or without a privateKeyObject.');
      }
      if (this.activeKid && this.activeKid !== stored.kid && this.keys.has(this.activeKid)) {
        const prev = this.keys.get(this.activeKid);
        prev.status = 'retiring';
        prev.retiredAt = Date.now();
      }
      this.activeKid = stored.kid;
    }

    this.keys.set(stored.kid, stored);
    return stored;
  }

  /**
   * Adds a public-only key from a PEM string (useful for Data Plane pods loading PEM secrets).
   *
   * @param {string} publicKeyPem
   * @param {'EdDSA'|'RS256'} alg
   * @param {string} [kid]
   */
  addPublicPem(publicKeyPem, alg, kid) {
    const publicKeyObject = crypto.createPublicKey(publicKeyPem);
    const resolvedKid = kid || computeKeyId(publicKeyObject, alg);
    return this.addKey({
      kid: resolvedKid,
      alg,
      publicKeyObject,
      publicKeyPem,
      status: 'verify-only',
    });
  }

  /**
   * Returns the active Control Plane signing key entry.
   * Throws explicitly on public-only Data Plane keyrings (fail-loud invariant).
   *
   * @returns {{ kid: string, alg: 'EdDSA'|'RS256', privateKeyObject: crypto.KeyObject, publicKeyObject: crypto.KeyObject }}
   */
  getSigningKey() {
    if (this.publicOnly) {
      throw new Error('DATA_PLANE_SIGNING_FORBIDDEN: Public-only keyring cannot sign tickets.');
    }
    if (!this.activeKid || !this.keys.has(this.activeKid)) {
      throw new Error('SIGNING_KEY_UNAVAILABLE: No active signing key is configured.');
    }
    const entry = this.keys.get(this.activeKid);
    if (!entry.privateKeyObject) {
      throw new Error(`SIGNING_KEY_INVALID: Active key "${this.activeKid}" lacks a private key.`);
    }
    return entry;
  }

  /**
   * Resolves a verification key by `kid` in O(1) RAM.
   *
   * @param {string} kid
   * @returns {{ kid: string, alg: 'EdDSA'|'RS256', publicKeyObject: crypto.KeyObject, status: string }|null}
   */
  getVerificationKey(kid) {
    if (!kid || typeof kid !== 'string') return null;
    return this.keys.get(kid) || null;
  }

  /**
   * Performs zero-downtime key rotation: generates a fresh keypair as `active` while
   * preserving the prior active key as `retiring` so in-flight 60s tickets verify cleanly.
   *
   * @param {'EdDSA'|'RS256'} [alg]
   * @returns {{ activeKid: string, previousKid: string|null, alg: string }}
   */
  rotateKey(alg) {
    if (this.publicOnly) {
      throw new Error('DATA_PLANE_ROTATE_FORBIDDEN: Public-only keyring cannot generate signing keys.');
    }
    const targetAlg = alg || this.defaultAlg;
    const previousKid = this.activeKid;
    const nextPair = generateTicketKeyPair(targetAlg);
    this.addKey(nextPair, { makeActive: true });
    this.saveToDiskIfConfigured();
    return { activeKid: nextPair.kid, previousKid, alg: targetAlg };
  }

  /**
   * Removes retiring keys older than `maxAgeMs` after the overlap window has elapsed.
   *
   * @param {number} [maxAgeMs=120000]
   * @returns {string[]} Pruned key IDs
   */
  pruneRetiringKeys(maxAgeMs = 120000) {
    const now = Date.now();
    const pruned = [];
    for (const [kid, entry] of this.keys.entries()) {
      if (kid === this.activeKid) continue;
      if (entry.status === 'retiring' && entry.retiredAt && (now - entry.retiredAt >= maxAgeMs)) {
        this.keys.delete(kid);
        pruned.push(kid);
      }
    }
    if (pruned.length > 0) {
      this.saveToDiskIfConfigured();
    }
    return pruned;
  }

  /**
   * Exports all active and retiring public keys as an RFC 7517 JWKS document.
   * Guaranteed to contain ZERO private key components.
   *
   * @returns {{ keys: Array<object> }}
   */
  getPublicJwks() {
    const jwks = [];
    for (const entry of this.keys.values()) {
      jwks.push(toPublicJwk(entry));
    }
    return { keys: jwks };
  }

  /**
   * Creates a strictly public-only clone of this keyring for isolated Data Plane pods or tests.
   *
   * @returns {TicketKeyring}
   */
  toPublicOnlyKeyring() {
    const pubRing = new TicketKeyring({ publicOnly: true, defaultAlg: this.defaultAlg });
    pubRing.reloadFromJwks(this.getPublicJwks());
    return pubRing;
  }

  /**
   * Atomically replaces verification keys from an RFC 7517 JWKS payload (e.g., on SIGHUP or HTTP JWKS refresh).
   *
   * @param {{ keys: Array<object> }} jwksPayload
   * @returns {number} Count of loaded public keys
   */
  reloadFromJwks(jwksPayload) {
    if (!jwksPayload || !Array.isArray(jwksPayload.keys) || jwksPayload.keys.length === 0) {
      throw new Error('Invalid JWKS payload: expected non-empty "keys" array.');
    }
    const nextMap = new Map();
    for (const jwk of jwksPayload.keys) {
      const parsed = fromPublicJwk(jwk);
      nextMap.set(parsed.kid, parsed);
    }
    // Preserve active private signing key if not in publicOnly mode
    if (!this.publicOnly && this.activeKid && this.keys.has(this.activeKid)) {
      const activeEntry = this.keys.get(this.activeKid);
      nextMap.set(activeEntry.kid, activeEntry);
    }
    this.keys = nextMap;
    return this.keys.size;
  }

  /**
   * Reloads public keys from a JSON file on disk (e.g., mounted Kubernetes Secret).
   *
   * @param {string} filePath
   * @returns {number}
   */
  reloadFromJwksFile(filePath) {
    const raw = fs.readFileSync(filePath, 'utf8');
    return this.reloadFromJwks(JSON.parse(raw));
  }

  /**
   * Persists the keyring to disk (dev/Profile A) with owner-only `0o600` permissions.
   */
  saveToDiskIfConfigured() {
    if (!this.persistPath || this.publicOnly) return;
    const dir = path.dirname(this.persistPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const serialized = {
      activeKid: this.activeKid,
      defaultAlg: this.defaultAlg,
      keys: Array.from(this.keys.values()).map((k) => ({
        kid: k.kid,
        alg: k.alg,
        status: k.status,
        createdAt: k.createdAt,
        retiredAt: k.retiredAt,
        publicKeyPem: k.publicKeyPem,
        privateKeyPem: k.privateKeyPem || null,
      })),
    };
    fs.writeFileSync(this.persistPath, JSON.stringify(serialized, null, 2), { mode: 0o600 });
  }
}

/**
 * Loads or generates the legacy Phase 1 RSA-2048 keypair (`privateKey`, `publicKey`)
 * used by `utils/jwt.js` for 15-minute access tokens (NFR-11, NFR-17).
 *
 * @function initKeys
 * @returns {{ privateKey: string, publicKey: string }}
 */
function initKeys() {
  if (process.env.JWT_PRIVATE_KEY && process.env.JWT_PUBLIC_KEY) {
    return {
      privateKey: process.env.JWT_PRIVATE_KEY.replace(/\\n/g, '\n'),
      publicKey: process.env.JWT_PUBLIC_KEY.replace(/\\n/g, '\n'),
    };
  }

  const privPath = process.env.JWT_PRIVATE_KEY_PATH || privateKeyPath;
  const pubPath = process.env.JWT_PUBLIC_KEY_PATH || publicKeyPath;

  if (fs.existsSync(privPath) && fs.existsSync(pubPath)) {
    return {
      privateKey: fs.readFileSync(privPath, 'utf8'),
      publicKey: fs.readFileSync(pubPath, 'utf8'),
    };
  }

  if (!fs.existsSync(keysDir)) {
    fs.mkdirSync(keysDir, { recursive: true });
  }

  console.log('🔑 Generating RSA keypair (2048-bit) for RS256 JWT signatures...');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  fs.writeFileSync(privPath, privateKey, { mode: 0o600 });
  fs.writeFileSync(pubPath, publicKey, { mode: 0o644 });
  console.log('🔑 Keypair saved to .keys/');

  return { privateKey, publicKey };
}

/**
 * Initializes the default SDR-01 `TicketKeyring` from environment secrets, JWKS file,
 * persisted `.keys/ticket-keyring.json`, or generates a fresh keypair in dev/Profile A.
 * Also registers the Phase 1 RSA public key so RS256 tickets signed by the primary RSA key verify seamlessly.
 *
 * @param {object} [env=process.env]
 * @param {{ privateKey: string, publicKey: string }} [rsaFallback]
 * @returns {TicketKeyring}
 */
function initTicketKeyring(env = process.env, rsaFallback = null) {
  const isDataPlaneOnly = env.DATA_PLANE_ONLY === 'true';
  const defaultAlg = SUPPORTED_TICKET_ALGS.has(env.TICKET_SIGNING_ALG) ? env.TICKET_SIGNING_ALG : 'EdDSA';

  // 1. Public-only Data Plane mode (Kubernetes Secret JWKS or inline env JSON)
  if (isDataPlaneOnly) {
    const ring = new TicketKeyring({ publicOnly: true, defaultAlg });
    if (env.TICKET_PUBLIC_JWKS) {
      ring.reloadFromJwks(JSON.parse(env.TICKET_PUBLIC_JWKS));
      return ring;
    }
    if (env.TICKET_JWKS_PATH && fs.existsSync(env.TICKET_JWKS_PATH)) {
      ring.reloadFromJwksFile(env.TICKET_JWKS_PATH);
      return ring;
    }
    if (rsaFallback && rsaFallback.publicKey) {
      ring.addPublicPem(rsaFallback.publicKey, 'RS256');
      return ring;
    }
    throw new Error('DATA_PLANE_ONLY=true requires TICKET_PUBLIC_JWKS or TICKET_JWKS_PATH.');
  }

  // 2. Control Plane (or unified single-node Profile A)
  const keyringFile = env.TICKET_KEYRING_PATH || ticketKeyringPath;
  const ring = new TicketKeyring({ publicOnly: false, defaultAlg, persistPath: keyringFile });

  // 2a. Explicit environment JSON secret (Cloud / K8s Secret injection)
  if (env.TICKET_KEYS_JSON) {
    const parsed = JSON.parse(env.TICKET_KEYS_JSON);
    const list = Array.isArray(parsed.keys) ? parsed.keys : [];
    for (const k of list) {
      const pubObj = crypto.createPublicKey(k.publicKeyPem);
      const privObj = k.privateKeyPem ? crypto.createPrivateKey(k.privateKeyPem) : null;
      ring.addKey(
        {
          kid: k.kid || computeKeyId(pubObj, k.alg),
          alg: k.alg,
          publicKeyObject: pubObj,
          privateKeyObject: privObj,
          publicKeyPem: k.publicKeyPem,
          privateKeyPem: k.privateKeyPem || null,
          createdAt: k.createdAt,
          retiredAt: k.retiredAt,
          status: k.status,
        },
        { makeActive: k.kid === parsed.activeKid }
      );
    }
    if (ring.activeKid) return ring;
  }

  // 2b. Persisted local keyring file (Profile A / local dev)
  if (fs.existsSync(keyringFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(keyringFile, 'utf8'));
      const list = Array.isArray(parsed.keys) ? parsed.keys : [];
      for (const k of list) {
        const pubObj = crypto.createPublicKey(k.publicKeyPem);
        const privObj = k.privateKeyPem ? crypto.createPrivateKey(k.privateKeyPem) : null;
        ring.addKey(
          {
            kid: k.kid || computeKeyId(pubObj, k.alg),
            alg: k.alg,
            publicKeyObject: pubObj,
            privateKeyObject: privObj,
            publicKeyPem: k.publicKeyPem,
            privateKeyPem: k.privateKeyPem || null,
            createdAt: k.createdAt,
            retiredAt: k.retiredAt,
            status: k.status,
          },
          { makeActive: k.kid === parsed.activeKid }
        );
      }
      if (ring.activeKid && ring.keys.get(ring.activeKid)?.alg === defaultAlg) {
        // Also ensure RSA verification key is registered as retiring/secondary if present
        if (rsaFallback && rsaFallback.publicKey) {
          const rsaPubObj = crypto.createPublicKey(rsaFallback.publicKey);
          const rsaKid = computeKeyId(rsaPubObj, 'RS256');
          if (!ring.keys.has(rsaKid)) {
            ring.addKey({
              kid: rsaKid,
              alg: 'RS256',
              publicKeyObject: rsaPubObj,
              privateKeyObject: rsaFallback.privateKey ? crypto.createPrivateKey(rsaFallback.privateKey) : null,
              publicKeyPem: rsaFallback.publicKey,
              privateKeyPem: rsaFallback.privateKey || null,
              status: 'retiring',
            });
          }
        }
        return ring;
      }
    } catch (err) {
      // Corrupt local dev keyring — regenerate cleanly below
    }
  }

  // 2c. Bootstrap fresh active keypair + attach legacy RSA key for seamless RS256 verification
  const fresh = generateTicketKeyPair(defaultAlg);
  ring.addKey(fresh, { makeActive: true });
  if (defaultAlg !== 'RS256' && rsaFallback && rsaFallback.publicKey) {
    const rsaPubObj = crypto.createPublicKey(rsaFallback.publicKey);
    ring.addKey({
      kid: computeKeyId(rsaPubObj, 'RS256'),
      alg: 'RS256',
      publicKeyObject: rsaPubObj,
      privateKeyObject: rsaFallback.privateKey ? crypto.createPrivateKey(rsaFallback.privateKey) : null,
      publicKeyPem: rsaFallback.publicKey,
      privateKeyPem: rsaFallback.privateKey || null,
      status: 'retiring',
    });
  }
  ring.saveToDiskIfConfigured();
  return ring;
}

const { privateKey, publicKey } = initKeys();
const ticketKeyring = initTicketKeyring(process.env, { privateKey, publicKey });

module.exports = {
  privateKey,
  publicKey,
  ticketKeyring,
  TicketKeyring,
  SUPPORTED_TICKET_ALGS,
  computeKeyId,
  generateTicketKeyPair,
  toPublicJwk,
  fromPublicJwk,
  initTicketKeyring,
};
