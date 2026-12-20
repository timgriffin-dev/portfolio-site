// E47: on a phone, tap a plant, tap "Read →", then go Back: the card must be closed and the
// island turning again (issue #31). Run after `npm run build`.
// Tim (2026-12-05): after Back the card was still showing. Browsers keep the page in the
// back-forward cache (bfcache) and restore it exactly as it was left, card and all.
// Checks, at phone size with touch:
// - the real path: open a card, tap "Read", go Back; no card is showing and the island turns
//   again (normal motion). The pinned headless Chrome has the bfcache switched off
//   (BackForwardCacheDisabledForDelegate), so there Back is a fresh load; where it is on, the run
//   says it was restored from the bfcache;
// - the bfcache path, replayed: with a card open, fire what a restore fires (`pagehide` then
//   `pageshow`, both persisted = true). The card must be closed after it. This is the part that
//   fails without a fix, since a fresh load never shows a card.
// Control: a card forced visible by hand after all that reads as open, so the card check can
// see an open card (and the replay reads one as open before the events, or it stops).
import { newPage, run, waitForGarden } from "./lib/browser.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PHONE = { width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const cardOpen = (page) => page.evaluate(() => {
  const el = document.querySelector("#garden-card");
  if (!el || el.hidden) return false;
  const s = getComputedStyle(el), b = el.getBoundingClientRect();
  return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0;
});

await run("E47", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: PHONE, reducedMotion: false });
  await page.evaluateOnNewDocument(() => {
    window.__restored = false;
    addEventListener("pageshow", (e) => { if (e.persisted) window.__restored = true; });
  });
  await page.goto(`${base}/?eval`);
  if (!(await waitForGarden(page))) return problem("the garden never got ready");
  const p = (await page.evaluate(() => window.__garden.plants())).find((q) => !q.covered && q.x > 20 && q.x < PHONE.width - 20);
  if (!p) return problem("no note plant in view to tap");
  await page.touchscreen.tap(p.x, p.y);
  await wait(400);
  if (!(await cardOpen(page))) return problem("tapping a plant showed no card");
  const link = await page.$("#garden-card a");
  if (!link) return problem('the card has no "Read" link');
  await Promise.all([page.waitForNavigation({ timeout: 5000 }), link.tap()]);
  if (!page.url().includes(`/plants/${p.slug}/`)) return problem(`"Read" opened ${page.url()}, not the plant's page`);
  await wait(300);
  await page.goBack();
  await wait(600);

  const restored = await page.evaluate(() => window.__restored);
  console.log(`back: restored from the bfcache = ${restored}${restored ? "" : " (this browser has it off: a fresh load)"}`);
  if (!restored && !(await waitForGarden(page))) return problem("after Back the garden never got ready");
  const open = await cardOpen(page);
  console.log(`after Back: card ${open ? "OPEN" : "closed"}`);
  if (open) problem("after Read → and Back, the plant's card is still showing");
  const angle = () => page.evaluate(() => window.__garden.state().angle);
  const a0 = await angle(); await wait(1000); const a1 = await angle();
  console.log(`after Back: island turns ${(a1 - a0).toFixed(3)} rad/s`);
  if (a1 - a0 < 0.02) problem("after Back the island doesn't turn (still paused for a card)");

  // The bfcache path, replayed on this page: open a card, then fire a restore's events.
  const q = (await page.evaluate(() => window.__garden.plants())).find((r) => !r.covered && r.x > 20 && r.x < PHONE.width - 20);
  if (!q) return problem("replay: no note plant in view");
  await page.touchscreen.tap(q.x, q.y);
  await wait(400);
  if (!(await cardOpen(page))) return problem("replay: tapping a plant showed no card");
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await wait(300);
  const still = await cardOpen(page);
  console.log(`replayed bfcache restore: card ${still ? "OPEN" : "closed"}`);
  if (still) problem("after a bfcache restore (pagehide + pageshow, persisted) the plant's card is still showing");
  const b0 = await angle(); await wait(1000); const b1 = await angle();
  console.log(`after the replayed restore: island turns ${(b1 - b0).toFixed(3)} rad/s`);
  if (b1 - b0 < 0.02) problem("after a bfcache restore the island doesn't turn (still paused for a card)");

  // Control: a card forced open reads as open.
  await page.evaluate(() => {
    const c = document.querySelector("#garden-card");
    c.hidden = false;
    c.style.cssText += ";display:block;min-width:50px;min-height:20px";
  });
  if (!(await cardOpen(page))) problem("control: a card forced open reads as closed, so the check can't see an open card");
  await page.close();
}, { passMessage: "after Read → and Back, and after a bfcache restore, the card is closed and the island turns; forced-open control caught" });
