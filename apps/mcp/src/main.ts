import { createMcpHttpServer } from './app.ts';
import { loadConfig } from './config.ts';

const config = loadConfig();
const server = createMcpHttpServer(config);
server.listen(config.MCP_PORT, config.MCP_HOST);
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => server.close());
