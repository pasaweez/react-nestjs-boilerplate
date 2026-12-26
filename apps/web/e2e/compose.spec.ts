// What only the compose stack can show: the mock OIDC provider (K1) and a Redis restart (K6).
import { expect, test, type Page } from '@playwright/test';
import { compose } from './compose.ts';
import { API_BASE, COMPOSE } from './env.ts';
import {
  authorize,
  home,
  noSeriousAxeIssue,
  seedClient,
  signUp,
} from './helpers.ts';

test.skip(!COMPOSE, 'needs the compose stack: pnpm test:e2e:compose');

/** The mock provider's login page: any user name, plus the claims to put in the token. */
async function signInAtProvider(page: Page, email: string) {
  await page.getByRole('button', { name: 'Sign in with OIDC' }).click();
  await page.locator('[name="username"]').fill(email);
  await page
    .locator('[name="claims"]')
    .fill(JSON.stringify({ email, email_verified: true, name: 'OIDC user' }));
  await page.locator('[type="submit"]').click();
}

test('OIDC sign-in creates an account and lands on home', async ({ page }) => {
  const email = 'provider@example.test';
  await page.goto('sign-in');
  await signInAtProvider(page, email);
  await home(page, email);
  await noSeriousAxeIssue(page);
});

test('OIDC sign-in continues an MCP authorize flow', async ({ page }) => {
  await signUp(page, 'owner@example.test');
  const { clientId } = await seedClient('owner@example.test', 'e2e via oidc');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await authorize(page, clientId);
  await signInAtProvider(page, 'provider-mcp@example.test');
  await expect(
    page.getByRole('heading', {
      name: 'e2e via oidc wants to access your account',
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Signed in as provider-mcp@example.test'),
  ).toBeVisible();
});

test('after a Redis restart, api answers and the outbox relay resumes', async ({
  request,
}) => {
  // The next run time of the schedule. It moves only while api's job worker runs.
  const nextRun = () =>
    compose([
      'exec',
      '-T',
      'redis',
      'redis-cli',
      'zscore',
      'bull:api-schedules:repeat',
      'relay-outbox-events',
    ]).trim();
  compose(['restart', 'redis']);
  await expect
    .poll(async () => (await request.get(`${API_BASE}/auth/ok`)).status(), {
      timeout: 30_000,
    })
    .toBe(200);
  await expect.poll(() => nextRun(), { timeout: 30_000 }).toMatch(/^\d+$/);
  const before = nextRun();
  await expect.poll(() => nextRun(), { timeout: 30_000 }).not.toBe(before);
});
