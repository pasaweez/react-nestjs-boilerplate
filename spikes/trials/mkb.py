import os, re, shutil
R = '<repo>/spikes/trials'
A, B = f'{R}/skel-a', f'{R}/skel-b'
def mp(p):
    m = re.match(r'apps/api/src/features/([\w-]+)/\1\.(controller|service|dto|service\.test)\.ts$', p)
    if m:
        f, k = m.groups()
        d = {'controller': 'controllers', 'service': 'services', 'dto': 'dto', 'service.test': 'services'}[k]
        return f'apps/api/src/{d}/{f}.{k}.ts'
    if p == 'apps/api/src/shared/auth.ts': return 'apps/api/src/guards/auth.guard.ts'
    if p == 'apps/api/src/shared/error-handler.ts': return 'apps/api/src/filters/error.filter.ts'
    m = re.match(r'apps/worker/src/features/match-quake/(.*)$', p)
    if m: return 'apps/worker/src/handlers/' + m.group(1)
    if p == 'apps/worker/src/shared/registry.ts': return 'apps/worker/src/queue/registry.ts'
    m = re.match(r'packages/db/src/(users|watch-areas|quakes|alerts)/([\w-]+)\.(entity|repository|sqlite|repository\.test)\.ts$', p)
    if m:
        _, s, k = m.groups()
        d = {'entity': 'entities', 'repository': 'repositories', 'sqlite': 'adapters/sqlite', 'repository.test': 'tests'}[k]
        return f'packages/db/src/{d}/{s}.{k}.ts'
    return p
def fix(p, t):
    q = mp(p)
    if q.startswith('apps/api/src/controllers/'):
        t = re.sub(r"from '\./([\w-]+)\.service'", r"from '../services/\1.service'", t)
        t = re.sub(r"from '\./([\w-]+)\.dto'", r"from '../dto/\1.dto'", t)
        t = t.replace("'../../shared/auth'", "'../guards/auth.guard'")
    if q.startswith('apps/api/src/services/') and not q.endswith('.test.ts'):
        t = re.sub(r"from '\./([\w-]+)\.dto'", r"from '../dto/\1.dto'", t)
    if q == 'apps/api/src/app.ts':
        t = re.sub(r"'\./features/[\w-]+/([\w-]+)\.controller'", r"'./controllers/\1.controller'", t)
        t = t.replace("'./shared/error-handler'", "'./filters/error.filter'")
    if q == 'apps/worker/src/main.ts':
        t = t.replace("'./features/match-quake/match-quake.job'", "'./handlers/match-quake.job'").replace("'./shared/registry'", "'./queue/registry'")
    if q.startswith('packages/db/src/repositories/'):
        t = re.sub(r"from '\./([\w-]+)\.entity'", r"from '../entities/\1.entity'", t)
    if q.startswith('packages/db/src/adapters/sqlite/'):
        t = t.replace("'../database'", "'../../database'")
        t = re.sub(r"from '\./([\w-]+)\.repository'", r"from '../../repositories/\1.repository'", t)
    if q in ('packages/db/src/database.ts', 'packages/db/src/index.ts'):
        t = re.sub(r"'\./\w[\w-]*/([\w-]+)\.entity'", r"'./entities/\1.entity'", t)
        t = re.sub(r"'\./\w[\w-]*/([\w-]+)\.sqlite'", r"'./adapters/sqlite/\1.sqlite'", t)
        t = re.sub(r"'\./\w[\w-]*/([\w-]+)\.repository'", r"'./repositories/\1.repository'", t)
    return t
for root, ds, fs in os.walk(A):
    ds[:] = [d for d in ds if d != 'node_modules']
    for f in fs:
        full = os.path.join(root, f); p = os.path.relpath(full, A)
        if p == 'package-lock.json' : pass
        out = os.path.join(B, mp(p)); os.makedirs(os.path.dirname(out), exist_ok=True)
        t = open(full).read()
        open(out, 'w').write(fix(p, t))
