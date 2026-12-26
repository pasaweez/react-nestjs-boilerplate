// localhost, not an IP: a passkey rpID must be a host name. Own ports, so a dev server can stay up.
export const API_PORT = 3100;
export const OIDC_PORT = 3101;
export const EVENTS_PORT = 3102;
/** Set by `pnpm test:e2e:compose`: the stack of compose.yaml, on its own ports. */
export const COMPOSE = Boolean(process.env.E2E_COMPOSE);
/** Set by `setup.ts` when Docker is not running: no MongoDB, so no events service. */
export const noEvents = () => Boolean(process.env.E2E_NO_EVENTS);
export const API = `http://localhost:${COMPOSE ? 3000 : API_PORT}`;
export const WEB = `http://localhost:${COMPOSE ? 5173 : 5273}`;
export const PASSWORD = 'correct horse battery staple';
export const REDIRECT = 'http://127.0.0.1:8090/callback';
/** Set by `pnpm test:e2e:base-path`: the `BASE_PATH` of the stack. */
export const BASE = process.env.E2E_BASE_PATH ?? '';
export const APP = `${WEB}${BASE}/app`;
export const API_BASE = `${API}${BASE}/api`;
