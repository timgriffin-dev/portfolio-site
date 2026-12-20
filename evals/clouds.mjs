// E19: clouds stretch when pulled and spring back. Run after `npm run build`.
// With ?eval&still (so the island doesn't turn and clouds don't drift):
// - dragging a cloud 100 px changes >= 1% of the garden's pixels while held, and doesn't turn
//   the island;
// - 1.5 s after letting go, the garden matches the picture from before (<= 0.5% differ).
// Control: the same drag starting on the island does turn it.
// Uses window.__garden.clouds() -> [{x, y}] and .state() -> { angle, ... }, with ?eval.
import { LAPTOP, diffShare, grab, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MIN_STRETCH = 0.005; // an unstretched cloud changes 0%; a far cloud pulled 100 px changes ~0.8%
const MAX_LEFT = 0.005;
const pct = (d) => `${(d * 100).toFixed(2)}%`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function drag(page, x, y, dx) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(x + (dx * k) / 10, y);
  await wait(300);
}

await run("E19", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/?eval&still`);
  if (!(await waitForGarden(page))) return problem("the garden never got ready");
  const hooks = await page.evaluate(() => !!(window.__garden?.clouds && window.__garden?.state));
  if (!hooks) return problem("no clouds() or state() hook to find the clouds");
  const box = await (await page.$("#garden")).boundingBox();
  const inside = (c) => c.x > box.x + 40 && c.x < box.x + box.width - 140 && c.y > box.y + 20 && c.y < box.y + box.height - 20;
  const cloud = (await page.evaluate(() => window.__garden.clouds())).find(inside);
  if (!cloud) return problem("no cloud fully in view to pull");

  const before = await grab(page, "#garden");
  const aBefore = (await page.evaluate(() => window.__garden.state())).angle;
  await drag(page, cloud.x, cloud.y, 100);
  const held = await grab(page, "#garden");
  const a2 = (await page.evaluate(() => window.__garden.state())).angle;
  await page.mouse.up();
  const stretch = diffShare(before, held);
  console.log(`while pulled: ${pct(stretch)} of the garden changed`);
  if (stretch < MIN_STRETCH) problem(`pulling a cloud barely changed anything (${pct(stretch)}, need >= ${pct(MIN_STRETCH)})`);
  if (Math.abs(a2 - aBefore) > 0.001) problem("pulling a cloud turned the island");
  await wait(1500);
  const left = diffShare(before, await grab(page, "#garden"));
  console.log(`1.5 s after letting go: ${pct(left)} differ from before`);
  if (left > MAX_LEFT) problem(`the cloud didn't spring back (${pct(left)} still differ, max ${pct(MAX_LEFT)})`);
  // Control (last, so the island's glide can't disturb the cloud test): a drag on the island turns it.
  const a0 = (await page.evaluate(() => window.__garden.state())).angle;
  await drag(page, box.x + box.width / 2, box.y + box.height * 0.45, 100);
  await page.mouse.up();
  await wait(1500);
  const a1 = (await page.evaluate(() => window.__garden.state())).angle;
  if (Math.abs(a1 - a0) < 0.05) problem("control: dragging the island didn't turn it, so 'didn't turn' proves nothing");

  if (page.errors.length) problem(`console errors: ${page.errors.join(" | ")}`);
}, { passMessage: "a pulled cloud stretches without turning the island and springs back; island-drag control turns it" });
