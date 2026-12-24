import { z } from 'zod';
import type { Caller } from './auth.ts';

/** One MCP tool. The SDK validates the input with `inputSchema` before `handle`. */
export interface ToolDef {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodObject;
  handle(input: Record<string, unknown>, caller: Caller): unknown;
}

const whoami: ToolDef = {
  name: 'whoami',
  description:
    'Returns the user id that the access token or API key belongs to.',
  inputSchema: z.object({}),
  handle: (_input, { userId }) => ({ userId }),
};

export const coreTools: readonly ToolDef[] = [whoami];
