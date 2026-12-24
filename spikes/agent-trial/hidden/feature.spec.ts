import { expect, test } from '@playwright/test';
import { noSeriousAxeIssue, signUp } from './helpers.ts';

test('bookmarks: add, see and delete', async ({ page }) => {
  await signUp(page, 'hidden-bookmarks@example.test');
  await page.getByRole('link', { name: 'Bookmarks' }).click();
  await expect(page).toHaveURL(/\/bookmarks$/);
  const add = async (url: string, title: string) => {
    await page.getByLabel('URL').fill(url);
    await page.getByLabel('Title').fill(title);
    await page.getByRole('button', { name: 'Add' }).click();
  };
  await add('https://example.test/one', 'First');
  const first = page.getByRole('link', { name: 'First' });
  await expect(first).toHaveAttribute('href', 'https://example.test/one');
  await add('https://example.test/two', '');
  await expect(page.getByRole('link', { name: 'https://example.test/two' })).toBeVisible();
  await noSeriousAxeIssue(page);
  // Newest first, so the last Delete button belongs to the first bookmark.
  await page.getByRole('button', { name: 'Delete' }).last().click();
  await expect(first).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'https://example.test/two' })).toBeVisible();
  await expect(first).toHaveCount(0);
});
