// What the specs share.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import { seedMcpClient } from '../../api/scripts/seed-mcp-client.ts';
import { parseConfig } from '../../api/src/config.ts';
import { compose } from './compose.ts';
import { API_BASE, BASE, COMPOSE, PASSWORD, REDIRECT } from './env.ts';

export async function noSeriousAxeIssue(page: Page, skip: string[] = []) {
  const { violations } = await new AxeBuilder({ page })
    .disableRules(skip)
    .analyze();
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

export const password = (page: Page) =>
  page.getByRole('textbox', { name: 'Password', exact: true });

export const home = (page: Page, email: string) =>
  Promise.all([
    expect(page.getByRole('heading', { name: 'Home' })).toBeVisible(),
    expect(page.getByText(email)).toBeVisible(),
  ]);

/** Ends on the home page, or with `goto: false` on the page `next` names. */
export async function signUp(page: Page, email: string, { goto = true } = {}) {
  if (goto) await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Test');
  await page.getByLabel('Email').fill(email);
  await password(page).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  if (goto) await home(page, email);
}

/** Where an MCP client sends the browser: a code + PKCE request with offline_access. */
export function authorize(page: Page, clientId: string) {
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope: 'openid offline_access',
    state: '12345',
    code_challenge: createHash('sha256')
      .update(randomBytes(32))
      .digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${process.env.MCP_URL}${BASE}/mcp`,
  });
  return page.goto(`${API_BASE}/auth/oauth2/authorize?${query}`);
}

/** Runs the seed script where the database is: here, or inside the api container. */
export async function seedClient(email: string, name: string) {
  if (!COMPOSE)
    return seedMcpClient(parseConfig(process.env), {
      email,
      password: PASSWORD,
      name,
      redirectUris: [REDIRECT],
    });
  const out = compose(
    [
      'exec',
      '-T',
      'api',
      'node',
      'scripts/seed-mcp-client.ts',
      email,
      name,
      REDIRECT,
    ],
    PASSWORD,
  );
  const clientId = /client_id=(\S+)/.exec(out)?.[1];
  if (!clientId) throw new Error(`Seed gave no client id: ${out}`);
  return { clientId };
}
