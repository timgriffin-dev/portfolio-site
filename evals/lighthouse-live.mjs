// E235 (spec 023): the E5 performance budget, on the live site instead of dist/.
// Takes full URLs (node evals/lighthouse-live.mjs https://timgriffin.dev/ https://timgriffin.dev/notes/battleship-lite/)
// and runs Lighthouse with its default mobile settings (phone screen, slow 4G, CPU throttling),
// with the same categories and threshold as evals/lighthouse.mjs.
// Chrome: the pinned headless shell from `npm run setup:chrome` (version in evals/chrome-version.txt).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { computeExecutablePath } from "@puppeteer/browsers";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";

const MIN = 95;
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];
const URLS = process.argv.slice(2);
if (!URLS.length || URLS.some((u) => !/^https?:\/\//.test(u))) {
  console.error("usage: node evals/lighthouse-live.mjs <https://...> [more URLs]");
  process.exit(2);
}

const chromePath =
  process.env.CHROME_PATH ??
  computeExecutablePath({
    browser: "chrome-headless-shell",
    buildId: readFileSync("evals/chrome-version.txt", "utf8").trim(),
    cacheDir: join(homedir(), ".cache", "chrome-for-testing"),
  });

let chrome;
const failures = [];
try {
  chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless", "--no-sandbox"] });
  for (const url of URLS) {
    const { lhr } = await lighthouse(url, { port: chrome.port, onlyCategories: CATEGORIES, logLevel: "error" });
    const scores = CATEGORIES.map((c) => [c, Math.round((lhr.categories[c].score ?? 0) * 100)]);
    console.log(`${url}  ` + scores.map(([c, s]) => `${c} ${s}`).join("  "));
    for (const [c, s] of scores) if (s < MIN) {
      const misses = Object.values(lhr.audits)
        .filter((a) => a.score !== null && a.score < 0.9 && lhr.categories[c].auditRefs.some((r) => r.id === a.id && r.weight > 0))
        .map((a) => a.title);
      failures.push(`${url} ${c} ${s} < ${MIN}` + (misses.length ? ` (${misses.join("; ")})` : ""));
    }
  }
} finally {
  await chrome?.kill();
}

if (failures.length) {
  console.error("FAIL:\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log(`PASS: every category >= ${MIN} on ${URLS.length} pages (mobile)`);
process.exit(0);
