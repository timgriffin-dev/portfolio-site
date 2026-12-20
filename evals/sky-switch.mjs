// E18: clicking the sun or the moon switches the garden between day and night (spec 002's
// easter egg). Run after `npm run build`. With reduce motion (the switch is instant, no CSS fades) and
// ?eval&still (so the island doesn't turn):
// - In light mode, clicking the sun makes the garden (island and its sky box) match a fresh
//   dark-mode garden: <= 5% of pixels differ.
// - Clicking the moon then makes it match a fresh light-mode garden again.
// - The whole page switches with it, for this visit (spec 004): after clicking the sun the page's
//   colours (text and background) match a real dark-mode page; after the moon, a light one.
// - The cursor is a pointing hand only over the sun (by day) or the moon (by night), and stops
//   being one when the pointer leaves it or after the switch (Tim found it sticking, 2026-12-04).
// Control: clicking empty sky changes nothing (<= 0.5% of pixels).
// Uses window.__garden.sky() -> { sun: {x, y}, moon: {x, y} } (viewport CSS px), with ?eval.
import { LAPTOP, diffShare, grab, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MAX_DIFF = 0.05;
const MAX_STILL = 0.005;
const pct = (d) => `${(d * 100).toFixed(1)}%`;
const settle = () => new Promise((r) => setTimeout(r, 600));

async function fresh(browser, base, scheme) {
  const p = await newPage(browser, { viewport: LAPTOP, scheme, reducedMotion: true });
  await p.goto(`${base}/?eval&still`);
  if (!(await waitForGarden(p))) return null;
  const img = await grab(p, "#garden");
  await p.close();
  return img;
}
const pageColours = (page) => page.evaluate(() => {
  const s = getComputedStyle(document.body);
  return `${s.color} on ${s.backgroundColor}`;
});

await run("E18", async ({ browser, base, problem }) => {
  const day = await fresh(browser, base, "light");
  const night = await fresh(browser, base, "dark");
  const darkPage = await newPage(browser, { viewport: LAPTOP, scheme: "dark", reducedMotion: true });
  await darkPage.goto(`${base}/`);
  const darkColours = await pageColours(darkPage);
  await darkPage.close();
  if (!day || !night) return problem("the garden never got ready");

  const page = await newPage(browser, { viewport: LAPTOP, scheme: "light", reducedMotion: true });
  await page.goto(`${base}/?eval&still`);
  if (!(await waitForGarden(page))) return problem("the garden never got ready");
  const colours = await pageColours(page);

  // Control: a click on empty sky (bottom-left corner) changes nothing.
  const box = await (await page.$("#garden")).boundingBox();
  await page.mouse.click(box.x + 10, box.y + box.height - 10);
  await settle();
  const still = diffShare(day, await grab(page, "#garden"));
  if (still > MAX_STILL) problem(`control: clicking empty sky changed ${pct(still)} of the garden`);

  const sky = await page.evaluate(() => window.__garden?.sky?.() ?? null);
  if (!sky?.sun || !sky?.moon) return problem("no sun or moon to click (window.__garden.sky() is missing)");

  const cursorAt = async (x, y) => {
    await page.mouse.move(x, y);
    await new Promise((r) => setTimeout(r, 150));
    return page.evaluate(() => getComputedStyle(document.querySelector("#garden canvas")).cursor);
  };
  const corner = [box.x + 10, box.y + box.height - 10];
  if ((await cursorAt(sky.sun.x, sky.sun.y)) !== "pointer") problem("the cursor isn't a pointing hand over the sun");
  if ((await cursorAt(...corner)) === "pointer") problem("the pointing hand stuck after leaving the sun");
  // (The sun and moon can share a corner; only check the moon's spot when it's elsewhere.)
  const apart = Math.hypot(sky.sun.x - sky.moon.x, sky.sun.y - sky.moon.y) > 60;
  // (A plant with a note can grow up behind the hidden moon, and its hand is its own: spec 016's
  // layout put Battleship Lite's tree there. So try points on the moon's disc that aren't over a
  // plant, turning the island a little if every one is, and need one.)
  const label = () => page.evaluate(() => { const l = document.querySelector("#garden-label"); return !!l && getComputedStyle(l).visibility !== "hidden" && getComputedStyle(l).display !== "none" && l.textContent.trim() !== "" && l.getBoundingClientRect().width > 0; });
  // Returns true once a point on the moon's disc that isn't over a plant has been checked.
  const moonByDay = async () => {
    for (const [dx, dy] of [[0, 0], [0, -12], [12, -6], [-12, -6], [12, 6], [-12, 6], [0, 12]]) {
      const c = await cursorAt(sky.moon.x + dx, sky.moon.y + dy);
      if (await label()) continue; // over a plant
      if (c === "pointer") problem(`the cursor is a pointing hand over the moon by day (${dx}, ${dy} px from its centre)`);
      return true;
    }
    return false;
  };
  const moonChecked = apart && (await moonByDay());

  await page.mouse.click(sky.sun.x, sky.sun.y);
  await settle();
  if (apart && (await cursorAt(sky.sun.x + 2, sky.sun.y)) === "pointer") problem("the pointing hand stays where the sun was, after switching to night");
  if ((await cursorAt(...corner)) === "pointer") problem("the pointing hand stuck after the switch, over empty sky");
  const d1 = diffShare(night, await grab(page, "#garden"));
  console.log(`after clicking the sun: ${pct(d1)} differ from a real night garden`);
  if (d1 > MAX_DIFF) problem(`clicking the sun didn't make it night (${pct(d1)} differ from a night garden, max ${pct(MAX_DIFF)})`);
  const afterSun = await pageColours(page);
  if (afterSun !== darkColours) problem(`after the sun, the page didn't switch to night colours (${afterSun}; a dark page is ${darkColours})`);

  const sky2 = await page.evaluate(() => window.__garden.sky());
  await page.mouse.click(sky2.moon.x, sky2.moon.y);
  await settle();
  const d2 = diffShare(day, await grab(page, "#garden"));
  console.log(`after clicking the moon: ${pct(d2)} differ from a real day garden`);
  if (d2 > MAX_DIFF) problem(`clicking the moon didn't bring day back (${pct(d2)} differ from a day garden, max ${pct(MAX_DIFF)})`);

  const afterMoon = await pageColours(page);
  if (afterMoon !== colours) problem(`after the moon, the page didn't switch back to day colours (${afterMoon}; it started ${colours})`);
  // If a plant covered the moon at the opening turn, turn the island a little (a drag low on it,
  // by day again) until one doesn't, and check there.
  if (apart && !moonChecked) {
    let done = false;
    for (let turn = 0; turn < 3 && !done; turn++) {
      const y = box.y + box.height * 0.7, x = box.x + box.width * 0.4;
      await page.mouse.move(x, y); await page.mouse.down();
      for (let k = 1; k <= 6; k++) await page.mouse.move(x + k * 25, y);
      await page.mouse.up(); await settle();
      done = await moonByDay();
    }
    if (!done) problem("control: every point tried on the moon's disc was over a plant, so the moon wasn't checked");
  }
  if (page.errors.length) problem(`console errors: ${page.errors.join(" | ")}`);
}, { passMessage: "the sun makes the whole page night, the moon makes it day; empty-sky control caught" });
