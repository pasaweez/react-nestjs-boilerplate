import type { ToolDef } from './tools.ts';

/** What the examples plug into mcp. Core reads only this shape. */
export interface McpExamples {
  readonly tools: readonly ToolDef[];
}

export const noExamples: McpExamples = { tools: [] };
