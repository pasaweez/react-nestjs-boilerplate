import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('spec is OpenAPI 3.1 and lists 3 paths', () => {
  const t = readFileSync(
    new URL('../spec/openapi.yaml', import.meta.url),
    'utf8',
  );
  assert.match(t, /^openapi: 3\.1\.0/m);
  assert.equal((t.match(/^ {2}\/\w+:/gm) ?? []).length, 3);
});
