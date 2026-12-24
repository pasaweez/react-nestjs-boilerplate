import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { zValidator } from '@hono/zod-validator';
import { Hono, type MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { sign, verify } from 'hono/jwt';
import { rateLimiter } from 'hono-rate-limiter';
import pg from 'pg';
import { z } from 'zod';

const SECRET = 'spike-secret-spike-secret-spike-0';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:55433/spike', max: 10 });

const Login = z.object({ email: z.string(), password: z.string() });
const Area = z.object({
  name: z.string().min(1).max(80),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  radiusKm: z.number().min(1).max(500),
  minMagnitude: z.number().min(0).max(10),
});
const hook = (r: any, c: any) => {
  if (!r.success) return c.json({ errors: r.error.issues.map((i: any) => ({ field: String(i.path[0] ?? ''), message: i.message })) }, 400);
};
const toArea = (r: any) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude });

const app = new Hono<{ Variables: { userId: number } }>();
app.get('/health', (c) => c.json({ status: 'ok' }));

const limiter: MiddlewareHandler = process.env.RATE_LIMIT === 'off'
  ? async (_c, next) => next()
  : rateLimiter({
      windowMs: 10_000, limit: 20,
      keyGenerator: (c) => getConnInfo(c).remote.address ?? 'unknown',
      handler: (c) => c.json({ error: 'rate_limited' }, 429, { 'Retry-After': '10' }),
    });
app.get('/public/quakes', limiter, async (c) => {
  const minMag = Number(c.req.query('minMag') ?? 0) || 0;
  const r = await pool.query('SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50', [minMag]);
  return c.json(r.rows);
});

app.post('/auth/login', zValidator('json', Login, hook), async (c) => {
  const b = c.req.valid('json');
  if (b.email !== 'demo@example.com' || b.password !== 'password123') return c.json({ error: 'unauthorized' }, 401);
  const now = Math.floor(Date.now() / 1000);
  return c.json({ accessToken: await sign({ sub: '1', iat: now, exp: now + 900 }, SECRET, 'HS256') });
});

const auth: MiddlewareHandler = async (c, next) => {
  const h = c.req.header('authorization');
  if (!h?.startsWith('Bearer ')) return c.json({ error: 'unauthorized' }, 401);
  try { c.set('userId', Number((await verify(h.slice(7), SECRET, 'HS256')).sub)); } catch { return c.json({ error: 'unauthorized' }, 401); }
  await next();
};
app.get('/me/areas', auth, async (c) => {
  const r = await pool.query('SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50', [c.get('userId')]);
  return c.json(r.rows.map(toArea));
});
app.post('/me/areas', auth, zValidator('json', Area, hook), async (c) => {
  const a = c.req.valid('json');
  const r = await pool.query('INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, name, lat, lon, radius_km, min_magnitude', [c.get('userId'), a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude]);
  return c.json(toArea(r.rows[0]), 201);
});

app.get('/boom', () => { throw new Error('boom'); });
app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  if (err instanceof HTTPException && err.status === 400) return c.json({ errors: [{ field: '', message: 'invalid JSON' }] }, 400);
  return c.json({ error: 'internal' }, 500);
});
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000), hostname: '127.0.0.1' });
