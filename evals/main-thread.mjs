// E16: the garden doesn't block the page. Run after `npm run build`.
// On a phone-sized page with the CPU slowed 4x, from loading the page until 3 s after the garden
// is ready (so the animation is included): no single task over 100 ms, and total blocking time
// (the part of each task over 50 ms, added up) at most 150 ms.
// Why: Lighthouse (E5) has no GPU, so it scores the list fallback, not the garden. This keeps a
// speed guardrail on the garden itself.
// Control: a fixture that blocks for 200 ms must fail the same check.
import { PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";

// 100 ms again (Tim, 2026-12-04, spec 006, issue #15). It was loosened to 150 ms in spec 002 for
// a shader-compiling freeze; that's fixed (the longest task is now about 70 ms).
const MAX_TASK = 100;
const MAX_TBT = 150;

async function measure(browser, url) {
  const page = await newPage(browser, { viewport: PHONE });
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluateOnNewDocument(() => {
    window.__tasks = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__tasks.push(e.duration)))
      .observe({ type: "longtask", buffered: true });
  });
  await page.goto(url);
  const ready = await waitForGarden(page, "ready", 30000);
  await new Promise((r) => setTimeout(r, 3000));
  const tasks = await page.evaluate(() => window.__tasks);
  await page.close();
  const longest = Math.round(Math.max(0, ...tasks));
  const tbt = Math.round(tasks.reduce((n, d) => n + Math.max(0, d - 50), 0));
  return { ready, longest, tbt, ok: longest <= MAX_TASK && tbt <= MAX_TBT };
}

await run("E16", async ({ browser, base, problem }) => {
  const control = await measure(browser, `${base}/__fixtures/busy.html`);
  if (control.ok) problem(`control: a 200 ms block wasn't caught (longest ${control.longest} ms), so the check is broken`);

  const g = await measure(browser, `${base}/?eval`);
  console.log(`garden: longest task ${g.longest} ms, total blocking ${g.tbt} ms (4x slower CPU)`);
  if (!g.ready) return problem('#garden never reached data-state="ready"');
  if (g.longest > MAX_TASK) problem(`longest task ${g.longest} ms > ${MAX_TASK} ms`);
  if (g.tbt > MAX_TBT) problem(`total blocking ${g.tbt} ms > ${MAX_TBT} ms`);
}, { passMessage: `no task over ${MAX_TASK} ms and total blocking <= ${MAX_TBT} ms with a 4x slower CPU; 200 ms control caught` });
