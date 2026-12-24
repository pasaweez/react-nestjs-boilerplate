// The settings pages of K3 (webhooks) and K4 (API keys), with real events and MongoDB.
import { expect, test, type Page } from '@playwright/test';
import { noEvents, PASSWORD } from './env.ts';
import { noSeriousAxeIssue, signUp } from './helpers.ts';

const HOOK = 'https://93.184.216.34/hook';

const confirm = (page: Page, button: string) =>
  page.getByRole('dialog').getByRole('button', { name: button }).click();

test('a signed-out settings visit returns there after sign-up and sign-in', async ({
  page,
}) => {
  await page.goto('/settings/api-keys');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings%2Fapi-keys$/);
  await page.getByRole('link', { name: 'Sign up' }).click();
  await signUp(page, 'next@example.test', { goto: false });
  const heading = page.getByRole('heading', { name: 'API keys' });
  await expect(heading).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goto('/settings/api-keys');
  await page.getByLabel('Email').fill('next@example.test');
  await page
    .getByRole('textbox', { name: 'Password', exact: true })
    .fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(heading).toBeVisible();
});

test('webhooks: add an endpoint, send a test, delete it', async ({ page }) => {
  test.skip(noEvents(), 'needs Docker');
  await signUp(page, 'hooks@example.test');
  await page.getByRole('link', { name: 'Webhooks' }).click();
  await expect(page.getByText('No endpoints yet.')).toBeVisible();
  await noSeriousAxeIssue(page);

  const url = page.getByLabel('Endpoint URL (https)');
  await url.fill('https://127.0.0.1/hook');
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'URL refused: blocked_ip',
  );
  await url.fill(HOOK);
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(page.locator('pre')).toContainText('whsec_');
  await expect(page.getByText('1 of 5 endpoints.')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Active', { exact: true })).toBeVisible();

  // A later refusal still shows, and keeps what was typed.
  await url.fill('https://127.0.0.1/hook');
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'URL refused: blocked_ip',
  );
  await expect(url).toHaveValue('https://127.0.0.1/hook');

  // No events worker runs, so the delivery stays pending and a second test is refused.
  const send = page.getByRole('button', { name: `Send test to ${HOOK}` });
  await send.click();
  await expect(page.getByText('Test delivery queued.')).toBeVisible();
  await expect(page.getByText('Pending', { exact: true })).toBeVisible();
  await send.click();
  await expect(
    page.getByText('A test delivery is still pending'),
  ).toBeVisible();
  await page.getByText('webhook.test,').click();
  await expect(page.getByText('No attempt yet.')).toBeVisible();
  await noSeriousAxeIssue(page);

  await page.getByRole('button', { name: `Delete ${HOOK}` }).click();
  await expect(page.getByRole('dialog')).toContainText(`Delete ${HOOK}?`);
  await confirm(page, 'Delete');
  await expect(page.getByText('No endpoints yet.')).toBeVisible();
});

test('API keys: create, see it once, revoke it', async ({ page }) => {
  await signUp(page, 'apikeys@example.test');
  await page.getByRole('link', { name: 'API keys' }).click();
  await expect(page.getByText('No API keys yet.')).toBeVisible();
  await page.getByLabel('Name').fill('ci');
  await page.getByRole('button', { name: 'Create API key' }).click();
  const key = await page.locator('pre').innerText();
  expect(key.length).toBeGreaterThan(30);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(key)).toBeHidden();

  const row = page.getByRole('row', { name: /ci/ });
  await expect(row).toContainText(`${key.slice(0, 6)}...`);
  await expect(row).toContainText('Never');
  await noSeriousAxeIssue(page);
  await page.getByRole('button', { name: 'Revoke ci' }).click();
  await expect(page.getByRole('dialog')).toContainText(
    'Revoke ci? Apps that use this key stop working at once.',
  );
  await noSeriousAxeIssue(page);
  await confirm(page, 'Revoke');
  await expect(page.getByText('No API keys yet.')).toBeVisible();
});
