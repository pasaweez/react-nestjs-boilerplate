/**
 * Creates the OAuth client an MCP client signs in with. DCR is off, so this is the only way.
 * The app itself refuses client creation (`clientPrivileges`); this script has its own instance.
 *
 *   printf %s "$PASSWORD" | pnpm --filter @repo/api seed:mcp-client <email> <name> <redirect-uri>...
 *
 * The email and password are those of an existing account; it becomes the client's owner.
 */
import { text } from 'node:stream/consumers';
import { createAuth } from '../src/auth/auth.ts';
import { loadConfig, type Config } from '../src/config.ts';
import { createDb } from '../src/db/db.ts';

export async function seedMcpClient(
  config: Config,
  input: {
    email: string;
    password: string;
    name: string;
    redirectUris: string[];
  },
) {
  const db = createDb(config.DATABASE_URL);
  try {
    const auth = createAuth(config, db, { allowClientAdmin: true });
    const { adapter } = await auth.$context;
    const found = await adapter.findOne<{ clientId: string }>({
      model: 'oauthClient',
      where: [{ field: 'name', value: input.name }],
    });
    // A second run must not create a second client.
    if (found) return { clientId: found.clientId, created: false };

    const signIn = await auth.api.signInEmail({
      body: { email: input.email, password: input.password },
      returnHeaders: true,
    });
    const cookie = signIn.headers
      .getSetCookie()
      .map((value) => value.split(';', 1)[0])
      .join('; ');
    const headers = new Headers({ cookie });
    if (!(await auth.api.getSession({ headers })))
      throw new Error(
        'Sign-in gave no session. Use an account without two-factor sign-in.',
      );
    try {
      const client = await auth.api.adminCreateOAuthClient({
        headers,
        body: {
          client_name: input.name,
          redirect_uris: input.redirectUris,
          // A public client on the user's machine: PKCE, no secret.
          token_endpoint_auth_method: 'none',
          application_type: 'native',
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
        },
      });
      return { clientId: client.client_id, created: true };
    } finally {
      await auth.api.signOut({ headers });
    }
  } finally {
    await db.close();
  }
}

if (import.meta.main) {
  const [email, name, ...redirectUris] = process.argv.slice(2);
  if (!email || !name || !redirectUris.length || process.stdin.isTTY) {
    console.error(
      'Usage: printf %s "$PASSWORD" | pnpm --filter @repo/api seed:mcp-client <email> <name> <redirect-uri>...',
    );
    process.exit(1);
  }
  const password = (await text(process.stdin)).replace(/\r?\n$/, '');
  const { clientId, created } = await seedMcpClient(loadConfig(), {
    email,
    password,
    name,
    redirectUris,
  });
  console.log(
    `${created ? 'Created' : 'Already exists'}: client_id=${clientId}`,
  );
}
