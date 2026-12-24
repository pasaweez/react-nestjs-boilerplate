// Language-neutral contract suite. Usage: BASE_URL=http://127.0.0.1:3000 node --test contract.test.mjs
// The rate-limit test must run against a server with RATE_LIMIT on and a fresh 10 s window; it is the only
// test that sends more than 2 requests to /public/quakes. Set SKIP_RL=1 to skip it (benchmark servers run with RATE_LIMIT=off).
import test from 'node:test';
import assert from 'node:assert/strict';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, opts);
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = undefined; }
  return { status: r.status, headers: r.headers, text, body };
};
const post = (path, data, token, raw) => j(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: raw ?? JSON.stringify(data) });
const valid = { name: 'Tokyo', lat: 35.6, lon: 139.7, radiusKm: 100, minMagnitude: 4 };
let token;

test('health', async () => {
  const r = await j('/health');
  assert.equal(r.status, 200); assert.deepEqual(r.body, { status: 'ok' });
  assert.match(r.headers.get('content-type'), /application\/json/);
});
test('login ok returns HS256 JWT, 15 min', async () => {
  const r = await post('/auth/login', { email: 'demo@example.com', password: 'password123' });
  assert.equal(r.status, 200); assert.equal(typeof r.body.accessToken, 'string');
  token = r.body.accessToken;
  const [h, p] = token.split('.').slice(0, 2).map((s) => JSON.parse(Buffer.from(s, 'base64url')));
  assert.equal(h.alg, 'HS256'); assert.equal(p.exp - p.iat, 900); assert.equal(String(p.sub), '1');
});
test('login wrong password 401, bad body 400', async () => {
  assert.equal((await post('/auth/login', { email: 'demo@example.com', password: 'nope' })).status, 401);
  assert.equal((await post('/auth/login', { email: 5 })).status, 400);
});
test('me/areas 401 without or with bad token, and leaks no list', async () => {
  for (const t of [undefined, 'garbage']) {
    const r = await j('/me/areas', { headers: t ? { authorization: `Bearer ${t}` } : {} });
    assert.equal(r.status, 401); assert.deepEqual(r.body, { error: 'unauthorized' });
  }
  assert.equal((await post('/me/areas', valid)).status, 401);
});
test('me/areas 200 list with token', async () => {
  const r = await j('/me/areas', { headers: { authorization: `Bearer ${token}` } });
  assert.equal(r.status, 200); assert.ok(Array.isArray(r.body)); assert.ok(r.body.length >= 1 && r.body.length <= 50);
  for (const k of ['id', 'name', 'lat', 'lon', 'radiusKm', 'minMagnitude']) assert.ok(k in r.body[0], k);
});
test('POST me/areas 201', async () => {
  const r = await post('/me/areas', valid, token);
  assert.equal(r.status, 201); assert.equal(r.body.name, 'Tokyo'); assert.equal(r.body.radiusKm, 100); assert.ok(r.body.id);
});
test('POST me/areas validation 400 with field list', async () => {
  const bad = { name: '', lat: 100, lon: -181, radiusKm: 0, minMagnitude: 11 };
  const r = await post('/me/areas', bad, token);
  assert.equal(r.status, 400); assert.ok(Array.isArray(r.body.errors));
  const fields = r.body.errors.map((e) => e.field).sort();
  assert.deepEqual(fields, ['lat', 'lon', 'minMagnitude', 'name', 'radiusKm']);
  for (const e of r.body.errors) assert.equal(typeof e.message, 'string');
  const big = await post('/me/areas', { ...valid, name: 'x'.repeat(81) }, token); assert.equal(big.status, 400);
  const edge = await post('/me/areas', { name: 'x'.repeat(80), lat: -90, lon: 180, radiusKm: 500, minMagnitude: 0 }, token); assert.equal(edge.status, 201);
  const str = await post('/me/areas', { ...valid, lat: '35' }, token); assert.equal(str.status, 400); assert.deepEqual(str.body.errors.map((e) => e.field), ['lat']);
  const missing = await post('/me/areas', { name: 'a' }, token); assert.equal(missing.status, 400); assert.equal(missing.body.errors.length, 4);
  const junk = await post('/me/areas', null, token, '{not json'); assert.equal(junk.status, 400);
});
test('unknown route 404 JSON', async () => {
  const r = await j('/nope');
  assert.equal(r.status, 404); assert.deepEqual(r.body, { error: 'not_found' }); assert.match(r.headers.get('content-type'), /application\/json/);
});
test('thrown error 500 JSON without stack', async () => {
  const r = await j('/boom');
  assert.equal(r.status, 500); assert.deepEqual(r.body, { error: 'internal' }); assert.match(r.headers.get('content-type'), /application\/json/);
  assert.ok(!/\n\s+at /.test(r.text) && !/\.(js|ts|go):\d+/.test(r.text));
});
test('public quakes list', async () => {
  const r = await j('/public/quakes?minMag=4');
  assert.equal(r.status, 200); assert.ok(Array.isArray(r.body)); assert.equal(r.body.length, 50);
  for (const q of r.body) assert.ok(q.mag >= 4);
  for (const k of ['id', 'mag', 'place', 'time', 'lat', 'lon']) assert.ok(k in r.body[0], k);
});
test('rate limit: 20 per 10 s per IP then 429 + Retry-After', { skip: !!process.env.SKIP_RL }, async () => {
  // one request already used by the previous test, so the 20th request of this burst is the first 429
  // (accept 18..20 successes to allow window rollover on a fixed-window limiter)
  let ok = 0, first429;
  for (let i = 0; i < 30; i++) {
    const r = await j('/public/quakes?minMag=4');
    if (r.status === 200) ok++;
    else { first429 = r; break; }
  }
  assert.ok(first429, 'no 429 after 30 requests');
  assert.ok(ok >= 18 && ok <= 20, `successes before 429: ${ok}`);
  assert.equal(first429.status, 429);
  const ra = first429.headers.get('retry-after'); assert.match(ra ?? '', /^\d+$/, `Retry-After=${ra}`);
  assert.ok(Number(ra) >= 1 && Number(ra) <= 10);
  assert.deepEqual(first429.body, { error: 'rate_limited' });
  assert.equal((await j('/health')).status, 200); // other routes unaffected
});
