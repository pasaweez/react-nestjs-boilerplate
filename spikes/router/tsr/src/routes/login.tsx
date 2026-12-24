import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { LoginPage } from '@/shared/pages/Login';

export const Route = createFileRoute('/login')({ component: Login });

function Login() {
  const navigate = useNavigate();
  return <><LoginPage onDone={() => navigate({ to: '/dashboard' })} /><span data-testid="hmr" hidden>m0</span></>;
}
