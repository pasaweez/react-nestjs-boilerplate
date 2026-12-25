// The languages of K8. The other specs run in an en-US browser.
import { expect, test, type Page } from '@playwright/test';
import { noEvents } from './env.ts';
import { noSeriousAxeIssue, signUp } from './helpers.ts';

test.use({ locale: 'th-TH' });

const lang = (page: Page) => page.locator('html');
const choose = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

test('a Thai browser gets Thai, and the choice of English is kept', async ({
  page,
}) => {
  await page.goto('/sign-in');
  const thai = page.getByRole('heading', { name: 'เข้าสู่ระบบ' });
  await expect(thai).toBeVisible();
  await expect(lang(page)).toHaveAttribute('lang', 'th');
  // axe compares whole words, and Thai has no spaces between them: the button that shows
  // "แสดง" is named "แสดงรหัสผ่าน", which starts with that text (WCAG 2.5.3 is met).
  await noSeriousAxeIssue(page, ['label-content-name-mismatch']);

  const email = page.getByLabel('อีเมล');
  await email.fill('typed@example.test');
  await expect(page.getByRole('group', { name: 'ภาษา' })).toBeVisible();
  await choose(page, 'English');
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const english = page.getByRole('heading', { name: 'Sign in' });
  await expect(english).toBeVisible();
  await expect(lang(page)).toHaveAttribute('lang', 'en');
  await expect(page.getByLabel('Email')).toHaveValue('typed@example.test');

  await page.reload();
  await expect(english).toBeVisible();
  await expect(lang(page)).toHaveAttribute('lang', 'en');
});

test('a signed-in page changes its status and date in place', async ({
  page,
}) => {
  test.skip(noEvents(), 'needs Docker');
  await page.goto('/sign-in');
  await choose(page, 'English');
  // The catalog loads first: leave the page only when the switch is done.
  await expect(lang(page)).toHaveAttribute('lang', 'en');
  await signUp(page, 'language@example.test');
  await page.getByRole('link', { name: 'Webhooks' }).click();
  const hook = 'https://93.184.216.34/hook';
  const url = page.getByLabel('Endpoint URL (https)');
  await url.fill(hook);
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: `Send test to ${hook}` }).click();
  const delivery = page.locator('summary', { hasText: 'webhook.test' });
  await expect(delivery).toContainText(/ 20\d\d,/);
  await url.fill('typed');

  await choose(page, 'ไทย');
  await expect(lang(page)).toHaveAttribute('lang', 'th');
  await expect(page.getByText('ใช้งานอยู่', { exact: true })).toBeVisible();
  // A Buddhist year.
  await expect(delivery).toContainText(/ 25\d\d /);
  await expect(page.locator('#url')).toHaveValue('typed');
});

test('a Thai catalog that cannot load gives English', async ({ page }) => {
  let blocked = 0;
  // The dev server and the built chunk.
  await page.route(/\/(src\/locales\/th\.po|assets\/th-[^/]+\.js)/, (route) => {
    blocked++;
    return route.abort();
  });
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(lang(page)).toHaveAttribute('lang', 'en');
  expect(blocked).toBeGreaterThan(0);

  // A switch that fails stays on English and saves nothing.
  const before = blocked;
  await choose(page, 'ไทย');
  await expect.poll(() => blocked).toBeGreaterThan(before);
  await expect(lang(page)).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => localStorage.getItem('locale'))).toBeNull();
});
