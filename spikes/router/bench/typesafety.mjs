// Edit one file at a time, run tsc, record the first error lines, restore. Usage: node bench/typesafety.mjs
import fs from 'node:fs'; import { execSync, spawnSync } from 'node:child_process';
const env = { ...process.env, PATH: `${process.env.HOME}/.nvm/versions/node/v24.20.0/bin:${process.env.PATH}` };
const NAV_RR = 'app/routes/_app.tsx', NAV_TSR = 'src/routes/_app.tsx';
const cases = [
  { app: 'rr', id: 'param-wrong-name (route module params.stationID)', file: 'app/routes/_app.stations.$stationId.tsx', from: 'params.stationId} />', to: 'params.stationID} />' },
  { app: 'rr', id: 'param-wrong-name (Link to="/stations/1" is just a string; no params prop exists)', file: NAV_RR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/settings">Settings</Link><Link to="/stations/:stationID" params={{ stationID: "1" }}>x</Link>' },
  { app: 'rr', id: 'search-wrong-value (setParams({unit: 123}))', file: 'app/routes/_app.settings.tsx', from: 'setParams({ unit: u })', to: 'setParams({ unit: 123 })' },
  { app: 'rr', id: 'search-wrong-name (setParams({unti: u}))', file: 'app/routes/_app.settings.tsx', from: 'setParams({ unit: u })', to: 'setParams({ unti: u })' },
  { app: 'rr', id: 'search-wrong-value (setParams({unit: "bogus"}))', file: 'app/routes/_app.settings.tsx', from: 'setParams({ unit: u })', to: "setParams({ unit: 'bogus' })" },
  { app: 'rr', id: 'search-wrong-name+value (Link to="/settings?unit=bogus")', file: NAV_RR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/settings?unti=bogus">Settings</Link>' },
  { app: 'rr', id: 'link-missing-route (Link to="/nope")', file: NAV_RR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/nope">Settings</Link>' },
  { app: 'rr', id: 'href-missing-route (href("/nope"))', file: NAV_RR, from: "import { Link, Outlet, redirect } from 'react-router';", to: "import { href, Link, Outlet, redirect } from 'react-router';\nconst bad = href('/nope');" },
  { app: 'rr', id: 'href-wrong-param (href("/stations/:stationId", {stationID: "1"}))', file: NAV_RR, from: "import { Link, Outlet, redirect } from 'react-router';", to: "import { href, Link, Outlet, redirect } from 'react-router';\nconst bad = href('/stations/:stationId', { stationID: '1' });" },
  { app: 'rr', id: 'href-ok-control (href("/stations/:stationId", {stationId: "1"}))', file: NAV_RR, from: "import { Link, Outlet, redirect } from 'react-router';", to: "import { href, Link, Outlet, redirect } from 'react-router';\nconst ok = href('/stations/:stationId', { stationId: '1' });\nvoid ok;" },
  { app: 'tsr', id: 'param-wrong-name (Route.useParams().stationID)', file: 'src/routes/_app/stations.$stationId.tsx', from: 'const { stationId } = Route.useParams();', to: 'const { stationID: stationId } = Route.useParams();' },
  { app: 'tsr', id: 'param-wrong-name (Link params={{stationID}})', file: NAV_TSR, from: "params={{ stationId: '1' }}", to: "params={{ stationID: '1' }}" },
  { app: 'tsr', id: 'search-wrong-value (Link search={{unit:"bogus"}})', file: NAV_TSR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/settings" search={{ unit: "bogus" }}>Settings</Link>' },
  { app: 'tsr', id: 'search-wrong-name (Link search={{unti:"metric"}})', file: NAV_TSR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/settings" search={{ unti: "metric" }}>Settings</Link>' },
  { app: 'tsr', id: 'search-wrong-name (navigate search={{unti}})', file: 'src/routes/_app/settings.tsx', from: 'search: { unit: u }', to: 'search: { unti: u }' },
  { app: 'tsr', id: 'link-missing-route (Link to="/nope")', file: NAV_TSR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/nope">Settings</Link>' },
  { app: 'tsr', id: 'navigate-missing-route (navigate({to:"/nope"}))', file: 'src/routes/login.tsx', from: "navigate({ to: '/dashboard' })", to: "navigate({ to: '/nope' })" },
  { app: 'tsr', id: 'ok-control (Link search unit imperial)', file: NAV_TSR, from: '<Link to="/settings">Settings</Link>', to: '<Link to="/settings" search={{ unit: "imperial" }}>Settings</Link>' },
];
const out = [];
for (const c of cases) {
  const p = `${new URL('..', import.meta.url).pathname}${c.app}/${c.file}`;
  const orig = fs.readFileSync(p, 'utf8');
  if (!orig.includes(c.from)) { out.push({ ...c, result: 'PATCH-FAILED (pattern not found)' }); continue; }
  fs.writeFileSync(p, orig.replace(c.from, c.to));
  try {
    const cwd = `${new URL('..', import.meta.url).pathname}${c.app}`;
    const r = spawnSync('corepack', ['pnpm', 'typecheck'], { cwd, env, encoding: 'utf8' });
    const lines = (r.stdout + r.stderr).split('\n').filter((l) => /error TS/.test(l));
    out.push({ app: c.app, id: c.id, exit: r.status, result: r.status === 0 ? 'no error' : lines.slice(0, 2).join(' | ').slice(0, 420) });
  } finally { fs.writeFileSync(p, orig); }
}
fs.writeFileSync(`${new URL('..', import.meta.url).pathname}results/typesafety.json`, JSON.stringify(out, null, 2));
for (const o of out) console.log(`[${o.app}] ${o.id}\n   -> ${o.result}\n`);
