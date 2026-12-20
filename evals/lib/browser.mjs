// Shared helpers for the garden evals (spec 002): a static server for dist/, the pinned
// headless Chrome with software WebGL, and pixel helpers.
//
// The garden's test contract (what these evals expect the homepage to provide):
// - `#garden` with `data-state`: "loading" -> "ready" (scene drawn and faded in) or "fallback" (no WebGL).
// - a `<canvas>` inside `#garden` once it draws.
// - `#garden-label`: the hover label (title and stage), visible only while hovering a plant.
// - software WebGL (no GPU) gets the fallback, like no WebGL. `?eval` lets it through, since
//   the evals' browser has no GPU.
// - with `?eval` in the URL, `window.__garden` offers:
//     plants() -> [{ slug, stage, kind, covered, href, x, y }]  (x, y: plant centre in viewport CSS px)
//     stats()  -> { calls, triangles }                          (renderer.info for the last frame)
//     sky()    -> { sun: {x, y}, moon: {x, y} }                 (to click the easter egg, E18)
//     clouds() -> [{ x, y }]                                     (cloud centres, E19, E20)
//     placeCloud(i, x, y, z)                                   (move a cloud, e.g. behind the island, E20)
//     state()  -> { angle, birds, tricks, plane: {x, y} }        (E19-E21)
//   All x, y are viewport CSS px.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { computeExecutablePath } from "@puppeteer/browsers";
import puppeteer from "puppeteer-core";

export const LAPTOP = { width: 1280, height: 800, deviceScaleFactor: 1 };
export const PHONE = { width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

export const chromePath =
  process.env.CHROME_PATH ??
  computeExecutablePath({
    browser: "chrome-headless-shell",
    buildId: readFileSync("evals/chrome-version.txt", "utf8").trim(),
    cacheDir: join(homedir(), ".cache", "chrome-for-testing"),
  });

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".xml": "application/xml", ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json" };

// Serves dist/ at / and evals/fixtures/ at /__fixtures/. (Not `astro preview`: see lighthouse.mjs.)
export async function serve(root = "dist") {
  if (!existsSync(join(root, "index.html"))) fail(`no ${root}/ (run npm run build first)`);
  const server = createServer((req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[\/\\])+/, "");
    // The Growing tab's function lives on the host, not in dist/: answer as it does with no runs
    // yet, so pages that open the tab don't log a 404 (spec 022; its own evals stub it themselves).
    if (path === "/api/growing") { res.writeHead(200, { "content-type": "application/json" }); return res.end('{"v":1,"state":"none","poll":60,"run":null}'); }
    let base = root;
    if (path.startsWith("/__fixtures/")) { base = "evals/fixtures"; path = path.slice("/__fixtures".length); }
    let file = join(base, path);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    const found = existsSync(file);
    if (!found) file = join(root, "404.html");
    res.writeHead(found ? 200 : 404, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

// Software WebGL (SwiftShader), so results don't depend on the machine's graphics card.
export async function launch({ webgl = true } = {}) {
  const args = ["--no-sandbox", "--hide-scrollbars"];
  args.push(...(webgl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl", "--disable-3d-apis"]));
  return puppeteer.launch({ executablePath: chromePath, headless: "shell", args });
}

export async function newPage(browser, { viewport = LAPTOP, scheme = "light", reducedMotion = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: scheme },
    { name: "prefers-reduced-motion", value: reducedMotion ? "reduce" : "no-preference" },
  ]);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()));
  return page;
}

// Waits until #garden reports "ready" (or the given state). Returns false on timeout.
export async function waitForGarden(page, state = "ready", timeout = 20000) {
  try {
    await page.waitForSelector(`#garden[data-state="${state}"]`, { timeout });
    return true;
  } catch {
    return false;
  }
}

// RGBA pixels of an element's on-screen area, decoded in the page (no PNG library needed).
export async function grab(page, selector = "#garden canvas") {
  const el = await page.$(selector);
  if (!el) return null;
  const b64 = await el.screenshot({ encoding: "base64" });
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = c.getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    return { width: bmp.width, height: bmp.height, data: Array.from(ctx.getImageData(0, 0, bmp.width, bmp.height).data) };
  }, b64);
}

// RGBA pixels of any rectangle of the page (viewport CSS px), decoded in the page.
export async function grabClip(page, clip) {
  const b64 = await page.screenshot({ clip, encoding: "base64" });
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = c.getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    return { width: bmp.width, height: bmp.height, data: Array.from(ctx.getImageData(0, 0, bmp.width, bmp.height).data) };
  }, b64);
}

// WCAG contrast ratio between two sRGB colours [r, g, b] (0-255).
export function contrast(a, b) {
  const lum = ([r, g, bl]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// How much of the image is "garden" rather than sky. The sky can be a vertical gradient,
// so each pixel is compared with the left-edge pixel of its own row (the island floats in the
// middle, so the edges are sky). Also counts distinct colours (rounded to 32 levels).
export function drawnStats({ width, height, data }) {
  let drawn = 0;
  const colours = new Set();
  for (let y = 0; y < height; y++) {
    const s = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = s + x * 4;
      const d = Math.abs(data[i] - data[s]) + Math.abs(data[i + 1] - data[s + 1]) + Math.abs(data[i + 2] - data[s + 2]);
      if (d > 24) drawn++;
      colours.add(((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3));
    }
  }
  return { drawnShare: drawn / (width * height), colours: colours.size };
}

// Share of pixels that differ between two same-size images.
export function diffShare(a, b) {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (d > 24) n++;
  }
  return n / (a.width * a.height);
}

export function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

// Runs an eval body with a server and a browser, collecting problems; prints PASS or FAIL.
export async function run(name, body, { webgl = true, passMessage } = {}) {
  const server = await serve();
  const browser = await launch({ webgl });
  const problems = [];
  try {
    await body({ browser, base: server.url, problem: (p) => problems.push(p) });
  } catch (e) {
    problems.push(`error: ${e.message}`);
  } finally {
    await browser.close();
    server.close();
  }
  if (problems.length) {
    console.error(`FAIL (${name}):\n- ` + problems.join("\n- "));
    process.exit(1);
  }
  // passMessage may be a function, for a message that depends on what was measured (E34's limits).
  console.log(`PASS (${name}): ${typeof passMessage === "function" ? passMessage() : passMessage}`);
  process.exit(0);
}
