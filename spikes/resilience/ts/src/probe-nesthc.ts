// Probes of @nestjs/http-client 1.0.0 defaults against a local server (port 57390). Run: node src/probe-nesthc.ts
// Prints one JSON object per probe. Not part of the 26 checks.
import 'reflect-metadata';
import http from 'node:http';
import { HttpClient, HttpClientModule, HttpNetworkError, HttpResponseError, HttpTimeoutError, getHttpClientToken, toHttpException } from '@nestjs/http-client';
import type { HttpClientInterceptorFn } from '@nestjs/http-client';
import { Test } from '@nestjs/testing';
import { Injectable, Module } from '@nestjs/common';

const PORT = 57390; const base = `http://127.0.0.1:${PORT}`;
let hits = 0, hitTimes: number[] = [], plan: (n: number, req: http.IncomingMessage, res: http.ServerResponse) => void = (_n, _r, res) => res.end('{}');
const srv = http.createServer((req, res) => { hits++; hitTimes.push(Date.now()); plan(hits, req, res); }).listen(PORT, '127.0.0.1');
const reset = (p: typeof plan) => { hits = 0; hitTimes = []; plan = p; };
const out = (name: string, o: unknown) => console.log(JSON.stringify({ probe: name, ...(o as object) }));
const gaps = () => hitTimes.slice(1).map((t, i) => t - hitTimes[i]);
const run = async (name: string, fn: () => Promise<unknown>) => {
  const t = Date.now(); let r: unknown;
  try { r = { result: await fn() }; } catch (e: any) { r = { threw: e?.constructor?.name, status: e?.status, msg: String(e?.message).slice(0, 100) }; }
  out(name, { ...(r as object), hits, ms: Date.now() - t, gaps: gaps() });
};
const status = (code: number, h: Record<string, string> = {}) => (_n: number, _r: http.IncomingMessage, res: http.ServerResponse) => { res.writeHead(code, { 'content-type': 'application/json', ...h }); res.end('{"e":1}'); };
const ok = (_n: number, _r: http.IncomingMessage, res: http.ServerResponse) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); };

const c = new HttpClient({ baseUrl: base }); // library defaults only

reset(status(503)); await run('default GET 503 (retries, backoff)', () => c.get('/x'));
reset(status(429)); await run('default GET 429', () => c.get('/x'));
reset(status(500)); await run('default GET 500', () => c.get('/x'));
reset(status(404)); await run('default GET 404 (throws? retried?)', () => c.get('/x'));
reset(status(503)); await run('default POST 503', () => c.post('/x', { json: { a: 1 } }));
reset(status(503)); await run('POST 503 with retry.methods [POST]', () => c.post('/x', { json: { a: 1 }, retry: { methods: ['POST'] } }));
reset(status(503)); await run('PATCH 503 default', () => c.patch('/x', { json: {} }));
reset(status(503)); await run('GET 503 retry:false', () => c.get('/x', { retry: false }));
reset(status(503, { 'retry-after': '1' })); await run('GET 503 Retry-After: 1 (honored?)', () => c.get('/x'));
reset(status(429, { 'retry-after': '60' })); await run('GET 429 Retry-After: 60 (> maxDelay 30s)', () => c.get('/x'));
reset(status(503, { 'retry-after': new Date(Date.now() + 1500).toUTCString() })); await run('GET 503 Retry-After http-date +1.5s', () => c.get('/x'));
reset((n, _r, res) => { setTimeout(() => ok(n, _r, res), 1500); }); await run('default no timeout, 1.5 s upstream', () => c.get('/x'));
const c300 = new HttpClient({ baseUrl: base, timeout: 300 });
reset((n, _r, res) => { setTimeout(() => ok(n, _r, res), 1500); }); await run('timeout 300, upstream 1.5 s (retried on timeout?)', () => c300.get('/x'));
reset(status(404)); await run('throwOnHttpError false, 404', async () => { const r = await new HttpClient({ baseUrl: base, throwOnHttpError: false }).get('/x'); return { status: r.status, data: r.data }; });
reset((_n, req) => req.socket.destroy()); await run('connection reset (retried?)', () => c.get('/x'));
// backoff spread: 200 samples of the default full-jitter delay is formula-only (retry.util.js:169-182); measure 20 real waits on attempt 1
{ const w: number[] = []; for (let i = 0; i < 20; i++) { reset((n, r, res) => (n === 1 ? status(503)(n, r, res) : ok(n, r, res))); const t = Date.now(); await c.get('/x'); w.push(Date.now() - t); } out('first-retry wait, 20 samples (ms, full jitter up to 200)', { min: Math.min(...w), max: Math.max(...w), median: w.sort((a, b) => a - b)[10] }); }
// interceptor: auth header per attempt, attempt number, sees 5xx before the status check
{ const seen: string[] = []; let tok = 0;
  const auth: HttpClientInterceptorFn = async (req, next) => { req.headers.set('authorization', `Bearer t${++tok}`); const r = await next(req); seen.push(`attempt ${req.attempt} -> ${r.status}`); return r; };
  const ci = new HttpClient({ baseUrl: base, interceptors: [auth] });
  reset((n, req, res) => { seen.push(String(req.headers.authorization)); (n === 1 ? status(503) : ok)(n, req, res); }); await run('interceptor sets auth per attempt', () => ci.get('/x')); out('interceptor trace', { seen }); }
// breaker plug-in: cockatiel inside an interceptor (the spike's approach); also via custom fetch option
// -> covered by the 26 checks. Testing story:
class Svc { http: HttpClient; constructor(http: HttpClient) { this.http = http; } get() { return this.http.get<{ n: number }>('/n').then((r) => r.data); } }
Reflect.defineMetadata('design:paramtypes', [HttpClient], Svc); Injectable()(Svc);
class M {}
Module({ imports: [HttpClientModule.register({ baseUrl: 'http://upstream.invalid' })], providers: [Svc] })(M);
{ const calls: string[] = []; let n = 0;
  const stub = async (u: any) => { calls.push(String(u)); return ++n === 1 ? new Response(null, { status: 503 }) : Response.json({ n: 7 }); };
  const mod = await Test.createTestingModule({ imports: [HttpClientModule.forRoot({ fetch: stub as typeof fetch }), M] }).compile(); await mod.init();
  out('nest test: forRoot({fetch}) stub, 503 then 200', { data: await mod.get(Svc).get(), calls });
  const mod2 = await Test.createTestingModule({ imports: [M] }).overrideProvider(getHttpClientToken()).useValue({ get: async () => ({ data: { n: 1 } }) }).compile();
  out('nest test: overrideProvider(HttpClient)', { data: await mod2.get(Svc).get() }); }
{ const e = new HttpResponseError({ method: 'GET', url: 'http://x/y?email=a@b.c', status: 503, statusText: 'x', headers: new Headers(), body: undefined });
  out('toHttpException', { response: toHttpException(e, { log: false }).getStatus(), timeout: toHttpException(new HttpTimeoutError({ method: 'GET', url: 'http://x', timeoutMs: 1 }), { log: false }).getStatus(), network: toHttpException(new HttpNetworkError({ method: 'GET', url: 'http://x', cause: 1 }), { log: false }).getStatus(), msg: e.message }); }
srv.close(); srv.closeAllConnections();
