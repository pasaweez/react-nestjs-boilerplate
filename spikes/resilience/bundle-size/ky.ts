import ky from 'ky';
const c = ky.create({ timeout: 2000, retry: { limit: 3, methods: ['get'], statusCodes: [500, 502, 503, 504], retryOnTimeout: true, delay: (n) => 100 * 2 ** (n - 1) } });
export const get = (url: string) => c.get(url).text();
console.log(await get('/x'));
