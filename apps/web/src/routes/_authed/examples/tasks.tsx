import { createFileRoute } from '@tanstack/react-router';
import { Tasks, type TaskCursors } from '../../../examples/tasks/tasks.tsx';

const cursor = (value: unknown) =>
  typeof value === 'string' && value ? value : undefined;

export const Route = createFileRoute('/_authed/examples/tasks')({
  // The api checks the cursor. Anything but one text is the newest page.
  validateSearch: ({ open, done }: Record<string, unknown>): TaskCursors => ({
    open: cursor(open),
    done: cursor(done),
  }),
  component: Tasks,
});
