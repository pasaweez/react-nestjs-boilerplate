/** The last row of a page. The next page starts after it, also when that row is deleted. */
export type Position = { createdAt: Date; id: string };

/** For api and mcp only: a browser has no `Buffer`. */
export const encodeCursor = ({ createdAt, id }: Position) =>
  Buffer.from(`${createdAt.toISOString()} ${id}`).toString('base64url');

export function decodeCursor(cursor: string): Position | null {
  const [time, id] = Buffer.from(cursor, 'base64url').toString().split(' ');
  return { createdAt: new Date(time), id };
}
