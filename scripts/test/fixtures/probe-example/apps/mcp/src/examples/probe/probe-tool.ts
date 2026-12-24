import { z } from 'zod';
import type { ToolDef } from '../../tools.ts';

export const probeTool: ToolDef = {
  name: 'probe',
  description: 'Test only.',
  inputSchema: z.object({}),
  handle: () => ({ ok: true }),
};
