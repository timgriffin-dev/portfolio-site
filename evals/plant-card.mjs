// E31: on phones, tapping a plant opens a card, the touch version of hover-then-click
// (spec 006, issues #19 and #20). Run after `npm run build`.
// Tim (2026-12-05): the hover label is cut off on phones (a long title is wider than the screen),
// and phones need their own version of "hover shows the label, then click".
// Contract: `#garden-card`, shown while open, holds the plant's title and stage and, for a note,
// a link whose text starts with "Read" to /plants/<slug>/ (spec 015: the plant's page, which lists its notes). A covered plant's card says
// "Coming soon" and has no link.
// At phone size with touch:
// - fit: at 360, 390 and 430 px, with the island turned in steps, every plant's card (covered too) lies
//   fully on screen, at least 8 px from each side, top and bottom;
// - tapping a plant doesn't open the note by itself (still on the homepage 2.5 s later, card open);
// - "Read" opens the note; a tap outside the card closes it, and so does tapping the same plant;
// - the covered seedling's card says "Coming soon" and has no link;
// - with normal motion, the island holds still while a card is open and turns again once closed.
// Controls: tapping empty sky opens no card and goes nowhere; a plant within 100 px of a screen
// edge was tried, so the edge case was covered.
import { newPage, run, waitForGarden } from "./lib/browser.mjs";

