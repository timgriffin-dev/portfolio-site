// Spec 018 (an email icon beside GitHub and LinkedIn, #66): E121-E125. Run after `npm run build`,
// as `node evals/email-link.mjs <part>`:
//   present  (E121) on every page, laptop and phone: one mailto link with the alias, named, in the
//                   same labelled <nav> as GitHub and LinkedIn, last in the row, an inline <svg>
//                   icon (no <img>, no new request), same tab, >= 24x24, in the tab order
//   match    (E122) it looks and behaves like its siblings: same box, colour, icon size, hover
//                   background and focus ring as the GitHub link, same row, and the row still
//                   ends at the column's right edge (and stays on the Notes line on the homepage)
//   static   (E123) plain in the built HTML: every page with the GitHub link has the literal
//                   href="mailto:hello@timgriffin.dev", no script builds it, and no other email
//                   address (any mailto, other @timgriffin.dev or personal-mail domains) is in dist/
//   tap      (E124) phone: a tap at the icon's centre lands on the link, the click isn't cancelled
//                   by any script, and the page stays where it is
//   contrast (E125) the icon reaches 3:1 like its siblings (E44's rule) by day, by night and after
//                   the sun/moon switch
//   copy     (E136) homepage, laptop and phone: a click hands exactly the alias to
//                   navigator.clipboard.writeText (recorded, then resolved), isn't cancelled, shows
//                   "Email copied" in a polite live region that fades within ~3 s, moves no link,
//                   and leaves the href as it was; with no clipboard API the click throws nothing
//                   and shows no note. (Note pages stay script-free, E6/E84: no copy there.)
// The `static` part reads dist/ only; the others use a browser.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { EMAIL } from "./lib/header.mjs";

const part = process.argv[2];
const GITHUB = "https://github.com/timgriffin-dev";

