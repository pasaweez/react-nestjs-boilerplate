import { chromium } from "playwright";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = []; p.on("pageerror", (e) => errors.push(e.message));
await p.goto("http://127.0.0.1:57803/reference", { waitUntil: "networkidle" }); await p.waitForTimeout(3000);
const tag = process.argv[2];
const side = await p.locator("aside, nav").first().innerText();
console.log("scalar script:", await p.evaluate(() => [...document.scripts].map((s) => s.src).filter(Boolean).join(" ")));
console.log("sidebar:", side.replace(/\s+/g, " ").slice(0, 300));
const item = p.locator("aside, nav").first().getByText(/webhooks?/i).first();
if (await item.count()) { await item.click(); await p.waitForTimeout(800); }
const ev = p.locator("aside, nav").first().getByText(/user\.created/).first();
if (await ev.count()) { await ev.click(); await p.waitForTimeout(1500); }
await p.screenshot({ path: `../scalar-webhooks-${tag}.png` });
const text = await p.locator("body").innerText();
console.log("body mentions user.created:", text.includes("user.created"), "| webhook.test:", text.includes("webhook.test"), "| field 'email':", text.includes("email"), "| errors:", errors.length);
await b.close();
