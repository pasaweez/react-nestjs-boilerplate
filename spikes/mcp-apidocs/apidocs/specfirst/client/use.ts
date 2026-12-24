import createClient from 'openapi-fetch';
import type { paths } from './schema';
const client = createClient<paths>({ baseUrl: 'http://127.0.0.1:56415' });
const { data, error, response } = await client.POST('/me/areas', {
  headers: { Authorization: 'Bearer demo' },
  body: { name: 'Tokyo', lat: 35.6, lon: 139.7, radiusKm: 100, minMagnitude: 4 },
});
console.log(response.status, data?.id, error);
