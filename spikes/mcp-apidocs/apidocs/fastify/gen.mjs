import { build } from './app.mjs';
const app = await build();
process.stdout.write(JSON.stringify(app.swagger(), null, 2) + '\n');
if (process.argv[2] === 'serve') { await app.listen({ port: Number(process.env.PORT ?? 56411), host: '127.0.0.1' }); }
else await app.close();
