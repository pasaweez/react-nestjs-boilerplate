// apps/web: orval.config.ts, src/api/mutator.ts, routes
// orval.config.ts
export default {
  api: {
    input: '../api/openapi.json',
    output: {
      target: 'src/api/gen/api.ts',
      mode: 'tags-split',
      client: 'react-query',
      override: { mutator: { path: 'src/api/mutator.ts', name: 'apiFetch' } },
    },
  },
};
// src/api/gen/ and routeTree.gen.ts are gitignored and built by web's `generate` task. The root turbo.json task only
// covers Prisma, so apps/web/turbo.json overrides it (otherwise a cache hit restores nothing or stale output):
//   { "extends": ["//"], "tasks": { "generate": {
//       "inputs": ["$TURBO_ROOT$/apps/api/openapi.json", "orval.config.ts", "src/routes/**"],
//       "outputs": ["src/api/gen/**", "src/routeTree.gen.ts"] } } }

// src/api/mutator.ts
export class ApiError extends Error {}
/** credentials: 'include'; non-2xx throws ApiError */
export function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  throw new Error('not implemented');
}
// routes/: __root.tsx (layout; nav = router routes that declare staticData.nav, so example links leave with their files),
// index.tsx, sign-in.tsx, settings/{security,webhooks,api-keys}.tsx. Feature parts in src/features/<feature>/.
// No web examples.ts: TanStack file routes under routes/examples/ are the registration.
