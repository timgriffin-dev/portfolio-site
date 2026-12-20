// E40: the island is the tab icon at 16 and 32 px, by day and night (spec 009). Run after `npm run build`.
// dist/favicon.ico holds 16x16 and 32x32 images; dist/favicon.svg is an SVG with its own night
// colours (a prefers-color-scheme rule inside it); dist/apple-touch-icon.png is 180x180. Every
// built page links all three in its <head>.
// Controls: an .ico with only a 48 px image and a 64x64 PNG are rejected by the same checks.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fakeIco, fakePng, icoSizes, pngSize } from "./lib/header.mjs";

const problems = [];
const read = (f) => (existsSync(f) ? readFileSync(f) : null);

const icoOk = (buf) => { const s = icoSizes(buf); return !!s && s.includes(16) && s.includes(32); };
const touchOk = (buf) => { const s = pngSize(buf); return !!s && s.width === 180 && s.height === 180; };
if (icoOk(fakeIco([48]))) problems.push("control: an .ico with only 48 px passed, so the check is broken");
if (touchOk(fakePng(64, 64))) problems.push("control: a 64x64 PNG passed as the 180 px touch icon, so the check is broken");
if (!icoOk(fakeIco([16, 32]))) problems.push("control: a 16+32 .ico failed, so the check is broken");

if (!existsSync("dist/index.html")) problems.push("dist/index.html missing (run npm run build first)");

const ico = read("dist/favicon.ico");
if (!ico) problems.push("dist/favicon.ico missing");
else if (!icoOk(ico)) problems.push(`dist/favicon.ico has sizes ${JSON.stringify(icoSizes(ico))}, need 16 and 32`);

const svg = read("dist/favicon.svg")?.toString("utf8");
if (!svg) problems.push("dist/favicon.svg missing");
else {
  if (!/<svg[^>]*viewBox=/.test(svg)) problems.push("favicon.svg has no viewBox");
  if (!/prefers-color-scheme:\s*dark/.test(svg)) problems.push("favicon.svg has no night colours (prefers-color-scheme: dark)");
}

const touch = read("dist/apple-touch-icon.png");
if (!touch) problems.push("dist/apple-touch-icon.png missing");
else if (!touchOk(touch)) problems.push(`apple-touch-icon.png is ${JSON.stringify(pngSize(touch))}, need 180x180`);

// Every built HTML page links the icons.
const pages = [];
const walk = (d) => { for (const f of existsSync(d) ? readdirSync(d) : []) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") && pages.push(p); } };
walk("dist");
if (pages.length < 2) problems.push(`control: only ${pages.length} built pages found`);
const want = {
  "ico link": /<link[^>]*rel="icon"[^>]*href="\/favicon\.ico"|<link[^>]*href="\/favicon\.ico"[^>]*rel="icon"/,
  "svg link": /<link[^>]*rel="icon"[^>]*href="\/favicon\.svg"[^>]*>|<link[^>]*href="\/favicon\.svg"[^>]*rel="icon"[^>]*>/,
  "apple-touch-icon link": /<link[^>]*rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"|<link[^>]*href="\/apple-touch-icon\.png"[^>]*rel="apple-touch-icon"/,
};
for (const p of pages) {
  const html = readFileSync(p, "utf8");
  for (const [name, re] of Object.entries(want)) if (!re.test(html)) problems.push(`${p}: no ${name}`);
}

if (problems.length) { console.error("FAIL (E40):\n- " + problems.join("\n- ")); process.exit(1); }
console.log(`PASS (E40): favicon.ico (16+32), favicon.svg with night colours, 180 px touch icon, linked on all ${pages.length} pages; controls caught`);
