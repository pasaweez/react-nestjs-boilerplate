import fastifyJwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:55433/spike', max: 10 });
const app = Fastify({
  logger: false,
  // Fastify's default ajv coerces types and stops at the first error; the contract needs neither.
  ajv: { customOptions: { coerceTypes: false, allErrors: true, removeAdditional: false } },
});
await app.register(fastifyJwt, { secret: 'spike-secret-spike-secret-spike-0', sign: { algorithm: 'HS256', expiresIn: '15m' } });
await app.register(rateLimit, {
  global: false,
  errorResponseBuilder: () => ({ statusCode: 429, error: 'rate_limited' }),
});

const unauthorized = (reply: FastifyReply) => reply.code(401).send({ error: 'unauthorized' });
const auth = async (req: FastifyRequest, reply: FastifyReply) => {
  try { await req.jwtVerify(); } catch { return unauthorized(reply); }
};
const toArea = (r: any) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude });

app.get('/health', async () => ({ status: 'ok' }));

app.get('/public/quakes', { config: process.env.RATE_LIMIT === 'off' ? {} : { rateLimit: { max: 20, timeWindow: 10_000 } } }, async (req) => {
  const minMag = Number((req.query as any).minMag ?? 0) || 0;
  const r = await pool.query('SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50', [minMag]);
  return r.rows;
});

app.post('/auth/login', {
  schema: { body: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string' }, password: { type: 'string' } } } },
}, async (req, reply) => {
  const b = req.body as { email: string; password: string };
  if (b.email !== 'demo@example.com' || b.password !== 'password123') return unauthorized(reply);
  return { accessToken: app.jwt.sign({ sub: '1' }) };
});

app.get('/me/areas', { onRequest: auth }, async (req) => {
  const r = await pool.query('SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50', [Number((req.user as any).sub)]);
  return r.rows.map(toArea);
});
app.post('/me/areas', {
  onRequest: auth,
  schema: { body: { type: 'object', required: ['name', 'lat', 'lon', 'radiusKm', 'minMagnitude'], properties: {
    name: { type: 'string', minLength: 1, maxLength: 80 },
    lat: { type: 'number', minimum: -90, maximum: 90 },
    lon: { type: 'number', minimum: -180, maximum: 180 },
    radiusKm: { type: 'number', minimum: 1, maximum: 500 },
    minMagnitude: { type: 'number', minimum: 0, maximum: 10 },
  } } },
}, async (req, reply) => {
  const a = req.body as any;
  const r = await pool.query('INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, name, lat, lon, radius_km, min_magnitude', [Number((req.user as any).sub), a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude]);
  return reply.code(201).send(toArea(r.rows[0]));
});

app.get('/boom', async () => { throw new Error('boom'); });
app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' }));
app.setErrorHandler((err: any, _req, reply) => {
  if (err.validation) {
    return reply.code(400).send({ errors: err.validation.map((v: any) => ({ field: v.params?.missingProperty ?? String(v.instancePath).replace(/^\//, ''), message: v.message })) });
  }
  if (err.statusCode === 400) return reply.code(400).send({ errors: [{ field: '', message: 'invalid JSON' }] });
  if (err.statusCode === 429) return reply.code(429).send({ error: 'rate_limited' });
  return reply.code(500).send({ error: 'internal' });
});
await app.listen({ port: Number(process.env.PORT ?? 3000), host: '127.0.0.1' });
