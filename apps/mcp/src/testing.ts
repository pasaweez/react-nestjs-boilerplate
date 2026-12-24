// Test helpers only. Excluded from the build.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseConfig } from './config.ts';

export const testEnv = {
  MCP_URL: 'http://localhost:3001/mcp',
  API_URL: 'http://api.test',
  // A closed port: only tests with a real api set this.
  API_INTERNAL_URL: 'http://127.0.0.1:1',
  INTERNAL_TOKEN: 'test-only-internal-token-0123456789-abc',
};

export const testConfig = (env: Record<string, string> = {}) =>
  parseConfig({ ...testEnv, ...env });

export async function listen(server: Server, port = 0) {
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
  return (server.address() as AddressInfo).port;
}
