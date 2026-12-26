import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { allowedOriginHost, createAuthenticator } from './auth.ts';
import { testConfig, testEnv } from './testing.ts';

const config = testConfig();
let authenticate: ReturnType<typeof createAuthenticator>;
let sign: (claims?: Record<string, unknown>, exp?: string) => Promise<string>;

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('EdDSA');
  const jwks = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  authenticate = createAuthenticator(config, jwks);
  sign = (claims = {}, exp = '5m') =>
    new SignJWT({
      sub: 'user-1',
      iss: `${testEnv.API_URL}/api/auth`,
      aud: `${testEnv.MCP_URL}/mcp`,
      ...claims,
    })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setExpirationTime(exp)
      .sign(privateKey);
});

describe('JWT checks', () => {
  it('accepts a token for this resource from this issuer', async () => {
    const token = await sign();
    await expect(authenticate(`Bearer ${token}`)).resolves.toMatchObject({
      userId: 'user-1',
    });
  });

  it('answers 401 for a signed token with a wrong claim', async () => {
    for (const token of [
      await sign({ aud: 'http://evil.test/mcp' }),
      await sign({ iss: 'http://evil.test/api/auth' }),
      await sign({ sub: undefined }),
      await sign({}, '-1s'),
    ])
      await expect(authenticate(`Bearer ${token}`)).rejects.toMatchObject({
        status: 401,
      });
  });

  it('finds no credential without a bearer value', async () => {
    for (const header of [undefined, '', 'Basic abc', 'Bearer '])
      await expect(authenticate(header)).resolves.toBeUndefined();
  });

  it('answers 503, not 401, when api cannot be reached', async () => {
    await expect(authenticate('Bearer some-api-key')).rejects.toMatchObject({
      status: 503,
    });
    const remote = createAuthenticator(config);
    await expect(remote(`Bearer ${await sign()}`)).rejects.toMatchObject({
      status: 503,
    });
  });
});

it('accepts only tokens of this resource and issuer under BASE_PATH', async () => {
  const { privateKey, publicKey } = await generateKeyPair('EdDSA');
  const jwks = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  const check = createAuthenticator(testConfig({ BASE_PATH: '/shop' }), jwks);
  const issuer = 'http://api.test/shop/api/auth';
  const resource = 'http://localhost:3001/shop/mcp';
  const bearer = async (iss: string, aud: string) => {
    const token = await new SignJWT({ sub: 'user-1', iss, aud })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setExpirationTime('5m')
      .sign(privateKey);
    return `Bearer ${token}`;
  };

  await expect(check(await bearer(issuer, resource))).resolves.toMatchObject({
    userId: 'user-1',
  });
  for (const [iss, aud] of [
    [issuer, 'http://localhost:3001/mcp'],
    [issuer, 'http://localhost:3001'],
    ['http://api.test/api/auth', resource],
  ])
    await expect(check(await bearer(iss, aud))).rejects.toMatchObject({
      status: 401,
    });
});

describe('Origin and Host', () => {
  it('accepts only the host and origin of MCP_URL, port included', () => {
    const ok = (host?: string, origin?: string) =>
      allowedOriginHost({ host, origin }, testEnv.MCP_URL);
    expect(ok('localhost:3001')).toBe(true);
    expect(ok('localhost:3001', 'http://localhost:3001')).toBe(true);
    expect(ok()).toBe(false);
    expect(ok('evil.test')).toBe(false);
    expect(ok('localhost:9999')).toBe(false);
    expect(ok('localhost:3001', 'http://evil.test')).toBe(false);
    expect(ok('localhost:3001', 'http://localhost:9999')).toBe(false);
    expect(ok('localhost:3001', 'null')).toBe(false);
  });
});
