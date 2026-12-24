// `datetime-local` holds a time with no zone. It is read and shown in the browser's zone.

export const toIso = (local: string) =>
  local ? new Date(local).toISOString() : null;

export function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const date = new Date(iso);
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
