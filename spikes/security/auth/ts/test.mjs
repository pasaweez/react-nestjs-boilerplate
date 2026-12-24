import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { SignJWT, jwtVerify } from 'jose';
import { Auth, makeKeys, exportSPKI, httpMiddleware, socketHandshake, algNone, hsConfusion, naiveVerify, ISS, AUD, ACCESS_TTL_S } from './auth.mjs';

const now = () => Math.floor(Date.now() / 1000);
const results = {};
const keys = await makeKeys();
const auth = new Auth({ privateKey: keys.privateKey, publicKey: keys.publicKey });
const pem = await exportSPKI(keys.publicKey);
const claims = (o = {}) => ({ sub: 'u1', iss: ISS, aud: AUD, iat: now(), exp: now() + 900, ...o });

test('access token: 15 min lifetime, expiry boundary', async () => {
  const t0 = now(), tok = await auth.signAccess('u1', t0);
  assert.equal((await auth.verifyAccess(tok, t0 + ACCESS_TTL_S - 1)).userId, 'u1');
  await assert.rejects(() => auth.verifyAccess(tok, t0 + ACCESS_TTL_S + 1), /exp|expired/i);
  const { payload } = await jwtVerify(tok, keys.publicKey, { currentDate: new Date(t0 * 1000) });
  assert.equal(payload.exp - payload.iat, 900);
});

test('wrong alg: alg=none and HS256-with-public-key rejected by jose config; naive verifier accepts (negative control)', async () => {
  const none = algNone(claims()), hs = hsConfusion(claims(), pem);
  await assert.rejects(() => auth.verifyAccess(none)); await assert.rejects(() => auth.verifyAccess(hs));
  const r = {};
  for (const [name, tok] of [['alg=none', none], ['HS256 signed with RSA public key PEM', hs]]) {
    try { await auth.verifyAccess(tok); r[name] = 'ACCEPTED'; } catch (e) { r[name] = `${e.code}: ${e.message}`; }
  }
  // jose without the algorithms allow-list but with an RSA public KeyObject: does the library itself stop confusion?
  try { await jwtVerify(hs, keys.publicKey, { issuer: ISS, audience: AUD }); r['jose, no algorithms option, HS256 token + RSA key'] = 'ACCEPTED'; } catch (e) { r['jose, no algorithms option, HS256 token + RSA key'] = `${e.code}: ${e.message}`; }
  try { await jwtVerify(none, keys.publicKey, { issuer: ISS, audience: AUD }); r['jose, no algorithms option, alg=none'] = 'ACCEPTED'; } catch (e) { r['jose, no algorithms option, alg=none'] = `${e.code}: ${e.message}`; }
  assert.ok(naiveVerify(none, pem).sub === 'u1'); assert.ok(naiveVerify(hs, pem).sub === 'u1'); // control: naive code is exploitable
  r['naive header-trusting verifier (control)'] = 'ACCEPTED both attack tokens';
  results.wrong_alg = r;
});

test('wrong audience, issuer, wrong key, wrong typ, tampered payload', async () => {
  const r = {}; const other = await makeKeys();
  const mk = (c, key = keys.privateKey, typ = 'at+jwt') => new SignJWT(c).setProtectedHeader({ alg: 'RS256', typ }).sign(key);
  const cases = {
    'wrong aud': await mk(claims({ aud: 'other-api' })), 'wrong iss': await mk(claims({ iss: 'https://evil.test' })),
    'missing aud': await mk((({ aud, ...c }) => c)(claims())), 'signed by another RSA key': await mk(claims(), other.privateKey),
    'typ=JWT (not at+jwt)': await mk(claims(), keys.privateKey, 'JWT'),
  };
  const good = await mk(claims()); const [h, p, s] = good.split('.');
  cases['payload tampered'] = `${h}.${Buffer.from(JSON.stringify(claims({ sub: 'admin' }))).toString('base64url')}.${s}`;
  cases['missing exp'] = await mk((({ exp, ...c }) => c)(claims()));
  // default jose options (no requiredClaims): does a token without exp pass?
  try { await jwtVerify(cases['missing exp'], keys.publicKey, { algorithms: ['RS256'], issuer: ISS, audience: AUD }); r['jose DEFAULT (no requiredClaims), missing exp'] = 'ACCEPTED'; } catch (e) { r['jose DEFAULT (no requiredClaims), missing exp'] = e.code; }
  for (const [k, tok] of Object.entries(cases)) { try { await auth.verifyAccess(tok); r[k] = 'ACCEPTED'; } catch (e) { r[k] = e.code || e.name; } assert.notEqual(r[k], 'ACCEPTED', k); }
  results.claims = r;
});

test('refresh rotation; reuse revokes the whole family (even the newest token); logout revokes', async () => {
  const s1 = await auth.login('u1'); const s2 = await auth.refresh(s1.refresh); const s3 = await auth.refresh(s2.refresh);
  assert.notEqual(s1.refresh, s2.refresh);
  await assert.rejects(() => auth.refresh(s1.refresh), /reuse_detected/); // attacker replays old token
  await assert.rejects(() => auth.refresh(s3.refresh), /revoked/); // legitimate newest token is dead too (RFC 9700 4.14.2)
  const fam = (await auth.verifyAccess(s3.access)).sid; const st = auth.familyState(fam);
  results.reuse = { tokens_in_family: st.n, revoked: st.revoked, used: st.used, access_token_of_revoked_family_still_valid_until_exp: true };
  // logout
  const l = await auth.login('u2'); auth.logout(l.refresh);
  await assert.rejects(() => auth.refresh(l.refresh), /revoked/);
  // measured limit: logout does not kill the already issued access token
  assert.equal((await auth.verifyAccess(l.access)).userId, 'u2'); results.logout = { refresh_after_logout: 'rejected', access_after_logout: 'still valid until exp (<=15 min)' };
  await assert.rejects(() => auth.refresh('not-a-token'), /unknown/);
  // refresh expiry
  const e = await auth.login('u3', now() - 31 * 24 * 3600); await assert.rejects(() => auth.refresh(e.refresh), /expired/);
  // token hash only in DB
  assert.equal(auth.db.prepare('SELECT COUNT(*) n FROM refresh_tokens WHERE token_hash=?').get(s1.refresh).n, 0);
});

