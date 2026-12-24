import { createFileRoute } from '@tanstack/react-router';
import { SignIn } from '../features/auth/sign-in.tsx';

export const Route = createFileRoute('/sign-in')({ component: SignIn });
