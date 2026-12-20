// Safari evals (spec 014): the garden in WebKit, the engine inside Safari, via Playwright.
// Install it once with `npm run setup:webkit`. Temp files and browser profiles go under
// ~/.cache/portfolio-site/tmp, never /tmp.
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const tmp = join(homedir(), ".cache", "portfolio-site", "tmp");
mkdirSync(tmp, { recursive: true });
process.env.TMPDIR = tmp; // Playwright puts WebKit's profile in os.tmpdir()

const { webkit } = await import("playwright-core");
const { serve } = await import("./browser.mjs");

export const LAPTOP = { viewport: { width: 1280, height: 800 } };
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

// A fresh WebKit page: light mode, motion as given.
export async function newPage(browser, { device = LAPTOP, reducedMotion = false } = {}) {
  const ctx = await browser.newContext({ ...device, colorScheme: "light", reducedMotion: reducedMotion ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  return page;
}

// Waits for #garden to leave "loading"; returns its state ("ready", "fallback") or "loading" on timeout.
export async function gardenState(page, timeout = 20000) {
  try {
    await page.waitForSelector('#garden:not([data-state="loading"])', { timeout });
  } catch {}
  return page.evaluate(() => document.getElementById("garden").dataset.state);
}

// Waits (up to `timeout`) for fn(page) to return something different from what it returned first.
// Returns [first, last]. Generous on purpose: it asks "does it change at all", never "how fast".
export async function changes(page, fn, timeout = 8000) {
  const first = await fn(page);
  const until = Date.now() + timeout;
  let last = first;
  while (Date.now() < until) {
    await page.waitForTimeout(250);
    last = await fn(page);
    if (JSON.stringify(last) !== JSON.stringify(first)) break;
  }
  return [first, last];
}

export async function run(name, body, passMessage) {
  let server, browser;
  const problems = [];
  try {
    server = await serve();
    browser = await webkit.launch();
    await body({ browser, base: server.url, problem: (p) => problems.push(p) });
  } catch (e) {
    problems.push(`error: ${e.message.split("\n")[0]}${/missing dependencies|Executable doesn't exist/.test(e.message) ? " (run npm run setup:webkit)" : ""}`);
  } finally {
    await browser?.close();
    server?.close();
  }
  if (problems.length) {
    console.error(`FAIL (${name}):\n- ` + problems.join("\n- "));
    process.exit(1);
  }
  console.log(`PASS (${name}): ${passMessage}`);
  process.exit(0);
}
