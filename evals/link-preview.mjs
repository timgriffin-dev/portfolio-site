// E41: links to the site show the island card (spec 009). Run after `npm run build`.
// Every built page has og:image = https://timgriffin.dev/og.png (absolute), og:image:width 1200,
// og:image:height 630, a non-empty og:image:alt, and twitter:card summary_large_image.
// dist/og.png is a 1200x630 PNG under 300 KB.
// Control: the same checks reject a page with no og:image, and a 600x315 PNG.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fakePng, pngSize } from "./lib/header.mjs";

const SITE = "https://timgriffin.dev";
const problems = [];

const checks = {
  "og:image": new RegExp(`<meta property="og:image" content="${SITE}/og\\.png"`),
  "og:image:width 1200": /<meta property="og:image:width" content="1200"/,
  "og:image:height 630": /<meta property="og:image:height" content="630"/,
  "og:image:alt": /<meta property="og:image:alt" content="[^"]+"/,
  "twitter:card summary_large_image": /<meta name="twitter:card" content="summary_large_image"/,
};
const missing = (html) => Object.entries(checks).filter(([, re]) => !re.test(html)).map(([n]) => n);
const sizeOk = (buf) => { const s = pngSize(buf); return !!s && s.width === 1200 && s.height === 630; };

if (missing('<meta property="og:title" content="x">').length !== Object.keys(checks).length)
  problems.push("control: a page with no og:image passed some checks, so the check is broken");
if (sizeOk(fakePng(600, 315))) problems.push("control: a 600x315 PNG passed, so the check is broken");

const og = existsSync("dist/og.png") ? readFileSync("dist/og.png") : null;
if (!og) problems.push("dist/og.png missing");
else {
  if (!sizeOk(og)) problems.push(`dist/og.png is ${JSON.stringify(pngSize(og))}, need 1200x630`);
  if (og.length > 300 * 1024) problems.push(`dist/og.png is ${Math.round(og.length / 1024)} KB, need <= 300 KB`);
}

const pages = [];
const walk = (d) => { for (const f of existsSync(d) ? readdirSync(d) : []) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") && pages.push(p); } };
walk("dist");
if (pages.length < 2) problems.push(`control: only ${pages.length} built pages found (run npm run build first)`);
for (const p of pages) {
  if (p.endsWith("404.html")) continue;
  const m = missing(readFileSync(p, "utf8"));
  if (m.length) problems.push(`${p}: missing ${m.join(", ")}`);
}

if (problems.length) { console.error("FAIL (E41):\n- " + problems.join("\n- ")); process.exit(1); }
console.log(`PASS (E41): og.png 1200x630 on every page with alt text and a large card; controls caught`);
