// Example E8: the files of a task.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { pdf } from '../../../api/src/examples/tasks/attachments.fixtures.ts';
import { API_BASE } from '../env.ts';
import { noSeriousAxeIssue, signUp } from '../helpers.ts';

test.beforeEach(({ page }) =>
  page.route(`${API_BASE}/v1/public/holidays?*`, (route) => route.abort()),
);

/** A new user on the tasks page, with one task. */
async function start(page: Page, email: string) {
  await signUp(page, email);
  await page.getByRole('link', { name: 'Tasks' }).click();
  const add = page.getByRole('form', { name: 'Add a task' });
  await add.getByLabel('Title').fill('Pay rent');
  await add.getByRole('button', { name: 'Add' }).click();
  const summary = page.getByText('Attachments', { exact: true });
  await expect(summary).toBeVisible();
  const form = page.getByRole('form', { name: 'Add a file to Pay rent' });
  return { summary, form, input: form.locator('input[type=file]') };
}

test('attachments: add, keep after a reload, download and delete', async ({
  page,
}) => {
  const listed: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/attachments')) listed.push(request.url());
  });
  const { summary, form, input } = await start(page, 'files@example.test');
  await expect(form).toBeHidden();
  expect(listed).toEqual([]);

  await summary.click();
  await expect(page.getByText('No files yet.')).toBeVisible();
  await expect(input).toHaveAttribute(
    'accept',
    'image/png,image/jpeg,application/pdf',
  );

  // Busy while the upload is under way.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(`${API_BASE}/v1/tasks/*/attachments`, async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await input.setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(),
  });
  await form.getByRole('button', { name: 'Add file' }).click();
  await expect(
    form.getByRole('button', { name: 'Uploading...' }),
  ).toBeDisabled();
  release();
  const link = page.getByRole('link', { name: 'report.pdf' });
  await expect(link).toBeVisible();
  await expect(form.getByRole('button', { name: 'Add file' })).toBeEnabled();

  await page.reload();
  await summary.click();
  await expect(link).toBeVisible();
  await noSeriousAxeIssue(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    link.click(),
  ]);
  expect(download.suggestedFilename()).toBe('report.pdf');
  expect(readFileSync(await download.path())).toEqual(pdf());

  await page.getByRole('button', { name: 'Delete report.pdf' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Delete report.pdf?');
  await expect(link).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(link).toHaveCount(0);
  await expect(page.getByText('No files yet.')).toBeVisible();
});

test('attachments: a clear text for each refusal', async ({ page }) => {
  const { summary, form, input } = await start(page, 'refused@example.test');
  await summary.click();
  const alert = page.locator('details').getByRole('alert');
  const send = async (name: string, buffer: Buffer) => {
    await input.setInputFiles({ name, mimeType: 'image/png', buffer });
    await form.getByRole('button', { name: 'Add file' }).click();
  };

  await send('a.png', Buffer.from('GIF89a'));
  await expect(alert).toHaveText('Only PNG, JPEG and PDF files are allowed.');
  await send('big.pdf', pdf(5_242_881));
  await expect(alert).toHaveText('The file is larger than 5 MB.');

  const refuse = (status: number, contentType: string, body: string) =>
    page.route(`${API_BASE}/v1/tasks/*/attachments`, (route) =>
      route.fulfill({
        status,
        contentType,
        body,
        headers: {
          'access-control-allow-origin': new URL(page.url()).origin,
          'access-control-allow-credentials': 'true',
        },
      }),
    );
  await refuse(409, 'application/json', '{"message":"At most 20 files"}');
  await send('a.pdf', pdf());
  await expect(alert).toHaveText('You have 20 files. Delete one first.');
  // As the gateway answers, with no JSON.
  await refuse(413, 'text/html', '<html><h1>413 Too Large</h1></html>');
  await send('a.pdf', pdf());
  await expect(alert).toHaveText('The file is larger than 5 MB.');
});

test('attachments: an open list shows a file added elsewhere', async ({
  page,
  context,
}) => {
  const { summary, form, input } = await start(page, 'live-files@example.test');
  await summary.click();
  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByText('Attachments', { exact: true }).click();
  await expect(other.getByText('No files yet.')).toBeVisible();
  await input.setInputFiles({
    name: 'live.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(),
  });
  await form.getByRole('button', { name: 'Add file' }).click();
  await expect(other.getByRole('link', { name: 'live.pdf' })).toBeVisible();
});

test('attachments: after a delete the old error is gone, and the focus stays in the part', async ({
  page,
}) => {
  const { summary, form, input } = await start(page, 'deleted@example.test');
  await summary.click();
  const send = async (name: string, buffer: Buffer) => {
    await input.setInputFiles({ name, mimeType: 'application/pdf', buffer });
    await form.getByRole('button', { name: 'Add file' }).click();
  };
  await send('kept.pdf', pdf());
  await expect(page.getByText('kept.pdf added.')).toBeVisible();
  await send('a.png', Buffer.from('GIF89a'));
  const alert = page.locator('details').getByRole('alert').last();
  await expect(alert).toHaveText('Only PNG, JPEG and PDF files are allowed.');

  await page.getByRole('button', { name: 'Delete kept.pdf' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('kept.pdf deleted.')).toBeVisible();
  await expect(alert).toHaveText('');
  await expect(page.locator('summary').first()).toBeFocused();
});

test('attachments: a refusal shows also when the row moved during the upload', async ({
  page,
}) => {
  const { summary, form, input } = await start(page, 'moved@example.test');
  await summary.click();
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(`${API_BASE}/v1/tasks/*/attachments`, async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await input.setInputFiles({
    name: 'a.png',
    mimeType: 'image/png',
    buffer: Buffer.from('GIF89a'),
  });
  await form.getByRole('button', { name: 'Add file' }).click();
  await page.getByLabel('Status of Pay rent').selectOption({ label: 'Done' });
  await expect(page.getByText('Pay rent moved to Done.')).toBeVisible();
  release();
  await expect(
    page.getByText('Pay rent: Only PNG, JPEG and PDF files are allowed.'),
  ).toBeVisible();
});
