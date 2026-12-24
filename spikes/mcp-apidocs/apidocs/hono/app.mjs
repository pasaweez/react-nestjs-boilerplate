import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';

export const Quake = z.object({
  id: z.string(), mag: z.number(), place: z.string(), time: z.number().int(), lat: z.number(), lon: z.number(),
}).openapi('Quake');
export const AreaInput = z.object({
  name: z.string().min(1).max(80), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180),
  radiusKm: z.number().min(1).max(500), minMagnitude: z.number().min(0).max(10),
}).openapi('AreaInput');
export const Area = AreaInput.extend({ id: z.number().int() }).openapi('Area');
const ValidationError = z.object({ errors: z.array(z.object({ field: z.string(), message: z.string() })) }).openapi('ValidationError');
const Unauthorized = z.object({ error: z.string() }).openapi('Unauthorized');

export const app = new OpenAPIHono();
app.openAPIRegistry.registerComponent('securitySchemes', 'bearerAuth', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });

const quakes = [{ id: 'q1', mag: 5.4, place: 'Tokyo', time: 1766100000000, lat: 35.7, lon: 139.8 }];
const areas = [];
const security = [{ bearerAuth: [] }];

app.openapi(createRoute({
  method: 'get', path: '/public/quakes', tags: ['quakes'], operationId: 'listQuakes', summary: 'List recent quakes', description: 'Up to 50 recent quakes, optionally filtered by minimum magnitude.',
  request: { query: z.object({ minMag: z.coerce.number().min(0).max(10).optional() }) },
  responses: { 200: { description: 'Quakes', content: { 'application/json': { schema: z.array(Quake) } } } },
}), (c) => c.json(quakes.filter((q) => q.mag >= (c.req.valid('query').minMag ?? 0)), 200));

const guard = async (c, next) => {
  if (c.req.header('authorization') !== 'Bearer demo') return c.json({ error: 'unauthorized' }, 401);
  await next();
};
app.use('/me/*', guard);

app.openapi(createRoute({
  method: 'get', path: '/me/areas', tags: ['areas'], operationId: 'listAreas', summary: 'List my watch areas', description: 'Watch areas of the signed-in user.', security,
  responses: {
    200: { description: 'Areas', content: { 'application/json': { schema: z.array(Area) } } },
    401: { description: 'Missing or bad token', content: { 'application/json': { schema: Unauthorized } } },
  },
}), (c) => c.json(areas, 200));

app.openapi(createRoute({
  method: 'post', path: '/me/areas', tags: ['areas'], operationId: 'addArea', summary: 'Add a watch area', description: 'Creates a watch area. Alerts fire for quakes inside it.', security,
  request: { body: { required: true, content: { 'application/json': { schema: AreaInput } } } },
  responses: {
    201: { description: 'Created', content: { 'application/json': { schema: Area } } },
    400: { description: 'Validation failed', content: { 'application/json': { schema: ValidationError } } },
    401: { description: 'Missing or bad token', content: { 'application/json': { schema: Unauthorized } } },
  },
}), (c) => { const a = { id: areas.length + 1, ...c.req.valid('json') }; areas.push(a); return c.json(a, 201); },
(result, c) => {
  if (!result.success) return c.json({ errors: result.error.issues.map((i) => ({ field: String(i.path[0] ?? ''), message: i.message })) }, 400);
});
