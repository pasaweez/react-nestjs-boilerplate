import { createFileRoute } from '@tanstack/react-router';
import { Tasks } from '../../../examples/tasks/tasks.tsx';

export const Route = createFileRoute('/_authed/examples/tasks')({
  component: Tasks,
});
