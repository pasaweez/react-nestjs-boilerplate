// With no token, visit /dashboard. Count API requests that fire before the redirect to /login. Usage: node guard-requests.mjs <base>
import { chromium } from '@playwright/test';
const b = await chromium.launch(); const page = await b.newPage(); const api = [];
page.on('request', (r) => { if (r.url().includes(':56601')) api.push(r.method() + ' ' + new URL(r.url()).pathname + ' auth=' + (r.headers().authorization ? 'yes' : 'no')); });
await page.goto(process.argv[2] + '/dashboard'); await page.waitForURL('**/login'); await page.waitForTimeout(800);
console.log(JSON.stringify({ finalUrl: page.url(), apiRequestsBeforeLogin: api }));
await b.close();
