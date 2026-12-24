// SPEC K7 on a scratch copy of the repo: the probe fixture plugs in at every registry, then
// `pnpm examples:remove` must leave no trace of it. Needs Docker and the ports of compose.yaml.
import { execFile } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const repo = join(import.meta.dirname, '../../..');
const fixture = join(import.meta.dirname, '../fixtures/probe-example');
const copy = realpathSync(mkdtempSync(join(tmpdir(), 'examples-remove-')));

// Vitest's own variables would change what the nested build and tests do.
const env = { ...process.env };
for (const key of Object.keys(env))
  if (/^(VITEST.*|NODE_ENV|TEST|MODE|DEV|PROD|BASE_URL|SSR)$/.test(key))
    delete env[key];

async function sh(command: string, ...args: string[]) {
  try {
    const options = { cwd: copy, env, maxBuffer: 100 * 1024 * 1024 };
    return (await run(command, args, options)).stdout;
  } catch (error) {
    const { stdout, stderr } = error as { stdout: string; stderr: string };
    throw new Error(
      `${command} ${args.join(' ')} failed:\n${stdout.slice(-4000)}\n${stderr.slice(-4000)}`,
      { cause: error },
    );
  }
}
// Ignored by git, so the diff against the baseline never sees these.
const webClient = 'apps/web/src/api/gen/api.ts';
const probeModel = 'apps/api/src/generated/models/ProbeItem.ts';
const read = (file: string) => readFileSync(join(copy, file), 'utf8');
const exampleFolders = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory() || entry.name === 'node_modules') return [];
    const path = join(dir, entry.name);
    return entry.name === 'examples' ? [path] : exampleFolders(path);
  });

beforeAll(async () => {
  // Tracked and new files, so uncommitted work is tested too.
  const list = await run(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: repo, maxBuffer: 100 * 1024 * 1024 },
  );
  for (const file of list.stdout.split('\0')) {
    if (!file || /^(docs|spikes|results)\//.test(file)) continue;
    if (existsSync(join(repo, file)))
      cpSync(join(repo, file), join(copy, file));
  }
  await sh('git', 'init', '--quiet');
  await sh('pnpm', 'install', '--frozen-lockfile', '--prefer-offline');
  // The baseline is the repo with no examples. Also the run with nothing to remove.
  await sh('pnpm', 'examples:remove');
  await sh('git', 'add', '--all');
}, 600_000);
afterAll(() => rmSync(copy, { recursive: true, force: true }));

describe('K7 example removal', () => {
  it('the probe example reaches the specs and the route tree', async () => {
    cpSync(fixture, copy, { recursive: true });
    await sh('pnpm', 'spec:generate');
    await sh('pnpm', 'build');
    // vite build does not typecheck; check the registries with the probe in them.
    await sh('pnpm', 'typecheck');
    expect(read('apps/api/openapi.json')).toContain('"/v1/probe"');
    expect(read('apps/api/openapi.json')).toContain('"probe.created"');
    expect(read('apps/api/asyncapi.yaml')).toContain('probe.changed');
    expect(read('apps/web/src/routeTree.gen.ts')).toContain('/examples/probe');
    expect(read(webClient)).toContain('/v1/probe');
    expect(existsSync(join(copy, probeModel))).toBe(true);
  }, 600_000);

  it('lint lets only the registries import an example', async () => {
    await sh('pnpm', 'lint');
    const bad = [
      [
        'apps/api/src/health/bad.ts',
        "import '../examples/probe/probe.module.ts';\n",
      ],
      ['apps/web/src/lib/bad.ts', "import '@/examples/probe/probe-page';\n"],
      ['packages/schemas/src/bad.ts', "export * from './examples/probe.ts';\n"],
    ];
    for (const [file, content] of bad) writeFileSync(join(copy, file), content);
    const failure = await sh('pnpm', 'lint').then(
      () => '',
      (error: Error) => error.message,
    );
    for (const [file] of bad) {
      expect(failure).toContain(file);
      rmSync(join(copy, file));
    }
    expect(failure).toContain('no-restricted-imports');
  }, 120_000);

  it('examples:remove leaves the repo as it was without the example', async () => {
    await sh('pnpm', 'examples:remove');
    // SPEC K7: none under apps/, packages/ or the root.
    expect(existsSync(join(copy, 'examples'))).toBe(false);
    for (const dir of ['apps', 'packages'])
      expect(exampleFolders(join(copy, dir))).toEqual([]);
    // Registries, specs and route tree are back, and nothing new stays.
    expect(await sh('git', 'diff', '--stat')).toBe('');
    expect(await sh('git', 'ls-files', '--others', '--exclude-standard')).toBe(
      '',
    );
    // The generated clients forget the probe too.
    expect(read(webClient)).not.toContain('/v1/probe');
    expect(existsSync(join(copy, probeModel))).toBe(false);
    // Exit 1 means no match: no file imports from an examples/ folder.
    await expect(
      sh(
        'git',
        'grep',
        '--untracked',
        '-nE',
        `(from|import)[ (]*['"][^'"]*examples/`,
        '--',
        'apps',
        'packages',
      ),
    ).rejects.toThrow('failed');
  }, 600_000);

  it('builds, typechecks, lints and tests with no examples', async () => {
    for (const task of ['build', 'typecheck', 'lint', 'format:check', 'test'])
      await sh('pnpm', task);
  }, 600_000);

  it('starts with every container healthy', async () => {
    // Own project name: `down --volumes` never touches a developer's data.
    const compose = (...args: string[]) =>
      sh(
        'docker',
        'compose',
        '--project-name',
        'rnb-examples-remove',
        '--env-file',
        '.env.example',
        ...args,
      );
    try {
      await compose(
        'up',
        '--detach',
        '--build',
        '--wait',
        '--wait-timeout',
        '600',
      );
    } catch (error) {
      console.error(await compose('logs', '--tail', '50'));
      throw error;
    } finally {
      await compose('down', '--volumes');
    }
  }, 900_000);
});
