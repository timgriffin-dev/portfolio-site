// E30: playing with the sky doesn't pause the garden (spec 006, issue #17). Run after `npm run build`.
// With normal motion, on a laptop (mouse) and a phone (touch), the island's slow turn is measured
// idle for 1 s (the baseline), then:
// - while a cloud is held and pulled for about 1 s, the island turns at least half the baseline;
// - while the plane is pressed for 0.8 s (and after letting go, a trick starts), the same.
// A mis-aimed press (on the island or empty sky) can only make this fail, never pass, since today
// every press stops the turn.
// Control: pressing and holding still on the island's own ground (no plant under it) does stop
// the turn (under 20% of the baseline), so the check can see a pause. Holding the island is meant
// to stop it; so is hovering a plant (spec 002) and a phone tap on a plant (spec 003, E25).
// Uses window.__garden.clouds(), .plants() and .state() -> { angle, tricks, plane }, with ?eval.
import { LAPTOP, PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MIN_SHARE = 0.5; // of the idle turn, while playing
const MAX_CONTROL = 0.2; // of the idle turn, while holding the island still
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.__garden.state());

// How far the island turns (radians per second) while `during` runs.
async function turnRate(page, during) {
  const a0 = (await state(page)).angle, t0 = Date.now();
  await during();
  const a1 = (await state(page)).angle;
  return (a1 - a0) / ((Date.now() - t0) / 1000);
}

function pointer(page, touch) {
  return touch
    ? { down: (x, y) => page.touchscreen.touchStart(x, y), move: (x, y) => page.touchscreen.touchMove(x, y), up: () => page.touchscreen.touchEnd() }
    : { down: async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); }, move: (x, y) => page.mouse.move(x, y), up: () => page.mouse.up() };
}

await run("E30", async ({ browser, base, problem }) => {
  for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
    const page = await newPage(browser, { viewport });
    await page.goto(`${base}/?eval`);
    if (!(await waitForGarden(page))) { problem(`${size}: the garden never got ready`); continue; }
    if (!(await page.evaluate(() => !!(window.__garden?.state && window.__garden?.clouds)))) { problem(`${size}: no state()/clouds() hooks`); continue; }
    const box = await (await page.$("#garden")).boundingBox();
    const p = pointer(page, size === "phone");
    if (size === "laptop") await page.mouse.move(box.x + 5, box.y + box.height - 5); // off the island, no hover

    const idle = await turnRate(page, () => wait(1000));
    console.log(`${size}: idle turn ${idle.toFixed(3)} rad/s`);
    if (!(idle > 0.03)) { problem(`${size}: the island isn't turning on its own (${idle.toFixed(3)} rad/s)`); await page.close(); continue; }

    // A cloud high in the sky, in view, clear of the island.
    const clouds = await page.evaluate(() => window.__garden.clouds());
    const cloud = clouds
      .filter((c) => c.x > box.x + 20 && c.x < box.x + box.width - 20 && c.y > box.y + 20 && c.y < box.y + box.height * 0.4)
      .sort((a, b) => a.y - b.y)[0];
    if (!cloud) problem(`${size}: no cloud in view to pull`);
    else {
      const held = await turnRate(page, async () => {
        await p.down(cloud.x, cloud.y);
        for (let k = 1; k <= 10; k++) { await p.move(cloud.x + 3 * k, cloud.y + k); await wait(100); }
      });
      await p.up();
      console.log(`${size}: holding a cloud, turn ${held.toFixed(3)} rad/s (${Math.round((held / idle) * 100)}% of idle)`);
      if (held < MIN_SHARE * idle) problem(`${size}: pulling a cloud paused the garden (turned ${Math.round((held / idle) * 100)}% of idle, need >= ${MIN_SHARE * 100}%)`);
      await wait(1500);
    }

    // The plane.
    const t0 = (await state(page)).tricks;
    const at = (await state(page)).plane;
    const pressed = await turnRate(page, async () => { await p.down(at.x, at.y); await wait(800); });
    await p.up();
    await wait(200);
    const tricked = (await state(page)).tricks > t0;
    console.log(`${size}: pressing the plane, turn ${pressed.toFixed(3)} rad/s (${Math.round((pressed / idle) * 100)}% of idle); trick started: ${tricked}`);
    if (!tricked) problem(`${size}: the press missed the plane (no trick), so this measured nothing`);
    else if (pressed < MIN_SHARE * idle) problem(`${size}: pressing the plane paused the garden (turned ${Math.round((pressed / idle) * 100)}% of idle, need >= ${MIN_SHARE * 100}%)`);
    await wait(1500);

    // Control: hold still on the island's ground, away from every plant.
    const plants = await page.evaluate(() => window.__garden.plants());
    const spots = [];
    for (let fx = 0.3; fx <= 0.7; fx += 0.05) for (let fy = 0.6; fy <= 0.8; fy += 0.05) spots.push({ x: box.x + box.width * fx, y: box.y + box.height * fy });
    const ground = spots.find((s) => plants.every((q) => Math.hypot(q.x - s.x, q.y - s.y) > 60));
    if (!ground) problem(`${size}: control: no spot on the island clear of plants`);
    else {
      const still = await turnRate(page, async () => { await p.down(ground.x, ground.y); await wait(800); });
      await p.up();
      console.log(`${size}: control, holding the island still, turn ${still.toFixed(3)} rad/s`);
      if (Math.abs(still) > MAX_CONTROL * idle) problem(`${size}: control: holding the island still didn't stop it, so the check can't see a pause`);
    }
    if (page.errors.length) problem(`${size}: console errors: ${page.errors.join(" | ")}`);
    await page.close();
  }
}, { passMessage: "the island keeps turning while a cloud is pulled or the plane pressed, laptop and phone; holding-the-island control stops it" });
