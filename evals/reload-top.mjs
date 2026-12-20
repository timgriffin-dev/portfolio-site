// E48: the homepage starts at the top however it's loaded (issue #32). Run after `npm run build`.
// Tim (2026-12-05, iPhone, Brave): loading from the address bar looks right, but pull-to-refresh
// leaves the whole page, name, garden and notes list alike, about 70 pt higher, with the name
// almost touching the clock. Everything moving together means the page is scrolled: the browser
// restored a scroll offset on reload.
// Checks, at phone size (390 x 800, touch):
// - a fresh load: scrollY is 0 and the name starts at least 48 px down (E22's line, clear of the
//   clock), 1.5 s after load;
// - a reload from 70 px scrolled (what the pull left behind): the same, scrollY 0 and the name at
//   least 48 px down, at load and 1.5 s after.
// Control: a note page (no scripts, so the browser's own scroll restoring) scrolled 70 px and
// reloaded comes back scrolled, so this browser does restore scroll on reload and the homepage
// check isn't passing by accident.
import { newPage, run } from "./lib/browser.mjs";

const PHONE = { width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SCROLL = 70;
const MIN_NAME = 48;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const where = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  const h = document.querySelector(".intro h1");
  return { scrollY: Math.round(scrollY), name: h ? Math.round(h.getBoundingClientRect().top) : null };
});

function check(label, r, problem) {
  console.log(`${label}: scrollY ${r.scrollY}, name ${r.name} px from the top`);
  if (r.scrollY !== 0) problem(`${label}: the page starts scrolled ${r.scrollY} px, not at the top`);
  if (r.name === null) problem(`${label}: no name found`);
  else if (r.name < MIN_NAME) problem(`${label}: the name is ${r.name} px from the top (at least ${MIN_NAME}, clear of the clock)`);
}

await run("E48", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: PHONE });
  await page.goto(`${base}/`, { waitUntil: "load" });
  await wait(1500);
  check("fresh load", await where(page), problem);

  await page.evaluate((y) => scrollTo(0, y), SCROLL);
  await wait(300);
  await page.reload({ waitUntil: "load" });
  check("reload from scrolled, at load", await where(page), problem);
  await wait(1500);
  check("reload from scrolled, 1.5 s after", await where(page), problem);
  await page.close();

  // Control: a note page's reload keeps the browser's own scroll restoring.
  const note = await newPage(browser, { viewport: PHONE });
  await note.goto(`${base}/`);
  const href = await note.evaluate(() => document.querySelector(".note-list a")?.getAttribute("href"));
  if (!href) return problem("control: no note link on the homepage");
  await note.goto(`${base}${href}`, { waitUntil: "load" });
  const tall = await note.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  if (tall < SCROLL) return problem(`control: the note page is too short to scroll ${SCROLL} px`);
  await note.evaluate((y) => scrollTo(0, y), SCROLL);
  await wait(300);
  await note.reload({ waitUntil: "load" });
  await wait(1500);
  const y = await note.evaluate(() => Math.round(scrollY));
  console.log(`control: note page reloaded from ${SCROLL} px comes back at ${y} px`);
  if (y < SCROLL / 2) problem(`control: a note page reloaded from ${SCROLL} px came back at ${y} px; this browser doesn't restore scroll, so the reload check proves nothing`);
  await note.close();
}, { webgl: false, passMessage: `the homepage starts at the top (scrollY 0, name at least ${MIN_NAME} px down) on a fresh load and a reload from ${SCROLL} px scrolled; note-page control restores scroll` });
