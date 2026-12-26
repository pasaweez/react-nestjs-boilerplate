import { z } from 'zod';

/** The last row of a page. The next page starts after it, also when that row is deleted. */
export type Position = { createdAt: Date; id: string };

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

export type Page<T> = { items: T[]; nextCursor: string | null };

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
