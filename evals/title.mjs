// E22: the name is in the sky, once (spec 003). Run after `npm run build`.
// On the homepage, at laptop and phone size:
// - exactly one h1, saying "Tim Griffin", and the tagline ("Software engineer..."), both visible
//   and inside the garden box's top half;
// - neither inside the screen-reader-hidden garden (aria-hidden);
// - no other visible "Tim Griffin" text above the bottom of the garden (no duplicate name);
// - at phone size, the name starts at least 48 px from the top of the page, clear of an iPhone's
//   clock and status bar (Tim saw them overlap, 2026-12-04).
// A note page still has its "Tim Griffin" link home.
// Control: the note page's h1 is found and is the note's title, so the h1 search works.
import { LAPTOP, PHONE, newPage, run } from "./lib/browser.mjs";

await run("E22", async ({ browser, base, problem }) => {
  for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
    const page = await newPage(browser, { viewport });
    await page.goto(`${base}/`);
    const r = await page.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; };
      const garden = document.getElementById("garden");
      const g = garden && box(garden);
      const h1s = [...document.querySelectorAll("h1")];
      const tagline = [...document.querySelectorAll("p")].find((p) => p.textContent.trim().startsWith("Software engineer"));
      const inside = (b) => g && b.x >= g.x - 1 && b.right <= g.right + 1 && b.y >= g.y - 1 && b.bottom <= g.y + g.h / 2 + 1 && b.w > 0;
      const hidden = (el) => !!el.closest('[aria-hidden="true"]');
      // Other visible elements whose own text is just the name, above the garden's bottom.
      const dupes = [...document.body.querySelectorAll("*")].filter((el) =>
        !h1s.includes(el) && el.children.length === 0 && el.textContent.trim() === "Tim Griffin" &&
        el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== "hidden" &&
        el.getBoundingClientRect().top < (g ? g.bottom : Infinity)).length;
      return {
        h1Count: h1s.length, h1Text: h1s[0]?.textContent.trim(),
        h1Inside: h1s[0] ? inside(box(h1s[0])) : false, h1Hidden: h1s[0] ? hidden(h1s[0]) : false,
        tagline: !!tagline, taglineInside: tagline ? inside(box(tagline)) : false, taglineHidden: tagline ? hidden(tagline) : false,
        dupes, h1Top: h1s[0] ? h1s[0].getBoundingClientRect().top + scrollY : 0,
      };
    });
    if (r.h1Count !== 1) problem(`${size}: ${r.h1Count} h1 elements (need exactly 1)`);
    if (r.h1Text !== "Tim Griffin") problem(`${size}: the h1 says "${r.h1Text}"`);
    if (!r.h1Inside) problem(`${size}: the name isn't in the top half of the garden's sky`);
    if (r.h1Hidden) problem(`${size}: the name is inside the screen-reader-hidden garden`);
    if (!r.tagline) problem(`${size}: no tagline`);
    else {
      if (!r.taglineInside) problem(`${size}: the tagline isn't in the top half of the garden's sky`);
      if (r.taglineHidden) problem(`${size}: the tagline is inside the screen-reader-hidden garden`);
    }
    if (r.dupes) problem(`${size}: the name appears ${r.dupes} more time(s) above the garden`);
    if (size === "phone" && r.h1Top < 48) problem(`phone: the name starts ${Math.round(r.h1Top)} px from the top, under where an iPhone's clock sits (need >= 48)`);
    await page.close();
  }

  const note = await newPage(browser);
  await note.goto(`${base}/notes/battleship-lite/`);
  const n = await note.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent.trim() ?? "",
    // Spec 009: the island link home has no visible text; its name says "Tim Griffin".
    home: [...document.querySelectorAll('a[href="/"]')].some((a) => a.textContent.trim() === "Tim Griffin" || (a.getAttribute("aria-label") ?? "").includes("Tim Griffin")),
  }));
  if (!n.h1.startsWith("Battleship Lite")) problem(`control: the note page's h1 is "${n.h1}", so the h1 search is broken`);
  if (!n.home) problem("the note page lost its 'Tim Griffin' link home");
}, { webgl: false, passMessage: "one h1 'Tim Griffin' with the tagline, in the garden's sky, not hidden, no duplicate; note pages keep the link home; control found the note's h1" });