// ---- static (E123): no browser ----
const OTHER_ADDRESS = [
  /mailto:(?!hello@timgriffin\.dev["'?&\s>])[^"'\s>]*/gi,        // any mailto that isn't the alias
  /[A-Za-z0-9._%+-]+@timgriffin\.dev/gi,                          // checked below: only hello@
  /[A-Za-z0-9._%+-]+@(proton\.me|protonmail\.(com|ch)|pm\.me|gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|icloud\.com|me\.com)\b/gi,
];
export function strangers(text) {
  const out = [];
  for (const re of OTHER_ADDRESS) for (const m of text.matchAll(re)) if (m[0].toLowerCase() !== "hello@timgriffin.dev") out.push(m[0]);
  return out;
}
function staticCheck(problem) {
  // Controls: a planted personal address and a second mailto are found; the alias alone is not.
  if (!strangers('<a href="mailto:someone@proton.me">x</a>').length) problem("control: a planted mailto to another address wasn't found");
  if (!strangers("write to me at tim.x@timgriffin.dev").length) problem("control: a planted other @timgriffin.dev address wasn't found");
  if (strangers(`<a href="${EMAIL.href}">x</a> hello@timgriffin.dev`).length) problem("control: the alias itself was flagged");

  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
  walk("dist");
  const pages = files.filter((f) => f.endsWith(".html"));
  const withSocial = pages.filter((f) => readFileSync(f, "utf8").includes(`href="${GITHUB}"`));
  if (!withSocial.length) problem("control: no built page has the GitHub link, so the page search is broken");
  for (const f of withSocial) {
    const html = readFileSync(f, "utf8");
    const n = html.split(`href="${EMAIL.href}"`).length - 1;
    if (n !== 1) problem(`${f}: ${n} literal href="${EMAIL.href}" (want exactly 1, plain in the HTML)`);
    const nav = html.match(/<nav[^>]*class="social[^"]*"[\s\S]*?<\/nav>/)?.[0] ?? "";
    if (!nav) problem(`${f}: no <nav class="social">`);
    if (/<script|<noscript|\son[a-z]+=/i.test(nav)) problem(`${f}: the links' <nav> has a script, noscript or inline handler (want a plain link)`);
  }
  for (const f of files) {
    if (!/\.(html|js|css|xml|txt|json|webmanifest|svg)$/.test(f)) continue;
    for (const s of new Set(strangers(readFileSync(f, "utf8")))) problem(`${f}: has another address or mailto: ${s.slice(0, 60)}`);
  }
}

if (part === "static") {
  const problems = [];
  staticCheck((p) => problems.push(p));
  if (problems.length) { console.error("FAIL (E123):\n- " + problems.join("\n- ")); process.exit(1); }
  console.log("PASS (E123): the alias is a plain mailto in every page's HTML, no script builds it, no other address in dist/; controls caught");
  process.exit(0);
}

// ---- browser parts ----
const { LAPTOP, PHONE, contrast, grabClip, newPage, run } = await import("./lib/browser.mjs");
const { accessibleName, notePaths } = await import("./lib/header.mjs");
const PAGES = () => ["/", ...notePaths()];
const SIZES = [["laptop", LAPTOP], ["phone", PHONE]];
const sel = (href) => `a[href="${href}"]`;

async function open(browser, base, path, viewport, opts = {}) {
  const page = await newPage(browser, { viewport, ...opts });
  await page.goto(`${base}${path}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

if (part === "present") {
  await run("E121", async ({ browser, base, problem }) => {
    const ctrl = await newPage(browser);
    await ctrl.setContent(`<a href="${EMAIL.href}"><svg width="20" height="20"></svg></a>`);
    if ((await accessibleName(ctrl, await ctrl.$("a"))) !== "") problem("control: an unnamed icon link has a name, so the name check is broken");
    await ctrl.close();

    for (const path of PAGES()) for (const [size, viewport] of SIZES) {
      const at = `${path} (${size})`;
      const page = await open(browser, base, path, viewport);
      const mails = await page.$$('a[href^="mailto:"]');
      if (mails.length !== 1) { problem(`${at}: ${mails.length} mailto links (want 1)`); await page.close(); continue; }
      const a = mails[0];
      const info = await a.evaluate((el, gh) => {
        const r = el.getBoundingClientRect();
        const nav = el.closest("nav");
        const links = nav ? [...nav.querySelectorAll("a[href]")] : [];
        return {
          href: el.getAttribute("href"), target: el.getAttribute("target"), w: r.width, h: r.height,
          navLabel: nav ? nav.getAttribute("aria-label") || "" : null,
          withGitHub: !!nav && !!nav.querySelector(`a[href="${gh}"]`),
          last: links.at(-1) === el,
          svg: !!el.querySelector(":scope > svg"), svgHidden: el.querySelector("svg")?.getAttribute("aria-hidden") === "true",
          img: !!el.querySelector("img, picture, object, use[href^='http'], use[href^='/']"), tab: el.tabIndex >= 0,
        };
      }, GITHUB);
      if (info.href !== EMAIL.href) problem(`${at}: href is "${info.href}" (want "${EMAIL.href}")`);
      const name = await accessibleName(page, a);
      if (name !== EMAIL.name) problem(`${at}: accessible name is "${name}" (want "${EMAIL.name}")`);
      if (!info.navLabel) problem(`${at}: not in a labelled <nav>`);
      if (!info.withGitHub) problem(`${at}: not in the same <nav> as the GitHub link`);
      if (!info.last) problem(`${at}: not the last link in the row (want GitHub, LinkedIn, Email)`);
      if (!info.svg || !info.svgHidden) problem(`${at}: icon isn't an inline <svg aria-hidden="true">`);
      if (info.img) problem(`${at}: icon loads an image or external sprite (want inline SVG, no new request)`);
      if (info.target) problem(`${at}: target="${info.target}" (want none)`);
      if (info.w < 24 || info.h < 24) problem(`${at}: ${info.w}x${info.h} px (want >= 24x24)`);
      if (!info.tab) problem(`${at}: not in the tab order`);
      await page.close();
    }
  }, { webgl: false, passMessage: "one mailto to the alias on every page, named 'Email Tim Griffin', last in the links' <nav>, inline SVG, same tab, >= 24 px, tabbable; control caught" });
}

