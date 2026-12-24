// Variant (a): axios 1.x + axios-retry + cockatiel breaker. ADAPTER=http (Node default) or fetch.
// AXIOS_DEFAULTS=1 builds the "library defaults only" client used to record what each non-default flag is for.
import axios, { isAxiosError, type AxiosInstance } from 'axios';
import axiosRetry, { exponentialDelay, isNetworkError } from 'axios-retry';
import { BrokenCircuitError, ConsecutiveBreaker, circuitBreaker, handleWhen } from 'cockatiel';
import { cfg, counter } from './common.ts';
import { CircuitOpen, UpstreamNetwork, UpstreamStatus, UpstreamTimeout } from './errors.ts';

const isTimeout = (e: unknown) => isAxiosError(e) && (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT');
export const retryable = (e: unknown) => isTimeout(e) || (isAxiosError(e) && (isNetworkError(e) || (e.response !== undefined && e.response.status >= 500)));

export function makeAxios(adapter: 'http' | 'fetch'): AxiosInstance {
  if (process.env.AXIOS_DEFAULTS === '1') { // only what the libraries do out of the box
    const c = axios.create({ responseType: 'text', adapter, timeout: Number(process.env.AXIOS_TIMEOUT ?? 0) });
    axiosRetry(c, { retries: 3, retryDelay: exponentialDelay, ...(process.env.AXIOS_RETRY_TIMEOUTS === '1' ? { retryCondition: retryable } : {}), ...(process.env.AXIOS_RESET === '1' ? { shouldResetTimeout: true } : {}) });
    c.interceptors.request.use((x) => { counter.attempts++; return x; });
    return c;
  }
  const base = axios.getAdapter(adapter);
  const breaker = circuitBreaker(handleWhen((e) => retryable(e)), { halfOpenAfter: cfg.breakerOpenMs, breaker: new ConsecutiveBreaker(5) });
  const c = axios.create({
    timeout: 2000, // default 0 = none
    responseType: 'text', // default parses JSON and falls back to the raw string on bad JSON
    adapter: (conf) => breaker.execute(() => { counter.attempts++; return base(conf); }), // breaker sees each attempt
  });
  axiosRetry(c, { retries: 3, retryCondition: retryable, retryDelay: exponentialDelay, shouldResetTimeout: true });
  return c;
}

export function mapAxiosError(e: unknown): Error {
  if (e instanceof BrokenCircuitError) return new CircuitOpen();
  if (isAxiosError(e)) {
    if (e.response) return new UpstreamStatus(e.response.status);
    return isTimeout(e) ? new UpstreamTimeout() : new UpstreamNetwork('network', { cause: e });
  }
  return new UpstreamNetwork('network', { cause: e });
}

export const makeFetchAxios = (adapter: 'http' | 'fetch') => {
  const client = makeAxios(adapter);
  return async (): Promise<string> => { try { return (await client.get<string>(cfg.url)).data; } catch (e) { throw mapAxiosError(e); } };
};
