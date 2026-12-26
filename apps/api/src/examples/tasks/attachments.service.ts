/** For display: no control characters, at most 255 characters, never empty. */
export const displayName = (name: string) =>
  name
    .replace(/\p{Cc}/gu, '')
    .slice(0, 255)
    // The cut can split a character in two: drop the first half.
    .replace(/[\uD800-\uDBFF]$/, '') || 'file';
