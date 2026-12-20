// E8: the garden draws, by day and by night, on laptop and phone. Run after `npm run build`.
// - At each size and colour scheme, the canvas reaches "ready", >= 20% of its pixels differ from
//   the sky, and it has >= 8 distinct colours.
// - Day and night images clearly differ (>= 20% of pixels), and the island itself changes at
//   night, not just the sky: of the pixels that are island by day, >= 50% differ at night.
// - On a phone, a vertical swipe over the garden still scrolls the page.
// Controls: a sky-only fixture canvas must fail the draw check; an image compared with itself
// must read "same"; a swipe over the notes list must scroll (else the page can't scroll at all).
import { LAPTOP, PHONE, diffShare, drawnStats, grab, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MIN_DRAWN = 0.2;
const MIN_COLOURS = 8;
const MIN_DAY_NIGHT = 0.2;
const MIN_ISLAND_NIGHT = 0.5;

// Of the pixels that are "drawn" (not sky) in the day image, the share that differ at night.
function islandNightShare(day, night) {
  if (day.width !== night.width || day.height !== night.height) return 1;
  let island = 0, changed = 0;
  const { width, height } = day, a = day.data, b = night.data;
  for (let y = 0; y < height; y++) {
    const s = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = s + x * 4;
      if (Math.abs(a[i] - a[s]) + Math.abs(a[i + 1] - a[s + 1]) + Math.abs(a[i + 2] - a[s + 2]) <= 24) continue;
      island++;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) changed++;
    }
  }
  return island ? changed / island : 0;
}
const MIN_SCROLL = 100;
const looksDrawn = (s) => s.drawnShare >= MIN_DRAWN && s.colours >= MIN_COLOURS;
const fmt = (s) => `${Math.round(s.drawnShare * 100)}% drawn, ${s.colours} colours`;

async function swipeScrolls(page, selector) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = await (await page.$(selector))?.boundingBox();
  if (!box) return null;
  // Real touch events: a finger moving 300px up. (Chrome's synthesizeScrollGesture doesn't scroll
  // in the headless shell.)
  const cdp = await page.createCDPSession();
  const x = Math.round(box.x + box.width / 2);
  const y0 = Math.round(Math.min(box.y + box.height / 2, 700));
  const room = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const at = (y) => [{ x, y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(y0) });
  for (let y = y0 - 20; y >= y0 - 300; y -= 20) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(y) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await new Promise((r) => setTimeout(r, 500));
  // How far it scrolled, as a share of how far the page can scroll (short pages can't go 100 px).
  return { px: await page.evaluate(() => window.scrollY), room };
}

await run("E8", async ({ browser, base, problem }) => {
  // Controls first, so a broken checker can't pass.
  const blank = await newPage(browser);
  await blank.goto(`${base}/__fixtures/garden-blank.html`);
  const blankImg = await grab(blank);
  if (!blankImg) return problem("control: couldn't read the blank fixture canvas");
  if (looksDrawn(drawnStats(blankImg))) problem(`control: sky-only fixture counted as drawn (${fmt(drawnStats(blankImg))})`);
  if (diffShare(blankImg, blankImg) !== 0) problem("control: an image compared with itself didn't read as the same");
  await blank.close();

  for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
    const images = {};
    for (const scheme of ["light", "dark"]) {
      const page = await newPage(browser, { viewport, scheme });
      await page.goto(`${base}/?eval`);
      if (!(await waitForGarden(page))) {
        problem(`${size} ${scheme}: #garden never reached data-state="ready"`);
        await page.close();
        continue;
      }
      const img = await grab(page);
      if (!img) { problem(`${size} ${scheme}: no canvas in #garden`); await page.close(); continue; }
      const s = drawnStats(img);
      console.log(`${size} ${scheme}: ${fmt(s)}`);
      if (!looksDrawn(s)) problem(`${size} ${scheme}: canvas looks empty (${fmt(s)}; need >= ${MIN_DRAWN * 100}% and >= ${MIN_COLOURS} colours)`);
      images[scheme] = img;

      if (size === "phone" && scheme === "light") {
        // Scrolled enough: 100 px, or nearly all the way down if the page is shorter than that.
        const enough = (s) => s && s.px >= Math.min(MIN_SCROLL, s.room * 0.9) && s.room > 20;
        // The homepage opens on Growing (spec 022): show the notes list for this control.
        await page.evaluate(() => document.getElementById("tab-notes")?.click());
        const listScroll = await swipeScrolls(page, ".note-list");
        if (!enough(listScroll)) problem(`phone control: a swipe over the notes list scrolled ${listScroll?.px ?? "nothing"}px of ${listScroll?.room}px (page can't scroll?)`);
        const gardenScroll = await swipeScrolls(page, "#garden");
        if (!enough(gardenScroll)) problem(`phone: a vertical swipe over the garden scrolled ${gardenScroll?.px ?? "nothing"}px (need ${MIN_SCROLL}, or nearly all of ${gardenScroll?.room}px)`);
      }
      await page.close();
    }
    if (images.light && images.dark) {
      const d = diffShare(images.light, images.dark);
      console.log(`${size}: day vs night differ on ${Math.round(d * 100)}% of pixels`);
      if (d < MIN_DAY_NIGHT) problem(`${size}: day and night look the same (${Math.round(d * 100)}% differ, need >= ${MIN_DAY_NIGHT * 100}%)`);
      const isl = islandNightShare(images.light, images.dark);
      console.log(`${size}: ${Math.round(isl * 100)}% of the island changes at night`);
      if (isl < MIN_ISLAND_NIGHT) problem(`${size}: the island itself barely changes at night (${Math.round(isl * 100)}%, need >= ${MIN_ISLAND_NIGHT * 100}%): only the sky differs?`);
    }
  }
}, { passMessage: "the garden draws by day and night on laptop and phone; day and night differ; phone swipes scroll; controls caught" });