// Computed look of a link, at rest, hovered and focused (keyboard).
async function look(page, href) {
  const h = await page.$(sel(href));
  if (!h) return null;
  await h.evaluate((a) => a.scrollIntoView({ block: "center" }));
  const rest = await h.evaluate((a) => {
    const r = a.getBoundingClientRect(), s = a.querySelector("svg")?.getBoundingClientRect(), cs = getComputedStyle(a);
    return { w: r.width, h: r.height, mid: r.top + r.height / 2, right: r.right, color: cs.color, radius: cs.borderRadius, bg: cs.backgroundColor, svg: s ? `${s.width}x${s.height}` : "none" };
  });
  await h.hover();
  await new Promise((r) => setTimeout(r, 350));
  const hoverBg = await h.evaluate((a) => getComputedStyle(a).backgroundColor);
  await page.mouse.move(0, 0);
  await page.keyboard.press("Tab"); // gives the page keyboard modality, so :focus-visible applies
  await h.focus();
  const ring = await h.evaluate((a) => { const cs = getComputedStyle(a); return `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} ${cs.outlineOffset} ${cs.boxShadow}`; });
  await h.evaluate((a) => a.blur());
  return { ...rest, hoverBg, ring };
}
export function differs(a, b) {
  const out = [];
  if (Math.abs(a.w - b.w) > 0.5 || Math.abs(a.h - b.h) > 0.5) out.push(`box ${a.w}x${a.h} vs ${b.w}x${b.h}`);
  for (const k of ["color", "radius", "bg", "svg", "hoverBg", "ring"]) if (a[k] !== b[k]) out.push(`${k} "${a[k]}" vs "${b[k]}"`);
  if (Math.abs(a.mid - b.mid) > 1) out.push(`not in the same row (centre ${a.mid.toFixed(1)} vs ${b.mid.toFixed(1)})`);
  return out;
}

if (part === "match") {
  await run("E122", async ({ browser, base, problem }) => {
    // Control: a link styled differently from its sibling is caught.
    const ctrl = await newPage(browser);
    await ctrl.setContent(`<style>a{display:inline-flex;width:36px;height:36px;color:green}a:hover{background:#eee}a:focus-visible{outline:2px solid green}#b{width:40px;color:blue}svg{width:20px;height:20px}</style><a id="a" href="#a"><svg></svg></a><a id="b" href="#b"><svg></svg></a>`);
    const [ca, cb] = [await look(ctrl, "#a"), await look(ctrl, "#b")];
    if (differs(cb, ca).length < 2) problem("control: a wider, blue sibling wasn't told apart, so the comparison is broken");
    await ctrl.close();

    for (const path of PAGES()) for (const [size, viewport] of SIZES) {
      const at = `${path} (${size})`;
      const page = await open(browser, base, path, viewport, { reducedMotion: true });
      const [gh, mail] = [await look(page, GITHUB), await look(page, EMAIL.href)];
      if (!gh || !mail) { problem(`${at}: ${!gh ? "no GitHub link" : "no email link"}`); await page.close(); continue; }
      for (const d of differs(mail, gh)) problem(`${at}: email vs GitHub: ${d}`);
      // The row still ends where E42 wants it, now with the email icon last.
      const edge = await page.evaluate((home) => {
        if (home) { const l = (document.querySelector(".note-list")?.getClientRects().length ? document.querySelector(".note-list") : document.querySelector("[role=tabpanel]:not([hidden])"))?.getBoundingClientRect(); const h2 = document.querySelector("#notes-heading")?.getBoundingClientRect(); const c = document.querySelector(".note-count")?.getBoundingClientRect(); return { right: l?.right, top: h2?.top, bottom: c?.bottom }; }
        const m = document.querySelector("main"); return { right: m.getBoundingClientRect().right - parseFloat(getComputedStyle(m).paddingRight) };
      }, path === "/");
      if (edge.right == null || Math.abs(mail.right - edge.right) > 8) problem(`${at}: the row ends at x ${Math.round(mail.right)}, column at ${Math.round(edge.right)} (want within 8 px)`);
      if (path === "/" && edge.top != null && (mail.mid < edge.top - 4 || mail.mid > edge.bottom + 4)) problem(`${at}: the email icon left the Notes line (wrapped?)`);
      await page.close();
    }
  }, { webgl: false, passMessage: "email icon matches GitHub's box, colour, icon, hover and focus ring on every page, same row, row ends at the column edge; control caught" });
}

