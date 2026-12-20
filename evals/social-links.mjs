// E42: GitHub and LinkedIn links, findable, named and working (spec 009). Run after `npm run build`.
// On the homepage and every note page, laptop and phone:
// - exactly one GitHub link and one LinkedIn link with the exact URLs, both inside one <nav>
//   with an aria-label; accessible names "GitHub" and "LinkedIn" (from Chrome's accessibility
//   tree); rel="me"; same tab (no target); each at least 24x24 CSS px (WCAG 2.5.8);
// - no Twitter/X link;
// - each can be reached with Tab and shows a visible focus ring (outline or box-shadow);
// - clicking each one starts a navigation to its exact URL (requests are stopped there);
// - where: homepage, on the right of the "Notes" line (vertically within the h2 + note count,
//   the row's rightmost link, the email icon since spec 018, within 8 px of the note list's right edge); note pages, top right (top < 120 px,
//   right edge within 8 px of the content column's right edge, in a row with the island link).
// - the <nav>'s markup is the same on the homepage and note pages (Astro's scoping attributes aside).
// Controls: an icon link with no name reads as unnamed; the Twitter/X search finds a planted x.com link.
import { LAPTOP, PHONE, newPage, run } from "./lib/browser.mjs";
import { NOT_LINKED, SOCIAL, accessibleName, notePaths, socialLinks } from "./lib/header.mjs";

