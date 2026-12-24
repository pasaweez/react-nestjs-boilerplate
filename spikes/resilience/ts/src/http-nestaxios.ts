// Variant (b): @nestjs/axios HttpService (no Nest DI container) + rxjs retry operator + cockatiel breaker in the axios adapter.
import { HttpService } from '@nestjs/axios';
import axios from 'axios';
import { ConsecutiveBreaker, circuitBreaker, handleWhen } from 'cockatiel';
import { firstValueFrom, retry, throwError, timer } from 'rxjs';
import { cfg, counter, backoffMs } from './common.ts';
import { mapAxiosError, retryable } from './http-axios.ts';

const base = axios.getAdapter('http');
const breaker = circuitBreaker(handleWhen((e) => retryable(e)), { halfOpenAfter: cfg.breakerOpenMs, breaker: new ConsecutiveBreaker(5) });
const http = new HttpService(axios.create({
  timeout: 2000, responseType: 'text',
  adapter: (conf) => breaker.execute(() => { counter.attempts++; return base(conf); }),
}));

export const fetchNestAxios = async (): Promise<string> => {
  try {
    const res = await firstValueFrom(http.get<string>(cfg.url).pipe(
      retry({ count: 3, delay: (err, n) => (retryable(err) ? timer(backoffMs(n)) : throwError(() => err)) }),
    ));
    return res.data;
  } catch (e) { throw mapAxiosError(e); }
};
