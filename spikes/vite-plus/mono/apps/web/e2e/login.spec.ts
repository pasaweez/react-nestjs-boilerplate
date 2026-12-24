import { test, expect } from '@playwright/test';
test('login page renders and shows an error for bad credentials', async ({
  page,
}) => {
  await page.route('http://127.0.0.1:56501/login', (r) =>
    r.fulfill({
      status: 401,
      contentType: 'application/json',
      body: '{"error":"wrong credentials"}',
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      },
    }),
  );
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.getByLabel('Email').fill('a@b.c');
  await page.getByLabel('Password').fill('nope');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('wrong credentials');
});
