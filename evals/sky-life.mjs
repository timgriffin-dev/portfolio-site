// E21: a plane in the sky, and no birds unless asked. Run after `npm run build`.
// - Within 10 s of the garden being ready the plane is in view (state().plane inside the garden
//   box), and no birds have flown: they only come out of a pulled cloud (E20).
// - Clicking the plane starts a trick (state().tricks goes up).
// E15 keeps the GPU budget.
// Control: clicking empty sky starts no trick.
// Uses window.__garden.state() -> { birds, plane: { x, y }, tricks, ... }, with ?eval.
import { LAPTOP, newPage, run, waitForGarden } from "./lib/browser.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.__garden.state());

async function open(browser, base, reducedMotion) {
  const page = await newPage(browser, { viewport: LAPTOP, reducedMotion });
  await page.goto(`${base}/?eval`);
  if (!(await waitForGarden(page))) return null;
  if (!(await page.evaluate(() => !!window.__garden?.state))) return "nohooks";
  return page;
}

await run("E21", async ({ browser, base, problem }) => {
  const page = await open(browser, base, false);
  if (!page) return problem("the garden never got ready");
  if (page === "nohooks") return problem("no state() hook to read the sky");
  const box = await (await page.$("#garden")).boundingBox();
  const inView = (p) => p && p.x > box.x + 20 && p.x < box.x + box.width - 20 && p.y > box.y + 20 && p.y < box.y + box.height - 20;
  let birds = 0, plane = false;
  for (let k = 0; k < 20; k++) {
    const s = await state(page);
    birds = Math.max(birds, s.birds ?? 0);
    if (inView(s.plane)) plane = true;
    await wait(500);
  }
  console.log(`in 10 s: plane in view: ${plane}; birds flown unasked: ${birds}`);
  if (birds > 0) problem("birds flew out of a cloud without anyone pulling it");
  if (!plane) return problem("the plane was never in view");

  // Control: clicking empty sky starts no trick.
  const t0 = (await state(page)).tricks ?? 0;
  await page.mouse.click(box.x + 10, box.y + box.height - 10);
  await wait(300);
  if (((await state(page)).tricks ?? 0) !== t0) problem("control: clicking empty sky started a trick");

  const at = (await state(page)).plane;
  await page.mouse.click(at.x, at.y);
  await wait(300);
  const t1 = (await state(page)).tricks ?? 0;
  console.log(`tricks: ${t0} -> ${t1}`);
  if (!(t1 > t0)) problem("clicking the plane didn't start a trick");
}, { passMessage: "the plane is in view within 10 s and does a trick when clicked; no birds unasked; empty-sky control caught" });
