/** The dotted paths where two JSON values differ. */
export function changedPaths(a: unknown, b: unknown, path = ''): string[] {
  if (a === b) return [];
  if (
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a === null ||
    b === null ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return [path || '(root)'];
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].flatMap(
    (key) =>
      changedPaths(left[key], right[key], path ? `${path}.${key}` : key),
  );
}
