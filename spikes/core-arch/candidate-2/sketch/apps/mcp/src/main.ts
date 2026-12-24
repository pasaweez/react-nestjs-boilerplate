/**
 * mcp server: node:http + official SDK Streamable HTTP (stateless). Routes:
 *   GET  /.well-known/oauth-protected-resource/mcp   PRM (public)
 *   POST /mcp                                        checkOriginHost -> authenticate -> per-request McpServer
 *   GET  /health
 * Tools = [...coreTools, ...examples.tools], registered with each tool's zod input schema.
 *
 * `pnpm --filter mcp tools:list` prints the tool names from the same array, no server and no api
 * (the K7 "MCP Inspector lists exactly whoami" check uses the Inspector against compose; this
 * script is the fast unit-level twin used in the removal proof).
 */
import { examples } from './examples.js';
import { coreTools } from './tools.js';

export const allTools = () => [...coreTools, ...examples.tools];

export async function main(): Promise<void> {
  throw new Error('not implemented');
}