const strip = (html) => html.replace(/\s*data-astro-cid-[a-z0-9]+(="[^"]*")?/g, "").replace(/\s+/g, " ").trim();

await run("E42", async ({ browser, base, problem }) => {
  // Controls.
  const ctrl = await newPage(browser);
  await ctrl.setContent(`<nav aria-label="x"><a href="https://github.com/timgriffin-dev"><svg width="20" height="20"></svg></a><a href="https://x.com/someone">x</a></nav>`);
  const [unnamed] = await ctrl.$$("a");
  if ((await accessibleName(ctrl, unnamed)) !== "") problem("control: an icon link with no label has a name, so the name check is broken");
  if (!(await socialLinks(ctrl)).some((l) => NOT_LINKED.test(l.href))) problem("control: the Twitter/X search missed a planted x.com link");
  await ctrl.close();

  const navs = {};
  for (const path of ["/", ...notePaths()]) {
    for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
      const at = `${path} (${size})`;
      const page = await newPage(browser, { viewport });
      await page.goto(`${base}${path}`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const links = await socialLinks(page);
      if (links.some((l) => NOT_LINKED.test(l.href))) problem(`${at}: has a Twitter/X link`);
      const found = [];
      for (const want of SOCIAL) {
        const matches = links.filter((l) => l.href === want.href);
        if (matches.length !== 1) { problem(`${at}: ${matches.length} ${want.name} links (want 1, href ${want.href})`); continue; }
        const l = matches[0];
        found.push(l);
        const name = await accessibleName(page, l.handle);
        if (name.toLowerCase() !== want.name.toLowerCase()) problem(`${at}: ${want.name} link's accessible name is "${name}"`);
        if (!l.inNav || !l.navLabel) problem(`${at}: ${want.name} link is not in a labelled <nav>`);
        if (!l.rel.includes("me")) problem(`${at}: ${want.name} link has no rel="me"`);
        if (l.target) problem(`${at}: ${want.name} link opens with target="${l.target}" (want same tab)`);
        if (l.rect.width < 24 || l.rect.height < 24) problem(`${at}: ${want.name} link is ${l.rect.width}x${l.rect.height} px (want >= 24x24)`);
      }
      if (found.length !== SOCIAL.length) { await page.close(); continue; }
      const sameNav = await found[0].handle.evaluate((a, b) => a.closest("nav") === b.closest("nav"), found[1].handle);
      if (!sameNav) problem(`${at}: the links are in different <nav>s`);
      if (size === "laptop") navs[path] = strip(await found[0].handle.evaluate((a) => a.closest("nav").outerHTML));

      // Where they sit.
      const place = await page.evaluate((home) => {
        const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, right: r.right, left: r.left }; };
        if (home) return { h2: box("#notes-heading"), count: box(".note-count"), list: box(document.querySelector(".note-list")?.getClientRects().length ? ".note-list" : "[role=tabpanel]:not([hidden])") }; // the column: the list, or the tab shown instead (spec 022)
        return { main: box("main"), home: box('a[href="/"]') };
      }, path === "/");
      // The row ends at its rightmost link (the email icon since spec 018), not just GitHub/LinkedIn.
      const right = await found[0].handle.evaluate((a) => Math.max(...[...a.closest("nav").querySelectorAll("a")].map((x) => x.getBoundingClientRect().right)));
      const midY = (l) => l.rect.y + l.rect.height / 2;
      if (path === "/") {
        if (!place.h2 || !place.count || !place.list) problem(`${at}: no Notes heading, count or list`);
        else {
          for (const l of found) if (midY(l) < place.h2.top - 4 || midY(l) > place.count.bottom + 4) problem(`${at}: a link sits outside the Notes line (y ${Math.round(midY(l))}, line ${Math.round(place.h2.top)}-${Math.round(place.count.bottom)})`);
          if (Math.abs(right - place.list.right) > 8) problem(`${at}: links end at x ${Math.round(right)}, list at ${Math.round(place.list.right)} (want within 8 px)`);
        }
      } else {
        for (const l of found) if (l.rect.y > 120) problem(`${at}: ${l.href} is ${Math.round(l.rect.y)} px down (want top right, < 120 px)`);
        const column = await page.evaluate(() => { const m = document.querySelector("main"); const cs = getComputedStyle(m); return m.getBoundingClientRect().right - parseFloat(cs.paddingRight); });
        if (Math.abs(right - column) > 8) problem(`${at}: links end at x ${Math.round(right)}, content column at ${Math.round(column)} (want within 8 px)`);
        if (place.home) {
          const homeMid = (place.home.top + place.home.bottom) / 2;
          for (const l of found) if (Math.abs(midY(l) - homeMid) > 12) problem(`${at}: ${l.href} is not in a row with the island link`);
        } else problem(`${at}: no home link to compare the row with`);
      }

      // Keyboard focus shows a ring.
      for (const l of found) {
        await l.handle.focus();
        const ring = await l.handle.evaluate((a) => {
          if (!a.matches(":focus")) return "not focused";
          const cs = getComputedStyle(a);
          return (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none" ? "ok" : "no ring";
        });
        if (ring !== "ok") problem(`${at}: ${l.href} focus: ${ring}`);
      }
      const tabbable = await page.evaluate(() => [...document.querySelectorAll("a[href]")].filter((a) => a.tabIndex >= 0).map((a) => a.getAttribute("href")));
      for (const want of SOCIAL) if (!tabbable.includes(want.href)) problem(`${at}: ${want.name} link isn't in the tab order`);

      // Clicking goes to the exact URL (laptop only; requests stopped).
      if (size === "laptop") {
        for (const want of SOCIAL) {
          const p2 = await newPage(browser, { viewport });
          await p2.goto(`${base}${path}`, { waitUntil: "load" });
          await p2.setRequestInterception(true);
          let went = null;
          p2.on("request", (r) => { if (r.isNavigationRequest() && !r.url().startsWith(base)) { went = r.url(); r.abort(); } else r.continue(); });
          const h = (await socialLinks(p2)).find((l) => l.href === want.href);
          await h.handle.evaluate((a) => a.scrollIntoView({ block: "center" }));
          await h.handle.click();
          await new Promise((r) => setTimeout(r, 800));
          if (went !== want.href) problem(`${at}: clicking ${want.name} went to ${went}`);
          await p2.close();
        }
      }
      await page.close();
    }
  }
  const [first, ...rest] = Object.entries(navs);
  for (const [path, html] of rest) if (first && html !== first[1]) problem(`the links' markup on ${path} differs from ${first[0]}`);
}, { webgl: false, passMessage: "GitHub and LinkedIn, named, rel=me, same tab, >= 24 px, focus ring, right place, same markup on every page; controls caught" });
