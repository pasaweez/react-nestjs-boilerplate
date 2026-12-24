import { Hono } from 'hono';
import type { AreaInput } from '@rnb/contracts';
import type { Repo } from '@rnb/db';

const TOKEN = 'demo-token';
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

export function validateArea(b: unknown): AreaInput | null {
  const a = b as Partial<AreaInput> | null;
  if (!a || typeof a !== 'object') return null;
  if (typeof a.name !== 'string' || a.name.length < 1 || a.name.length > 80)
    return null;
  if (
    !num(a.lat, -90, 90) ||
    !num(a.lon, -180, 180) ||
    !num(a.radiusKm, 1, 500) ||
    !num(a.minMagnitude, 0, 10)
  )
    return null;
  return {
    name: a.name,
    lat: a.lat as number,
    lon: a.lon as number,
    radiusKm: a.radiusKm as number,
    minMagnitude: a.minMagnitude as number,
  };
}

export function buildApp(repo: Repo) {
  const app = new Hono();
  app.get('/quakes', async (c) => {
    const raw = c.req.query('minMag');
    const minMag = raw === undefined ? 0 : Number(raw);
    if (
      raw !== undefined &&
      (raw === '' || !Number.isFinite(minMag) || minMag < 0 || minMag > 10)
    )
      return c.json({ error: 'minMag must be 0..10' }, 400);
    return c.json(await repo.listQuakes(minMag));
  });
  app.post('/login', async (c) => {
    const b = (await c.req.json().catch(() => null)) as {
      email?: unknown;
      password?: unknown;
    } | null;
    if (!b || typeof b.email !== 'string' || typeof b.password !== 'string')
      return c.json({ error: 'email and password required' }, 400);
    if (b.password !== 'demo')
      return c.json({ error: 'wrong credentials' }, 401);
    return c.json({ token: TOKEN });
  });
  const auth = async (c: import('hono').Context, next: () => Promise<void>) => {
    if (c.req.header('authorization') !== `Bearer ${TOKEN}`)
      return c.json({ error: 'unauthorized' }, 401);
    await next();
  };
  app.get('/areas', auth, async (c) => c.json(await repo.listAreas()));
  app.post('/areas', auth, async (c) => {
    const a = validateArea(await c.req.json().catch(() => null));
    if (!a) return c.json({ error: 'invalid area' }, 400);
    return c.json(await repo.addArea(a), 201);
  });
  return app;
}
