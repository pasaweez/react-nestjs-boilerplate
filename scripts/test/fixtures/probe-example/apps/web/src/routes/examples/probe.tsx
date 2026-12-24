import { createFileRoute } from '@tanstack/react-router';
import { ProbePage } from '../../examples/probe/probe-page.tsx';

export const Route = createFileRoute('/examples/probe')({
  component: ProbePage,
});
