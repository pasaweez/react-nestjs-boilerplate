import { lingui } from '@lingui/vite-plugin';
import { basePathSchema, originSchema } from '@repo/schemas';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// One .env at the repo root for every app.
const envDir = `${import.meta.dirname}/../..`;

/** A build setting that is wrong stops the build, with its name. */
function check(
  name: string,
  schema: typeof basePathSchema | typeof originSchema,
  value: string | undefined,
) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new Error(`${name}: ${result.error.issues[0].message}`);
}

/** api and mcp on this machine, under the paths of a deployment. Targets are never public URLs. */
function proxy(env: Record<string, string>, basePath: string) {
  const api = `http://127.0.0.1:${env.PORT || 3000}`;
  const mcpPort = env.MCP_PORT || 3001;
  const mcp = {
    target: `http://127.0.0.1:${mcpPort}`,
    // mcp answers 403 to any other Host.
    headers: {
      host: new URL(env.MCP_URL || `http://localhost:${mcpPort}`).host,
    },
  };
  // A key matches the start of a path.
  return {
    [`${basePath}/api/`]: api,
    [`/.well-known/oauth-authorization-server${basePath}/api/auth`]: api,
    [`${basePath}/socket.io/`]: { target: api, ws: true },
    [`${basePath}/mcp`]: mcp,
    [`/.well-known/oauth-protected-resource${basePath}/mcp`]: mcp,
  };
}

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, envDir, ['VITE_', 'BASE_PATH', 'PORT', 'MCP_']);
  const basePath = check(
    'BASE_PATH',
    basePathSchema,
    env.VITE_BASE_PATH ?? env.BASE_PATH,
  );
  if (env.VITE_API_URL) check('VITE_API_URL', originSchema, env.VITE_API_URL);

  return {
    envDir,
    // No slash at the end: with one, `/app` is a 404.
    base: `${basePath}/app`,
    define: { 'import.meta.env.VITE_BASE_PATH': JSON.stringify(basePath) },
    resolve: { alias: { '@': `${import.meta.dirname}/src` } },
    plugins: [
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
        generatedRouteTree: './src/routeTree.gen.ts',
      }),
      react(),
      lingui({
        macroTransform: true,
        // Not in dev: one missing text there fails the whole catalog.
        failOnMissing: command === 'build',
        failOnCompileError: true,
      }),
      tailwindcss(),
    ],
    // localhost, not an IP: a passkey rpID must be a host name.
    server: {
      port: 5173,
      strictPort: true,
      // Not in a build or a preview: MCP_URL may not be set there.
      proxy:
        command === 'serve' && !isPreview ? proxy(env, basePath) : undefined,
    },
    preview: { port: 5173, strictPort: true },
  };
});
