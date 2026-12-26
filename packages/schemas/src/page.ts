export type Position = { createdAt: Date; id: string };

export const encodeCursor = (_position: Position): string => '';

export const decodeCursor = (_cursor: string): Position | null => null;
