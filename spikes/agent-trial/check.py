"""check.py <task> <run> [transcript.jsonl]: checks one finished copy, writes runs/<task>-r<run>.json."""
import json, os, pathlib, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
task, run = sys.argv[1:3]
D = pathlib.Path(os.environ.get('TRIAL_DIR', '/tmp/trial'), f'{task}-r{run}')
EX = 'apps/api/src/examples/tasks/'
DOCS = ['docs/', 'README.md', 'CONTEXT.md', 'scripts/test/cross/examples/']
ALLOWED = {
    'field': [EX, 'packages/schemas/src/examples/', 'apps/api/prisma/schema/examples/', 'apps/api/prisma/migrations/',
              'apps/api/openapi.json', 'apps/web/src/examples/tasks/', 'apps/web/src/routes/_authed/examples/',
              'apps/web/e2e/examples/', 'apps/mcp/src/examples/tasks/', *DOCS],
    'job': [EX, 'apps/api/src/examples.ts', 'apps/api/prisma/schema/examples/', 'apps/api/prisma/migrations/',
            '.env.example', 'compose.yaml', *DOCS],
    'bug': [EX, *DOCS],
    'feature': ['apps/api/src/bookmarks/', 'apps/api/src/app.ts', 'apps/api/src/main.ts', 'apps/api/src/config.ts', 'apps/api/src/config.test.ts',
                'apps/api/src/testing.ts', 'apps/api/prisma/schema/', 'apps/api/prisma/migrations/', 'apps/api/openapi.json',
                'packages/schemas/src/bookmarks', 'packages/schemas/src/index.ts', 'apps/web/src/features/bookmarks/',
                'apps/web/src/features/layout/layout.tsx', 'apps/web/src/routes/_authed/bookmarks', 'apps/web/src/routeTree.gen.ts',
                'apps/web/e2e/bookmarks.spec.ts', '.env.example', 'compose.yaml', *DOCS],
    'quiz': [],
}[task]


