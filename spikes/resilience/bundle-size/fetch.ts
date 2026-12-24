// GET with 2 s timeout and 3 retries (exp backoff) on network errors / 5xx. Plain fetch.
export async function get(url: string): Promise<string> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.status < 500) return await res.text();
      throw new Error(`status ${res.status}`);
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((r) => setTimeout(r, 100 * 2 ** i));
    }
  }
}
console.log(await get('/x'));
