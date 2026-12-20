// E27: the notes list is readable, day and night (spec 004). Run after `npm run build`.
// Link, description, stage label and footer text each reach 4.5:1 (WCAG AA) against the page
// background, by day and by night. Colours are read from the browser's computed styles.
// Control: a pale pair (light green on cream) must fail the same check.
import { LAPTOP, contrast, newPage, run } from "./lib/browser.mjs";

const MIN = 4.5;
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);

await run("E27", async ({ browser, base, problem }) => {
  if (contrast([166, 217, 76], [250, 248, 243]) >= MIN) problem("control: light green on cream passed, so the check is broken");
  for (const scheme of ["light", "dark"]) {
    const page = await newPage(browser, { viewport: LAPTOP, scheme });
    await page.goto(`${base}/`);
    const c = await page.evaluate(() => {
      const col = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).color : null; };
      return {
        bg: getComputedStyle(document.body).backgroundColor,
        link: col(".note-list li a"), description: col(".note-list li p"),
        stage: col(".note-list li .stage"), footer: col(".site-footer"),
      };
    });
    for (const [name, colour] of Object.entries(c)) {
      if (name === "bg") continue;
      if (!colour) { problem(`${scheme}: no ${name} on the page`); continue; }
      const ratio = contrast(rgb(colour), rgb(c.bg));
      console.log(`${scheme} ${name}: ${ratio.toFixed(2)}:1`);
      if (ratio < MIN) problem(`${scheme}: ${name} is hard to read (${ratio.toFixed(2)}:1, need >= ${MIN}:1)`);
    }
    await page.close();
  }
}, { passMessage: "link, description, stage and footer reach WCAG AA by day and night; pale-pair control caught" });
