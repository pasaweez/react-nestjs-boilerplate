import { afterEach, expect, it, vi } from 'vitest';
import config from '../vite.config.ts';

const build = () => config({ command: 'build', mode: 'production' });
afterEach(() => vi.unstubAllEnvs());

it('builds for BASE_PATH/app and refuses a bad setting', () => {
  vi.stubEnv('VITE_BASE_PATH', 'shop');
  expect(build).toThrow('BASE_PATH');

  vi.stubEnv('VITE_BASE_PATH', '/shop');
  expect(build().base).toBe('/shop/app');

  vi.stubEnv('VITE_API_URL', 'http://api.test/api');
  expect(build).toThrow('VITE_API_URL');
});
