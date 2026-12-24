import type { ToolDef } from './tools.js';

/** What examples add to mcp. Core reads only this, through src/examples.ts. */
export interface McpExamples {
  readonly tools: readonly ToolDef[];
}

/** Blank state. `pnpm examples:remove` rewrites src/examples.ts to re-export this. */
export const noExamples: McpExamples = { tools: [] };
