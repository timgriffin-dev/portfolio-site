// E15: pretty stays light on the graphics card. Run after `npm run build`.
// Once ready, a frame takes <= 60 draw calls and <= 100,000 triangles on a laptop,
// <= 60 draw calls and <= 50,000 triangles at phone size (from Three.js's renderer.info).
// Control: the counts must be above 0, so a garden that drew nothing can't pass.
import { LAPTOP, PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";

const LIMITS = [["laptop", LAPTOP, 60, 100_000], ["phone", PHONE, 60, 50_000]];

await run("E15", async ({ browser, base, problem }) => {
  for (const [size, viewport, maxCalls, maxTris] of LIMITS) {
    const page = await newPage(browser, { viewport });
    await page.goto(`${base}/?eval`);
    if (!(await waitForGarden(page))) { problem(`${size}: #garden never reached data-state="ready"`); continue; }
    await new Promise((r) => setTimeout(r, 500));
    const s = await page.evaluate(() => window.__garden?.stats?.() ?? null);
    if (!s) { problem(`${size}: window.__garden.stats() isn't available with ?eval`); continue; }
    console.log(`${size}: ${s.calls} draw calls, ${s.triangles} triangles`);
    if (!(s.calls > 0 && s.triangles > 0)) problem(`${size} control: counts read 0, so nothing was measured`);
    if (s.calls > maxCalls) problem(`${size}: ${s.calls} draw calls > ${maxCalls}`);
    if (s.triangles > maxTris) problem(`${size}: ${s.triangles} triangles > ${maxTris}`);
    await page.close();
  }
}, { passMessage: "draw calls and triangles within budget on laptop and phone; counts above 0" });
