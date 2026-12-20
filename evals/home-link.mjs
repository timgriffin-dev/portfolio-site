// E43: the island takes you home from a note; the homepage keeps its name as it is (spec 009).
// Run after `npm run build`.
// Note pages (laptop and phone): the first link in the tab order goes to "/", shows no visible
// text (the island alone; the old "Tim Griffin" text link is gone), has an <svg> inside, an
// accessible name containing "Tim Griffin", is 24-48 px tall, sits top left (top < 120 px,
// left edge within 8 px of the content column), and clicking it opens the homepage.
// Homepage: the h1 reads "Tim Griffin", nothing drawn beside it (no svg or img in .intro), and
// no link to "/" above the garden.
// Controls: the svg search finds the svg inside the note list's plant icons on the homepage;
// a text link fixture reads as showing text.
import { LAPTOP, PHONE, newPage, run } from "./lib/browser.mjs";
import { accessibleName, notePaths } from "./lib/header.mjs";

await run("E43", async ({ browser, base, problem }) => {
  const ctrl = await newPage(browser);
  await ctrl.setContent(`<a href="/">Tim Griffin</a>`);
  if ((await ctrl.$eval("a", (a) => a.innerText.trim())) === "") problem("control: a text link reads as showing no text");
  await ctrl.close();

  for (const path of notePaths()) {
    for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
      const at = `${path} (${size})`;
      const page = await newPage(browser, { viewport });
      await page.goto(`${base}${path}`, { waitUntil: "load" });
      const handle = await page.evaluateHandle(() => [...document.querySelectorAll("a[href]")].find((a) => a.tabIndex >= 0) ?? null);
      const info = await handle.evaluate((a) => {
        if (!a) return null;
        const r = a.getBoundingClientRect();
        const m = document.querySelector("main");
        const left = m.getBoundingClientRect().left + parseFloat(getComputedStyle(m).paddingLeft);
        return { href: a.getAttribute("href"), text: a.innerText.trim(), svg: !!a.querySelector("svg"), top: r.top, height: r.height, left: r.left, column: left };
      });
      if (!info) { problem(`${at}: no links`); await page.close(); continue; }
      if (info.href !== "/") problem(`${at}: first link goes to ${info.href}, want "/"`);
      else {
        if (info.text) problem(`${at}: home link shows text "${info.text}" (want the island alone)`);
        if (!info.svg) problem(`${at}: home link has no svg mark`);
        const name = await accessibleName(page, handle);
        if (!/tim griffin/i.test(name)) problem(`${at}: home link's accessible name is "${name}" (want it to say Tim Griffin)`);
        if (info.height < 24 || info.height > 48) problem(`${at}: home link is ${Math.round(info.height)} px tall (want 24-48)`);
        if (info.top > 120) problem(`${at}: home link is ${Math.round(info.top)} px down (want top left)`);
        if (Math.abs(info.left - info.column) > 8) problem(`${at}: home link starts at x ${Math.round(info.left)}, column at ${Math.round(info.column)}`);
        if (size === "laptop") {
          await Promise.all([page.waitForNavigation({ waitUntil: "load" }), handle.click()]);
          if (new URL(page.url()).pathname !== "/") problem(`${at}: clicking it opened ${page.url()}`);
        }
      }
      await page.close();
    }
  }

  const home = await newPage(browser);
  await home.goto(`${base}/`, { waitUntil: "load" });
  const h = await home.evaluate(() => {
    const garden = document.querySelector("#garden")?.getBoundingClientRect();
    return {
      h1: document.querySelector(".intro h1")?.innerText.trim(),
      drawn: document.querySelectorAll(".intro svg, .intro img").length,
      controlSvgs: document.querySelectorAll(".note-list svg").length,
      homeLinksAbove: [...document.querySelectorAll('a[href="/"]')].filter((a) => { const r = a.getBoundingClientRect(); return garden && !a.closest("#garden") && r.width > 0 && r.bottom <= garden.top + 1; }).length,
    };
  });
  if (h.controlSvgs === 0) problem("control: the svg search found no plant icons in the note list, so it's broken");
  if (!/^tim griffin$/i.test(h.h1 ?? "")) problem(`homepage h1 reads "${h.h1}"`);
  if (h.drawn) problem(`homepage: ${h.drawn} mark(s) beside the name in the sky (want none)`);
  if (h.homeLinksAbove) problem("homepage: a home link above the garden (want no site header)");
  await home.close();
}, { webgl: false, passMessage: "note pages: island-only home link, named, top left, opens /; homepage name unchanged; controls caught" });
