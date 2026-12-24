import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from '../testing.ts';
import { Jobs } from './jobs.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
  await test.app.listen(0, '127.0.0.1');
}, 60_000);
// Closing must not hang with Redis down: the hook timeout would fail the run.
afterAll(() => test.close(), 5_000);

describe('jobs with Redis down', () => {
  it('returns at once and the app keeps answering', async () => {
    let settled = false;
    void test.app
      .get(Jobs)
      .start(test.app, 'redis://127.0.0.1:1', [
        { name: 'tick', every: 100, run: () => Promise.resolve() },
      ])
      .then(() => (settled = true));
    await new Promise((done) => setTimeout(done, 300));
    const response = await fetch(`${await test.app.getUrl()}/health`);
    expect(response.status).toBe(200);
    expect(settled).toBe(false);
  });
});
