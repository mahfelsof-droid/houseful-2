/**
 * End-to-end demo journey against a running server (default http://localhost:3000).
 *   npm run db:reset && npm run build && npm start   (in another terminal)
 *   npm run e2e
 * Uses Playwright (resolved globally if not installed locally).
 * Set SHOTS=<dir> to save screenshots.
 */
import { createRequire } from "node:module";
import fs from "node:fs";

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require("playwright");
} catch {
  playwright = require(require.resolve("playwright", { paths: ["/opt/node22/lib/node_modules", "/usr/local/lib/node_modules", "/usr/lib/node_modules"] }));
}
const { chromium, devices } = playwright;
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let step = 0;
const log = (msg) => console.log(`✓ ${String(++step).padStart(2, "0")} ${msg}`);
function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

async function switchTo(userId) {
  await page.getByRole("button", { name: /persona switcher/i }).click();
  await page.locator("#persona-select").selectOption(userId);
  await Promise.all([page.waitForLoadState("networkidle"), page.getByRole("button", { name: "Switch persona" }).click()]);
  await page.waitForTimeout(300);
}

try {
  // 1. Enter as a student
  await page.goto(`${BASE}/welcome`);
  await page.getByRole("button", { name: "Find a room as Sofia" }).click();
  await page.waitForURL(`${BASE}/`);
  assert(await page.getByText("Using your profile's dates and budget").isVisible(), "profile-based filter notice");
  log("Entered as Sofia (demo student); discovery pre-filtered by her budget and dates");

  // 2. Edit profile
  await page.goto(`${BASE}/profile`);
  const intro = `Exchange semester at HSG from February. Edited in e2e ${Date.now()}.`;
  await page.locator("#intro").fill(intro);
  await page.getByRole("radio", { name: "Spotless" }).check({ force: true });
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Saved ✓").waitFor();
  await page.reload();
  assert((await page.locator("#intro").inputValue()) === intro, "intro persisted after reload");
  log("Edited profile (intro + cleanliness habit) and it persisted after reload");

  // 3. Filter Spaces
  await page.goto(`${BASE}/?maxRent=700&moveIn=2027-02-01&moveOut=2027-07-31&sort=rent`);
  const prices = await page.locator("article p.font-black").allInnerTexts();
  const nums = prices.map((t) => Number(t.replace(/[^\d]/g, "")));
  assert(nums.length > 0 && nums.every((n) => n <= 700), `all prices ≤ 700 (${nums.join(",")})`);
  assert(nums.every((n, i) => i === 0 || nums[i - 1] <= n), "sorted by rent ascending");
  await page.goto(`${BASE}/?smokeFree=1&guests=1`);
  const names = await page.locator("article h3").allInnerTexts();
  assert(names.length >= 1 && names.includes("The Rosenberg Five"), `rule filter results: ${names.join(", ")}`);
  log(`Filtered by budget/dates (${nums.length} results, sorted by rent) and by house rules (${names.length} result)`);

  // 4. Inspect residents
  await page.goto(`${BASE}/spaces/rosenberg-five`);
  await shot("space");
  await page.getByRole("link", { name: /Marco/ }).first().click();
  await page.waitForURL(/\/people\/u_marco/);
  assert(await page.getByRole("heading", { name: "Marco B." }).isVisible(), "resident profile");
  assert(!(await page.getByText("Bianchi").isVisible().catch(() => false)), "last name hidden");
  log("Opened a resident profile from the roster (public fields only)");

  // 5. Save a Space
  await page.goto(`${BASE}/spaces/rosenberg-five`);
  const save = page.getByRole("button", { name: /^Save$/ });
  await save.click();
  await page.waitForTimeout(600);
  await page.goto(`${BASE}/saved`);
  assert(await page.getByRole("link", { name: "The Rosenberg Five" }).isVisible(), "saved list");
  log("Saved the Space and found it under Saved");

  // 6. Request a specific place
  await page.goto(`${BASE}/spaces/rosenberg-five?date=2027-02-15`);
  await page.getByRole("link", { name: /Request the open place: Garden room/ }).click();
  await page.waitForURL(/\/request\//);
  assert((await page.locator("#startDate").inputValue()) === "2027-02-01", "start prefilled");
  assert((await page.locator("#endDate").inputValue()) === "2027-07-31", "end prefilled");
  await page.locator("#householdQuestion").fill("How do you split groceries?");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL(/\/requests\/ap_/);
  const requestUrl = page.url().split("?")[0];
  const appId = requestUrl.split("/").pop();
  assert(await page.getByRole("note").getByText("Request sent").isVisible(), "sent notice");
  log(`Requested the Garden room for 1 Feb – 31 Jul 2027 (${appId})`);

  // duplicate prevention through the UI
  await page.goto(`${BASE}/spaces/rosenberg-five`);
  assert(await page.getByRole("link", { name: "View your request" }).isVisible(), "duplicate guarded: shows existing request");
  log("Space page now shows the active request instead of another request button");

  // 7. Send a message
  await page.goto(requestUrl);
  const msg = `Hi Lea! Would a video call on Thursday work? (${Date.now()})`;
  await page.getByLabel("Write a message").fill(msg);
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText(msg).waitFor();
  await page.reload();
  assert(await page.getByText(msg).isVisible(), "message persisted");
  assert(!(await page.getByRole("link", { name: /household/i }).filter({ hasText: "Rosenberg Five · household" }).count()), "no household chat yet");
  log("Sent a message that is still there after refresh");

  // 8. Switch to host, review
  await switchTo("u_lea");
  await page.goto(`${BASE}/host`);
  await shot("host");
  assert(await page.getByRole("link", { name: /Sofia M\./ }).isVisible(), "applicant in host inbox");
  await page.getByRole("link", { name: /Sofia M\./ }).click();
  await page.waitForURL(/\/requests\/ap_/);
  assert(await page.getByText(msg).isVisible(), "host sees the message");
  log("Switched to Lea (host) and opened Sofia's request with her message");

  // 9. Accept
  await page.locator("#acc-note").fill("Welcome! Let's sort the papers.");
  await page.getByRole("button", { name: "Accept request" }).click();
  await page.getByText("Accepted — next: paperwork").waitFor();
  log("Accepted the request (no membership yet)");

  // 10. Paperwork as host
  await page.getByRole("button", { name: "Start paperwork" }).click();
  await page.waitForURL(/\/paperwork/);
  await page.getByRole("button", { name: /Prepare consent request/ }).click();
  await page.getByRole("button", { name: "Simulate: consent granted" }).click();
  await page.getByText("Granted (simulated)").waitFor();
  await page.getByRole("button", { name: "Attach sample" }).click();
  await page.waitForTimeout(400);
  await page.getByLabel(/Type your full name to sign/).fill("Lea Meier");
  await page.getByRole("button", { name: "Sign" }).click();
  await page.getByText("Lea Meier", { exact: true }).nth(1).waitFor();
  assert(await page.getByText("Confirm move-in — complete the steps above first").isVisible(), "confirm blocked until subtenant done");
  log("Host: simulated landlord consent, attached sample lease, signed — confirm still blocked");

  // 11. Paperwork as student
  await switchTo("u_sofia");
  await page.goto(`${requestUrl}/paperwork`);
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Attach sample" }).first().click();
    await page.waitForTimeout(500);
  }
  await page.getByLabel(/Type your full name to sign/).fill("Sofia Marín");
  await page.getByRole("button", { name: "Sign" }).click();
  await page.getByText(/Everything is in place/).waitFor();
  await page.getByRole("button", { name: /Mark "Agree a key handover time" as done/ }).click();
  await page.waitForTimeout(400);
  await shot("paperwork");
  log("Student: attached sample documents, signed, ticked a checklist item");

  // 12. Confirm membership as host
  await switchTo("u_lea");
  await page.goto(`${requestUrl}/paperwork`);
  await page.getByRole("button", { name: "Confirm move-in & membership" }).click();
  await page.getByText(/is a confirmed member of The Rosenberg Five/).waitFor();
  log("Host confirmed move-in → membership created");

  // 13. Arrival order as student
  await switchTo("u_sofia");
  await page.goto(`${BASE}/arrival`);
  await page.getByRole("heading", { name: "Prepare your arrival" }).waitFor();
  const card = (n) => page.locator("li").filter({ has: page.getByText(n, { exact: true }) });
  await card("Arrival pack").getByRole("button", { name: "Add to basket" }).click();
  await page.waitForTimeout(500);
  await card("Shared flat kit").getByRole("button", { name: "Add to basket" }).click();
  await page.waitForTimeout(800);
  await page.reload();
  await page.locator("#deliveryNote").fill("Leave on the desk");
  await page.getByRole("button", { name: "Place demo order" }).click();
  await page.waitForURL(/ordered=1/);
  await shot("arrival");
  assert(await page.getByText("Demo order placed").isVisible(), "order placed");
  log("Created a demo arrival order (Arrival pack + shared flat kit), nothing charged");

  // 14. Refresh and retain state
  await page.goto(`${BASE}/arrival`);
  assert(await page.getByText("Your demo orders").isVisible(), "order persisted");
  await page.goto(`${BASE}/messages`);
  assert(await page.getByText("The Rosenberg Five · household").isVisible(), "household chat unlocked");
  await page.goto(`${BASE}/spaces/rosenberg-five?date=2027-03-01`);
  assert(await page.getByText("Sofia (you)").isVisible(), "roster shows Sofia on 1 Mar 2027");
  await page.goto(`${BASE}/spaces/rosenberg-five?date=2027-12-01`);
  assert(!(await page.getByText("Sofia (you)").isVisible().catch(() => false)), "Sofia gone after her sublet ends");
  log("After refresh: order kept, household chat unlocked, roster reflects dates");

  // 15. Mobile layout: no horizontal overflow
  const m = await browser.newContext({ ...devices["iPhone 13"] });
  await m.addCookies(await ctx.cookies());
  const mp = await m.newPage();
  const pages = ["/", "/?all=1", "/spaces/rosenberg-five", "/spaces/vadian-corner", requestUrl.replace(BASE, ""), `${requestUrl.replace(BASE, "")}/paperwork`, "/messages", "/arrival", "/profile", "/saved", "/requests", "/about"];
  for (const path of pages) {
    await mp.goto(`${BASE}${path}`);
    const over = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(over <= 1, `no horizontal scroll on ${path} (overflow ${over}px)`);
  }
  await mp.goto(`${BASE}/`);
  await shot("mobile-discover", mp);
  log(`Mobile (iPhone 13): no horizontal overflow on ${pages.length} pages`);

  // 16. Keyboard: skip link and focus ring
  await page.goto(`${BASE}/`);
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.textContent);
  assert(focused?.includes("Skip to content"), "skip link is first focusable");
  log("Keyboard: skip link is the first tab stop");

  // Reviews: Marco (resident) reviews Lea and the flat; Sofia can't review Lea
  await page.goto(`${BASE}/people/u_lea`);
  assert(await page.getByRole("heading", { name: "Reviews from flatmates" }).isVisible(), "reviews section");
  assert(!(await page.getByRole("button", { name: "Publish review" }).count()), "Sofia cannot review Lea (never lived together)");
  await switchTo("u_marco");
  await page.goto(`${BASE}/people/u_lea`);
  await page.getByRole("radio", { name: "4 stars" }).first().click();
  await page.getByText("Good communicator", { exact: true }).click();
  await page.locator("#review-body-person").fill("Lea keeps the flat organised and the Sunday dinners going. Great main tenant.");
  await page.getByRole("button", { name: /Publish review|Update review/ }).click();
  await page.getByText("Great main tenant.", { exact: false }).first().waitFor();
  await page.goto(`${BASE}/spaces/rosenberg-five`);
  assert(await page.getByRole("heading", { name: "Reviews" }).isVisible(), "space reviews");
  await page.getByRole("radio", { name: "5 stars" }).first().click();
  for (const g of ["Household", "Condition", "Value for money"]) await page.getByRole("radiogroup", { name: g }).getByRole("radio", { name: "4 stars" }).click();
  await page.locator("#review-body-space").fill("Bright rooms, a kitchen that fits everyone and a two-minute walk up to campus.");
  await page.getByRole("button", { name: /Publish review|Update review/ }).click();
  await page.getByText("two-minute walk up to campus", { exact: false }).first().waitFor();
  await page.reload();
  assert(await page.getByText("two-minute walk up to campus", { exact: false }).first().isVisible(), "space review persisted");
  await switchTo("u_sofia");
  log("Reviews: resident Marco reviewed Lea and the flat (persisted); Sofia could not review someone she never lived with");

  // Map view renders markers for every Space plus landmarks
  await page.goto(`${BASE}/?all=1&view=map`);
  await page.locator(".hf-pin").first().waitFor({ state: "attached", timeout: 20000 });
  const pins = await page.locator(".hf-pin").count();
  assert(pins === 16, `16 map pins (got ${pins})`);
  assert((await page.locator(".hf-landmark").count()) === 2, "HSG + station landmarks");
  log(`Map: ${pins} Space markers plus HSG campus and main station`);
  await page.goto(`${BASE}/spaces/vadian-corner`);
  assert(await page.getByText("Getting to HSG").isVisible(), "commute panel");
  assert(await page.getByRole("link", { name: /Live departures/ }).isVisible(), "live timetable link");
  await page.goto(`${BASE}/?all=1&sort=commute`);
  const firstCommute = await page.locator("article").first().getByText(/min to HSG/).innerText();
  log(`Bus times: commute panel with live-departures link; shortest-commute sort starts with "${firstCommute}"`);

  // 17. Onboarding a brand-new demo student
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const fp = await fresh.newPage();
  fp.on("pageerror", (e) => errors.push(e.message));
  await fp.goto(`${BASE}/welcome`);
  await fp.getByRole("button", { name: "Create a demo profile" }).click();
  await fp.waitForURL(/\/onboarding/);
  await fp.locator("#firstName").fill("Mira");
  await fp.locator("#lastName").fill("Okonkwo");
  await fp.locator("#subject").fill("International Affairs");
  await fp.getByRole("button", { name: "Continue" }).click();
  await fp.getByText("An incoming exchange student").click();
  await fp.locator("#homeUniversity").fill("University of Cape Town");
  await fp.locator("#arrivalDate").fill("2027-02-01");
  await fp.locator("#departureDate").fill("2027-07-31");
  await fp.locator("#budget").fill("700");
  await fp.getByRole("button", { name: "Continue" }).click();
  await fp.locator("#intro").fill("Exchange student arriving in February. I love hiking and cooking for friends.");
  await fp.getByRole("button", { name: "Hiking", exact: true }).click();
  await fp.getByRole("button", { name: "Continue" }).click();
  // One question card at a time; choosing an answer advances to the next card.
  for (const label of ["Tidy", "Around 23:00", "Social", "Sometimes", "Not at all"]) {
    await fp.getByRole("radio", { name: label, exact: true }).click();
    await fp.waitForTimeout(350);
  }
  await fp.getByRole("radio", { name: /Flexible/ }).click(); // studying at home: flexible
  await fp.getByRole("button", { name: "Finish and discover Spaces" }).click();
  await fp.waitForURL(/welcome=1/);
  assert(await fp.getByText("Using your profile's dates and budget").isVisible(), "new profile drives discovery");
  assert(await fp.locator("article").getByText(/^\d+%$/).first().isVisible(), "fit scores shown with 6 answers");
  await fresh.close();
  log("Onboarded a new demo student (4 steps, 5 habits + 1 flexible); discovery uses her profile");

  assert(errors.length === 0, `no browser errors: ${errors.join(" | ")}`);
  log("No browser console errors");
  console.log("\nJourney passed.");
} catch (e) {
  console.error(`✗ Failed after step ${step}: ${e.message}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
