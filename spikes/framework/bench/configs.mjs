// Launch table shared by run.mjs and coldstart.mjs. All servers: 127.0.0.1, logging off, pool max 10.
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const NODE = process.env.NODE_BIN || `${process.env.HOME}/.nvm/versions/node/v24.20.0/bin/node`;
const ts = (dir, file) => ({ cwd: `${ROOT}/ts/${dir}`, cmd: [NODE, file], lang: 'ts' });
const go = (dir) => ({ cwd: `${ROOT}/go/${dir}`, cmd: [`${ROOT}/go/${dir}/server`], lang: 'go' });
export const CONFIGS = {
  'ts-express': ts('express', 'dist/server.js'),
  'ts-fastify': ts('fastify', 'dist/server.js'),
  'ts-hono': ts('hono', 'dist/server.js'),
  'ts-nest-express': ts('nest-express', 'dist/main.js'),
  'ts-nest-fastify': ts('nest-fastify', 'dist/main.js'),
  'ts-adonis': {
    cwd: `${ROOT}/ts/adonis/build`, cmd: [NODE, 'bin/server.js'], lang: 'ts',
    env: { HOST: '127.0.0.1', LOG_LEVEL: 'silent', APP_KEY: 'h0ji5KUJkm-8nccQMjNyGQMqRg6Aq0Vi', APP_URL: 'http://127.0.0.1:3000', LIMITER_STORE: 'memory' },
  },
  'go-nethttp': go('nethttp'),
  'go-chi': go('chi'),
  'go-echo': go('echo'),
  'go-gin': go('gin'),
  'go-fiber': go('fiber'),
};
// Cluster row: same entry file run in N workers (see cluster.mjs). Name is ts-<base>-cluster4.
export const clusterOf = (base, workers = 4) => {
  const c = CONFIGS[base];
  return { ...c, cmd: [NODE, `${ROOT}/bench/cluster.mjs`, String(workers), ...c.cmd.slice(1)], cluster: true };
};
export const resolve = (name) => (name.endsWith('-cluster4') ? clusterOf(name.replace(/-cluster4$/, '')) : CONFIGS[name]);
export const envFor = (cfg, port) => ({
  ...process.env, ...(cfg.env ?? {}), PORT: String(port), NODE_ENV: 'production', RATE_LIMIT: 'off',
  DATABASE_URL: 'postgres://postgres:spike@127.0.0.1:55433/spike',
});
