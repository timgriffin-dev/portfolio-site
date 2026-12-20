// E38 (spec 008, #18): the first flock doesn't stutter. Run after `npm run build`.
// Spec 007 compiles the birds' shader only after the garden has faded in. The earliest a long
// hold can let birds out is 1.25 s after a press made the moment the garden is ready, so: on a
// phone, CPU slowed 4x (as E16), a cloud is pressed as soon as #garden is ready and held 1.3 s;
// from the press until 2 s after letting go, no task over 100 ms and total blocking <= 150 ms.
// At least one flock must come out in that window (today, without the hold rule, it tries up to
// 5 holds; a run with no flock measured nothing and fails).
// Control: a 200 ms block made in the page during a measured window is caught.
import { PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";
import { counts, pickCloud, pull, state, wait } from "./lib/sky.mjs";

const MAX_TASK = 100, MAX_TBT = 150;

async function open(browser, url) {
  const page = await newPage(browser, { viewport: PHONE });
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluateOnNewDocument(() => {
    window.__tasks = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__tasks.push({ at: e.startTime, d: e.duration })))
      .observe({ type: "longtask", buffered: true });
  });
  await page.goto(url);
  return page;
}

const since = (page, t) => page.evaluate((t) => window.__tasks.filter((x) => x.at + x.d >= t).map((x) => x.d), t);
const summary = (ds) => ({ longest: Math.round(Math.max(0, ...ds)), tbt: Math.round(ds.reduce((n, d) => n + Math.max(0, d - 50), 0)) });

await run("E38", async ({ browser, base, problem }) => {
  const page = await open(browser, `${base}/?eval&seed=1`);
  if (!(await waitForGarden(page, "ready", 30000))) return problem('#garden never reached data-state="ready"');
  const box = await (await page.$("#garden")).boundingBox();
  const t0 = await page.evaluate(() => performance.now());
  let flock = false, tries = 0;
  for (; tries < 5 && !flock; tries++) {
    const c = await pickCloud(page, box);
    if (!c) { problem("no cloud in view to hold"); break; }
    const before = await counts(page);
    await pull(page, c, 1300, { touch: true });
    await wait(200);
    flock = before ? (await counts(page)).launches > before.launches : (await state(page)).birds > 0;
  }
  await wait(1800);
  const g = summary(await since(page, t0));
  console.log(`first flock after ${tries} hold(s): longest task ${g.longest} ms, total blocking ${g.tbt} ms (4x slower CPU)`);
  if (!flock) problem(`no birds came out in ${tries} holds, so the first flock wasn't measured`);
  if (g.longest > MAX_TASK) problem(`longest task ${g.longest} ms > ${MAX_TASK} ms around the first flock`);
  if (g.tbt > MAX_TBT) problem(`total blocking ${g.tbt} ms > ${MAX_TBT} ms around the first flock`);

  // Control: the same window catches a 200 ms block.
  const t1 = await page.evaluate(() => performance.now());
  // (Made in a timer: a block inside DevTools' own evaluate isn't reported as a long task.)
  await page.evaluate(() => setTimeout(() => { const e = performance.now() + 200; while (performance.now() < e); }, 0));
  await wait(500);
  const c = summary(await since(page, t1));
  if (c.longest <= MAX_TASK) problem(`control: a 200 ms block wasn't caught (longest ${c.longest} ms)`);
  await page.close();
}, { passMessage: `first flock right after ready: no task over ${MAX_TASK} ms, total blocking <= ${MAX_TBT} ms (4x slower CPU); 200 ms control caught` });
