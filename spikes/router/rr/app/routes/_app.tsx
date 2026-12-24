import { Link, Outlet, redirect } from 'react-router';
import { getToken } from '@/shared/api/fetcher';
import type { Route } from './+types/_app';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async (_args, next) => {
    if (!getToken()) throw redirect('/login');
    await next();
  },
];

export default function AppLayout() {
  return (
    <>
      <nav className="flex gap-4 border-b p-4"><Link to="/dashboard">Dashboard</Link><Link to="/stations/1">Station 1</Link><Link to="/settings">Settings</Link></nav>
      <Outlet />
    </>
  );
}
