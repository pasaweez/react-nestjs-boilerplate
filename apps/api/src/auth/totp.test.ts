import { setTimeout as sleep } from 'node:timers/promises';
import { generate } from 'otplib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, PASSWORD, signUp, startTestApp } from '../testing.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
afterAll(() => test.close());

const VERIFY = '/api/auth/two-factor/verify-totp';
const now = () => Math.floor(Date.now() / 1000);
/** Waits until the current 30 s period has time left for a few requests. */
async function settlePeriod() {
  const left = 30 - (now() % 30);
  if (left < 8) await sleep(left * 1000 + 500);
}

async function userWithTotp(email: string) {
  const browser = await signUp(test.app, email);
  const enabled = await browser.post('/api/auth/two-factor/enable', {
    password: PASSWORD,
  });
  const secret = new URL(enabled.body!.totpURI as string).searchParams.get(
    'secret',
  )!;
  // Enrol with the previous period's code (still accepted), so the current one is unused.
  await settlePeriod();
  const code = await generate({ secret, epoch: now() - 30 });
  expect((await browser.post(VERIFY, { code })).status).toBe(200);
  return { email, secret };
}

async function pendingSignIn(email: string) {
  const browser = new Client(test.app);
  const response = await browser.post('/api/auth/sign-in/email', {
    email,
    password: PASSWORD,
  });
  expect(response.body).toMatchObject({ twoFactorRedirect: true });
  return browser;
}

describe('K1 TOTP replay', () => {
  it('accepts each code once: 20 users, two pending sign-ins each', async () => {
    const results: [number, number, unknown][] = [];
    for (let i = 0; i < 20; i++) {
      const { email, secret } = await userWithTotp(`totp${i}@example.test`);
      const [a, b] = [await pendingSignIn(email), await pendingSignIn(email)];
      await settlePeriod();
      const code = await generate({ secret });
      const first = await a.post(VERIFY, { code });
      const second = await b.post(VERIFY, { code });
      results.push([first.status, second.status, second.body?.code]);
    }
    expect(results).toEqual(
      Array.from({ length: 20 }, () => [200, 401, 'TOTP_CODE_ALREADY_USED']),
    );
  }, 180_000);
});
