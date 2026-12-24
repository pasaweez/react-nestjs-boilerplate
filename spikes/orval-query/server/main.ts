import { buildApp } from './build.js';
const app = await buildApp(true);
await app.listen(Number(process.env.PORT ?? 57100), '127.0.0.1');
console.log('listening');
