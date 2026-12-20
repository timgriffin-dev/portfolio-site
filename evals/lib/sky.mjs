// Helpers for the cloud-and-birds evals (spec 008): find a cloud, pull it for a set time, count flocks.
// Uses window.__garden.clouds() and .state() (with ?eval). Spec 008 adds to state():
//   launches: flocks let out so far; pulls: clouds let go so far (each grab-and-release of a cloud).
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const state = (page) => page.evaluate(() => window.__garden.state());

// A cloud well inside the garden box, clear of the island (as E20 picks them; phones, as E30).
// On a phone few clouds are in view at once and they drift off, so the high cloud is parked back in
// view first (placeCloud, as E20 does; its start is x 6.5, at the right edge on a phone).
export async function pickCloud(page, box) {
  const narrow = box.width < 600;
  if (narrow) await page.evaluate(() => window.__garden.placeCloud(1, 3, 0.6, -8));
  const left = narrow ? 20 : 60, right = narrow ? 20 : 140, low = narrow ? 0.4 : 0.6;
  return (await page.evaluate(() => window.__garden.clouds()))
    .filter((c) => c.x > box.x + left && c.x < box.x + box.width - right && c.y > box.y + 10 && c.y < box.y + box.height * low)
    .sort((a, b) => a.y - b.y)[0];
}

export function pointer(page, touch) {
  return touch
    ? { down: (x, y) => page.touchscreen.touchStart(x, y), move: (x, y) => page.touchscreen.touchMove(x, y), up: () => page.touchscreen.touchEnd() }
    : { down: async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); }, move: (x, y) => page.mouse.move(x, y), up: () => page.mouse.up() };
}

// Press the cloud, pull it 60 px sideways, keep holding until `holdMs` after the press, let go.
// Returns how long the press lasted by the page's own clock (pointerdown to pointerup).
export async function pull(page, c, holdMs, { touch = false } = {}) {
  const p = pointer(page, touch);
  await page.evaluate(() => {
    const el = document.querySelector("#garden canvas");
    window.__press = { down: 0, up: 0 };
    el.addEventListener("pointerdown", () => (window.__press.down = performance.now()), { once: true, capture: true });
    el.addEventListener("pointerup", () => (window.__press.up = performance.now()), { once: true, capture: true });
  });
  const t0 = Date.now();
  await p.down(c.x, c.y);
  for (let k = 1; k <= 6; k++) await p.move(c.x + k * 10, c.y);
  const left = holdMs - (Date.now() - t0);
  if (left > 0) await wait(left);
  await p.up();
  return page.evaluate(() => Math.round(window.__press.up - window.__press.down));
}

// The hooks spec 008 adds, or null where they're missing (today).
export async function counts(page) {
  const s = await state(page);
  return typeof s.launches === "number" && typeof s.pulls === "number" ? { launches: s.launches, pulls: s.pulls } : null;
}

// Without the counters (today), a flock is seen as birds in the air right after letting go.
// Waits for them to fly off first, so the next flock can be told apart. Returns whether one came out.
export async function sawFlock(page) {
  await wait(250);
  if (!((await state(page)).birds > 0)) return false;
  for (let k = 0; k < 40 && (await state(page)).birds > 0; k++) await wait(300);
  return true;
}

export { wait };
