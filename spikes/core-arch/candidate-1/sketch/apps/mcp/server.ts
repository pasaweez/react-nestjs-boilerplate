// apps/mcp/src/{tool,server,auth,api-client,examples,main}.ts   (plain TypeScript, official MCP SDK)
import type { z } from 'zod';

export interface ToolContext {
  userId: string;
  api: ApiClient; // /internal/* only, adds x-internal-token
}
export interface McpTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  description: string;
  input: S;
  run(ctx: ToolContext, args: z.infer<S>): Promise<unknown>;
}
export const defineTool = <S extends z.ZodObject>(t: McpTool<S>): McpTool<S> => t;
export declare class ApiClient {
  verifyApiKey(key: string): Promise<{ userId: string } | null>;
  request<S extends z.ZodType>(method: string, path: string, userId: string, schema: S, body?: unknown): Promise<z.infer<S>>;
}

// tools/whoami.ts: defineTool({ name: 'whoami', input: z.object({}), run: async (c) => ({ userId: c.userId }) })
// examples.ts (only file that may import ./examples/**):  export const examples: McpTool[] = [];
// server.ts: buildServer(tools = [whoami, ...examples]); duplicate names throw.

/** 403 unless Host is in the allow list and Origin is absent or allowed. Runs before auth and the SDK handler. */
export function checkOriginAndHost(headers: Record<string, string | undefined>, allow: { hosts: string[]; origins: string[] }): boolean {
  throw new Error('not implemented');
}
/**
 * API key (x-api-key or a non-JWT bearer) -> api verify. JWT bearer -> jose.createRemoteJWKSet(api /api/auth/jwks),
 * issuer = api issuer, audience = our /mcp URL. Null -> 401 with
 * WWW-Authenticate: Bearer resource_metadata="<mcp>/.well-known/oauth-protected-resource/mcp" (served by us).
 */
export function authenticate(headers: Record<string, string | undefined>, api: ApiClient): Promise<{ userId: string } | null> {
  throw new Error('not implemented');
}