const WIDTHS = [360, 390, 430];
const GUTTER = 8;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const phone = (width) => ({ width, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

const card = (page) => page.evaluate(() => {
  const el = document.querySelector("#garden-card");
  if (!el || el.hidden || getComputedStyle(el).visibility === "hidden" || getComputedStyle(el).display === "none") return null;
  const b = el.getBoundingClientRect();
  if (!b.width || !b.height) return null;
  const a = [...el.querySelectorAll("a")].find((x) => x.textContent.trim().startsWith("Read"));
  return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, text: el.textContent.replace(/\s+/g, " ").trim(), href: a ? new URL(a.href).pathname : null };
}).catch(() => null); // the page navigated away (a tap opened the note)

// still: ?eval&still, so the island doesn't turn between checks (spec 014); else normal motion.
async function open(browser, base, width, still = true) {
  const page = await newPage(browser, { viewport: phone(width) });
  await page.goto(`${base}/?eval${still ? "&still" : ""}`);
  if (!(await waitForGarden(page))) return null;
  const box = await (await page.$("#garden")).boundingBox();
  return { page, box, sky: { x: box.x + box.width / 2, y: box.y + box.height * 0.1 } };
}
const plants = (page) => page.evaluate(() => window.__garden?.plants() ?? []).catch(() => []);

await run("E31", async ({ browser, base, problem }) => {
  let nearEdge = 0, checked = 0, notes = 0;

  // Fit, at several widths and turns of the island.
  for (const width of WIDTHS) {
    const o = await open(browser, base, width);
    if (!o) { problem(`${width} px: the garden never got ready`); continue; }
    const { page, box, sky } = o;
    const bad = new Set();
    const home = page.url();
    // Covered plants too (spec 016): a "Coming soon" card must fit as well, and since spec 016's
    // props moved the notes inward, the covered seedling near the rim is what nears an edge.
    // 10 turns (was 6): spec 015's start angle needs a few more before a plant nears an edge.
    for (let step = 0; step < 10; step++) {
      if (page.url() !== home) { bad.add(`a tap opened ${new URL(page.url()).pathname} by itself`); break; }
      const visible = (await plants(page)).filter((p) => p.x > 4 && p.x < width - 4 && p.y > box.y && p.y < box.y + box.height);
      for (const p of visible) {
        if (page.url() !== home) break;
        await page.touchscreen.tap(p.x, p.y);
        await wait(300);
        const c = await card(page);
        if (!c) continue; // something was in front of it
        checked++;
        if (!p.covered) notes++;
        if (p.x < 100 || p.x > width - 100) nearEdge++;
        if (c.left < GUTTER - 0.5 || c.right > width - GUTTER + 0.5 || c.top < GUTTER - 0.5 || c.bottom > 800 - GUTTER + 0.5)
          bad.add(`card for the plant at ${Math.round(p.x)} px runs ${Math.round(c.left)}-${Math.round(c.right)} across, ${Math.round(c.top)}-${Math.round(c.bottom)} down`);
        await page.touchscreen.tap(sky.x, sky.y);
        await wait(300);
      }
      // Turn the island a little with a sideways swipe low on it.
      const y = box.y + box.height * 0.62;
      await page.touchscreen.touchStart(width * 0.3, y);
      for (let k = 1; k <= 5; k++) await page.touchscreen.touchMove(width * 0.3 + (width * 0.25 * k) / 5, y);
      await page.touchscreen.touchEnd();
      await wait(400);
    }
    console.log(`${width} px: ${bad.size ? [...bad].join("; ") : "every card on screen"}`);
    for (const b of bad) problem(`${width} px: ${b}`);
    await page.close();
  }
  console.log(`cards checked: ${checked} (${notes} for notes); plants within 100 px of an edge: ${nearEdge}`);
  if (!notes) problem("no card ever opened for a note plant");
  else if (!nearEdge) problem("control: no plant came near a screen edge, so the edge case wasn't tried");

  // Behaviour, at 390 px with the island still.
  const o = await open(browser, base, 390);
  if (!o) return problem("390 px: the garden never got ready");
  const { page, sky } = o;
  const home = page.url();
  await page.touchscreen.tap(sky.x, sky.y);
  await wait(300);
  if (await card(page)) problem("control: tapping empty sky opened a card");
  if (page.url() !== home) problem("control: tapping empty sky went somewhere");

  await page.goto(home); await waitForGarden(page);
  const all = await plants(page);
  const note = all.find((p) => !p.covered), covered = all.find((p) => p.covered);
  if (!note) return problem("no note plant to tap");
  await page.touchscreen.tap(note.x, note.y);
  await wait(2500);
  const c = await card(page);
  if (page.url() !== home) problem(`tapping a plant opened ${page.url()} by itself; the card should wait for "Read"`);
  else if (!c) problem("tapping a plant showed no card (or it closed by itself within 2.5 s)");
  else {
    console.log(`card: "${c.text}"`);
    if (c.href !== `/plants/${note.slug}/`) problem(`the card's "Read" link goes to ${c.href}, not /plants/${note.slug}/`);
    if (!c.text.toLowerCase().includes(note.stage)) problem(`the card doesn't show the stage (${note.stage})`);
    await page.touchscreen.tap(sky.x, sky.y);
    await wait(300);
    if (await card(page)) problem("a tap outside the card didn't close it");
    if (page.url() !== home) problem("a tap outside the card went somewhere");
    await page.touchscreen.tap(note.x, note.y);
    await wait(300);
    await page.touchscreen.tap(note.x, note.y);
    await wait(300);
    if (await card(page)) problem("tapping the same plant again didn't close its card");
    if (page.url() !== home) problem("tapping the same plant twice opened the note");
  }
  if (covered) {
    await page.touchscreen.tap(covered.x, covered.y);
    await wait(300);
    const cc = await card(page);
    if (!cc) problem("tapping the covered seedling showed no card");
    else {
      if (!/coming soon/i.test(cc.text)) problem("the covered seedling's card doesn't say Coming soon");
      if (cc.href || (await page.evaluate(() => !!document.querySelector("#garden-card a")))) problem("the covered seedling's card has a link");
    }
    await page.touchscreen.tap(sky.x, sky.y);
    await wait(300);
  }
  await page.touchscreen.tap(note.x, note.y);
  await wait(300);
  const link = await page.$("#garden-card a");
  if (!link) problem('no "Read" link to tap');
  else {
    await Promise.all([page.waitForNavigation({ timeout: 3000 }).catch(() => {}), link.tap()]);
    if (!page.url().includes(`/plants/${note.slug}/`)) problem(`tapping "Read" didn't open the plant's page (at ${page.url()})`);
  }
  await page.close();

  // Pausing, with normal motion: still while the card is open, turning once it closes.
  const m = await open(browser, base, 390, false);
  if (!m) return problem("motion: the garden never got ready");
  const angle = () => m.page.evaluate(() => window.__garden.state().angle);
  const p = (await plants(m.page)).find((q) => !q.covered && q.x > 20 && q.x < 370);
  if (!p) return problem("motion: no note plant in view");
  await m.page.touchscreen.tap(p.x, p.y);
  await wait(300);
  if (!(await card(m.page))) return problem("motion: tapping a plant showed no card");
  const a0 = await angle(); await wait(1000); const a1 = await angle();
  await m.page.touchscreen.tap(m.sky.x, m.sky.y);
  await wait(300);
  const a2 = await angle(); await wait(1000); const a3 = await angle();
  console.log(`motion: turn while open ${(a1 - a0).toFixed(3)} rad/s, after closing ${(a3 - a2).toFixed(3)} rad/s`);
  if (Math.abs(a1 - a0) > 0.01) problem("the island kept turning while a card was open");
  if (a3 - a2 < 0.02) problem("the island didn't turn again after the card closed");
  await m.page.close();
}, { passMessage: `phone cards fit at ${WIDTHS.join(", ")} px, wait for "Read", close on an outside or second tap, pause the island; covered seedling says Coming soon; empty-sky and edge controls caught` });
