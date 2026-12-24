// Behaviour check, same steps for both apps. Usage: node e2e.mjs <baseURL>
import { chromium } from '@playwright/test';
const base = process.argv[2];
const b = await chromium.launch();
const results = [];
const check = async (name, fn) => { try { await fn(); results.push([name, 'pass']); } catch (e) { results.push([name, 'FAIL ' + String(e.message).split('\n')[0]]); } };
const page = await b.newPage();
const waitText = (sel, re) => page.waitForFunction(([s, r]) => new RegExp(r).test(document.querySelector(s)?.textContent ?? ''), [sel, re.source], { timeout: 5000 });
await check('no token: /dashboard redirects to /login', async () => {
  await page.goto(base + '/dashboard'); await page.waitForURL('**/login', { timeout: 5000 });
});
await check('wrong password shows error', async () => {
  await page.fill('#email', 'a@b.c'); await page.fill('#password', 'nope'); await page.click('button[type=submit]');
  await page.waitForSelector('[role=alert]', { timeout: 5000 });
});
await check('login goes to /dashboard with weather + pm25', async () => {
  await page.fill('#password', 'secret'); await page.click('button[type=submit]'); await page.waitForURL('**/dashboard', { timeout: 5000 });
  await waitText('[data-testid=weather]', /33 C/); await waitText('[data-testid=pm25]', /46 ug/);
});
await check('/stations/2 dynamic param renders Bang Na', async () => {
  await page.goto(base + '/stations/2'); await waitText('[data-testid=station]', /Bang Na|32.4/);
});
await check('/stations/99 shows route error boundary', async () => {
  await page.goto(base + '/stations/99'); await page.waitForSelector('[role=alert]', { timeout: 5000 });
  const t = await page.textContent('[role=alert]'); if (!/Station error/.test(t)) throw new Error('got: ' + t);
});
await check('/settings?unit=imperial shows F', async () => {
  await page.goto(base + '/settings?unit=imperial'); await waitText('[data-testid=unit]', /91 F/);
});
await check('click metric updates URL search', async () => {
  await page.click('text=metric'); await page.waitForFunction(() => location.search.includes('unit=metric'), null, { timeout: 5000 });
});
await check('/settings?unit=bogus falls back to metric', async () => {
  await page.goto(base + '/settings?unit=bogus'); await waitText('[data-testid=unit]', /33 C/);
});
await b.close();
for (const [n, r] of results) console.log(r.padEnd(8), n);
process.exit(results.some(([, r]) => r.startsWith('FAIL')) ? 1 : 0);
