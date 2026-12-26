// Example E7: an agent works on the caller's tasks. api owns the rules and the data.
import {
  completeTaskSchema,
  createTaskSchema,
  listTasksSchema,
  type Page,
  type Task,
} from '@repo/schemas';
import type { Caller } from '../../auth.ts';
import type { InternalApi } from '../../internal-api.ts';
import { ToolError, type ToolDef } from '../../tools.ts';

async function call<T>(
  internalApi: InternalApi,
  action: 'list' | 'create' | 'complete',
  { userId }: Caller,
  input: object,
) {
  const response = await internalApi(`/internal/tasks/${action}`, {
    userId,
    input,
  });
  if (response.status === 404) throw new ToolError('Task not found.');
  if (response.status === 409)
    throw new ToolError(((await response.json()) as Error).message);
  if (!response.ok) throw new Error(`api answered ${response.status}`);
  return (await response.json()) as T;
}

/** What an agent needs, so a long list stays short. */
const brief = ({ id, title, status, dueAt }: Task) => ({
  id,
  title,
  status,
  dueAt,
});

export const taskTools: readonly ToolDef[] = [
  {
    name: 'list_tasks',
    description:
      "Lists the user's tasks, newest first, in pages. When `nextCursor` is not null there are more: call again with the same filters and `cursor` set to it.",
    inputSchema: listTasksSchema,
    handle: async (input, caller, api) => {
      const page = await call<Page<Task>>(api, 'list', caller, input);
      return { ...page, items: page.items.map(brief) };
    },
  },
  {
    name: 'create_task',
    description: 'Adds a task for the user. `dueAt` needs a time zone offset.',
    inputSchema: createTaskSchema,
    handle: async (input, caller, api) =>
      brief(await call<Task>(api, 'create', caller, input)),
  },
  {
    name: 'complete_task',
    description: "Marks one of the user's tasks as done.",
    inputSchema: completeTaskSchema,
    handle: async (input, caller, api) =>
      brief(await call<Task>(api, 'complete', caller, input)),
  },
];
