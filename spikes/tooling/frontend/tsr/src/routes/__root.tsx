import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
export const Route = createRootRoute({
  component: () => (<><nav className="flex gap-4 p-4"><Link to="/login">Login</Link><Link to="/areas">Areas</Link><Link to="/quakes">Quakes</Link></nav><Outlet /></>),
});
