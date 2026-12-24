import http from 'node:http';
import { counter, type Reply } from './common.ts';

const variant = process.argv[2] ?? 'exceptions';
const { handle } = (await import(`./${variant}.ts`)) as { handle: (minMag: number) => Promise<Reply> };
const send = (res: http.ServerResponse, status: number, body: unknown, h: Record<string, string> = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...h });
  res.end(JSON.stringify(body));
};
http.createServer(async (req, res) => {
  const u = new URL(req.url!, 'http://x');
  if (u.pathname === '/health') return send(res, 200, { ok: true });
  if (u.pathname === '/debug/stats') return send(res, 200, { attempts: counter.attempts });
  if (u.pathname === '/quakes') {
    const r = await handle(Number(u.searchParams.get('minMag') ?? 0));
    return send(res, r.status, r.body, r.cache ? { 'x-cache': r.cache } : {});
  }
  send(res, 404, {});
}).listen(Number(process.env.PORT ?? 56240), '127.0.0.1');
