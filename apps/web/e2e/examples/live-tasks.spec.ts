// Example E4: the open page follows changes from elsewhere.
import { expect, test, type WebSocketRoute } from '@playwright/test';
import { API_BASE, PASSWORD, WEB } from '../env.ts';
import { noSeriousAxeIssue, signUp } from '../helpers.ts';

test('live tasks: another tab, a row being edited, a lost connection, a new session, a reminder', async ({
  page,
}) => {
  // Due dates ask for holidays (E2). No test calls the real holiday API.
  await page
    .context()
    .route(`${API_BASE}/v1/public/holidays?*`, (route) => route.abort());
  // The real server. A new connection waits for `up`. Closing it here instead would leave the
  // client in its 20 s connect timeout.
  let up = Promise.resolve();
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, async (ws) => {
    await up;
    ws.connectToServer();
    socket = ws;
  });
  await signUp(page, 'live@example.test');
  await page.getByRole('link', { name: 'Tasks' }).click();
  const open = page.getByRole('list', { name: 'Open tasks' });

  const other = await page.context().newPage();
  await other.goto('examples/tasks');
  const form = other.getByRole('form', { name: 'Add a task' });
  const add = async (title: string, due = '') => {
    await form.getByLabel('Title').fill(title);
    await form.getByLabel('Due (optional)').fill(due);
    await form.getByRole('button', { name: 'Add' }).click();
    await expect(other.getByRole('list', { name: 'Open tasks' })).toContainText(
      title,
    );
  };
  const remove = async (title: string) => {
    await other.getByRole('button', { name: `Delete ${title}` }).click();
    await other
      .getByRole('dialog')
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(other.getByRole('dialog')).toBeHidden();
  };
  await add('Pay rent');
  await expect(open).toContainText('Pay rent');

  // The row that is being edited is deleted elsewhere: it stays until the edit ends. The rest of
  // the list follows.
  await page.getByRole('button', { name: 'Edit Pay rent' }).click();
  const title = page
    .getByRole('form', { name: 'Edit Pay rent' })
    .getByLabel('Title');
  await title.fill('Typed, not saved');
  await remove('Pay rent');
  await add('Call mum');
  await expect(open).toContainText('Call mum');
  await expect(title).toHaveValue('Typed, not saved');
  await expect(title).toBeFocused();
  await title.press('Escape');
  await expect(open).not.toContainText('Pay rent');

  // Events are lost while the connection is down. The page catches up when it is back.
  let back = () => {};
  up = new Promise<void>((resolve) => (back = resolve));
  await socket!.close();
  await add('Water plants', '2030-01-31T09:30');
  await page.waitForTimeout(2_000); // the client has tried again by now
  await expect(open).not.toContainText('Water plants');
  back();
  await expect(open).toContainText('Water plants', { timeout: 15_000 });

  // The session was replaced: the server closes the old socket, and the page takes a new one.
  const post = async (path: string, data: object) =>
    expect(
      (
        await page.request.post(`${API_BASE}/auth/${path}`, {
          headers: { origin: WEB },
          data,
        })
      ).status(),
    ).toBe(200);
  await post('sign-out', {});
  await post('sign-in/email', {
    email: 'live@example.test',
    password: PASSWORD,
  });
  await add('Fix the bike');
  await expect(open).toContainText('Fix the bike');

  // The scan runs every 60 s and needs Redis, so the event is put in here.
  const { items: tasks } = (await (
    await page.request.get(`${API_BASE}/v1/tasks`)
  ).json()) as { items: { id: string; title: string; dueAt: string }[] };
  const { id, dueAt } = tasks.find((task) => task.title === 'Water plants')!;
  socket!.send(`42${JSON.stringify(['task.reminder', { taskId: id, dueAt }])}`);
  const reminder = page.getByText(/Reminder: Water plants is due .*2030/);
  await expect(reminder).toBeVisible();
  await noSeriousAxeIssue(page);
  await page
    .getByLabel('Status of Water plants')
    .selectOption({ label: 'Done' });
  await expect(reminder).toBeHidden();
});
