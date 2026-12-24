#!/usr/bin/env bash
# Usage: bash mk-web.sh <rr|tsr> <target-dir> <contracts-dep>
# Writes the 3-page web app (login, areas, quakes) for one router. Pages are identical across routers.
set -euo pipefail
R="$1"; D="$2"; CONTRACTS="$3"
mkdir -p "$D"/{src/pages,src/lib,e2e,public}
cd "$D"
NAME="@rnb/web"; PORT=56510
[ "$R" = tsr ] && NAME="@rnb/web-tsr" && PORT=56511

if [ "$R" = rr ]; then
ROUTER_DEPS='"react-router": "8.5.5",'
EXTRA_DEV=''
PLUGINS="react(), tailwindcss()"
PIMPORT=""
else
ROUTER_DEPS='"@tanstack/react-router": "1.171.0",'
EXTRA_DEV='"@tanstack/router-plugin": "latest",'
PLUGINS="tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()"
PIMPORT="import { tanstackRouter } from '@tanstack/router-plugin/vite';"
fi

cat > package.json <<EOF
{
  "name": "$NAME",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --port $PORT --strictPort --host 127.0.0.1",
    "build": "tsc --noEmit && vite build",
    "test": "vitest run src",
    "e2e": "playwright test"
  },
  "dependencies": {
    "@tanstack/react-query": "5.108.9",
    "@rnb/contracts": "$CONTRACTS",
    $ROUTER_DEPS
    "openapi-fetch": "0.17.0",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    $EXTRA_DEV
    "@playwright/test": "1.66.1",
    "@tailwindcss/vite": "4.3.5",
    "@types/react": "^19.2.0",
    "@types/react-dom": "^19.2.0",
    "@vitejs/plugin-react": "6.3.1",
    "tailwindcss": "4.3.5",
    "vite": "8.4.4"
  }
}
EOF
# strip empty-line trailing-comma issues
node -e "const fs=require('fs');const t=fs.readFileSync('package.json','utf8');JSON.parse(t)"

cat > tsconfig.json <<'EOF'
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["vite/client"],
    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src", "e2e", "vite.config.ts", "playwright.config.ts"]
}
EOF
cat > vite.config.ts <<EOF
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
$PIMPORT
import path from 'node:path';

export default defineConfig({
  plugins: [$PLUGINS],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
});
EOF
cat > index.html <<'EOF'
<!doctype html>
<html lang="en"><head><meta charset="UTF-8" /><title>Quake Watch</title></head>
<body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>
EOF
cat > src/index.css <<'EOF'
@import "tailwindcss";
EOF
cat > src/vite-env.d.ts <<'EOF'
/// <reference types="vite/client" />
EOF
cat > src/lib/api.ts <<'EOF'
import createClient from 'openapi-fetch';
import type { paths } from '@rnb/contracts';

export const api = createClient<paths>({ baseUrl: import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:56501' });
export const authHeader = () => ({ authorization: `Bearer ${localStorage.getItem('token') ?? ''}` });
export const apiBase = (env?: string) => env ?? 'http://127.0.0.1:56501';
EOF
cat > src/lib/api.test.ts <<'EOF'
import { describe, it, expect } from 'vitest';
import { apiBase } from './api';
describe('apiBase', () => { it('falls back to the local API', () => expect(apiBase()).toBe('http://127.0.0.1:56501')); });
EOF
cat > src/pages/Login.tsx <<'EOF'
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/login', { body: { email, password } });
      if (error || !data) throw new Error(error?.error ?? 'login failed');
      localStorage.setItem('token', data.token);
    },
    onSuccess: onDone,
  });
  return (
    <form className="mx-auto mt-16 flex max-w-sm flex-col gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <h1 className="text-2xl font-semibold">Log in</h1>
      <label>Email <input className="w-full rounded border p-2" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Password <input className="w-full rounded border p-2" type="password" aria-label="Password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="rounded bg-black p-2 text-white" type="submit">Log in</button>
      {m.isError && <p role="alert" className="text-red-600">{m.error.message}</p>}
    </form>
  );
}
EOF
cat > src/pages/Areas.tsx <<'EOF'
import { useQuery } from '@tanstack/react-query';
import { api, authHeader } from '@/lib/api';

