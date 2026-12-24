#!/usr/bin/env python3
"""usage: post.py <rundir> <a|b|c> <t1|t2|t3>  -> measurements after an agent run (run by the main session)."""
import json, os, re, subprocess, sys
R = '<repo>/spikes/trials'
d, s, t = sys.argv[1:4]
env = dict(os.environ, PATH=os.path.expanduser('~/.nvm/versions/node/v24.20.0/bin') + ':' + os.environ['PATH'])
def sh(cmd, cwd=d):
    return subprocess.run(cmd, shell=True, cwd=cwd, env=env, capture_output=True, text=True)
out = {}
# full suite
p = sh('npx vitest run --reporter=json --outputFile=/tmp/post-out.json')
try:
    j = json.load(open('/tmp/post-out.json'))
    out['tests_passed'] = j['numPassedTests']; out['tests_total'] = j['numTotalTests']
    out['tests_failed'] = [a['fullName'] for f in j['testResults'] for a in f['assertionResults'] if a['status'] == 'failed']
    out['failed_files_load'] = [f['name'].replace(d, '') for f in j['testResults'] if f['status'] == 'failed' and not f['assertionResults']]
except Exception as e:
    out['tests_error'] = str(e)
# tsc
p = sh('npx tsc --noEmit')
out['tsc_errors'] = len(re.findall(r'error TS', p.stdout + p.stderr))
out['tsc_first'] = [l for l in (p.stdout + p.stderr).splitlines() if 'error TS' in l][:3]
# diff vs skeleton
orig = f'{R}/skel-{s}'
p = sh(f'diff -rq -x node_modules -x .vitest {orig} {d}', cwd='/')
changed = []
for l in p.stdout.splitlines():
    m = re.match(r'Files .* and (\S+) differ', l)
    if m: changed.append(('M', m.group(1)))
    m = re.match(r'Only in (\S+): (.*)$', l)
    if m and m.group(1).startswith(d): changed.append(('A', os.path.join(m.group(1), m.group(2))))
files = []
for k, f in changed:
    if os.path.isdir(f):
        for r, ds, fs in os.walk(f):
            for x in fs: files.append((k, os.path.relpath(os.path.join(r, x), d)))
    else: files.append((k, os.path.relpath(f, d)))
files = [(k, f) for k, f in files if not f.startswith('__hidden') and '__hidden__' not in f and not f.endswith('package-lock.json')]
out['changed'] = sorted(f'{k} {f}' for k, f in files)
allowed = {
 'a': {'t1': ['apps/api/src/features/', 'apps/api/src/app.ts', 'apps/api/src/shared/', 'apps/api/test/', 'packages/contracts/', 'packages/db/'],
       't2': ['apps/worker/src/features/', 'apps/worker/src/main.ts', 'apps/worker/src/shared/', 'packages/contracts/', 'packages/db/'],
       't3': ['apps/worker/src/features/match-quake/']},
 'b': {'t1': ['apps/api/src/controllers/', 'apps/api/src/services/', 'apps/api/src/dto/', 'apps/api/src/guards/', 'apps/api/src/filters/', 'apps/api/src/app.ts', 'apps/api/test/', 'packages/contracts/', 'packages/db/'],
       't2': ['apps/worker/src/handlers/', 'apps/worker/src/queue/', 'apps/worker/src/schedules/', 'apps/worker/src/main.ts', 'packages/contracts/', 'packages/db/'],
       't3': ['apps/worker/src/handlers/']},
 'c': {'t1': ['src/alerts/', 'src/watch-areas/', 'src/auth/', 'src/app.module.ts', 'src/database/', 'test/', 'openapi.yaml'],
       't2': ['src/jobs/', 'src/alerts/', 'src/database/'],
       't3': ['src/jobs/']},
}[s][t]
out['wrong_place'] = [f for k, f in files if not any(f.startswith(a) for a in allowed)]
# rule violations (grep in changed/new non-test source files)
viol = []
for k, f in files:
    if not f.endswith('.ts'): continue
    txt = open(os.path.join(d, f)).read()
    if re.search(r"^import (?!type).*from '(kysely|better-sqlite3)'", txt, re.M) and not f.endswith('.test.ts'):
        if s in 'ab' and not f.startswith('packages/db/'): viol.append(f'{f}: kysely/sqlite import outside packages/db')
        if s == 'c' and not (f.endswith('.repository.ts') or f.startswith('src/database/') or f.endswith('.entity.ts')): viol.append(f'{f}: kysely/sqlite import outside repository')
    if 'process.env' in txt and not f.endswith('config.ts'): viol.append(f'{f}: process.env outside config')
    if re.search(r"from '(\.\./)+(apps|packages)/", txt) and s in 'ab' and not f.startswith('apps/__hidden__'): viol.append(f'{f}: relative cross-package import')
out['rule_violations'] = viol
out['openapi_changed'] = any('openapi.yaml' in f for k, f in files)
# hidden check
p = sh(f'{R}/run_hidden.sh {d} {s} {t}', cwd=R)
out['hidden'] = p.stdout.strip()
print(json.dumps(out, indent=1))
