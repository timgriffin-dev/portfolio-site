// E13: motion is calm and can be turned off. Run after `npm run build`.
// Two frames a second apart differ normally (it turns) and with "reduce motion" set (spec 014: the
// slow turn stays), and are the same with ?eval&still.
// Control: two frames of a moving fixture differ, so the frame comparison can see motion.
import { LAPTOP, diffShare, grab, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MOVING = 0.005; // share of pixels that must change in a second when motion is on
const STILL = 0.0005; // most that may change with ?eval&still (allows a stray pixel)
const pct = (d) => `${(d * 100).toFixed(2)}%`;
const twoFrames = async (page) => {
  const a = await grab(page);
  await new Promise((r) => setTimeout(r, 1000));
  return [a, await grab(page)];
};

await run("E13", async ({ browser, base, problem }) => {
  const ctrl = await newPage(browser);
  await ctrl.goto(`${base}/__fixtures/garden-moving.html`);
  const [c1, c2] = await twoFrames(ctrl);
  if (!c1 || !(diffShare(c1, c2) >= MOVING)) problem("control: the moving fixture's frames look the same, so the comparison is broken");
  await ctrl.close();

  for (const [name, reducedMotion, query] of [["normal motion", false, "?eval"], ["reduce motion", true, "?eval"], ["?eval&still", false, "?eval&still"]]) {
    const page = await newPage(browser, { viewport: LAPTOP, reducedMotion });
    await page.goto(`${base}/${query}`);
    if (!(await waitForGarden(page))) { problem(`${name}: #garden never reached data-state="ready"`); continue; }
    const [a, b] = await twoFrames(page);
    if (!a || !b) { problem(`${name}: no canvas`); continue; }
    const d = diffShare(a, b);
    console.log(`${name}: ${pct(d)} of pixels changed in 1 s`);
    const still = query.includes("still");
    if (!still && d < MOVING) problem(`${name}: nothing moved (${pct(d)} changed, need >= ${pct(MOVING)})`);
    if (still && d > STILL) problem(`${name}: it still moves (${pct(d)} changed, allow <= ${pct(STILL)})`);
    await page.close();
  }
}, { passMessage: "moves normally and with reduce motion (the slow turn), still with ?eval&still; moving control caught" });