if (part === "tap") {
  await run("E124", async ({ browser, base, problem }) => {
    // A bubbling window listener runs after the page's own; record defaultPrevented there before we cancel.
    const install = async (page) => page.evaluate(() => {
      window.__clicks = [];
      window.addEventListener("click", (e) => {
        const a = e.target.closest?.("a");
        window.__clicks.push({ href: a?.getAttribute("href") ?? null, cancelled: e.defaultPrevented });
        e.preventDefault(); // keep the test page here; mailto would hand off to a mail app
      });
    });

    // Control: a link whose own handler cancels the click reads as cancelled.
    const ctrl = await newPage(browser, { viewport: PHONE });
    await ctrl.setContent(`<a href="${EMAIL.href}" style="display:block;width:40px;height:40px" onclick="event.preventDefault()">x</a>`);
    await install(ctrl);
    await ctrl.tap("a");
    const c = await ctrl.evaluate(() => window.__clicks);
    if (!c[0]?.cancelled) problem("control: a cancelled click didn't read as cancelled, so the check is broken");
    await ctrl.close();

    for (const path of PAGES()) {
      const at = `${path} (phone)`;
      const page = await open(browser, base, path, PHONE);
      const h = await page.$(sel(EMAIL.href));
      if (!h) { problem(`${at}: no email link`); await page.close(); continue; }
      await h.evaluate((a) => a.scrollIntoView({ block: "center" }));
      await new Promise((r) => setTimeout(r, 300));
      const hit = await h.evaluate((a) => { const r = a.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return a.contains(e); });
      if (!hit) problem(`${at}: something covers the icon's centre`);
      await install(page);
      const url = page.url();
      await h.tap();
      await new Promise((r) => setTimeout(r, 500));
      const clicks = await page.evaluate(() => window.__clicks);
      const mine = clicks.find((k) => k.href === EMAIL.href);
      if (!mine) problem(`${at}: the tap didn't click the email link (${JSON.stringify(clicks)})`);
      else if (mine.cancelled) problem(`${at}: a script cancelled the email link's click`);
      if (page.url() !== url) problem(`${at}: the page moved to ${page.url()}`);
      await page.close();
    }
  }, { webgl: true, passMessage: "phone: tapping the icon clicks the mailto link, nothing cancels it, nothing covers it; control caught" });
}

if (part === "contrast") {
  await run("E125", async ({ browser, base, problem }) => {
    const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
    const share = async (page, rect) => {
      const bg = rgb(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
      const px = await grabClip(page, rect);
      let n = 0;
      for (let i = 0; i < px.data.length; i += 4) if (contrast([px.data[i], px.data[i + 1], px.data[i + 2]], bg) >= 3) n++;
      return n / (px.width * px.height);
    };
    const rectOf = (page, s) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; }, s);

    const ctrl = await newPage(browser);
    await ctrl.setContent(`<body style="margin:0;background:#faf8f3"><div id="e" style="width:36px;height:36px"></div></body>`);
    if ((await share(ctrl, await rectOf(ctrl, "#e"))) >= 0.1) problem("control: an empty patch passed, so the check is broken");
    await ctrl.close();

    const note = notePaths()[0];
    for (const [path, scheme, theme] of [["/", "light", null], ["/", "dark", null], ["/", "light", "dark"], ["/", "dark", "light"], [note, "light", null], [note, "dark", null]]) {
      const at = `${path} ${scheme}${theme ? ` switched to ${theme}` : ""}`;
      const page = await open(browser, base, path, LAPTOP, { scheme, reducedMotion: true });
      if (theme) await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await new Promise((r) => setTimeout(r, theme ? 2000 : 300));
      const rect = await rectOf(page, sel(EMAIL.href));
      if (!rect) { problem(`${at}: no email link`); await page.close(); continue; }
      const s = await share(page, rect);
      console.log(`${at} email: ${(s * 100).toFixed(0)}% of pixels at >= 3:1`);
      if (s < 0.1) problem(`${at}: the email icon is faint (${(s * 100).toFixed(0)}% at >= 3:1, want >= 10%)`);
      await page.close();
    }
  }, { webgl: false, passMessage: "email icon reaches 3:1 by day, by night and after the sun/moon switch; control caught" });
}

if (!["static", "present", "match", "tap", "contrast", "copy"].includes(part)) {
  console.error(`usage: node evals/email-link.mjs static|present|match|tap|contrast|copy (got "${part}")`);
  process.exit(2);
}

