// Example E4: the open page follows changes from elsewhere.
import { expect, test, type WebSocketRoute } from '@playwright/test';
import { API } from '../env.ts';
import { noSeriousAxeIssue, signUp } from '../helpers.ts';

test('live tasks: another tab, a row being edited, a lost connection, a reminder', async ({
  page,
}) => {
  // Due dates ask for holidays (E2). No test calls the real holiday API.
  await page
    .context()
    .route(`${API}/v1/public/holidays?*`, (route) => route.abort());
  // The real server, with a switch to cut the connection.
  let down = false;
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/socket\.io\//, async (ws) => {
    if (down) return ws.close();
    ws.connectToServer();
    socket = ws;
  });
  await signUp(page, 'live@example.test');
  await page.getByRole('link', { name: 'Tasks' }).click();
  const open = page.getByRole('list', { name: 'Open tasks' });

  const other = await page.context().newPage();
  await other.goto('/examples/tasks');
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

  // The row that is being edited is deleted elsewhere: it stays until the edit ends.
  await page.getByRole('button', { name: 'Edit Pay rent' }).click();
  const title = page
    .getByRole('form', { name: 'Edit Pay rent' })
    .getByLabel('Title');
  await title.fill('Typed, not saved');
  await remove('Pay rent');
  await add('Call mum');
  await page.waitForTimeout(500); // a reload would have happened by now
  await expect(title).toHaveValue('Typed, not saved');
  await expect(open).not.toContainText('Call mum');
  await title.press('Escape');
  await expect(open).toContainText('Call mum');
  await expect(open).not.toContainText('Pay rent');

  // Events are lost while the connection is down. The page catches up when it is back.
  down = true;
  await socket!.close();
  await add('Water plants', '2030-01-31T09:30');
  await page.waitForTimeout(500);
  await expect(open).not.toContainText('Water plants');
  down = false;
  await expect(open).toContainText('Water plants', { timeout: 15_000 });

  // The scan runs every 60 s and needs Redis, so the event is put in here.
  const tasks = (await (await page.request.get(`${API}/v1/tasks`)).json()) as {
    id: string;
    title: string;
    dueAt: string;
  }[];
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
