// E32: on phones the name sits higher (spec 006, issue #20). Run after `npm run build`.
// Tim (2026-12-05): the name is "a little too low" on his iPhone. At 360, 375, 390 and 430 px
// wide, the h1's top is at most 56 px from the top of the page. E22 keeps it at least 48 px down,
// clear of an iPhone's clock.
// Control: the h1 and the garden box are found and the h1 lies inside the box, so a top of 0
// (nothing found) can't pass.
import { newPage, run } from "./lib/browser.mjs";

const WIDTHS = [360, 375, 390, 430];
const MAX_TOP = 56;

await run("E32", async ({ browser, base, problem }) => {
  for (const width of WIDTHS) {
    const page = await newPage(browser, { viewport: { width, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
    await page.goto(`${base}/`);
    const r = await page.evaluate(async () => {
      await document.fonts.ready;
      const h = document.querySelector(".intro h1"), g = document.getElementById("garden");
      if (!h || !g) return null;
      const hb = h.getBoundingClientRect(), gb = g.getBoundingClientRect();
      return { top: hb.top + scrollY, inside: hb.top >= gb.top && hb.bottom <= gb.bottom && hb.height > 0 };
    });
    await page.close();
    if (!r || !r.inside) { problem(`${width} px: control: the name or the garden box wasn't found`); continue; }
    console.log(`${width} px: name starts ${Math.round(r.top)} px down`);
    if (r.top > MAX_TOP) problem(`${width} px: the name starts ${Math.round(r.top)} px down (max ${MAX_TOP})`);
  }
}, { webgl: false, passMessage: `the name starts at most ${MAX_TOP} px down at ${WIDTHS.join(", ")} px` });
