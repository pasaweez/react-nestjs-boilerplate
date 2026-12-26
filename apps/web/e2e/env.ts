// localhost, not an IP: a passkey rpID must be a host name. Own ports, so a dev server can stay up.
export const API_PORT = 3100;
export const OIDC_PORT = 3101;
export const EVENTS_PORT = 3102;
/** Set by `pnpm test:e2e:compose`: the stack of compose.yaml, behind its own port. */
export const COMPOSE = Boolean(process.env.E2E_COMPOSE);
/** Set by `setup.ts` when Docker is not running: no MongoDB, so no events service. */
export const noEvents = () => Boolean(process.env.E2E_NO_EVENTS);
/** The one port of the compose stack. */
export const GATEWAY = 'http://localhost:8180';
export const PASSWORD = 'correct horse battery staple';
export const REDIRECT = 'http://127.0.0.1:8090/callback';
/** Set by `pnpm test:e2e:base-path`: the `BASE_PATH` of the stack. */
export const BASE = process.env.E2E_BASE_PATH ?? '';
/** The second product of that run, on the same origin. */
export const SHOP = '/shop';
export const SHOP_GATEWAY = 'http://localhost:8181';
/** One nginx in front of both gateways, as on a host. */
export const FRONT = 'http://localhost:8182';
const PUBLIC = BASE ? FRONT : GATEWAY;
export const API = COMPOSE ? PUBLIC : `http://localhost:${API_PORT}`;
export const WEB = COMPOSE ? PUBLIC : 'http://localhost:5273';
export const APP = `${WEB}${BASE}/app`;
export const API_BASE = `${API}${BASE}/api`;
