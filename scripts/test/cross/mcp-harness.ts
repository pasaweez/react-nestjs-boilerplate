// Test helpers: api and mcp as two servers, and an SDK client.
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { createServer, type AddressInfo } from 'node:net';
import { startTestApp, testEnv } from '../../../apps/api/src/testing.ts';
import { createMcpHttpServer } from '../../../apps/mcp/src/app.ts';
import { listen, testConfig } from '../../../apps/mcp/src/testing.ts';

/** api needs MCP_URL before mcp listens, so pick the port first. */
async function freePort() {
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done));
  const { port } = probe.address() as AddressInfo;
  await new Promise((done) => probe.close(done));
  return port;
}

export async function startMcpStack(apiEnv: Record<string, string> = {}) {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const basePath = apiEnv.BASE_PATH ?? '';
  const mcpUrl = `${origin}${basePath}/mcp`;
  const env = { ...apiEnv, MCP_URL: origin };
  const api = await startTestApp({ env });
  await api.app.listen(0, '127.0.0.1');
  const mcp = createMcpHttpServer(
    testConfig({
      BASE_PATH: basePath,
      MCP_URL: origin,
      API_URL: testEnv.API_URL,
      API_INTERNAL_URL: await api.app.getUrl(),
      INTERNAL_TOKEN: testEnv.INTERNAL_TOKEN,
    }),
  );
  await listen(mcp, port);
  return {
    api,
    env,
    mcpUrl,
    async close() {
      mcp.closeAllConnections();
      await new Promise((done) => mcp.close(done));
      await api.close();
    },
  };
}

/** `credential`: an access token or an API key. */
export async function connect(mcpUrl: string, credential: string) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpUrl), {
      requestInit: { headers: { authorization: `Bearer ${credential}` } },
    }),
  );
  return client;
}
