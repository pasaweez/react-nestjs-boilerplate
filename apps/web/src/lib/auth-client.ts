import { apiKeyClient } from '@better-auth/api-key/client';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { API_URL } from '../config.ts';

// The client follows a `{ redirect: true, url }` answer by itself (OAuth, OIDC).
// oauthProviderClient sends the signed query of this page along, so sign-in continues the flow.
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    twoFactorClient(),
    passkeyClient(),
    apiKeyClient(),
    oauthProviderClient(),
  ],
});
