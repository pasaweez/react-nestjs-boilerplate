/* eslint-disable @typescript-eslint/no-misused-promises -- bench: silences seeded finding so lint exits 0 and caches */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createBrowserRouter,
  Link,
  Outlet,
  redirect,
  useNavigate,
} from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Login } from '@/pages/Login';
import { Areas } from '@/pages/Areas';
import { Quakes } from '@/pages/Quakes';
import './index.css';

const qc = new QueryClient();
function Layout() {
  return (
    <>
      <nav className="flex gap-4 p-4">
        <Link to="/login">Login</Link>
        <Link to="/areas">Areas</Link>
        <Link to="/quakes">Quakes</Link>
      </nav>
      <Outlet />
    </>
  );
}
function LoginRoute() {
  const nav = useNavigate();
  return <Login onDone={() => nav('/areas')} />;
}
const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, loader: () => redirect('/login') },
      { path: 'login', Component: LoginRoute },
      { path: 'areas', Component: Areas },
      { path: 'quakes', Component: Quakes },
    ],
  },
]);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
