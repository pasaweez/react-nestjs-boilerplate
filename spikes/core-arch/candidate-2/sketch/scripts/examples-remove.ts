/**
 * `pnpm examples:remove` (K7). No hand-kept list of folders or files: both are DERIVED from the tree.
 *
 * Contract:
 *  1. Find every directory named `examples` under apps/ and packages/ (recursive; skip node_modules,
 *     dist, .turbo), plus `<root>/examples` itself (not recursive at root: scripts/fixtures/ holds the
 *     K7 probe fixture, whose mirrored paths contain `examples` folders on purpose). Delete each.
 *  2. Find every `src/examples.ts` under apps/* and packages/*. Each MUST have a sibling `src/manifest.ts`
 *     that exports `noExamples` (else exit 1, naming the file). Overwrite it with exactly BLANK below.
 *  3. Delete `apps/web/src/routeTree.gen.ts` (TanStack Router regenerates it at build).
 *  4. Run `pnpm turbo run spec:generate generate` (turbo, not `pnpm -r`: it builds @repo/schemas first via
 *     `^build`, so the spec does not read stale output). `generate` also reruns orval in web from the new
 *     openapi.json; the route tree regenerates in the web build.
 *  5. Print the migration step (not run: it drops data). Observed in P1 Q2c, non-interactive:
 *       mkdir apps/api/prisma/migrations/<timestamp>_remove_examples
 *       pnpm --filter api exec prisma migrate diff --from-config-datasource --to-schema prisma/schema --script \
 *         > apps/api/prisma/migrations/<timestamp>_remove_examples/migration.sql
 *       pnpm --filter api exec prisma migrate deploy
 *     (`--from-migrations` instead of `--from-config-datasource` would not need a live database; UNTESTED.)
 *     In a terminal, `prisma migrate dev --name remove-examples` also works when it can prompt.
 *  6. Print `docker compose -f compose.yaml up` (examples/compose.examples.yaml is gone with step 1).
 *
 * Idempotent: a second run finds nothing to delete, writes the same BLANK, and regenerates equal specs.
 * Exit 0 with "nothing to remove" when step 1 and 2 changed nothing.
 */
export const BLANK = "// Examples removed by `pnpm examples:remove`.\nexport { noExamples as examples } from './manifest.js';\n";

export const SEARCH_ROOTS = ['apps', 'packages'] as const;
export const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo']);

export interface RemovalPlan {
  readonly deleteDirs: readonly string[];
  readonly rewriteFiles: readonly string[];
  readonly errors: readonly string[];
}

/** Pure over a file list (repo-relative paths), so it is unit-tested without touching disk. */
export function planRemoval(_paths: readonly string[], _hasManifestWithNoExamples: (manifestPath: string) => boolean): RemovalPlan {
  throw new Error('not implemented');
}

export async function main(_repoRoot: string): Promise<number> {
  throw new Error('not implemented');
}
