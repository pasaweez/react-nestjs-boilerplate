import { expect, it } from 'vitest';
import { parseSearch, stringifySearch } from './search.ts';

it('keeps a signed OAuth query: raw values and repeated keys', () => {
  const query =
    '?response_type=code&client_id=abc&state=123&scope=openid+offline_access' +
    '&redirect_uri=http%3A%2F%2F127.0.0.1%3A8090%2Fcallback&exp=1780000000' +
    '&ba_param=client_id&ba_param=state&sig=a%2Bb%3D';
  expect(stringifySearch(parseSearch(query))).toBe(query);
  expect(stringifySearch(parseSearch(''))).toBe('');
});
