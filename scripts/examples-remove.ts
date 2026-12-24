// `pnpm examples:remove` (SPEC 3.2): deletes every example, empties each registry, then
// regenerates the specs, the web client and the route tree. Safe to run again.
import { execSync } from 'node:child_process';
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// From the script's own place, never from the current folder.
const root = join(import.meta.dirname, '..');

/** Each `src/examples.ts` with no examples in it. */
const registries = {
  'apps/api/src/examples.ts': `import { noExamples, type ApiExamples } from './manifest.ts';

/** Example modules and jobs. None exist yet. */
export const apiExamples: ApiExamples = noExamples;
`,
  'apps/mcp/src/examples.ts': `import { noExamples, type McpExamples } from './manifest.ts';

/** Example tools. None exist yet. */
export const mcpExamples: McpExamples = noExamples;
`,
  'apps/web/src/examples.ts': `import { noExamples, type WebExamples } from './manifest.ts';

/** Example nav links. None exist yet. */
export const webExamples: WebExamples = noExamples;
`,
  'packages/schemas/src/examples.ts': `import type { EventCatalogShape } from './events/define.ts';
import type { SocketEventCatalog } from './socket-events.ts';

/** Example events. None exist yet. */
export const exampleEvents = {} satisfies EventCatalogShape;

/** Example socket events. None exist yet. */
export const exampleSocketEvents = {} satisfies SocketEventCatalog;
`,
};

const remove = (path: string) => rmSync(path, { recursive: true, force: true });

const apps = readdirSync(join(root, 'apps'));
// Only the folders SPEC 3.1 lists, so a core folder that happens to be named
// `examples` stays. `dist/` goes too: it holds built copies, and the build below
// makes it again.
for (const path of [
  'examples',
  'apps/api/src/examples',
  'apps/mcp/src/examples',
  'apps/web/src/examples',
  'apps/web/src/routes/examples',
  'packages/schemas/src/examples',
  ...apps.flatMap((app) => [
    `apps/${app}/prisma/schema/examples`,
    `apps/${app}/dist`,
  ]),
])
  remove(join(root, path));
// Git ignores the Prisma clients, and a rebuild can leave the files of removed models.
for (const app of apps) remove(join(root, 'apps', app, 'src/generated'));
for (const [file, content] of Object.entries(registries))
  writeFileSync(join(root, file), content);

// Specs first: the build generates the web client from openapi.json, and Vite the route tree.
for (const command of ['pnpm spec:generate', 'pnpm build'])
  execSync(command, { cwd: root, stdio: 'inherit' });

console.log(`
Examples removed. If your database has the example tables, drop them with one new migration:
  pnpm --filter @repo/api exec prisma migrate dev --name remove-examples`);
