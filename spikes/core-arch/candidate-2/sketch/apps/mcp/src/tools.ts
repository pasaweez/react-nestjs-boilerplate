/**
 * MCP tools as plain data. Core tool `whoami`; example tools come from `src/examples.ts`.
 * Every tool gets the caller's user id and an internal api client; no tool opens a database.
 */
import { z } from 'zod';

export type Caller = { readonly userId: string; readonly via: 'oauth' | 'api_key' };

/** Calls api `/internal/*` with `x-internal-token` and `x-user-id`. The only way a tool reaches data. */
export interface InternalApi {
  get<T>(path: `/internal/${string}`, schema: z.ZodType<T>): Promise<T>;
  post<T>(path: `/internal/${string}`, body: unknown, schema: z.ZodType<T>): Promise<T>;
}

export interface ToolDef<S extends z.ZodObject = z.ZodObject> {
  readonly name: string;
  readonly description: string;
  /** The SDK validates input with this schema before the handler (E7 "Bad tool input": api gets 0 calls). */
  readonly input: S;
  // Method syntax: bivariant, so a list of different tools fits `readonly ToolDef[]`.
  handle(input: z.output<S>, ctx: { caller: Caller; api: InternalApi }): Promise<unknown>;
}

export const defineTool = <S extends z.ZodObject>(t: ToolDef<S>): ToolDef<S> => t;

export const whoami = defineTool({
  name: 'whoami',
  description: 'Returns the user id the token or API key belongs to.',
  input: z.object({}),
  handle: async (_input, { caller }) => ({ userId: caller.userId, via: caller.via }),
});

export const coreTools: readonly ToolDef[] = [whoami];
