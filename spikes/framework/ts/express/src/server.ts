import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import { z } from 'zod';

const SECRET = 'spike-secret-spike-secret-spike-0';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:55433/spike', max: 10 });
const app = express();
app.disable('x-powered-by');
app.use(express.json());

const Login = z.object({ email: z.string(), password: z.string() });
const Area = z.object({
  name: z.string().min(1).max(80),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  radiusKm: z.number().min(1).max(500),
  minMagnitude: z.number().min(0).max(10),
});
const fieldErrors = (e: z.ZodError) => ({ errors: e.issues.map((i) => ({ field: String(i.path[0] ?? ''), message: i.message })) });
const unauthorized = (res: Response) => res.status(401).json({ error: 'unauthorized' });

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const limiter = rateLimit({
  windowMs: 10_000, limit: 20, legacyHeaders: false, standardHeaders: 'draft-7',
  skip: () => process.env.RATE_LIMIT === 'off',
  handler: (_req, res) => res.status(429).json({ error: 'rate_limited' }),
});
app.get('/public/quakes', limiter, async (req, res) => {
  const minMag = Number(req.query.minMag ?? 0) || 0;
  const r = await pool.query('SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50', [minMag]);
  res.json(r.rows);
});

app.post('/auth/login', (req, res) => {
  const p = Login.safeParse(req.body);
  if (!p.success) return res.status(400).json(fieldErrors(p.error));
  if (p.data.email !== 'demo@example.com' || p.data.password !== 'password123') return unauthorized(res);
  res.json({ accessToken: jwt.sign({ sub: '1' }, SECRET, { algorithm: 'HS256', expiresIn: '15m' }) });
});

const auth = (req: Request, res: Response, next: NextFunction) => {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return unauthorized(res);
  try { (req as any).userId = Number(jwt.verify(h.slice(7), SECRET, { algorithms: ['HS256'] }).sub); next(); } catch { unauthorized(res); }
};
const toArea = (r: any) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude });

app.get('/me/areas', auth, async (req, res) => {
  const r = await pool.query('SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50', [(req as any).userId]);
  res.json(r.rows.map(toArea));
});
app.post('/me/areas', auth, async (req, res) => {
  const p = Area.safeParse(req.body);
  if (!p.success) return res.status(400).json(fieldErrors(p.error));
  const a = p.data;
  const r = await pool.query('INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, name, lat, lon, radius_km, min_magnitude', [(req as any).userId, a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude]);
  res.status(201).json(toArea(r.rows[0]));
});

app.get('/boom', () => { throw new Error('boom'); });
app.use((_req, res) => res.status(404).json({ error: 'not_found' }));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ errors: [{ field: '', message: 'invalid JSON' }] });
  res.status(500).json({ error: 'internal' });
});
app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
