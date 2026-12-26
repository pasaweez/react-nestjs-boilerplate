import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { toNodeHandler } from '@modelcontextprotocol/node';
import {
  createMcpHandler,
  McpServer,
  type AuthInfo,
} from '@modelcontextprotocol/server';
import {
  allowedOriginHost,
  AuthError,
  createAuthenticator,
  metadataPaths,
  protectedResourceMetadata,
  wwwAuthenticate,
  type Caller,
} from './auth.ts';
import type { Config } from './config.ts';
import { mcpExamples } from './examples.ts';
import { createInternalApi, type InternalApi } from './internal-api.ts';
import { coreTools, ToolError } from './tools.ts';

const tools = [...coreTools, ...mcpExamples.tools];

/** One server per request (stateless), bound to the caller. */
function buildServer(caller: Caller, internalApi: InternalApi) {
  const server = new McpServer({ name: 'mcp', version: '0.0.0' });
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: tool.inputSchema },
      async (input) => {
        try {
          const result = await tool.handle(input, caller, internalApi);
          return { content: [{ type: 'text', text: JSON.stringify(result) }] };
        } catch (error) {
          // The SDK sends the message of a thrown error to the agent.
          if (error instanceof ToolError) throw error;
          console.error(`tool ${tool.name} failed`, error);
          // A timeout can come after api saved the change.
          throw new ToolError(
            'The tool failed. The change may or may not be saved: check before you try again.',
          );
        }
      },
    );
  }
  return server;
}

const send = (
  res: ServerResponse,
  status: number,
  body: object,
  headers: Record<string, string> = {},
) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
};

export function createMcpHttpServer(config: Config) {
  const authenticate = createAuthenticator(config);
  const internalApi = createInternalApi(config);
  const mcp = toNodeHandler(
    createMcpHandler(({ authInfo }) =>
      buildServer({ userId: authInfo?.extra?.userId as string }, internalApi),
    ),
  );
  const path = new URL(config.MCP_RESOURCE).pathname;
  const metadata = new Set(metadataPaths(config.MCP_RESOURCE));

  async function handle(
    req: IncomingMessage & { auth?: AuthInfo },
    res: ServerResponse,
  ) {
    const url = req.url?.split('?', 1)[0] ?? '';
    // Before the Host check, so a container health check works. It returns no data.
    if (url === '/health') return send(res, 200, { status: 'ok' });
    if (!allowedOriginHost(req.headers, config.MCP_RESOURCE))
      return send(res, 403, { error: 'forbidden_origin_or_host' });
    if (req.method === 'GET' && metadata.has(url))
      return send(res, 200, protectedResourceMetadata(config));
    if (url !== path) return send(res, 404, { error: 'not_found' });

    let caller;
    try {
      caller = await authenticate(req.headers.authorization);
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;
      if (error.status === 401)
        return send(
          res,
          401,
          { error: 'invalid_token' },
          { 'www-authenticate': wwwAuthenticate(config.MCP_RESOURCE, true) },
        );
      if (error.status === 503) console.error('auth check failed', error.cause);
      return send(res, error.status, {
        error: error.status === 429 ? 'rate_limited' : 'auth_unavailable',
      });
    }
    if (!caller)
      return send(
        res,
        401,
        { error: 'unauthorized' },
        { 'www-authenticate': wwwAuthenticate(config.MCP_RESOURCE, false) },
      );
    req.auth = {
      token: caller.token,
      clientId: '',
      scopes: [],
      extra: { userId: caller.userId },
    };
    await mcp(req, res);
  }

  return createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else send(res, 500, { error: 'internal_error' });
    });
  });
}
