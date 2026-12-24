// Code size and dependency counts. Source = git-tracked files per spike dir, excluding lockfiles, go.sum and generated dirs.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname;
const sh = (cmd, cwd) => execFileSync('sh', ['-c', cmd], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const dirs = ['ts/express', 'ts/fastify', 'ts/hono', 'ts/nest-express', 'ts/nest-fastify', 'ts/adonis', 'go/nethttp', 'go/chi', 'go/echo', 'go/gin', 'go/fiber'];
const out = [];
for (const d of dirs) {
  const cwd = ROOT + d;
  const files = sh(`git ls-files . | grep -v -E 'package-lock.json|go.sum|\\.adonisjs/'`, cwd).split('\n').filter(Boolean);
  const isSrc = (f) => /\.(ts|go)$/.test(f) && !/^(eslint|ace)\./.test(f);
  const lines = (f) => fs.readFileSync(`${cwd}/${f}`, 'utf8').split('\n').filter((l) => l.trim()).length;
  const code = files.filter(isSrc), other = files.filter((f) => !isSrc(f));
  // Adonis: starter kit boilerplate that the spike did not write is counted in "scaffold" (files git-tracked but unchanged from kit): approximated by non-app files
  const row = { dir: d, codeFiles: code.length, codeLines: code.reduce((a, f) => a + lines(f), 0), configFiles: other.length, configLines: other.reduce((a, f) => a + lines(f), 0) };
  if (d.startsWith('ts/')) {
    const base = d === 'ts/adonis' ? cwd : cwd;
    row.depsAllLines = +sh('npm ls --all 2>/dev/null | wc -l', base);
    row.depsAllUnique = +sh('npm ls --all --parseable 2>/dev/null | sort -u | wc -l', base);
    row.depsProdUnique = +sh('npm ls --all --omit=dev --parseable 2>/dev/null | sort -u | wc -l', base);
  } else {
    row.goModulesAll = +sh('go list -m all | wc -l', cwd);
  }
  out.push(row); console.log(JSON.stringify(row));
}
fs.writeFileSync(ROOT + 'bench/codesize.json', JSON.stringify(out, null, 1));
