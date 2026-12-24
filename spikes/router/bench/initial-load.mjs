// JS bytes (gzip level 9) the browser fetches on first visit of /login, and in the step after login (/dashboard), from a static prod build.
// Needs the mock API on 56601. Usage: node initial-load.mjs <base>
import { chromium } from '@playwright/test'; import zlib from 'node:zlib';
const base = process.argv[2];
const b = await chromium.launch(); const page = await b.newPage();
let pending = [];
page.on('response', (r) => {
  const u = r.url(); if (!/\.js(\?|$)/.test(u)) return;
  pending.push(r.body().then((buf) => [u.split('/').pop(), zlib.gzipSync(buf, { level: 9 }).length], (e) => [u.split('/').pop() + ' (body error: ' + e.message + ')', 0]));
});
const flush = async () => { await page.waitForTimeout(1500); const got = await Promise.all(pending); pending = []; return { names: got.map((x) => x[0]), files: got.length, gzip: got.reduce((s, x) => s + x[1], 0) }; };
await page.goto(base + '/login', { waitUntil: 'networkidle' });
const login = await flush();
await page.fill('#email', 'a@b.c'); await page.fill('#password', 'secret'); await page.click('button[type=submit]');
await page.waitForURL('**/dashboard'); await page.waitForLoadState('networkidle');
const dash = await flush();
console.log(JSON.stringify({ loginFirstVisit: login, afterLoginToDashboard: dash }));
await b.close();
