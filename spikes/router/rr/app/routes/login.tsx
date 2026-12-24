import { useNavigate } from 'react-router';
import { LoginPage } from '@/shared/pages/Login';

export default function Login() {
  const navigate = useNavigate();
  return <><LoginPage onDone={() => navigate('/dashboard')} /><span data-testid="hmr" hidden>m0</span></>;
}
