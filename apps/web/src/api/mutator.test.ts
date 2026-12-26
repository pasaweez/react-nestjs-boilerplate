import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from './mutator.ts';

it('shows the message of an API error, also a list of field errors', () => {
  expect(new ApiError(409, { message: 'At most 500 tasks' }).message).toBe(
    'At most 500 tasks',
  );
  expect(new ApiError(400, { message: ['title: a', 'dueAt: b'] }).message).toBe(
    'title: a. dueAt: b',
  );
  expect(new ApiError(500, undefined).message).toBe(
    'API request failed with status 500',
  );
});

describe('a server that does not finish its answer', () => {
  const closers: (() => void)[] = [];
  afterEach(() => {
    vi.restoreAllMocks();
    for (const close of closers.splice(0)) close();
  });

  async function serve(listener: RequestListener) {
    const server = createServer(listener);
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    closers.push(() => {
      server.closeAllConnections();
      server.close();
    });
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  }

  /** The real limit, but short. Returns the spy, to check the real value. */
  function shortLimit() {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    return vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => timeout(100));
  }

  it('ends a read that gets no answer, longer than api waits for events', async () => {
    const spy = shortLimit();
    const url = await serve(() => {});
    await expect(apiFetch(url)).rejects.toThrow(
      'The server took too long to answer. Try again.',
    );
    expect(spy.mock.calls[0]?.[0]).toBeGreaterThan(10_000);
  });

  it('ends a body that stops halfway', async () => {
    shortLimit();
    const url = await serve((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.write('{"a":');
    });
    await expect(apiFetch(url)).rejects.toThrow('took too long');
  });

  it('says that a write may be saved, and sends it once', async () => {
    shortLimit();
    let hits = 0;
    const url = await serve(() => hits++);
    await expect(apiFetch(url, { method: 'POST' })).rejects.toThrow(
      'may or may not be saved',
    );
    expect(hits).toBe(1);
  });

  it('gives an upload more time', async () => {
    const spy = shortLimit();
    const url = await serve(() => {});
    const upload = { method: 'POST', body: new FormData() };
    await expect(apiFetch(url, upload)).rejects.toThrow('may or may not');
    expect(spy).toHaveBeenCalledWith(120_000);
  });

  it('keeps a cancel by the caller a cancel', async () => {
    const url = await serve(() => {});
    const caller = new AbortController();
    const call = apiFetch(url, { signal: caller.signal });
    caller.abort();
    await expect(call).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('keeps the message for a lost connection', async () => {
    const url = await serve((req) => req.socket.destroy());
    await expect(apiFetch(url)).rejects.toThrow('Could not reach the server');
  });
});

describe('BASE_PATH', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['/shop', 'http://api.test/shop/api/v1/me'],
    ['', 'http://api.test/api/v1/me'],
  ])('goes in front of an API path: "%s"', async (basePath, expected) => {
    vi.stubEnv('VITE_API_URL', 'http://api.test');
    vi.stubEnv('VITE_BASE_PATH', basePath);
    vi.resetModules();
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(''));
    const fresh = await import('./mutator.ts');
    await fresh.apiFetch('/api/v1/me');
    expect(String(fetch.mock.calls[0]?.[0])).toBe(expected);
  });

  // An empty or unset value is the origin of the page: the image then works behind any gateway.
  it.each([
    ['empty', ''],
    ['unset', undefined],
  ])('is on the page origin when VITE_API_URL is %s', async (_, apiUrl) => {
    vi.stubEnv('VITE_API_URL', apiUrl);
    vi.stubEnv('VITE_BASE_PATH', '/shop');
    vi.stubGlobal('location', new URL('http://page.test/shop/app/'));
    vi.resetModules();
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(''));
    const fresh = await import('./mutator.ts');
    await fresh.apiFetch('/api/v1/me');
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'http://page.test/shop/api/v1/me',
    );
  });
});
