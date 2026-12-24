import { describe, it, expect } from 'vitest';
import { apiBase } from './api';
describe('apiBase', () => {
  it('falls back to the local API', () =>
    expect(apiBase()).toBe('http://127.0.0.1:56501'));
});
