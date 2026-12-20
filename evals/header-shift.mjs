// E45: the header and links don't jump while the page loads (spec 009). Run after `npm run build`.
// Note pages (laptop and phone): the layout shifts Chrome reports (PerformanceObserver,
// buffered, from navigation to 3 s after load) add up to <= 0.01, and the island link and the
// social links (GitHub, LinkedIn, and email since spec 018) are where they were at DOMContentLoaded (within 1 px).
// Homepage (laptop and phone): the social links are where they were at DOMContentLoaded
// (within 1 px) 3 s after load, once Jost has loaded and the garden has started.
// Control: a page that inserts a 120 px banner 500 ms after load scores > 0.01.
import { LAPTOP, PHONE, newPage, run } from "./lib/browser.mjs";
import { EMAIL, SOCIAL, notePaths } from "./lib/header.mjs";

const LINKS = [...SOCIAL, EMAIL].map((s) => `a[href="${s.href}"]`);
const SELS = [...LINKS, 'main a[href="/"], header a[href="/"]'];
const TRACK = `
  window.__cls = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  window.__boxes = () => ${JSON.stringify(SELS)}.map((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + scrollX, r.y + scrollY, r.width, r.height]; });
  document.addEventListener("DOMContentLoaded", () => { window.__early = window.__boxes(); });
`;

async function measure(page, url) {
  await page.evaluateOnNewDocument(TRACK);
  await page.goto(url, { waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 3000));
  return page.evaluate(() => ({ cls: window.__cls, early: window.__early, late: window.__boxes() }));
}

await run("E45", async ({ browser, base, problem }) => {
  const ctrl = await newPage(browser);
  await ctrl.evaluateOnNewDocument(TRACK);
  await ctrl.goto(`${base}/__fixtures/late-banner.html`, { waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 1500));
  const c = await ctrl.evaluate(() => window.__cls);
  if (!(c > 0.01)) problem(`control: a late 120 px banner scored ${c}, so the check is broken`);
  await ctrl.close();

  for (const path of ["/", ...notePaths()]) {
    for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
      const at = `${path} (${size})`;
      const page = await newPage(browser, { viewport });
      const m = await measure(page, `${base}${path}`);
      const n = path === "/" ? LINKS.length : SELS.length;
      for (let i = 0; i < n; i++) {
        const [a, b] = [m.early?.[i], m.late?.[i]];
        if (!a || !b) { problem(`${at}: ${SELS[i]} not found`); continue; }
        if (a.some((v, k) => Math.abs(v - b[k]) > 1)) problem(`${at}: ${SELS[i]} moved from ${a.map(Math.round)} to ${b.map(Math.round)}`);
      }
      if (path !== "/") {
        console.log(`${at}: layout shift ${m.cls.toFixed(4)}`);
        if (m.cls > 0.01) problem(`${at}: layout shift ${m.cls.toFixed(4)} (want <= 0.01)`);
      }
      await page.close();
    }
  }
}, { webgl: false, passMessage: "links and island stay put while pages load; note pages shift <= 0.01; late-banner control caught" });
