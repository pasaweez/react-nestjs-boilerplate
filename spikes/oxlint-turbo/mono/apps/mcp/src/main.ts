import * as z from 'zod/v4';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createRepo } from '@rnb/db';

const repo = await createRepo('sqlite', process.env.DB_URL ?? 'mcp.sqlite');
const server = new McpServer({ name: 'quake-watch', version: '0.1.0' });
server.registerTool(
  'quakes_list',
  {
    description: 'List recent quakes with magnitude >= minMag',
    inputSchema: z.object({ minMag: z.number().min(0).max(10).default(0) }),
  },
  async ({ minMag }) => ({
    content: [
      { type: 'text', text: JSON.stringify(await repo.listQuakes(minMag)) },
    ],
  }),
);
await server.connect(new StdioServerTransport());
