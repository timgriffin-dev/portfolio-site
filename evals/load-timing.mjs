// E33: `?timing` shows the garden's load timings on the page (spec 007, issue #21). Run after
// `npm run build`.
// Why: Tim measures on his iPhone, which has no dev tools to hand. With `?timing` in the URL the
// page shows, once the garden is ready (or has given up), a panel of load phases with their time
// in ms since the page started loading, plus what device it ran on. He reads it off or screenshots it.
// Contract: `#garden-timing`, visible and fully on the first screen (phone and laptop), text at least
// 12 px. One element per phase with `data-phase` and `data-ms`. Required phases, in this order:
//   idle, on screen, code, shaders, first frame, fade start, ready
// and also `page` (HTML parsed) and `poster` (poster shown), which may land anywhere before `ready`.
// Its text names the GPU (SwiftShader here), the screen size and pixel ratio, and whether the
// garden code came over the network or from the cache.
// Its `ready` must agree with when this eval saw `#garden[data-state="ready"]` (within 150 ms), so the
// numbers are real. With a software GPU and no `?eval` the garden falls back; the panel must still
// appear and say so, with the reason (this is what Tim would see if his phone fell back).
// Nothing-found check: without `?timing` there is no panel. Control: the `?timing` run finds it
// with the same selector.
import { LAPTOP, PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";

const ORDER = ["idle", "on screen", "code", "shaders", "first frame", "fade start", "ready"];
const ALSO = ["page", "poster"];
const AGREE_MS = 150;

// Records (page clock) when #garden first reads data-state=ready or fallback.
const watch = () => {
  window.__seen = {};
  const poll = () => {
    const s = document.getElementById("garden")?.dataset.state;
    if (s && s !== "loading" && !(s in window.__seen)) window.__seen[s] = performance.now();
    if (!window.__seen.ready && !window.__seen.fallback) requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
};

async function panel(page) {
  try {
    await page.waitForSelector("#garden-timing", { timeout: 5000 });
  } catch {
    return null;
  }
  return page.evaluate(() => {
    const p = document.getElementById("garden-timing");
    const r = p.getBoundingClientRect(), cs = getComputedStyle(p);
    const sizes = [p, ...p.querySelectorAll("*")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .map((e) => parseFloat(getComputedStyle(e).fontSize));
    return {
      text: p.innerText,
      phases: [...p.querySelectorAll("[data-phase]")].map((e) => ({ phase: e.dataset.phase, ms: Number(e.dataset.ms) })),
      box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight },
      shown: cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0.5 && r.width > 0 && r.height > 0,
      minFont: Math.min(...sizes),
      seen: window.__seen,
    };
  });
}

function checkPanel(name, p, problem) {
  if (!p.shown) problem(`${name}: the panel isn't visible`);
  const b = p.box;
  if (b.left < 0 || b.top < 0 || b.right > b.w || b.bottom > b.h) problem(`${name}: the panel isn't fully on the first screen (${JSON.stringify(b)})`);
  if (!(p.minFont >= 12)) problem(`${name}: text smaller than 12 px (${p.minFont} px)`);
  if (!/\d+\s*[x×]\s*\d+/.test(p.text) || !/(dpr|pixel ratio|@)\s*[\d.]+|[\d.]+\s*x\b/i.test(p.text)) problem(`${name}: no screen size and pixel ratio in the text`);
}

await run("E33", async ({ browser, base, problem }) => {
  for (const [name, viewport] of [["phone", PHONE], ["laptop", LAPTOP]]) {
    const page = await newPage(browser, { viewport });
    await page.setCacheEnabled(false);
    await page.evaluateOnNewDocument(watch);
    await page.goto(`${base}/?eval&timing`);
    if (!(await waitForGarden(page, "ready", 30000))) { problem(`${name}: the garden never got ready`); await page.close(); continue; }
    const p = await panel(page);
    await page.close();
    if (!p) { problem(`${name}: no #garden-timing panel with ?timing`); continue; }
    console.log(`${name}: ${p.phases.map((x) => `${x.phase} ${Math.round(x.ms)}`).join(", ")}`);
    checkPanel(name, p, problem);
    const at = Object.fromEntries(p.phases.map((x) => [x.phase, x.ms]));
    for (const ph of [...ORDER, ...ALSO]) if (!(Number.isFinite(at[ph]) && at[ph] >= 0)) problem(`${name}: phase "${ph}" missing or not a number`);
    for (let i = 1; i < ORDER.length; i++)
      if (at[ORDER[i]] < at[ORDER[i - 1]]) problem(`${name}: "${ORDER[i]}" (${at[ORDER[i]]}) before "${ORDER[i - 1]}" (${at[ORDER[i - 1]]})`);
    for (const ph of ALSO) if (at[ph] > at.ready) problem(`${name}: "${ph}" after "ready"`);
    if (Math.abs(at.ready - p.seen.ready) > AGREE_MS) problem(`${name}: panel says ready at ${Math.round(at.ready)} ms, the page reached it at ${Math.round(p.seen.ready)} ms`);
    if (!/swiftshader/i.test(p.text)) problem(`${name}: the panel doesn't name the GPU`);
    if (!/network|cache/i.test(p.text)) problem(`${name}: the panel doesn't say whether the garden code came from the network or the cache`);
  }

  // Fallback: a software GPU without ?eval keeps the poster; the panel still shows, and says why.
  {
    const page = await newPage(browser, { viewport: PHONE });
    await page.evaluateOnNewDocument(watch);
    await page.goto(`${base}/?timing`);
    const fell = await waitForGarden(page, "fallback", 10000);
    const p = await panel(page);
    await page.close();
    if (!fell) problem("fallback: a software GPU without ?eval didn't fall back");
    if (!p) problem("fallback: no #garden-timing panel when the garden falls back");
    else {
      checkPanel("fallback", p, problem);
      if (!/fallback|poster only|no live/i.test(p.text) || !/software|swiftshader/i.test(p.text)) problem(`fallback: the panel doesn't say it fell back and why: "${p.text.slice(0, 200)}"`);
    }
  }

  // Nothing found without ?timing (control: the runs above found it with the same selector).
  {
    const page = await newPage(browser, { viewport: PHONE });
    await page.goto(`${base}/?eval`);
    await waitForGarden(page, "ready", 30000);
    await new Promise((r) => setTimeout(r, 1000));
    const there = await page.$("#garden-timing");
    await page.close();
    if (there) problem("without ?timing a #garden-timing panel shows");
  }
}, { passMessage: "?timing shows every load phase in order, agreeing with the page, on phone and laptop and on fallback; no panel without it" });
