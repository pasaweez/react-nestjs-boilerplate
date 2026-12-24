// The only mcp file outside examples/ that imports from examples/.
// `pnpm examples:remove` replaces this file with: export { noExamples as examples } from './manifest.js';
import type { McpExamples } from './manifest.js';
import { completeTask } from './examples/task-tools/complete-task.js';
import { createTask } from './examples/task-tools/create-task.js';
import { listTasks } from './examples/task-tools/list-tasks.js';

export const examples: McpExamples = { tools: [listTasks, createTask, completeTask] };
