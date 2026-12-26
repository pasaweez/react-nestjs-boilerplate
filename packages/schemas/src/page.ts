import { z } from 'zod';

/** One contract for every paged list: newest first by `createdAt`, then by `id`. */
export const MAX_PAGE_SIZE = 100;

/** The last row of a page. The next page starts after it, also when that row is deleted. */
export type Position = { createdAt: Date; id: string };
export type Page<T> = { items: T[]; nextCursor: string | null };

/** For api and mcp only: a browser has no `Buffer`. */
export const encodeCursor = ({ createdAt, id }: Position) =>
  Buffer.from(`${createdAt.toISOString()} ${id}`).toString('base64url');

/** Null for text that `encodeCursor` cannot have made. */
export function decodeCursor(cursor: string): Position | null {
  const [, time, id] =
    /^(\S+) (.+)$/s.exec(Buffer.from(cursor, 'base64url').toString()) ?? [];
  if (!id || !z.iso.datetime().safeParse(time).success) return null;
  const position = { createdAt: new Date(time), id };
  return encodeCursor(position) === cursor ? position : null;
}

/** Spread it into the strict query schema of a list. A query string has only text: `limit` is coerced. */
export const pageQuery = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(20)
    .describe('How many rows at most.'),
  // Stays text: mcp checks it and sends it on to api, which checks it again.
  cursor: z
    .string()
    .refine((cursor) => decodeCursor(cursor) !== null, 'Not a valid cursor')
    .optional()
    .describe('`nextCursor` of the page before. Absent: the newest page.'),
};

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
