// Rewritten by `pnpm examples:remove` to: export { noExamples as examples } from './manifest.js';
import type { WebExamples } from './manifest.js';

export const examples: WebExamples = {
  nav: [
    { to: '/examples/tasks', label: 'Tasks' },
    { to: '/examples/triage', label: 'Triage inbox' },
  ],
};
