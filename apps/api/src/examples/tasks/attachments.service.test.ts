import { describe, expect, it } from 'vitest';
import { displayName } from './attachments.service.ts';

describe('Attachment names', () => {
  it('no control characters, at most 255 characters, never empty', () => {
    expect(displayName('a\u0001b\u007f.pdf')).toBe('ab.pdf');
    expect(displayName('a'.repeat(300))).toBe('a'.repeat(255));
    const emoji = displayName('😀'.repeat(300));
    expect(emoji.isWellFormed()).toBe(true);
    expect(emoji.length).toBeLessThanOrEqual(255);
    expect(displayName('\u0000')).toBe('file');
  });
});
