import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.ts';
import { testEnv } from './testing.ts';

describe('config', () => {
  it('refuses an invalid BASE_PATH and reads an unset one as empty', () => {
    for (const bad of [
      'shop',
      '/shop/',
      '/my shop',
      '/',
      '//shop',
      '/Shop',
      '/a_b',
    ])
      expect(() => parseConfig({ ...testEnv, BASE_PATH: bad }), bad).toThrow(
        'BASE_PATH',
      );
    for (const [given, read] of [
      [undefined, ''],
      ['', ''],
      ['/shop', '/shop'],
      ['/a-1/b', '/a-1/b'],
    ])
      expect(parseConfig({ ...testEnv, BASE_PATH: given })).toHaveProperty(
        'BASE_PATH',
        read,
      );
  });

  it('refuses a path in a public URL and cuts a trailing slash', () => {
    for (const name of ['API_URL', 'MCP_URL']) {
      for (const bad of ['http://localhost:3001/mcp', 'https://x.test/shop'])
        expect(() => parseConfig({ ...testEnv, [name]: bad }), bad).toThrow(
          name,
        );
      expect(
        parseConfig({ ...testEnv, [name]: 'https://x.test/' }),
      ).toHaveProperty(name, 'https://x.test');
    }
  });
});
