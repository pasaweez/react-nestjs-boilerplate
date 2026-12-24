// scripts/examples-remove.mjs   (root script "examples:remove"; node only, no dependencies)

/** The only per-file knowledge: the blank form of each registry. */
const EMPTY: Record<string, string> = {
  'apps/api/src/examples.ts': "import type { DynamicModule, Type } from '@nestjs/common';\n\nexport const examples: Array<Type<unknown> | DynamicModule> = [];\n",
  'apps/mcp/src/examples.ts': "import type { McpTool } from './tool.ts';\n\nexport const examples: McpTool[] = [];\n",
};

export function removeExamples(root: string): { deleted: string[]; rewritten: string[] } {
  // 1. find every apps/*/src/examples.ts; one with no EMPTY entry -> exit 1 BEFORE deleting anything
  // 2. delete every directory named "examples" under apps/, packages/ and <root>/examples,
  //    skipping node_modules, dist, .turbo, generated
  // 3. write EMPTY
  // 4. run `pnpm --filter api... build` and `pnpm spec:generate`, so openapi.json and asyncapi.yaml are current
  //    before anyone runs `pnpm test`
  // 5. print (do not run) the migration recipe
  //    (prisma migrate diff --from-migrations .. --to-schema prisma/schema --script > migrations/<ts>_remove_examples/migration.sql;
  //     prisma migrate deploy) -- `migrate dev` refuses without a TTY when tables hold rows
  // Running it twice changes nothing.
  throw new Error('not implemented');
}

// scripts/fixtures/probe/  -- the throwaway example, stored with "_ex" in place of "examples":
//   apps/api/src/_ex.ts, apps/api/src/_ex/probe/{probe.module,probe.controller,probe.service,probe.repository,probe.prisma-repository}.ts
//   apps/api/prisma/schema/_ex/probe.prisma, packages/schemas/src/_ex/probe.ts (event probe.pinged, live probe.changed)
//   apps/mcp/src/_ex.ts, apps/mcp/src/_ex/probe/ping.ts, apps/web/src/routes/_ex/probe.tsx
// inject-fixture.mjs copies the tracked tree to a temp dir, renames _ex -> examples, creates its migration.
