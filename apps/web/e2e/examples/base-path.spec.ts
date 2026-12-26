// The stack under `BASE_PATH=/demo`: `pnpm test:e2e:base-path`. It uses the tasks example.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { BASE, PASSWORD, SHOP, WEB } from '../env.ts';
import { home, password, signUp } from '../helpers.ts';

test.skip(!BASE, 'needs a base path: pnpm test:e2e:base-path');

test('sign up, reload a deep link, live update, sign in and sign out under /demo', async ({
  page,
}) => {
  const email = 'base-path@example.test';
  // No test calls the real holiday API.
  await page
    .context()
    .route(/\/v1\/public\/holidays/, (route) => route.abort());
  const signOut = async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(`${WEB}/demo/app/sign-in`);
  };

  await page.goto(`${WEB}/`);
  await expect(page).toHaveURL(`${WEB}/demo/app/sign-in`);

  await page.getByRole('link', { name: 'Sign up' }).click();
  await signUp(page, email, { goto: false });
  await home(page, email);
  await expect(page).toHaveURL(`${WEB}/demo/app/`);

  await page.getByRole('link', { name: 'Tasks' }).click();
  await expect(page).toHaveURL(`${WEB}/demo/app/examples/tasks`);

  const socket = page.waitForEvent('websocket');
  await page.reload();
  expect(new URL((await socket).url()).pathname).toMatch(
    /^\/demo\/socket\.io\//,
  );
  await expect(page).toHaveURL(`${WEB}/demo/app/examples/tasks`);
  await expect(page.getByRole('form', { name: 'Add a task' })).toBeVisible();

  const other = await page.context().newPage();
  await other.goto(`${WEB}/demo/app/examples/tasks`);
  const form = other.getByRole('form', { name: 'Add a task' });
  await form.getByLabel('Title').fill('Pay rent');
  await form.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('list', { name: 'Open tasks' })).toContainText(
    'Pay rent',
  );
  await other.close();
  await signOut();

  await page.goto(`${WEB}/demo/app/settings/api-keys`);
  await expect(page).toHaveURL(
    `${WEB}/demo/app/sign-in?next=%2Fsettings%2Fapi-keys`,
  );
  await page.getByLabel('Email').fill(email);
  await password(page).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'API keys' })).toBeVisible();
  await expect(page).toHaveURL(`${WEB}/demo/app/settings/api-keys`);
  await signOut();
});

test('two products on one origin have their own sessions', async ({ page }) => {
  const email = `two-products-${Date.now()}@example.test`;
  const me = (prefix: string, cookie?: string) =>
    page.request
      .get(`${WEB}${prefix}/api/v1/me`, cookie ? { headers: { cookie } } : {})
      .then((response) => response.status());
  const signUpAt = async (prefix: string) => {
    await page.goto(`${WEB}${prefix}/app/sign-up`);
    await signUp(page, email, { goto: false });
    await home(page, email);
  };

  await signUpAt('/demo');
  await page.goto(`${WEB}${SHOP}/app/`);
  await expect(page).toHaveURL(`${WEB}${SHOP}/app/sign-in`);
  const session = (await page.context().cookies()).find(
    ({ name }) => name === 'demo.session_token',
  )!.value;
  for (const name of ['demo.session_token', 'shop.session_token'])
    expect(await me(SHOP, `${name}=${session}`), name).toBe(401);
  expect(await me('/demo')).toBe(200);

  await signUpAt(SHOP);
  expect(await me('/demo')).toBe(200);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(`${WEB}${SHOP}/app/sign-in`);
  expect(await me(SHOP)).toBe(401);
  expect(await me('/demo')).toBe(200);
});

/** Follows redirects by hand, to read every `Location` header. */
async function follow(request: APIRequestContext, path: string) {
  let url = `${WEB}${path}`;
  for (let hop = 0; hop < 5; hop++) {
    const response = await request.get(url, { maxRedirects: 0 });
    const { location } = response.headers();
    if (!location) return { url, response };
    // The port nginx listens on inside the container. A browser cannot reach it.
    expect(location).not.toContain(':8080');
    url = new URL(location, url).href;
  }
  throw new Error(`Too many redirects from ${path}`);
}

test('the web server serves the app under /demo/app only', async ({
  request,
}) => {
  for (const path of ['/', '/demo/app']) {
    const { url, response } = await follow(request, path);
    expect(url, path).toBe(`${WEB}/demo/app/`);
    expect(response.status(), path).toBe(200);
  }

  const deep = await follow(request, '/demo/app/examples/tasks');
  expect(deep.url).toBe(`${WEB}/demo/app/examples/tasks`);
  expect(deep.response.status()).toBe(200);
  expect(deep.response.headers()['content-type']).toContain('text/html');
  expect(deep.response.headers()['content-security-policy']).toBe(
    "frame-ancestors 'none'",
  );

  const script = /src="(\/demo\/app\/assets\/[^"]+\.js)"/.exec(
    await deep.response.text(),
  )?.[1];
  expect(script).toBeTruthy();
  const asset = await request.get(`${WEB}${script}`);
  expect(asset.status()).toBe(200);
  expect(asset.headers()['content-type']).toContain('javascript');

  for (const path of ['/demo/app/assets/nope.js', '/app/'])
    expect((await request.get(`${WEB}${path}`)).status(), path).toBe(404);
});
