// E44: the island and the link icons stand out, day and night (spec 009). Run after `npm run build`.
// For the GitHub and LinkedIn links (homepage and a note page) and the island home link (note
// page), by day and by night, and on the homepage also after the sun/moon switch (data-theme):
// at least 10% of each link's rendered pixels reach 3:1 against the page background (WCAG 1.4.11,
// non-text contrast). Pixels come from screenshots, so the check sees what is drawn, whatever
// colours the SVG uses.
// Controls: a pale green icon on cream, and an empty patch of page, both fail.
import { LAPTOP, contrast, grabClip, newPage, run } from "./lib/browser.mjs";
import { SOCIAL, notePaths } from "./lib/header.mjs";

const MIN = 3;
const SHARE = 0.1;
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);

async function share(page, rect) {
  const bg = rgb(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
  const px = await grabClip(page, rect);
  let n = 0;
  for (let i = 0; i < px.data.length; i += 4) if (contrast([px.data[i], px.data[i + 1], px.data[i + 2]], bg) >= MIN) n++;
  return n / (px.width * px.height);
}
async function rectOf(page, selector) {
  return page.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    e.scrollIntoView({ block: "center" });
    const r = e.getBoundingClientRect();
    // Puppeteer's screenshot clip is in page coordinates, so add the scroll.
    return r.width < 1 ? null : { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  }, selector);
}

await run("E44", async ({ browser, base, problem }) => {
  const ctrl = await newPage(browser);
  await ctrl.setContent(`<body style="margin:0;background:#faf8f3"><svg id="pale" width="40" height="40"><rect width="40" height="40" fill="#a6d94c"/></svg><div id="empty" style="width:40px;height:40px"></div></body>`);
  if ((await share(ctrl, await rectOf(ctrl, "#pale"))) >= SHARE) problem("control: a pale green icon on cream passed, so the check is broken");
  if ((await share(ctrl, await rectOf(ctrl, "#empty"))) >= SHARE) problem("control: an empty patch passed, so the check is broken");
  await ctrl.close();

  const note = notePaths()[0];
  const cases = [
    ["/", "light", null], ["/", "dark", null], ["/", "light", "dark"], ["/", "dark", "light"],
    [note, "light", null], [note, "dark", null],
  ];
  for (const [path, scheme, theme] of cases) {
    const at = `${path} ${scheme}${theme ? ` switched to ${theme}` : ""}`;
    const page = await newPage(browser, { viewport: LAPTOP, scheme, reducedMotion: true });
    await page.goto(`${base}${path}`, { waitUntil: "load" });
    if (theme) await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await new Promise((r) => setTimeout(r, theme ? 2000 : 300));
    const targets = SOCIAL.map((s) => [s.name, `a[href="${s.href}"]`]);
    if (path !== "/") targets.push(["island home link", 'a[href="/"]']);
    for (const [name, sel] of targets) {
      const rect = await rectOf(page, sel);
      if (!rect) { problem(`${at}: no ${name}`); continue; }
      const s = await share(page, rect);
      console.log(`${at} ${name}: ${(s * 100).toFixed(0)}% of pixels at >= ${MIN}:1`);
      if (s < SHARE) problem(`${at}: ${name} is faint (${(s * 100).toFixed(0)}% of pixels at >= ${MIN}:1, want >= ${SHARE * 100}%)`);
    }
    await page.close();
  }
}, { webgl: false, passMessage: "island and link icons reach 3:1 by day, by night and after the sun/moon switch; pale and empty controls caught" });
