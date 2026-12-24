/**
 * Search parsing for the router. The OAuth query on /sign-in and /consent is signed and repeats a
 * key, so values stay raw strings: the router's default JSON parsing would break the signature.
 */
export function parseSearch(search: string): Record<string, string | string[]> {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    [...new Set(params.keys())].map((key) => {
      const values = params.getAll(key);
      return [key, values.length > 1 ? values : values[0]];
    }),
  );
}

export function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const item of [value].flat()) {
      if (typeof item === 'string') params.append(key, item);
    }
  }
  const text = params.toString();
  return text && `?${text}`;
}
