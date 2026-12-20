// E5: performance budget. Run after `npm run build`.
// Serves dist/ on localhost, then runs Lighthouse (default mobile settings:
// phone screen, slow 4G and CPU throttling) on the homepage and a note page.
// Passes when performance, accessibility, best practices and SEO are each >= 95 on both.
// Chrome: the pinned headless shell from `npm run setup:chrome` (version in evals/chrome-version.txt).
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { computeExecutablePath } from "@puppeteer/browsers";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";

const MIN = 95;
const PORT = 4399;
// Other pages can be named on the command line (spec 015: node evals/lighthouse.mjs /notes/ /plants/this-site/).
const PAGES = process.argv.length > 2 ? process.argv.slice(2) : ["/", "/notes/battleship-lite/"];
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];

const chromePath =
  process.env.CHROME_PATH ??
  computeExecutablePath({
    browser: "chrome-headless-shell",
    buildId: readFileSync("evals/chrome-version.txt", "utf8").trim(),
    cacheDir: join(homedir(), ".cache", "chrome-for-testing"),
  });

// Serve dist/ with a tiny static server. (Not `astro preview`: Astro 7 turns that into a
// background daemon when an AI agent runs it, which outlives this script.)
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".xml": "application/xml", ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json" };
const server = createServer((req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[\/\\])+/, "");
  let file = join("dist", path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  const found = existsSync(file);
  if (!found) file = join("dist", "404.html");
  res.writeHead(found ? 200 : 404, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));
const stop = () => server.close();

let chrome;
const failures = [];
try {
  chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless", "--no-sandbox"] });
  for (const page of PAGES) {
    const { lhr } = await lighthouse(`http://localhost:${PORT}${page}`, {
      port: chrome.port,
      onlyCategories: CATEGORIES,
      logLevel: "error",
    });
    const scores = CATEGORIES.map((c) => [c, Math.round((lhr.categories[c].score ?? 0) * 100)]);
    console.log(`${page}  ` + scores.map(([c, s]) => `${c} ${s}`).join("  "));
    for (const [c, s] of scores) if (s < MIN) {
      const misses = Object.values(lhr.audits)
        .filter((a) => a.score !== null && a.score < 0.9 && lhr.categories[c].auditRefs.some((r) => r.id === a.id && r.weight > 0))
        .map((a) => a.title);
      failures.push(`${page} ${c} ${s} < ${MIN}` + (misses.length ? ` (${misses.join("; ")})` : ""));
    }
  }
} finally {
  await chrome?.kill();
  stop();
}

if (failures.length) {
  console.error("FAIL:\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log(`PASS: every category >= ${MIN} on ${PAGES.length} pages (mobile)`);
process.exit(0);