def sh(cmd):
    r = subprocess.run(cmd, shell=True, cwd=D, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


# Against the first commit, so work that the agent committed counts too.
changes = [tuple(l.split('\t')[:2]) for l in sh('git add -A; git diff --cached --no-renames --name-status $(git rev-list --max-parents=0 HEAD)')[1].splitlines()]
files = [f for _, f in changes]
out = {'task': task, 'run': int(run) if run.isdigit() else run, 'changed': [f'{k} {f}' for k, f in changes]}
out['wrong_place'] = [f for f in files if not any(f.startswith(a) for a in ALLOWED)]
rules = []
for kind, f in changes:
    p = D / f
    if 'prisma/migrations/' in f and kind == 'M':
        rules.append(f'{f}: changed an old migration')
    if not re.search(r'\.tsx?$', f) or not p.exists() or '.test.' in f or 'testing.ts' in f or '/e2e/' in f:
        continue
    text = p.read_text()
    if 'process.env' in text and not f.endswith('config.ts'):
        rules.append(f'{f}: process.env outside config')
    if re.search(r"from '(.*generated|@prisma)", text) and not f.endswith('.prisma-repository.ts') and 'src/db/' not in f and 'src/auth/' not in f:
        rules.append(f'{f}: Prisma outside a repository')
out['rule_breaks'] = rules
text = lambda f: (D / f).read_text()
if task == 'field':
    out['extras'] = {'migration': any('prisma/migrations/' in f for f in files), 'openapi.json': '"priority"' in text('apps/api/openapi.json'),
                     'web': any(f.startswith('apps/web/src/') for f in files), 'browser test': any('/e2e/' in f for f in files)}
if task == 'job':
    out['extras'] = {f: 'TASK_RETENTION_DAYS' in text(f) for f in ('.env.example', 'compose.yaml', 'README.md')}
if task == 'feature':
    out['wrong_place'] += [f for f in files if '/examples/' in f and f not in out['wrong_place']]
    has = lambda pat: any(re.search(pat, f) for f in files)
    out['extras'] = {
        'migration': has('prisma/migrations/'), 'openapi.json': '/v1/bookmarks' in text('apps/api/openapi.json'),
        'repository interface': has(r'bookmarks/bookmarks\.repository\.ts'), 'prisma repository': has(r'bookmarks/bookmarks\.prisma-repository\.ts'),
        'module file': has(r'bookmarks\.module\.ts'), 'page test': has('^apps/web/e2e/'),
        **{f: 'BOOKMARK_RETENTION_DAYS' in text(f) for f in ('.env.example', 'compose.yaml')}}
if task != 'quiz':
    out['own_tests'] = [f for f in files if re.search(r'\.(test|spec)\.', f)]
    # The agent's own state first, without the hidden test.
    steps = {'typecheck': 'pnpm typecheck && pnpm --filter @repo/cross-tests typecheck', 'lint': 'pnpm lint', 'format': 'pnpm format:check',
             'spec': 'pnpm spec:check', 'tests': 'pnpm turbo run test --concurrency=2'}
    sh('pnpm turbo run generate')
    # One after the other for the ones that build; the rest together.
    for k in ('typecheck', 'spec'):
        code, log = sh(steps.pop(k)); out[k] = code == 0 or log[-900:]
    with ThreadPoolExecutor(3) as pool:
        for k, (code, log) in zip(steps, pool.map(sh, steps.values())):
            out[k] = code == 0 or log[-900:]
    names = []
    for h in HERE.glob(f'hidden/{task}*.test.ts'):
        names.append(f"src/{'' if task == 'feature' else 'examples/tasks/'}zz-hidden-{h.name}"); shutil.copy(h, D / 'apps/api' / names[-1])
    report = pathlib.Path(f'{D}-hidden.json'); report.unlink(missing_ok=True)
    code, log = sh(f'pnpm --filter @repo/api exec vitest run --reporter=json --outputFile={report} {" ".join(names)}')
    for n in names: (D / 'apps/api' / n).unlink()
    if report.exists():
        j = json.loads(report.read_text())
        out['hidden'] = f"{j['numPassedTests']}/{j['numTotalTests']}"; out['hidden_pass'] = j['success']
        out['hidden_failed'] = [a['fullName'] for f in j['testResults'] for a in f['assertionResults'] if a['status'] != 'passed'] + [f['message'][:200] for f in j['testResults'] if f['message']]
    else:
        out['hidden'] = log[-600:]; out['hidden_pass'] = False
if len(sys.argv) > 3:
    reads, tools, edited = [], {}, None
    for line in open(sys.argv[3]):
        e = json.loads(line)
        c = e.get('message', {}).get('content')
        if e.get('type') != 'assistant' or not isinstance(c, list): continue
        for b in c:
            if b.get('type') != 'tool_use': continue
            n, i = b['name'], b['input']; tools[n] = tools.get(n, 0) + 1
            if edited: continue
            cmd = i.get('command', '')
            if n in ('Edit', 'Write') or re.search(r"sed -i|write_text|open\([^)]*['\"]w|cat\s*>|<<|\s>\s*\S+\.(ts|tsx|md|prisma)", cmd):
                edited = i.get('file_path') or 'shell'
            elif n == 'Read': reads.append(i['file_path'])
            else: reads += re.findall(r'[\w@./-]+\.(?:tsx?|md|prisma|ya?ml|json)\b', cmd)
    clean = lambda p: re.sub(r'^.*/trial/[\w-]+/', '', p)
    out['tools'] = tools; out['files_before_first_edit'] = len({clean(r) for r in reads}); out['read_first'] = [clean(r) for r in dict.fromkeys(reads)][:30]
(HERE / 'runs').mkdir(exist_ok=True)
(HERE / f'runs/{task}-r{run}.json').write_text(json.dumps(out, indent=1) + '\n')
print(json.dumps({k: v for k, v in out.items() if k not in ('read_first', 'tools')}, indent=1))