if (part === "copy") {
  await run("E136", async ({ browser, base, problem }) => {
    const ADDRESS = EMAIL.href.replace(/^mailto:/, "");
    // Records what the page copies and whether its click was cancelled; keeps the test page here.
    const RECORD = `
      window.__copied = []; window.__clicks = []; window.__errors = [];
      addEventListener("error", (e) => window.__errors.push(String(e.message)));
      addEventListener("unhandledrejection", (e) => window.__errors.push(String(e.reason)));
      if (window.__noClipboard) Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined, configurable: true });
      else Object.defineProperty(Navigator.prototype, "clipboard", { configurable: true,
        get: () => ({ writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } }) });
      addEventListener("click", (e) => {
        const a = e.target.closest?.("a");
        window.__clicks.push({ href: a?.getAttribute("href") ?? null, cancelled: e.defaultPrevented });
        e.preventDefault();
      });
    `;
    const boxes = (page) => page.evaluate(() => [...document.querySelectorAll("nav a[href]")].map((a) => { const r = a.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    const noteState = (page) => page.evaluate(() => {
      const n = [...document.querySelectorAll("[aria-live]")].find((e) => /copied/i.test(e.textContent));
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return { text: n.textContent.trim(), live: n.getAttribute("aria-live"), opacity: +getComputedStyle(n).opacity, w: r.width, h: r.height };
    });

    async function check(page, at, problems) {
      const a = await page.$(sel(EMAIL.href));
      if (!a) { problems.push(`${at}: no email link`); return; }
      await a.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const before = await boxes(page);
      await a.click();
      await new Promise((r) => setTimeout(r, 500));
      const copied = await page.evaluate(() => window.__copied);
      if (copied.length !== 1 || copied[0] !== ADDRESS) problems.push(`${at}: copied ${JSON.stringify(copied)} (want ["${ADDRESS}"])`);
      const mine = (await page.evaluate(() => window.__clicks)).find((k) => k.href === EMAIL.href);
      if (!mine) problems.push(`${at}: the click didn't reach the email link`);
      else if (mine.cancelled) problems.push(`${at}: a script cancelled the email link's click`);
      const shown = await noteState(page);
      if (!shown) problems.push(`${at}: no "Email copied" note in an aria-live region`);
      else {
        if (shown.text !== "Email copied") problems.push(`${at}: note says "${shown.text}" (want "Email copied")`);
        if (shown.live !== "polite") problems.push(`${at}: note is aria-live="${shown.live}" (want polite)`);
        if (shown.opacity < 0.9 || !shown.w || !shown.h) problems.push(`${at}: note isn't visible (opacity ${shown.opacity}, ${shown.w}x${shown.h})`);
      }
      const after = await boxes(page);
      if (JSON.stringify(after.map((b) => b.map(Math.round))) !== JSON.stringify(before.map((b) => b.map(Math.round)))) problems.push(`${at}: the links moved when the note appeared`);
      await new Promise((r) => setTimeout(r, 2600));
      const gone = await noteState(page);
      if (gone && gone.opacity > 0.05) problems.push(`${at}: the note is still showing 3 s later (opacity ${gone.opacity})`);
      if ((await a.evaluate((el) => el.getAttribute("href"))) !== EMAIL.href) problems.push(`${at}: the href changed`);
      const errors = await page.evaluate(() => window.__errors);
      if (errors.length) problems.push(`${at}: script errors ${JSON.stringify(errors)}`);
    }

    // Control: a link whose script copies the wrong address and shows no note fails at least twice.
    const ctrl = await newPage(browser);
    await ctrl.setContent(`<nav><a href="${EMAIL.href}" style="display:block;width:40px;height:40px">x</a></nav>
      <script>document.querySelector("a").addEventListener("click", () => navigator.clipboard.writeText("x@example.com"));</script>`);
    await ctrl.evaluate(RECORD); // setContent skips evaluateOnNewDocument
    const cp = [];
    await check(ctrl, "control", cp);
    if (cp.length < 2) problem(`control: a wrong copy with no note wasn't caught (${JSON.stringify(cp)}), so the check is broken`);
    await ctrl.close();

    for (const [size, viewport] of SIZES) {
      const at = `/ (${size})`;
      const page = await newPage(browser, { viewport });
      await page.evaluateOnNewDocument(RECORD);
      await page.goto(`${base}/`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const problems = [];
      await check(page, at, problems);
      problems.forEach(problem);
      await page.close();

      // No clipboard API: nothing thrown, no note.
      const bare = await newPage(browser, { viewport });
      await bare.evaluateOnNewDocument(`window.__noClipboard = true;${RECORD}`);
      await bare.goto(`${base}/`, { waitUntil: "load" });
      await bare.click(sel(EMAIL.href));
      await new Promise((r) => setTimeout(r, 500));
      const errs = await bare.evaluate(() => window.__errors);
      if (errs.length) problem(`${at}, no clipboard: script errors ${JSON.stringify(errs)}`);
      if (await noteState(bare)) problem(`${at}, no clipboard: showed "Email copied" though nothing was copied`);
      await bare.close();
    }
  }, { webgl: true, passMessage: "homepage: a click copies exactly the alias, shows 'Email copied' politely and fades it, moves nothing, keeps the href; no clipboard is silent; control caught" });
}
