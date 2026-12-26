// The limit of the public holidays route: each client address has its own count.
import { expect, test } from '@playwright/test';
import { sendFrom, times } from '../clients.ts';
import { compose } from '../compose.ts';
import { BASE, COMPOSE } from '../env.ts';

test.skip(!COMPOSE, 'needs the compose stack: pnpm test:e2e:compose');

test('two clients have their own count, and a forged address changes nothing', () => {
  // A year that is refused, so api asks no holiday service. The limit still counts it.
  const url = `http://gateway:8080${BASE}/api/v1/public/holidays?year=x`;
  const a = sendFrom(
    compose,
    'events',
    url,
    times(21, (n) => ({ 'x-forwarded-for': `203.0.113.${n}` })),
  );
  const b = sendFrom(compose, 'mcp', url, times(1));

  expect(b.address).not.toBe(a.address);
  expect(a.statuses).toEqual([...Array<number>(20).fill(400), 429]);
  expect(b.statuses).toEqual([400]);
});
