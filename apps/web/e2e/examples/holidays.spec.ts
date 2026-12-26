// Example E2: the holiday hint. The API answer is faked: no test calls the real holiday API.
import { expect, test } from '@playwright/test';
import { API, API_BASE } from '../env.ts';
import { noSeriousAxeIssue, signUp } from '../helpers.ts';

test('holidays: the due date says when it is a public holiday', async ({
  page,
}) => {
  const years: (string | null)[] = [];
  let status = 200;
  await page.route(`${API_BASE}/v1/public/holidays?*`, (route) => {
    const year = new URL(route.request().url()).searchParams.get('year');
    years.push(year);
    return route.fulfill({
      status,
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
      json: {
        country: 'DE',
        year: Number(year),
        holidays: [
          {
            startDate: `${year}-12-25`,
            endDate: `${year}-12-26`,
            name: 'Christmas',
          },
        ],
        notice: '',
        fetchedAt: '2027-01-01T00:00:00.000Z',
        stale: false,
      },
    });
  });
  await signUp(page, 'holidays@example.test');
  await page.getByRole('link', { name: 'Tasks' }).click();
  const add = page.getByRole('form', { name: 'Add a task' });
  const due = add.getByLabel('Due (optional)');
  const hint = add.getByText('Christmas is a public holiday in Germany.');

  await due.fill('2030-12-26T09:30');
  await expect(hint).toBeVisible();
  await expect(
    add.getByText(
      'Contains information from OpenHolidays API, which is made available here under the Open Database License (ODbL).',
    ),
  ).toBeVisible();
  await expect(
    add.getByRole('link', { name: 'OpenHolidays API' }),
  ).toHaveAttribute('href', 'https://www.openholidaysapi.org');
  await expect(add.getByRole('link', { name: 'ODbL 1.0' })).toHaveAttribute(
    'href',
    'https://opendatacommons.org/licenses/odbl/1-0/',
  );
  await noSeriousAxeIssue(page);

  await due.fill('2030-12-27T09:30');
  await expect(hint).toBeHidden();
  // The same year is not asked for twice, and a half-typed year not at all.
  await due.fill('0203-12-25T09:30');
  await due.fill('2030-12-25T09:30');
  await expect(hint).toBeVisible();
  expect(years).toEqual(['2030']);

  // The hint leaves with the saved form.
  await add.getByLabel('Title').fill('Wrap gifts');
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('list', { name: 'Open tasks' })).toContainText(
    'Wrap gifts',
  );
  await expect(hint).toBeHidden();

  // Without the list the form still works.
  status = 503;
  await add.getByLabel('Title').fill('Buy fireworks');
  await due.fill('2031-12-25T09:30');
  await expect.poll(() => years).toEqual(['2030', '2031']);
  await expect(hint).toBeHidden();
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('list', { name: 'Open tasks' })).toContainText(
    'Buy fireworks',
  );
});
