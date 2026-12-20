// E20: letting go of a cloud sometimes lets a flock of birds out. Run after `npm run build`.
// In up to 40 tugs of a cloud, at least one lets birds out (state().birds > 0) and at least one
// doesn't: sometimes, never every time. (Spec 008 made short pulls 1 in 5, so 12 tugs would miss a
// flock about 7% of the time; 40 miss one about 0.01% of the time. E37 checks the rate itself.)
// - A cloud hidden behind the island can't be grabbed: dragging the island there turns the island
//   and lets no birds out, over several drags (Tim saw birds "from nowhere", 2026-12-04: drags on
//   the island grabbed clouds drifting behind it).
// Control: tapping empty sky lets no birds out.
// Uses window.__garden.clouds() and .state() -> { birds, ... }, with ?eval.
import { LAPTOP, newPage, run, waitForGarden } from "./lib/browser.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.__garden.state());

async function tug(page, c) {
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  for (let k = 1; k <= 6; k++) await page.mouse.move(c.x + k * 10, c.y);
  await page.mouse.up();
}

await run("E20", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/?eval`);
  if (!(await waitForGarden(page))) return problem("the garden never got ready");
  if (!(await page.evaluate(() => !!(window.__garden?.clouds && window.__garden?.state)))) return problem("no clouds() or state() hook");
  const box = await (await page.$("#garden")).boundingBox();

  await page.mouse.click(box.x + 10, box.y + box.height - 10);
  await wait(300);
  if ((await state(page)).birds > 0) problem("control: tapping empty sky let birds out");

  let flocks = 0, quiet = 0;
  for (let n = 0; n < 40 && !(flocks >= 1 && quiet >= 1); n++) {
    const c = (await page.evaluate(() => window.__garden.clouds()))
      .find((c) => c.x > box.x + 60 && c.x < box.x + box.width - 140 && c.y > box.y + 10 && c.y < box.y + box.height * 0.6);
    if (!c) { problem("no cloud in view to tug"); break; }
    await tug(page, c);
    await wait(250);
    if ((await state(page)).birds > 0) {
      flocks++;
      for (let k = 0; k < 40 && (await state(page)).birds > 0; k++) await wait(300); // let them fly off
    } else quiet++;
  }
  console.log(`tugs: ${flocks} let birds out, ${quiet} didn't`);
  if (flocks < 1) problem("no birds came out in 40 tugs");
  if (quiet < 1) problem("birds came out every time (should be only sometimes)");
  await page.close();

  // A cloud parked right behind the island (parked again before each drag, as clouds drift).
  const still = await newPage(browser, { viewport: LAPTOP });
  await still.goto(`${base}/?eval`);
  await waitForGarden(still);
  let turned = 0, birdsFromHidden = 0;
  for (let n = 0; n < 4; n++) {
    await still.evaluate(() => window.__garden.placeCloud(0, 0, -2.4, -9));
    const behind = (await still.evaluate(() => window.__garden.clouds()))[0];
    const a0 = (await state(still)).angle;
    await tug(still, behind);
    await wait(250);
    if ((await state(still)).birds > 0) birdsFromHidden++;
    if (Math.abs((await state(still)).angle - a0) > 0.05) turned++; // a 60 px drag turns it ~0.2
    await wait(1200);
  }
  console.log(`cloud behind the island: ${turned} of 4 drags turned the island, ${birdsFromHidden} let birds out`);
  if (birdsFromHidden) problem(`a cloud hidden behind the island let birds out (${birdsFromHidden} of 4 drags on the island)`);
  if (turned < 4) problem(`dragging the island over a hidden cloud didn't turn it (${turned} of 4)`);
}, { passMessage: "tugged clouds sometimes let birds out, not every time; a cloud behind the island can't be grabbed; empty-sky control caught" });
