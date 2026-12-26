// ADR-0047: the tasks page shows two paged lists, and the URL keeps the place.
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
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
  // The pressed link is gone, so the focus is on the new rows.
  await expect(page.getByRole('list', { name: 'Open tasks' })).toBeFocused();
  await page.reload();
  await secondPage();
  await page.goBack();
  await expect(open.rows).toHaveCount(20);
  await expect(page.getByRole('link', { name: 'Previous' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Previous' })).toHaveCount(0);
});

test('each list keeps its own page', async ({ page }) => {
  await signUp(page, 'two-lists@example.test');
  await addTasks(page, numbered(1, 25, 'Finished'), 'done');
  await addTasks(page, numbered(1, 25));
  await page.goto('examples/tasks');
  const { open, done } = lists(page);
  const summary = page.locator('summary', { hasText: 'Done' });

  await open.next.click();
  await expect(open.rows).toHaveCount(5);
  await summary.click();
  await done.next.click();
  await expect(done.rows).toHaveCount(5);
  await expect(open.rows).toHaveCount(5);
  await expect(page).toHaveURL(/[?&]open=/);
  await expect(page).toHaveURL(/[?&]done=/);
  await expect(summary).toHaveText('Done');

  await open.newest.click();
  await expect(open.rows).toHaveCount(20);
  await expect(page).not.toHaveURL(/[?&]open=/);
  await expect(done.rows).toHaveCount(5);
  await expect(page).toHaveURL(/[?&]done=/);

  // A new task is on the newest page, so the page goes there.
  await open.next.click();
  await expect(open.rows).toHaveCount(5);
  const form = page.getByRole('form', { name: 'Add a task' });
  await form.getByLabel('Title').fill('Just added');
  await form.getByRole('button', { name: 'Add' }).click();
  await expect(open.rows.first()).toContainText('Just added');
  await expect(page).not.toHaveURL(/[?&]open=/);
  await expect(page).toHaveURL(/[?&]done=/);
});

test('a cursor that the api refuses shows the way back', async ({ page }) => {
  await signUp(page, 'bad-cursor@example.test');
  await addTasks(page, ['Water plants']);
  await addTasks(page, ['Pay rent'], 'done');
  await page.goto('examples/tasks?open=not-a-cursor');
  const { open } = lists(page);

  const refused = page.getByText('cursor: Not a valid cursor');
  await expect(refused).toBeVisible();
  await expect(page.locator('summary', { hasText: 'Done' })).toBeVisible();
  await open.newest.click();
  await expect(open.rows).toHaveCount(1);
  await expect(refused).toHaveCount(0);

  // The same for the done list, which starts open.
  await page.goto('examples/tasks?done=not-a-cursor');
  const { done } = lists(page);
  await expect(refused).toBeVisible();
  await done.newest.click();
  await expect(done.rows).toHaveCount(1);
  await expect(refused).toHaveCount(0);
});

test('a page that became empty shows the way back', async ({ page }) => {
  await signUp(page, 'emptied@example.test');
  await addTasks(page, numbered(1, 21));
  await page.goto('examples/tasks');
  const { open } = lists(page);
  await open.next.click();
  await expect(open.rows).toHaveCount(1);

  await page.getByRole('button', { name: 'Delete Task 01' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete' })
    .click();

  await expect(page.getByText('No tasks on this page.')).toBeVisible();
  await expect(page.getByText('No tasks yet.')).toHaveCount(0);
  await expect(page.getByText('No open tasks.')).toHaveCount(0);
  await open.newest.click();
  await expect(open.rows).toHaveCount(20);
});

test('the focus follows a row that leaves its page', async ({ page }) => {
  await signUp(page, 'focus@example.test');
  await addTasks(page, numbered(1, 22));
  await addTasks(page, numbered(1, 20, 'Finished'), 'done');
  await page.goto('examples/tasks');
  const { open, done } = lists(page);
  const status = (title: string) => page.getByLabel(`Status of ${title}`);
  const move = async (title: string, label: string) => {
    await status(title).focus();
    await status(title).selectOption({ label });
  };

  // Older than 20 done tasks, so it goes to the second done page.
  await move('Task 22', 'Done');
  await expect(page.locator('summary', { hasText: 'Done' })).toBeFocused();

  await open.next.click();
  await move('Task 01', 'Doing');
  await expect(open.rows).toContainText(['Task 01']);
  await expect(status('Task 01')).toHaveValue('doing');
  await expect(status('Task 01')).toBeFocused();

  // Reopened, it is on the newest open page, which is not on screen.
  await page.locator('summary', { hasText: 'Done' }).click();
  await done.next.click();
  await move('Task 22', 'Doing');
  await expect(done.rows).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeFocused();
});

test('a row in edit mode stays when it moves to the next page', async ({
  page,
}) => {
  await signUp(page, 'editing@example.test');
  await addTasks(page, numbered(1, 20));
  await page.goto('examples/tasks');
  const { open } = lists(page);
  await page.getByRole('button', { name: 'Edit Task 01' }).click();
  const title = page
    .getByRole('form', { name: 'Edit Task 01' })
    .getByLabel('Title');
  await title.fill('Typed, not saved');

  // Added elsewhere: the page hears of it over the live connection.
  await addTasks(page, ['Added elsewhere']);
  await expect(open.rows.first()).toContainText('Added elsewhere');
  await expect(open.next).toBeVisible();
  await expect(open.rows).toHaveCount(21);
  await expect(title).toHaveValue('Typed, not saved');

  await title.press('Escape');
  await expect(open.rows).toHaveCount(20);
  await expect(open.rows).not.toContainText(['Task 01']);
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeFocused();
});

test('a reminder shows for a task on another page', async ({ page }) => {
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, (ws) => {
    ws.connectToServer();
    socket = ws;
  });
  await signUp(page, 'reminded@example.test');
  const headers = { origin: WEB };
  const created = await page.request.post(`${API_BASE}/v1/tasks`, {
    headers,
    data: { title: 'Water plants', dueAt: '2030-01-31T09:30:00Z' },
  });
  const { id, dueAt } = (await created.json()) as { id: string; dueAt: string };
  await addTasks(page, numbered(1, 20));
  await page.goto('examples/tasks');
  const { open } = lists(page);
  await expect(open.rows).toHaveCount(20);
  // A live change shows that the socket is connected.
  await addTasks(page, ['Added elsewhere']);
  await expect(open.rows.first()).toContainText('Added elsewhere');

  // The scan that sends it needs Redis, so the event is put in here.
  socket!.send(`42${JSON.stringify(['task.reminder', { taskId: id, dueAt }])}`);
  const reminder = page.getByText(/Reminder: Water plants is due .*2030/);
  await expect(reminder).toBeVisible();

  const done = await page.request.patch(`${API_BASE}/v1/tasks/${id}`, {
    headers,
    data: { status: 'done' },
  });
  expect(done.status()).toBe(200);
  await expect(reminder).toBeHidden();
});

test('a slow Add leaves the done list where it is', async ({ page }) => {
  await signUp(page, 'slow-add@example.test');
  await addTasks(page, numbered(1, 21, 'Finished'), 'done');
  await addTasks(page, numbered(1, 21));
  await page.goto('examples/tasks');
  const { open, done } = lists(page);
  await page.locator('summary', { hasText: 'Done' }).click();
  await open.next.click();
  await expect(open.rows).toHaveCount(1);

  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/v1/tasks', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  const form = page.getByRole('form', { name: 'Add a task' });
  await form.getByLabel('Title').fill('Just added');
  await form.getByRole('button', { name: 'Add' }).click();
  await done.next.click();
  await expect(done.rows).toHaveCount(1);
  answer();

  await expect(open.rows.first()).toContainText('Just added');
  await expect(page).toHaveURL(/[?&]done=/);
  await expect(done.rows).toHaveCount(1);
});

test('the focus stays on the page when Next fails, and in place for a new tab', async ({
  page,
}) => {
  await signUp(page, 'next-focus@example.test');
  await addTasks(page, numbered(1, 41));
  await page.goto('examples/tasks');
  const { open } = lists(page);
  await open.next.click();
  await expect(open.rows.first()).toContainText('Task 21');

  // This tab does not move, so a later Back must not take the focus.
  const tab = page.context().waitForEvent('page');
  await open.next.click({ modifiers: ['ControlOrMeta'] });
  await (await tab).close();
  const title = page.getByLabel('Title');
  await title.focus();
  await page.goBack();
  await expect(open.rows.first()).toContainText('Task 41');
  await expect(title).toBeFocused();

  await page.goForward();
  await expect(open.rows.first()).toContainText('Task 21');
  await page.route('**/api/v1/tasks?*cursor=*', (route) =>
    route.fulfill({ status: 500, json: { message: 'Broken' } }),
  );
  await open.next.click();
  await expect(open.rows).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeFocused();
});

test('a reminder shows for a row on screen when its own request fails', async ({
  page,
}) => {
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, (ws) => {
    ws.connectToServer();
    socket = ws;
  });
  await signUp(page, 'reminded-row@example.test');
  const created = await page.request.post(`${API_BASE}/v1/tasks`, {
    headers: { origin: WEB },
    data: { title: 'Water plants', dueAt: '2030-01-31T09:30:00Z' },
  });
  const { id, dueAt } = (await created.json()) as { id: string; dueAt: string };
  await page.route(`**/api/v1/tasks/${id}`, (route) =>
    route.fulfill({ status: 500, json: { message: 'Broken' } }),
  );
  await page.goto('examples/tasks');
  const { open } = lists(page);
  await expect(open.rows).toHaveCount(1);
  // A live change shows that the socket is connected.
  await addTasks(page, ['Added elsewhere']);
  await expect(open.rows).toHaveCount(2);

  socket!.send(`42${JSON.stringify(['task.reminder', { taskId: id, dueAt }])}`);
  await expect(
    page.getByText(/Reminder: Water plants is due .*2030/),
  ).toBeVisible();
});
