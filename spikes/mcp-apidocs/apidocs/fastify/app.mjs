import Fastify from 'fastify';
import swagger from '@fastify/swagger';

const Quake = { type: 'object', required: ['id', 'mag', 'place', 'time', 'lat', 'lon'], properties: {
  id: { type: 'string' }, mag: { type: 'number' }, place: { type: 'string' }, time: { type: 'integer' }, lat: { type: 'number' }, lon: { type: 'number' } } };
const AreaInput = { type: 'object', required: ['name', 'lat', 'lon', 'radiusKm', 'minMagnitude'], additionalProperties: false, properties: {
  name: { type: 'string', minLength: 1, maxLength: 80 }, lat: { type: 'number', minimum: -90, maximum: 90 }, lon: { type: 'number', minimum: -180, maximum: 180 },
  radiusKm: { type: 'number', minimum: 1, maximum: 500 }, minMagnitude: { type: 'number', minimum: 0, maximum: 10 } } };
const Area = { ...AreaInput, required: ['id', ...AreaInput.required], properties: { id: { type: 'integer' }, ...AreaInput.properties } };
const Unauthorized = { type: 'object', required: ['error'], properties: { error: { type: 'string' } } };
const ValidationError = { type: 'object', required: ['errors'], properties: { errors: { type: 'array', items: { type: 'object', required: ['field', 'message'], properties: { field: { type: 'string' }, message: { type: 'string' } } } } } };

export async function build() {
  const app = Fastify();
  await app.register(swagger, {
    refResolver: { buildLocalReference: (json, _base, _frag, i) => json.$id || `def-${i}` },
    openapi: {
      openapi: '3.1.0',
      info: { title: 'Quake Watch API', version: '0.1.0', description: 'Quake feed and watch areas.', contact: { name: 'Quake Watch maintainers', url: 'https://example.com/contact' } },
      servers: [{ url: 'http://127.0.0.1:56411' }],
      tags: [{ name: 'quakes', description: 'Public quake data' }, { name: 'areas', description: 'Watch areas' }],
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    },
  });
  app.addSchema({ $id: 'Quake', ...Quake });
  app.addSchema({ $id: 'AreaInput', ...AreaInput });
  app.addSchema({ $id: 'Area', ...Area });
  const quakes = [{ id: 'q1', mag: 5.4, place: 'Tokyo', time: 1766100000000, lat: 35.7, lon: 139.8 }];
  const areas = [];
  const guard = async (req, reply) => { if (req.headers.authorization !== 'Bearer demo') return reply.code(401).send({ error: 'unauthorized' }); };

  app.get('/public/quakes', { schema: { operationId: 'listQuakes', description: 'Up to 50 recent quakes, optionally filtered by minimum magnitude.', tags: ['quakes'], summary: 'List recent quakes',
    querystring: { type: 'object', properties: { minMag: { type: 'number', minimum: 0, maximum: 10 } } },
    response: { 200: { type: 'array', items: { $ref: 'Quake#' } } } } },
  async (req) => quakes.filter((q) => q.mag >= (req.query.minMag ?? 0)));

  app.get('/me/areas', { preValidation: guard, schema: { operationId: 'listAreas', description: 'Watch areas of the signed-in user.', tags: ['areas'], summary: 'List my watch areas', security: [{ bearerAuth: [] }],
    response: { 200: { type: 'array', items: { $ref: 'Area#' } }, 401: Unauthorized } } },
  async () => areas);

  app.post('/me/areas', { preValidation: guard, schema: { operationId: 'addArea', description: 'Creates a watch area. Alerts fire for quakes inside it.', tags: ['areas'], summary: 'Add a watch area', security: [{ bearerAuth: [] }],
    body: { $ref: 'AreaInput#' },
    response: { 201: { $ref: 'Area#' }, 400: ValidationError, 401: Unauthorized } },
  attachValidation: false },
  async (req, reply) => { const a = { id: areas.length + 1, ...req.body }; areas.push(a); return reply.code(201).send(a); });

  app.setErrorHandler((err, _req, reply) => {
    if (err.validation) return reply.code(400).send({ errors: err.validation.map((v) => ({ field: (v.instancePath || '/' + (v.params?.missingProperty ?? '')).slice(1), message: v.message })) });
    return reply.code(500).send({ error: 'internal' });
  });
  await app.ready();
  return app;
}
