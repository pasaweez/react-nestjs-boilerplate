// Example E1: the tasks page.
import { expect, test, type Route } from '@playwright/test';
import { API_BASE, noEvents } from '../env.ts';
import { noSeriousAxeIssue, signUp } from '../helpers.ts';

// Due dates ask for holidays (E2). No test calls the real holiday API.
test.beforeEach(({ page }) =>
  page.route(`${API_BASE}/v1/public/holidays?*`, (route) => route.abort()),
);

test('tasks: add, finish, edit and delete, and keep it after a reload', async ({
  page,
}) => {
  await signUp(page, 'tasks@example.test');
  await page.getByRole('link', { name: 'Tasks' }).click();
  await expect(
    page.getByText('No tasks yet. Add your first task above.'),
  ).toBeVisible();

  const add = page.getByRole('form', { name: 'Add a task' });
  const title = add.getByLabel('Title');
  await title.fill('Pay rent');
  await add.getByLabel('Due (optional)').fill('2030-01-31T09:30');
  await add.getByRole('button', { name: 'Add' }).click();
  const open = page.getByRole('list', { name: 'Open tasks' });
  await expect(open.getByRole('listitem')).toContainText('2030');
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('');

  const refuse = (route: Route, message: string) =>
    route.fulfill({
      status: 409,
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
      json: { message },
    });

  // A refusal by the API shows as text and keeps what was typed.
  await page.route(`${API_BASE}/v1/tasks`, (route) =>
    route.request().method() === 'POST'
      ? refuse(route, 'At most 500 tasks')
      : route.continue(),
  );
  await title.fill('Call mum');
  await add.getByLabel('Due (optional)').fill('2030-02-01T18:00');
  await title.press('Enter');
  await expect(add.getByRole('alert')).toHaveText('At most 500 tasks');
  await expect(title).toHaveValue('Call mum');
  await page.unroute(`${API_BASE}/v1/tasks`);
  await title.press('Enter');
  await expect(open.getByRole('listitem')).toHaveCount(2);

  // Only a due date in the past is overdue.
  await title.fill('Renew the domain');
  await add.getByLabel('Due (optional)').fill('2020-03-01T10:00');
  await title.press('Enter');
  const item = (name: string) =>
    open.getByRole('listitem').filter({ hasText: name });
  await expect(item('Renew the domain')).toContainText('Overdue');
  await expect(item('Pay rent')).toContainText('2030');
  await expect(item('Pay rent')).not.toContainText('Overdue');
  await noSeriousAxeIssue(page);

  // A refused status change shows in its own row, and the select goes back.
  await page.route(`${API_BASE}/v1/tasks/*`, (route) =>
    refuse(route, 'Not possible now'),
  );
  await page.getByLabel('Status of Pay rent').selectOption({ label: 'Done' });
  await expect(item('Pay rent').getByRole('alert')).toHaveText(
    'Not possible now',
  );
  await expect(page.getByLabel('Status of Pay rent')).toHaveValue('todo');
  await page.unroute(`${API_BASE}/v1/tasks/*`);

  // selectOption does not move the focus, a person does.
  await page.getByLabel('Status of Pay rent').focus();
  await page.getByLabel('Status of Pay rent').selectOption({ label: 'Done' });
  const summary = page.locator('summary', { hasText: 'Done' });
  await expect(summary).toBeFocused();
  await summary.click();
  const done = page.getByRole('list', { name: 'Done tasks' });
  await expect(done).toContainText('Pay rent');

  // The focus stays where the user went while the change was being saved.
  let finish = () => {};
  const slow = new Promise<void>((resolve) => (finish = resolve));
  await page.route(`${API_BASE}/v1/tasks/*`, async (route) => {
    await slow;
    await route.continue();
  });
  await page
    .getByLabel('Status of Renew the domain')
    .selectOption({ label: 'Done' });
  await title.focus();
  finish();
  // The newest created task comes first.
  await expect(done.getByRole('listitem')).toContainText([
    'Renew the domain',
    'Pay rent',
  ]);
  await expect(title).toBeFocused();
  await page.unroute(`${API_BASE}/v1/tasks/*`);

  // Escape cancels, Save keeps. Both give the focus back to Edit.
  const edit = page.getByRole('button', { name: 'Edit Call mum' });
  await edit.click();
  const form = page.getByRole('form', { name: 'Edit Call mum' });
  await form.getByLabel('Title').fill('Not this');
  await form.getByLabel('Title').press('Escape');
  await expect(edit).toBeFocused();
  await edit.click();
  await noSeriousAxeIssue(page);
  await form.getByLabel('Title').fill('Call dad');
  const patch = () =>
    page.waitForRequest((request) => request.method() === 'PATCH');
  // An untouched due date is not sent.
  let sent = patch();
  await form.getByRole('button', { name: 'Save' }).click();
  expect((await sent).postDataJSON()).toEqual({ title: 'Call dad' });
  const editDad = page.getByRole('button', { name: 'Edit Call dad' });
  await expect(editDad).toBeFocused();

  // An emptied due date is sent as null.
  await editDad.click();
  const dad = page.getByRole('form', { name: 'Edit Call dad' });
  await dad.getByLabel('Due (optional)').fill('');
  sent = patch();
  await dad.getByRole('button', { name: 'Save' }).click();
  expect((await sent).postDataJSON()).toEqual({
    title: 'Call dad',
    dueAt: null,
  });
  await expect(editDad).toBeFocused();
  await expect(open.getByRole('listitem')).not.toContainText('Due');

  await page.getByRole('button', { name: 'Delete Call dad' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete Call dad?');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeFocused();
  await expect(page.getByText('No open tasks.')).toBeVisible();

  // While a save is in flight the fields take no text, so the reset erases nothing.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`${API_BASE}/v1/tasks`, async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await title.fill('Old news');
  await title.press('Enter');
  await expect(title).not.toBeEditable();
  await expect(add.getByLabel('Due (optional)')).not.toBeEditable();
  await title.pressSequentially('lost?');
  await expect(title).toHaveValue('Old news');
  release();
  await expect(title).toBeEditable();
  await expect(title).toHaveValue('');
  await page.unroute(`${API_BASE}/v1/tasks`);

  // Deleted in another tab while it is being edited: say so, and keep the text.
  await page.getByRole('button', { name: 'Edit Old news' }).click();
  const stale = page.getByRole('form', { name: 'Edit Old news' });
  await stale.getByLabel('Title').fill('Typed, not saved');
  const other = await page.context().newPage();
  await other.goto('examples/tasks');
  await other.getByRole('button', { name: 'Delete Old news' }).click();
  await other
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(other.getByText('No open tasks.')).toBeVisible();
  await other.close();
  await stale.getByRole('button', { name: 'Save' }).click();
  await expect(stale.getByRole('alert')).toContainText('no longer exists');
  await expect(stale.getByLabel('Title')).toHaveValue('Typed, not saved');

  await page.reload();
  await expect(page.getByText('No open tasks.')).toBeVisible();
  await page.locator('summary', { hasText: 'Done' }).click();
  await expect(done).toContainText('Pay rent');
});

test('task.completed: a webhook endpoint can subscribe to it', async ({
  page,
}) => {
  test.skip(noEvents(), 'needs Docker');
  await signUp(page, 'task-hooks@example.test');
  await page.getByRole('link', { name: 'Webhooks' }).click();
  // A public address that no test sends to.
  await page.getByLabel('Endpoint URL (https)').fill('https://93.184.216.34/');
  await page.getByRole('checkbox', { name: 'A task was completed.' }).check();
  await noSeriousAxeIssue(page);
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  const endpoint = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'https://93.184.216.34/' }),
  });
  await expect(endpoint).toContainText('task.completed');
});
