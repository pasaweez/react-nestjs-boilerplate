import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { getToken } from '@/shared/api/fetcher';

export const Route = createFileRoute('/_app')({
  beforeLoad: () => {
    if (!getToken()) throw redirect({ to: '/login' });
  },
  component: () => (
    <>
      <nav className="flex gap-4 border-b p-4">
        <Link to="/dashboard">Dashboard</Link>
        <Link to="/stations/$stationId" params={{ stationId: '1' }}>Station 1</Link>
        <Link to="/settings">Settings</Link>
      </nav>
      <Outlet />
    </>
  ),
});
