// ADR-0047: the tasks page shows two paged lists, and the URL keeps the place.
import { expect, test, type Page } from '@playwright/test';
import { API_BASE, WEB } from '../env.ts';
import { signUp } from '../helpers.ts';

/** `Task 01`, `Task 02`, ... */
const numbered = (from: number, to: number, name = 'Task') =>
  Array.from(
    { length: to - from + 1 },
    (_, i) => `${name} ${String(from + i).padStart(2, '0')}`,
  );

/** One by one, so the last title is the newest task. */
async function addTasks(page: Page, titles: string[], status = 'todo') {
  for (const title of titles) {
    const response = await page.request.post(`${API_BASE}/v1/tasks`, {
      headers: { origin: WEB },
      data: { title, status },
    });
    expect(response.status()).toBe(201);
  }
}

const lists = (page: Page) => {
  const list = (name: string) => {
    const nav = page.getByRole('navigation', { name });
    return {
      rows: page.getByRole('list', { name }).getByRole('listitem'),
      newest: nav.getByRole('link', { name: 'Newest' }),
      next: nav.getByRole('link', { name: 'Next' }),
    };
  };
  return { open: list('Open tasks'), done: list('Done tasks') };
};

test('pages of open tasks, kept in the URL', async ({ page }) => {
  await signUp(page, 'paged@example.test');
  await addTasks(page, numbered(1, 25));
  await page.goto('examples/tasks');
  const { open } = lists(page);

  await expect(open.rows).toHaveCount(20);
  await expect(open.rows.first()).toContainText('Task 25');
  await expect(page).toHaveURL(/\/examples\/tasks$/);
  await expect(open.newest).toHaveCount(0);

  await open.next.click();
  const secondPage = async () => {
    await expect(open.rows).toHaveCount(5);
    await expect(open.rows.first()).toContainText('Task 05');
    await expect(open.rows.last()).toContainText('Task 01');
    await expect(page).toHaveURL(/[?&]open=/);
    await expect(open.newest).toBeVisible();
    await expect(open.next).toHaveCount(0);
  };
  await secondPage();
  await page.reload();
  await secondPage();
  await page.goBack();
  await expect(open.rows).toHaveCount(20);
  await expect(page.getByRole('link', { name: 'Previous' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Previous' })).toHaveCount(0);
});
