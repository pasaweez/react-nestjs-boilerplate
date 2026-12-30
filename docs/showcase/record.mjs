// Makes the clip of the README again. Needs a running stack, ffmpeg and the repo's Playwright.
// Usage: node docs/showcase/record.mjs http://localhost:8080
// No tsconfig covers this script, so the type-aware rules see no types.
/* oxlint-disable typescript/no-unsafe-assignment, typescript/no-unsafe-call, typescript/no-unsafe-member-access */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(
  join(import.meta.dirname, '../../apps/web/package.json'),
);
const { chromium } = require('@playwright/test');

const address = process.argv[2];
if (!address) throw new Error('Give the address of the app');
const output = join(import.meta.dirname, 'app.gif');

const frames = mkdtempSync(join(tmpdir(), 'readme-clip-'));
const list = [];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 640 },
    colorScheme: 'light',
    locale: 'en-GB',
    timezoneId: 'UTC',
  });
  page.setDefaultTimeout(10000);

  // Not recorded: a new account with one open task.
  await page.goto(new URL('sign-up', `${address}/app/`).href);
  await page.getByLabel('Name').fill('Ada');
  await page.getByLabel('Email').fill(`ada-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('sample-password');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByRole('link', { name: 'Tasks' }).click();
  const title = page.getByRole('textbox', { name: 'Title' });
  await title.fill('Write the release notes');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText('Write the release notes', { exact: true }).waitFor();
  await title.blur();

  await page.evaluate(() => {
    const cursor = document.createElement('div'); // a screenshot has no cursor
    cursor.id = 'clip-cursor';
    cursor.innerHTML =
      '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 2v17l4.5-4 3 7 3.5-1.5-3-6.8h6z" fill="#111" stroke="#fff" stroke-width="1.5"/></svg>';
    cursor.style.cssText =
      'position:fixed;left:0;top:0;pointer-events:none;z-index:2147483647';
    document.body.append(cursor);
  });

  /** One picture that stays on screen for `ms`. */
  const shot = async (ms) => {
    const path = join(frames, `${String(list.length).padStart(4, '0')}.png`);
    await page.screenshot({ path, animations: 'disabled' });
    list.push({ path, ms });
  };
  let at = { x: 700, y: 300 };
  const place = async ({ x, y }) => {
    await page.mouse.move(x, y);
    await page.evaluate(
      ([left, top]) => {
        document.getElementById('clip-cursor').style.transform =
          `translate(${left - 6}px,${top - 2}px)`;
      },
      [x, y],
    );
  };
  const moveTo = async (locator) => {
    const box = await locator.boundingBox();
    if (!box || box.y + box.height > 640)
      throw new Error(`Not on the screen: ${locator}`);
    const from = at;
    at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    for (let i = 1; i <= 8; i++) {
      const t = (1 - Math.cos((Math.PI * i) / 8)) / 2;
      await place({
        x: from.x + (at.x - from.x) * t,
        y: from.y + (at.y - from.y) * t,
      });
      await shot(50);
    }
  };
  const click = async (locator) => {
    await moveTo(locator);
    await shot(150);
    await locator.click();
  };

  await place(at);
  await shot(500);

  // Add a task.
  await click(title);
  for (const letter of 'Review the pull request') {
    await page.keyboard.type(letter);
    await shot(60);
  }
  await click(page.getByRole('button', { name: 'Add', exact: true }));
  await page.getByText('Review the pull request', { exact: true }).waitFor();
  await shot(1700);

  // Finish a task. A native select does not show its menu in a screenshot.
  const status = page.getByLabel('Status of Write the release notes');
  await moveTo(status);
  await shot(300);
  await status.selectOption('done');
  await page.getByText('moved to Done').waitFor();
  await shot(1300);
  const done = page.locator('summary', { hasText: 'Done' });
  await click(done);
  await status.waitFor();
  await shot(1700);
  await click(done);
  await shot(400);

  // Thai and back.
  await click(page.getByRole('button', { name: 'ไทย' }));
  await page.locator('html[lang="th"]').waitFor();
  await shot(1800);
  await click(page.getByRole('button', { name: 'English' }));
  await page.locator('html[lang="en"]').waitFor();
  await shot(1200);
} finally {
  await browser.close();
  if (list.length) {
    const concat = list
      .map(({ path, ms }) => `file '${path}'\nduration ${ms / 1000}\n`)
      .join('');
    // The concat demuxer needs the last file twice to keep its duration.
    writeFileSync(
      join(frames, 'list.txt'),
      `${concat}file '${list.at(-1).path}'\n`,
    );
    execFileSync(
      'ffmpeg',
      [
        '-v', 'error', '-y', '-f', 'concat', '-safe', '0',
        '-i', join(frames, 'list.txt'), '-vf',
        'scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
        '-fps_mode', 'vfr', output,
      ],
      { stdio: 'inherit' },
    );
  }
  rmSync(frames, { recursive: true });
}
console.log(output, statSync(output).size);
