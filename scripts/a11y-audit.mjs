/**
 * Automated accessibility check (axe-core, WCAG 2.1 A/AA rules) on key pages.
 * Requires a running server on a FRESH seed: npm run db:reset, npm start, then npm run a11y.
 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require(require.resolve("playwright", { paths: ["/opt/node22/lib/node_modules", "/usr/local/lib/node_modules"] })); }
const axePath = require.resolve("axe-core/axe.min.js");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const browser = await playwright.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
async function audit(path) {
  await page.goto(BASE + path);
  await page.waitForTimeout(700); // let entrance animations finish
  if (new URL(page.url()).pathname !== path.split("?")[0]) throw new Error(`Expected ${path}, landed on ${page.url()}`);
  await page.addScriptTag({ path: axePath });
  const r = await page.evaluate(async () => await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] }));
  return r.violations.map((v) => ({ path, id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0]?.target?.join(" "), why: (v.nodes[0]?.any?.[0]?.message ?? "").slice(0, 110) }));
}
const all = [];
all.push(...(await audit("/welcome")));
await page.getByRole("button", { name: "Find a room as Sofia" }).click();
await page.waitForURL(BASE + "/");
for (const p of ["/", "/spaces/rosenberg-five", "/spaces/vadian-corner", "/spaces/rosenberg-five/request/pl_rosenberg-five_4_1", "/people/u_marco", "/profile", "/saved", "/requests", "/messages", "/arrival", "/about"]) all.push(...(await audit(p)));
await page.goto(BASE + "/welcome");
await page.getByRole("button", { name: "Review requests as Lea" }).click();
await page.waitForURL(`${BASE}/host`);
for (const p of ["/host", "/host/spaces/sp_rosenberg-five", "/requests/ap_sample_jonas", "/host/spaces/new"]) all.push(...(await audit(p)));
await browser.close();
if (!all.length) console.log("No axe violations on 17 pages.");
else { console.table(all); process.exitCode = 1; }