test('concurrent refresh with the same token from 8 real threads (separate connections): 1 wins, family has no live token', async () => {
  const { Worker } = await import('node:worker_threads'); const { once } = await import('node:events');
  const outcomes = [];
  for (let round = 0; round < 20; round++) {
    const f = `/tmp/sec-auth-${process.pid}-${round}.db`; fs.rmSync(f, { force: true });
    const a = new Auth({ privateKey: keys.privateKey, publicKey: keys.publicKey, db: f }); const s = await a.login('u9');
    const fam = (await a.verifyAccess(s.access)).sid;
    const ws = Array.from({ length: 8 }, () => new Worker(new URL('./race-worker.mjs', import.meta.url), { workerData: { priv: keys.privateKey, pub: keys.publicKey, db: f, token: s.refresh } }));
    await Promise.all(ws.map((w) => once(w, 'message'))); // all ready
    const res = ws.map((w) => once(w, 'message').then(([m]) => m)); ws.forEach((w) => w.postMessage('go'));
    const rs = await Promise.all(res); ws.forEach((w) => w.terminate());
    const live = a.db.prepare('SELECT COUNT(*) n FROM refresh_tokens WHERE family_id=? AND revoked_at IS NULL').get(fam).n;
    outcomes.push({ ok: rs.filter((r) => r.ok).length, live_after: live });
    fs.rmSync(f, { force: true });
  }
  // exactly one thread wins; every loser either hit reuse (family revoked => 0 live) or arrived... all losers see used_at set, so family is revoked
  assert.ok(outcomes.every((o) => o.ok === 1), JSON.stringify(outcomes));
  assert.ok(outcomes.every((o) => o.live_after === 0), 'a revoked family must hold 0 live refresh tokens: ' + JSON.stringify(outcomes));
  results.concurrent_refresh = { rounds: 20, threads_per_round: 8, rounds_with_exactly_one_winner: outcomes.filter((o) => o.ok === 1).length, rounds_with_live_token_left_in_revoked_family: outcomes.filter((o) => o.live_after !== 0).length };
});

test('regression: the OLD order (commit used_at, insert new token later) leaves a live token in a revoked family', async () => {
  // deterministic interleaving on one file DB, two connections: A marks used and commits; B replays (revokes family); A inserts its new token.
  const f = `/tmp/sec-auth-old-${process.pid}.db`; fs.rmSync(f, { force: true });
  const a = new Auth({ privateKey: keys.privateKey, publicKey: keys.publicKey, db: f }); const s = await a.login('u8'); const fam = (await a.verifyAccess(s.access)).sid;
  const b = new Auth({ privateKey: keys.privateKey, publicKey: keys.publicKey, db: f }); const { sha256 } = await import('./auth.mjs');
  const row = a.db.prepare('SELECT * FROM refresh_tokens WHERE token_hash=?').get(sha256(s.refresh));
  a.db.prepare('UPDATE refresh_tokens SET used_at=? WHERE id=?').run(now(), row.id); // A: step 1 committed
  await assert.rejects(() => b.refresh(s.refresh), /reuse_detected/); // B: reuse -> revokes family
  a.db.prepare('INSERT INTO refresh_tokens(family_id,user_id,token_hash,expires_at) VALUES (?,?,?,?)').run(fam, 'u8', 'late-token', now() + 100); // A: step 2 (old code path)
  const live = a.db.prepare('SELECT COUNT(*) n FROM refresh_tokens WHERE family_id=? AND revoked_at IS NULL').get(fam).n;
  assert.equal(live, 1); results.old_order_race_demo = { live_tokens_left_in_revoked_family: live };
  fs.rmSync(f, { force: true });
});

test('one validator, two entry points: HTTP middleware (401, no body data) and socket handshake', async () => {
  const s = await auth.login('u1');
  const srv = http.createServer((req, res) => httpMiddleware(auth)(req, res, () => { res.end(JSON.stringify({ secret: 'data', user: req.user.userId })); }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  try {
    let r = await fetch(url); assert.equal(r.status, 401); assert.equal(await r.text(), '{"error":"unauthorized"}'); // S1: no data
    r = await fetch(url, { headers: { authorization: `Bearer ${algNone(claims())}` } }); assert.equal(r.status, 401);
    r = await fetch(url, { headers: { authorization: `Bearer ${s.access}` } }); assert.equal(r.status, 200);
    assert.equal((await socketHandshake(auth, { auth: { token: s.access } })).userId, 'u1');
    assert.equal((await socketHandshake(auth, { headers: { authorization: `Bearer ${s.access}` } })).userId, 'u1');
    await assert.rejects(() => socketHandshake(auth, { auth: {} })); await assert.rejects(() => socketHandshake(auth, { auth: { token: algNone(claims()) } }));
    results.entry_points = { http_missing: 401, http_alg_none: 401, http_valid: 200, socket_valid: 'accepted', socket_missing: 'rejected', socket_alg_none: 'rejected' };
  } finally { srv.closeAllConnections(); srv.close(); }
});

test.after(() => fs.writeFileSync(new URL('../results-ts.json', import.meta.url), JSON.stringify(results, null, 2)));
