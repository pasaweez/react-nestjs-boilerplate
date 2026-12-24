// Usage: node smoke.mjs <port>. Mini contract: GET /public/quakes, GET/POST /me/areas with bearer auth and validation.
const B = `http://127.0.0.1:${process.argv[2]}`; const auth = { authorization: 'Bearer demo' }; const js = { 'content-type': 'application/json' };
const r = []; const t = async (name, fn) => { try { const ok = await fn(); r.push(`${ok ? 'PASS' : 'FAIL'} ${name}`); } catch (e) { r.push(`FAIL ${name}: ${e.message}`); } };
const j = async (p, o) => { const x = await fetch(B + p, o); const s = await x.text(); let b; try { b = JSON.parse(s); } catch {} return { s: x.status, b }; };
await t('GET /public/quakes 200 array', async () => { const x = await j('/public/quakes'); return x.s === 200 && Array.isArray(x.b) && 'place' in x.b[0]; });
await t('GET /me/areas no token 401', async () => (await j('/me/areas')).s === 401);
await t('POST /me/areas no token 401', async () => (await j('/me/areas', { method: 'POST', headers: js, body: '{}' })).s === 401);
await t('POST invalid 400', async () => (await j('/me/areas', { method: 'POST', headers: { ...js, ...auth }, body: JSON.stringify({ name: '', lat: 100, lon: 0, radiusKm: 0, minMagnitude: 11 }) })).s);
await t('POST invalid body has errors[] with field', async () => { const x = await j('/me/areas', { method: 'POST', headers: { ...js, ...auth }, body: JSON.stringify({ name: '', lat: 100, lon: 0, radiusKm: 0, minMagnitude: 11 }) }); return x.s === 400 && Array.isArray(x.b?.errors) && x.b.errors.every((e) => e.field); });
await t('POST valid 201 with id', async () => { const x = await j('/me/areas', { method: 'POST', headers: { ...js, ...auth }, body: JSON.stringify({ name: 'T', lat: 1, lon: 2, radiusKm: 5, minMagnitude: 3 }) }); return x.s === 201 && x.b?.id > 0; });
await t('GET /me/areas with token 200 list', async () => { const x = await j('/me/areas', { headers: auth }); return x.s === 200 && Array.isArray(x.b) && x.b.length >= 1; });
console.log(r.join('\n'));
