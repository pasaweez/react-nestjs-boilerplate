// K1 and K5 in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { generate } from 'otplib';
import { API_BASE, PASSWORD, REDIRECT, WEB } from './env.ts';
import {
  authorize,
  home,
  noSeriousAxeIssue,
  password,
  seedClient,
  signUp,
} from './helpers.ts';

async function fillSignIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await password(page).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
}

test('sign up, sign out, then sign in', async ({ page }) => {
  const email = 'password@example.test';
  await page.goto('/');
  await expect(page).toHaveURL(`${WEB}/sign-in`);
  await noSeriousAxeIssue(page);

  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Enter your email address',
  );
  await noSeriousAxeIssue(page);

  await page.getByRole('link', { name: 'Sign up' }).click();
  await noSeriousAxeIssue(page);
  await signUp(page, email);
  await signOut(page);
  await page.goto('/');
  await expect(page).toHaveURL(`${WEB}/sign-in`);

  await page.getByLabel('Email').fill(email);
  await password(page).fill('wrong password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Invalid email or password',
  );
  await fillSignIn(page, email);
  await home(page, email);
  await noSeriousAxeIssue(page);
});

test('sign in with 2FA: a used code is refused, the next one works', async ({
  page,
}) => {
  const email = 'totp@example.test';
  await signUp(page, email);
  // The seed script needs an account without 2FA, so seed first.
  const { clientId } = await seedClient(email, 'e2e 2fa client');
  await page.getByRole('link', { name: 'Security' }).click();
  await expect(page.getByText('Off', { exact: true })).toBeVisible();
  await password(page).fill(PASSWORD);
  await page
    .getByRole('button', { name: 'Set up two-factor authentication' })
    .click();
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
  await noSeriousAxeIssue(page);
  const secret = await page.getByTestId('setup-key').innerText();
  const now = () => Math.floor(Date.now() / 1000);
  // Leave time in this period for the whole test up to the replay.
  const left = 30 - (now() % 30);
  if (left < 15) await page.waitForTimeout(left * 1000 + 500);
  const used = await generate({ secret, epoch: now() });
  await page.getByLabel('Code from your authenticator app').fill(used);
  await page.getByRole('button', { name: 'Confirm code' }).click();
  await expect(page.getByText('It will not be shown again.')).toBeVisible();
  await expect(page.getByText('On', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download' })).toBeVisible();
  const backupCodes = (await page.locator('pre').innerText()).split('\n');
  await page.getByRole('button', { name: 'Done' }).click();
  await signOut(page);

  await fillSignIn(page, email);
  const code = page.getByLabel('Authentication code');
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(
    page.getByRole('button', { name: 'Use a backup code' }),
  ).toBeVisible();
  await noSeriousAxeIssue(page);
  await code.fill(used);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'This code was already used. Wait for the next code.',
  );
  // The server also accepts the next period's code.
  await code.fill(await generate({ secret, epoch: now() + 30 }));
  await page.getByRole('button', { name: 'Verify' }).click();
  await home(page, email);
  await noSeriousAxeIssue(page);

  // An MCP client's authorize flow must not skip the second factor.
  await signOut(page);
  await authorize(page, clientId);
  await fillSignIn(page, email);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(backupCodes[0]);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(
    page.getByRole('heading', { name: /wants to access your account/ }),
  ).toBeVisible();

  // Turning it off asks for the password in the confirm dialog.
  await page.goto('/settings/security');
  await page.getByRole('button', { name: 'Turn off' }).click();
  const dialog = page.getByRole('dialog');
  await noSeriousAxeIssue(page);
  await dialog.getByLabel('Password').fill('wrong password');
  await dialog.getByRole('button', { name: 'Turn off' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Invalid password');
  await dialog.getByLabel('Password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByText('Off', { exact: true })).toBeVisible();
});

test('register a passkey, then sign in with it', async ({ page }) => {
  const email = 'passkey@example.test';
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send(
    'WebAuthn.addVirtualAuthenticator',
    {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  );
  await signUp(page, email);
  const { clientId } = await seedClient(email, 'e2e passkey client');
  await page.getByRole('link', { name: 'Security' }).click();
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByText('Passkey added.')).toBeVisible();
  const { credentials } = await cdp.send('WebAuthn.getCredentials', {
    authenticatorId,
  });
  expect(credentials).toHaveLength(1);
  await signOut(page);

  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await home(page, email);

  await signOut(page);
  await authorize(page, clientId);
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(
    page.getByRole('heading', { name: /wants to access your account/ }),
  ).toBeVisible();

  await page.goto('/settings/security');
  await page.getByRole('button', { name: /^Remove Passkey, added / }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Remove' })
    .click();
  await expect(page.getByText('You have no passkeys.')).toBeVisible();
});

test('the OIDC button leaves for the provider, and a failure comes back', async ({
  page,
}) => {
  const email = 'oidc@example.test';
  await signUp(page, email);
  const { clientId } = await seedClient(email, 'e2e oidc client');
  await signOut(page);
  await authorize(page, clientId);
  await page.getByRole('button', { name: 'Sign in with OIDC' }).click();
  await page.waitForURL(/\/authorize\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get('client_id')).toBe(process.env.OIDC_CLIENT_ID);
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');

  const back = new URL(url.searchParams.get('redirect_uri')!);
  back.searchParams.set('error', 'access_denied');
  back.searchParams.set('state', url.searchParams.get('state')!);
  await page.goto(back.href);
  await expect(page.getByRole('alert')).toContainText('access_denied');
  // The OAuth request is still on the page, so another method continues it.
  await fillSignIn(page, email);
  await expect(
    page.getByRole('heading', { name: /wants to access your account/ }),
  ).toBeVisible();
});

test('MCP OAuth: sign in, consent, back to the client', async ({ page }) => {
  const email = 'oauth@example.test';
  await signUp(page, email);
  const { clientId } = await seedClient(email, 'e2e client');
  await signOut(page);
  // The client's callback: nothing listens there.
  await page.route(`${REDIRECT}**`, (route) => route.fulfill({ body: 'ok' }));
  const answer = async (name: 'Allow' | 'Deny') => {
    await page.getByRole('button', { name }).click();
    await page.waitForURL(`${REDIRECT}**`);
    return new URL(page.url()).searchParams;
  };

  await authorize(page, clientId);
  await expect(page).toHaveURL(/\/sign-in\?.*sig=/);
  // The signed query survives the sign-up link and back.
  await page.getByRole('link', { name: 'Sign up' }).click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await fillSignIn(page, email);

  await expect(
    page.getByRole('heading', {
      name: 'e2e client wants to access your account',
    }),
  ).toBeVisible();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await expect(page.getByText('Use the MCP tools as you.')).toBeVisible();
  await expect(page.getByText('Keep access after you sign out.')).toBeVisible();
  await expect(
    page.getByText('You will be sent to 127.0.0.1:8090.'),
  ).toBeVisible();
  await noSeriousAxeIssue(page);
  const denied = await answer('Deny');
  expect(denied.get('error')).toBe('access_denied');

  await authorize(page, clientId);
  const allowed = await answer('Allow');
  expect(allowed.get('code')).toBeTruthy();
  expect(allowed.get('state')).toBe('12345');

  await page.goto('/settings/security');
  await page.getByRole('button', { name: 'Revoke e2e client' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(
    'Revoke access for e2e client? It can no longer get new tokens. A token it already has can work for up to 15 more minutes.',
  );
  await noSeriousAxeIssue(page);
  await dialog.getByRole('button', { name: 'Revoke' }).click();
  await expect(
    page.getByText('No apps have access to your account.'),
  ).toBeVisible();
});

test('/docs lists the public and private route groups', async ({ page }) => {
  await page.goto(`${API_BASE}/docs`);
  for (const group of ['public', 'private']) {
    // The sidebar: the page itself renders a group only when it scrolls into view.
    await expect(
      page.getByRole('link', { name: group, exact: true }),
    ).toBeVisible({ timeout: 30_000 });
  }
});
