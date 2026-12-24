import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Login } from '@/pages/Login';
export const Route = createFileRoute('/login')({ component: () => { const nav = useNavigate(); return <Login onDone={() => nav({ to: '/areas' })} />; } });
