// Variant (c): @nestjs/http-client 1.0.0 under a real Nest DI container (module + injectable service).
// Node's type stripping has no decorator syntax, so decorators are applied as plain calls (same runtime result).
// NESTHC_MODE=full (default) | timeout (only `timeout`) | defaults (library defaults, only baseUrl): the flag probes in the report.
import 'reflect-metadata';
import { Inject, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { HttpClient, HttpClientModule, HttpNetworkError, HttpResponseError, HttpTimeoutError } from '@nestjs/http-client';
import type { HttpClientInterceptorFn, HttpClientOptions } from '@nestjs/http-client';
import { BrokenCircuitError, ConsecutiveBreaker, circuitBreaker, handleWhen } from 'cockatiel';
import { cfg, counter } from './common.ts';
import { CircuitOpen, UpstreamNetwork, UpstreamStatus, UpstreamTimeout } from './errors.ts';

const mode = process.env.NESTHC_MODE ?? 'full';
const u = new URL(cfg.url);

// Breaker as an interceptor: it runs once per attempt, so every attempt is counted (like the `fetch` option in the ky variant).
const breaker = circuitBreaker(
  handleWhen((e) => e instanceof HttpTimeoutError || e instanceof HttpNetworkError).orWhenResult((r) => (r as Response).status >= 500),
  { halfOpenAfter: cfg.breakerOpenMs, breaker: new ConsecutiveBreaker(5) },
);
const resilience: HttpClientInterceptorFn = (req, next) => breaker.execute(() => { counter.attempts++; return next(req); });
const countOnly: HttpClientInterceptorFn = (req, next) => { counter.attempts++; return next(req); };

const options: HttpClientOptions =
  mode === 'defaults' ? { baseUrl: u.origin, interceptors: [countOnly] }
  : mode === 'timeout' ? { baseUrl: u.origin, timeout: 2000, interceptors: [countOnly] }
  : { baseUrl: u.origin, timeout: 2000, retry: { attempts: 4, backoff: { delay: 100, maxDelay: 2000 } }, interceptors: [resilience] };

export function mapNestHcError(e: unknown): Error {
  if (e instanceof BrokenCircuitError) return new CircuitOpen();
  if (e instanceof HttpResponseError) return new UpstreamStatus(e.status);
  if (e instanceof HttpTimeoutError) return new UpstreamTimeout();
  return new UpstreamNetwork('network', { cause: e });
}

export class FeedClient {
  http: HttpClient;
  constructor(http: HttpClient) { this.http = http; }
  async fetchText(): Promise<string> {
    try { return (await this.http.get<string>(u.pathname + u.search, { responseType: 'text' })).data; } catch (e) { throw mapNestHcError(e); }
  }
}
Inject(HttpClient)(FeedClient, undefined as unknown as string, 0);
Injectable()(FeedClient);

export class FeedModule {}
Module({ imports: [HttpClientModule.register(options)], providers: [FeedClient], exports: [FeedClient] })(FeedModule);

const app = await NestFactory.createApplicationContext(FeedModule, { logger: false });
const feed = app.get(FeedClient);
export const fetchNestHttpClient = (): Promise<string> => feed.fetchText();
