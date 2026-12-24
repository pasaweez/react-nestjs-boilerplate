// Own JWT + refresh auth with jose. Access 15 min (RS256), opaque refresh token rotated on every use, family revoked on reuse.
import { SignJWT, jwtVerify, generateKeyPair, exportSPKI } from 'jose';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const ISS = 'https://api.quakewatch.test', AUD = 'quakewatch-api', ACCESS_TTL_S = 15 * 60, REFRESH_TTL_S = 30 * 24 * 3600;
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function makeKeys() { return generateKeyPair('RS256', { modulusLength: 2048 }); } // runtime generated, nothing in git

export class Auth {
  constructor({ privateKey, publicKey, db = ':memory:' }) {
    this.priv = privateKey; this.pub = publicKey; this.db = new DatabaseSync(db);
    this.db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS refresh_tokens(id INTEGER PRIMARY KEY AUTOINCREMENT, family_id TEXT NOT NULL, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, used_at INTEGER, revoked_at INTEGER);
      CREATE INDEX IF NOT EXISTS rt_family ON refresh_tokens(family_id);`);
  }
  signAccess(userId, nowSec = Math.floor(Date.now() / 1000), sid) {
    return new SignJWT({ sid }).setProtectedHeader({ alg: 'RS256', typ: 'at+jwt' }).setSubject(userId).setIssuer(ISS).setAudience(AUD)
      .setIssuedAt(nowSec).setExpirationTime(nowSec + ACCESS_TTL_S).setJti(crypto.randomUUID()).sign(this.priv);
  }
  // THE validator, shared by HTTP middleware and socket handshake. Allow-list of algs, iss, aud, typ, exp enforced.
  async verifyAccess(token, nowSec = Math.floor(Date.now() / 1000)) {
    const { payload } = await jwtVerify(token, this.pub, { algorithms: ['RS256'], issuer: ISS, audience: AUD, typ: 'at+jwt', currentDate: new Date(nowSec * 1000), clockTolerance: 0, requiredClaims: ['exp', 'sub'] });
    return { userId: payload.sub, sid: payload.sid };
  }
  async login(userId, nowSec = Math.floor(Date.now() / 1000)) {
    return this.#issue(userId, crypto.randomUUID(), nowSec);
  }
  #insertRefresh(userId, family, nowSec) { // synchronous: callable inside an open transaction
    const refresh = crypto.randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO refresh_tokens(family_id,user_id,token_hash,expires_at) VALUES (?,?,?,?)').run(family, userId, sha256(refresh), nowSec + REFRESH_TTL_S);
    return refresh;
  }
  async #issue(userId, family, nowSec, refresh = this.#insertRefresh(userId, family, nowSec)) {
    return { access: await this.signAccess(userId, nowSec, family), refresh };
  }
  async refresh(refreshToken, nowSec = Math.floor(Date.now() / 1000)) {
    const h = sha256(refreshToken);
    this.db.exec('BEGIN IMMEDIATE');
    let row, newRefresh;
    try {
      row = this.db.prepare('SELECT * FROM refresh_tokens WHERE token_hash=?').get(h);
      if (!row) { this.db.exec('COMMIT'); throw new AuthError('unknown_refresh_token'); }
      if (row.revoked_at || row.expires_at <= nowSec) { this.db.exec('COMMIT'); throw new AuthError('revoked_or_expired'); }
      const upd = this.db.prepare('UPDATE refresh_tokens SET used_at=? WHERE id=? AND used_at IS NULL').run(nowSec, row.id);
      if (Number(upd.changes) !== 1) { // already used: reuse detected -> revoke the whole family
        this.db.prepare('UPDATE refresh_tokens SET revoked_at=? WHERE family_id=? AND revoked_at IS NULL').run(nowSec, row.family_id);
        this.db.exec('COMMIT'); throw new AuthError('reuse_detected');
      }
      newRefresh = this.#insertRefresh(row.user_id, row.family_id, nowSec); // INSIDE the transaction: a concurrent reuse cannot leave a live token in a revoked family
      this.db.exec('COMMIT');
    } catch (e) { if (!(e instanceof AuthError)) { try { this.db.exec('ROLLBACK'); } catch {} } throw e; }
    return this.#issue(row.user_id, row.family_id, nowSec, newRefresh);
  }
  logout(refreshToken, nowSec = Math.floor(Date.now() / 1000)) {
    const row = this.db.prepare('SELECT family_id FROM refresh_tokens WHERE token_hash=?').get(sha256(refreshToken));
    if (row) this.db.prepare('UPDATE refresh_tokens SET revoked_at=? WHERE family_id=? AND revoked_at IS NULL').run(nowSec, row.family_id);
  }
  familyState(family) { return this.db.prepare('SELECT COUNT(*) n, SUM(revoked_at IS NOT NULL) revoked, SUM(used_at IS NOT NULL) used FROM refresh_tokens WHERE family_id=?').get(family); }
}
export class AuthError extends Error {}

// ---- two entry points, one validator
export const bearer = (h) => (/^Bearer (.+)$/.exec(h || '') || [])[1];
export function httpMiddleware(auth) { // (req,res,next)-style, framework agnostic
  return async (req, res, next) => {
    try { req.user = await auth.verifyAccess(bearer(req.headers?.authorization)); next(); }
    catch { res.statusCode = 401; res.setHeader?.('content-type', 'application/json'); res.end('{"error":"unauthorized"}'); }
  };
}
export async function socketHandshake(auth, handshake) { // what io.use((socket,next)=>...) would call
  const token = handshake.auth?.token ?? bearer(handshake.headers?.authorization);
  return auth.verifyAccess(token); // throws -> next(err) -> connection refused
}

// ---- hand-built attack tokens (libraries refuse to sign these)
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export function algNone(claims) { return `${b64({ alg: 'none', typ: 'at+jwt' })}.${b64(claims)}.`; }
export function hsConfusion(claims, publicKeyPem) {
  const h = `${b64({ alg: 'HS256', typ: 'at+jwt' })}.${b64(claims)}`;
  return `${h}.${crypto.createHmac('sha256', publicKeyPem).update(h).digest('base64url')}`;
}
// negative control: the classic vulnerable verifier that trusts the header's alg
export function naiveVerify(token, publicKeyPem) {
  const [h, p, s] = token.split('.'); const alg = JSON.parse(Buffer.from(h, 'base64url')).alg;
  if (alg === 'none') return JSON.parse(Buffer.from(p, 'base64url'));
  if (alg === 'HS256') { const ok = crypto.createHmac('sha256', publicKeyPem).update(`${h}.${p}`).digest('base64url') === s; if (ok) return JSON.parse(Buffer.from(p, 'base64url')); }
  throw new Error('rejected');
}
export { exportSPKI };
