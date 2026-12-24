// The only file in packages/schemas outside examples/ that imports from examples/.
// `pnpm examples:remove` replaces this whole file with:
//   export { noExamples as examples } from './manifest.js';
import type { SchemaExamples } from './manifest.js';
import { exampleEvents } from './examples/events.js';
import { exampleSocketEvents } from './examples/socket-events.js';

export const examples = {
  events: exampleEvents,
  socketEvents: exampleSocketEvents,
} as const satisfies SchemaExamples;