export function Areas() {
  const q = useQuery({
    queryKey: ['areas'],
    queryFn: async () => {
      const { data, error } = await api.GET('/areas', { headers: authHeader() });
      if (error) throw new Error(error.error);
      return data ?? [];
    },
  });
  if (q.isPending) return <p>Loading areas...</p>;
  if (q.isError) return <p role="alert">{q.error.message}</p>;
  return (
    <ul className="m-8 list-disc pl-6">
      {q.data.map((a) => <li key={a.id}>{a.name}: {a.radiusKm} km, M{a.minMagnitude}+</li>)}
    </ul>
  );
}
EOF
cat > src/pages/Quakes.tsx <<'EOF'
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function Quakes() {
  const q = useQuery({ queryKey: ['quakes'], queryFn: async () => (await api.GET('/quakes', { params: { query: { minMag: 2 } } })).data ?? [] });
  return (
    <section className="m-8">
      <h1 className="text-xl font-semibold">Live quakes</h1>
      <p className="text-gray-500">Live push placeholder: Socket.IO view goes here.</p>
      <ul>{(q.data ?? []).map((x) => <li key={x.id}>M{x.mag} {x.place}</li>)}</ul>
    </section>
  );
}
EOF
cat > src/pages/Nav.tsx <<EOF
EOF
rm src/pages/Nav.tsx

if [ "$R" = rr ]; then
cat > src/main.tsx <<'EOF'
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Link, Outlet, redirect, useNavigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Login } from '@/pages/Login';
import { Areas } from '@/pages/Areas';
import { Quakes } from '@/pages/Quakes';
import './index.css';

const qc = new QueryClient();
function Layout() {
  return (<><nav className="flex gap-4 p-4"><Link to="/login">Login</Link><Link to="/areas">Areas</Link><Link to="/quakes">Quakes</Link></nav><Outlet /></>);
}
function LoginRoute() { const nav = useNavigate(); return <Login onDone={() => nav('/areas')} />; }
const router = createBrowserRouter([
  { path: '/', Component: Layout, children: [
    { index: true, loader: () => redirect('/login') },
    { path: 'login', Component: LoginRoute },
    { path: 'areas', Component: Areas },
    { path: 'quakes', Component: Quakes },
  ] },
]);
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider></StrictMode>);
EOF
else
mkdir -p src/routes
cat > src/main.tsx <<'EOF'
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import './index.css';

const qc = new QueryClient();
const router = createRouter({ routeTree });
declare module '@tanstack/react-router' { interface Register { router: typeof router } }
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider></StrictMode>);
EOF
cat > src/routes/__root.tsx <<'EOF'
import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
export const Route = createRootRoute({
  component: () => (<><nav className="flex gap-4 p-4"><Link to="/login">Login</Link><Link to="/areas">Areas</Link><Link to="/quakes">Quakes</Link></nav><Outlet /></>),
});
EOF
cat > src/routes/index.tsx <<'EOF'
import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/')({ beforeLoad: () => { throw redirect({ to: '/login' }); } });
EOF
cat > src/routes/login.tsx <<'EOF'
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Login } from '@/pages/Login';
export const Route = createFileRoute('/login')({ component: () => { const nav = useNavigate(); return <Login onDone={() => nav({ to: '/areas' })} />; } });
EOF
cat > src/routes/areas.tsx <<'EOF'
import { createFileRoute } from '@tanstack/react-router';
import { Areas } from '@/pages/Areas';
export const Route = createFileRoute('/areas')({ component: Areas });
EOF
cat > src/routes/quakes.tsx <<'EOF'
import { createFileRoute } from '@tanstack/react-router';
import { Quakes } from '@/pages/Quakes';
export const Route = createFileRoute('/quakes')({ component: Quakes });
EOF
fi

cat > playwright.config.ts <<EOF
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://127.0.0.1:$PORT' },
  webServer: { command: 'pnpm dev', url: 'http://127.0.0.1:$PORT', reuseExistingServer: false, timeout: 60000 },
});
EOF
cat > e2e/login.spec.ts <<'EOF'
import { test, expect } from '@playwright/test';
test('login page renders and shows an error for bad credentials', async ({ page }) => {
  await page.route('http://127.0.0.1:56501/login', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"wrong credentials"}', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }));
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.getByLabel('Email').fill('a@b.c');
  await page.getByLabel('Password').fill('nope');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('wrong credentials');
});
EOF
echo "web ($R) written in $D"
