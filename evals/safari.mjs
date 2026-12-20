// Spec 014 (#38): the garden moves in Safari. Runs in WebKit (Playwright), after `npm run build`
// and `npm run setup:webkit`. One check per eval:
//   node evals/safari.mjs live    E69 (guard) normal motion: live scene, turns, clouds drift, pixels change;
//                                 also with Low Power Mode's slower frames (30 and ~8 fps) and older GPU names
//   node evals/safari.mjs turn    E70 with Reduce Motion the island still turns slowly
//   node evals/safari.mjs clouds  E71 with Reduce Motion the clouds still drift
//   node evals/safari.mjs motion  E72 the ?timing panel names the motion setting
//   node evals/safari.mjs loop    E73 the ?timing panel says the loop is running
//   node evals/safari.mjs still   E74 ?eval&still freezes the garden (for the evals that need still frames)
//   node evals/safari.mjs skipfade   E75  the fade doesn't run (no transitionend): the poster still hands over
//   node evals/safari.mjs cancelfade E116 the fade is cancelled part way: the poster still hands over
//   node evals/safari.mjs gpu        E117 GPU trouble while loading (shaders never reported compiled; the WebGL
//                                     context lost and restored): the island still starts
//   node evals/safari.mjs oldsafari  E119 (guard) a Safari-15-era runtime (no requestIdleCallback, newer APIs
//                                     deleted): the island still starts and moves
//   node evals/safari.mjs syntax     E120 every built script parses in Safari 15 (iOS 15, the first with WebGL 2)
//   node evals/safari.mjs stuck      E118 a garden stuck loading still shows the ?timing panel, saying where
// E75-E117 inject one fault into WebKit (an init script) and ask: does what's ON SCREEN move?
// The poster is a still of the scene's first frame and sits above the canvas until "ready", so a
// stalled hand-off looks exactly like #38: a still island and sky, with the scene running unseen.
// Every check waits for "changes at all" (or "never changes") with generous timeouts: no speeds or
// frame rates are measured, so another run on the same machine can't tip it.
import { LAPTOP, PHONE, changes, gardenState, newPage, run } from "./lib/webkit.mjs";

const screen = (p) => p.locator("#garden").screenshot().then((b) => b.toString("base64"));

const angle = (p) => p.evaluate(() => window.__garden.state().angle);
const clouds = (p) => p.evaluate(() => window.__garden.clouds().map((c) => [Math.round(c.x), Math.round(c.y)]));
const pixels = (p) => p.locator("#garden canvas").screenshot().then((b) => b.toString("base64"));
const panel = async (p) => {
  try { await p.waitForSelector("#garden-timing", { timeout: 20000 }); } catch { return null; }
  return p.evaluate(() => document.getElementById("garden-timing").innerText.replace(/\s+/g, " "));
};

// Conditions a real iPhone can be in that headless WebKit isn't, as init scripts. These already
// work today (E69 and E119 guard them).
const renamedGpu = (name) => () => {
  const get = WebGL2RenderingContext.prototype.getParameter;
  WebGL2RenderingContext.prototype.getParameter = function (p) { return p === 0x9246 ? name : get.call(this, p); }; // UNMASKED_RENDERER_WEBGL
};
const VARIANTS = {
  // Low Power Mode caps Safari at 30 fps; a weak or busy phone can be slower still.
  lowpower30: () => { const raf = requestAnimationFrame.bind(window); let skip = false; window.requestAnimationFrame = (cb) => raf((t) => ((skip = !skip) ? cb(t) : raf(cb))); },
  lowpower8: () => { const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => setTimeout(() => raf(cb), 120); },
  // Older iOS names the GPU per chip; the software-GPU check must not refuse them.
  gpuA9: `(${renamedGpu})("Apple A9 GPU")`,
  gpuPowerVR: `(${renamedGpu})("PowerVR SGX 554")`,
  nodebuginfo: () => { const get = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return n === "WEBGL_debug_renderer_info" ? null : get.call(this, n); }; },
  // Safari 15.0 (iOS 15, the first with WebGL 2): no requestIdleCallback, and none of the APIs added since.
  safari15: () => {
    delete window.requestIdleCallback; delete window.cancelIdleCallback;
    for (const [o, k] of [[Array.prototype, "at"], [Array.prototype, "findLast"], [Array.prototype, "findLastIndex"], [String.prototype, "at"],
      [Object, "hasOwn"], [window, "structuredClone"], [window, "OffscreenCanvas"], [window, "scheduler"], [crypto, "randomUUID"],
      [Promise, "withResolvers"], [Array.prototype, "toSorted"], [Array.prototype, "toReversed"], [Array.prototype, "with"], [Object, "groupBy"]]) {
      try { delete o[k]; } catch {}
    }
  },
};

async function open(browser, base, problem, { query = "?eval", device = LAPTOP, reducedMotion = false, variant } = {}) {
  const page = await newPage(browser, { device, reducedMotion });
  if (variant) await page.context().addInitScript(VARIANTS[variant]);
  await page.goto(`${base}/${query}`);
  const state = await gardenState(page);
  const name = `${device === PHONE ? "phone" : "laptop"}, ${reducedMotion ? "Reduce Motion" : "normal motion"}${variant ? `, ${variant}` : ""}`;
  if (state !== "ready") { problem(`${name}: garden is "${state}", not live`); return null; }
  return Object.assign(page, { label: name });
}

const checks = {
  live: ["E69", "WebKit shows the live garden and it moves (laptop, phone, Low Power frame rates, older GPU names)", async ({ browser, base, problem }) => {
    for (const [device, variant] of [[LAPTOP], [PHONE], [PHONE, "lowpower30"], [PHONE, "lowpower8"], [PHONE, "gpuA9"], [PHONE, "gpuPowerVR"], [PHONE, "nodebuginfo"]]) {
      const page = await open(browser, base, problem, { device, variant });
      if (!page) continue;
      const [a0, a1] = await changes(page, angle);
      console.log(`${page.label}: angle ${a0.toFixed(3)} -> ${a1.toFixed(3)}`);
      if (a1 === a0) problem(`${page.label}: the island didn't turn`);
      const [c0, c1] = await changes(page, clouds);
      if (JSON.stringify(c0) === JSON.stringify(c1)) problem(`${page.label}: no cloud moved`);
      const [p0, p1] = await changes(page, pixels);
      if (p0 === p1) problem(`${page.label}: the canvas on screen never changed`);
      if (page.errors.length) problem(`${page.label}: page errors: ${page.errors.join("; ")}`);
      await page.context().close();
    }
  }],
  turn: ["E70", "with Reduce Motion the island still turns (control: it turns with normal motion)", async ({ browser, base, problem }) => {
    for (const reducedMotion of [false, true]) {
      const page = await open(browser, base, problem, { reducedMotion });
      if (!page) continue;
      const [a0, a1] = await changes(page, angle);
      console.log(`${page.label}: angle ${a0.toFixed(3)} -> ${a1.toFixed(3)}`);
      if (a1 === a0) problem(reducedMotion ? "Reduce Motion: the island never turns (angle unchanged for 8 s)" : "control: the island didn't turn with normal motion, so the check is broken");
      await page.context().close();
    }
  }],
  clouds: ["E71", "with Reduce Motion the clouds still drift (control: they drift with normal motion)", async ({ browser, base, problem }) => {
    for (const reducedMotion of [false, true]) {
      const page = await open(browser, base, problem, { reducedMotion });
      if (!page) continue;
      const [c0, c1] = await changes(page, clouds);
      const moved = JSON.stringify(c0) !== JSON.stringify(c1);
      console.log(`${page.label}: clouds ${moved ? "moved" : "still"}`);
      if (!moved) problem(reducedMotion ? "Reduce Motion: no cloud moved in 8 s" : "control: no cloud moved with normal motion, so the check is broken");
      await page.context().close();
    }
  }],
  motion: ["E72", "the ?timing panel names the motion setting", async ({ browser, base, problem }) => {
    for (const reducedMotion of [false, true]) {
      const page = await open(browser, base, problem, { query: "?timing", reducedMotion });
      if (!page) continue;
      const text = await panel(page);
      const want = reducedMotion ? "motion: reduced" : "motion: full";
      console.log(`${page.label}: ${text?.slice(0, 40)}… ${text?.includes(want) ? "has" : "lacks"} "${want}"`);
      if (!text || !text.includes("garden live")) problem(`${page.label}: control: no ?timing panel saying "garden live"`);
      else if (!text.includes(want)) problem(`${page.label}: panel doesn't say "${want}"`);
      await page.context().close();
    }
  }],
  loop: ["E73", "the ?timing panel says the loop is running, with and without Reduce Motion", async ({ browser, base, problem }) => {
    for (const reducedMotion of [false, true]) {
      const page = await open(browser, base, problem, { query: "?timing", reducedMotion });
      if (!page) continue;
      const text = await panel(page);
      if (!text || !text.includes("garden live")) problem(`${page.label}: control: no ?timing panel saying "garden live"`);
      else if (!text.includes("loop: running")) problem(`${page.label}: panel doesn't say "loop: running"${/loop: \w+/.test(text) ? ` (says "${text.match(/loop: \w+/)[0]}")` : ""}`);
      await page.context().close();
    }
  }],
  still: ["E74", "?eval&still freezes the garden (control: plain ?eval moves)", async ({ browser, base, problem }) => {
    for (const query of ["?eval", "?eval&still"]) {
      const page = await open(browser, base, problem, { query });
      if (!page) continue;
      const a0 = await angle(page), c0 = await clouds(page), p0 = await pixels(page);
      await page.waitForTimeout(1500);
      const same = a0 === (await angle(page)) && JSON.stringify(c0) === JSON.stringify(await clouds(page)) && p0 === (await pixels(page));
      console.log(`${query}: ${same ? "still" : "moving"}`);
      if (query === "?eval" && same) problem("control: plain ?eval didn't move, so the check is broken");
      if (query !== "?eval" && !same) problem("?eval&still: the garden still moves (angle, clouds or pixels changed in 1.5 s)");
      await page.context().close();
    }
  }],
};

// The faults, as init scripts. Each stands in for something WebKit does on its own: skips a
// transition, cancels one, or never reports a shader as compiled.
const FAULTS = {
  // No fade: with no transition there's no transitionend.
  skipfade: () => addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "#garden canvas { transition: none !important; }";
    document.head.append(st);
  }),
  // The fade starts, then is cancelled (transitioncancel, never transitionend): the canvas is
  // taken out of rendering for a moment as soon as it gets .shown.
  cancelfade: () => addEventListener("DOMContentLoaded", () => {
    const g = document.getElementById("garden");
    new MutationObserver((_, obs) => {
      const c = g.querySelector("canvas.shown");
      if (!c) return;
      obs.disconnect();
      requestAnimationFrame(() => { c.style.display = "none"; c.offsetWidth; c.style.display = ""; });
    }).observe(g, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }),
  // The WebGL context is lost as the scene starts building (an iPhone short of memory does this)
  // and comes back half a second later.
  contextlost: () => {
    const make = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const gl = make.call(this, type, ...rest);
      if (type === "webgl2" && gl && !window.__lostOnce) {
        window.__lostOnce = true;
        const lose = gl.getExtension("WEBGL_lose_context");
        const mark = performance.mark.bind(performance);
        performance.mark = (name, opts) => {
          const r = mark(name, opts);
          if (name === "garden: code" && lose) { lose.loseContext(); setTimeout(() => lose.restoreContext(), 500); }
          return r;
        };
      }
      return gl;
    };
  },
  // KHR_parallel_shader_compile is offered but COMPLETION_STATUS_KHR never turns true.
  shaders: () => {
    const get = WebGL2RenderingContext.prototype.getProgramParameter;
    WebGL2RenderingContext.prototype.getProgramParameter = function (p, n) { return n === 0x91b1 ? false : get.call(this, p, n); };
  },
};

// With the fault in, the garden must reach "ready", hide the poster, and what's on screen must move.
const handsOver = (...faults) => async (ctx) => { for (const f of faults) await handsOverOne(f)(ctx); };
const handsOverOne = (fault, device = PHONE) => async ({ browser, base, problem }) => {
  const page = await newPage(browser, { device });
  await page.context().addInitScript(FAULTS[fault]);
  await page.goto(`${base}/?eval`);
  const state = await gardenState(page);
  const poster = await page.evaluate(() => getComputedStyle(document.querySelector(".garden-poster")).visibility);
  const canvas = await page.evaluate(() => !!document.querySelector("#garden canvas"));
  const [s0, s1] = await changes(page, screen);
  console.log(`${fault}: state ${state}, poster ${poster}, canvas ${canvas}, on screen ${s0 === s1 ? "still" : "moving"}`);
  if (state !== "ready") problem(`${fault}: #garden ended at data-state="${state}", not ready, after 20 s`);
  if (poster !== "hidden") problem(`${fault}: the poster still covers the garden`);
  if (s0 === s1) problem(`${fault}: nothing on screen moved in 8 s (the island and sky look still)`);
  // Control: the same page without the fault hands over and moves, so a failure is the fault's.
  const ctrl = await open(browser, base, problem, { device });
  if (ctrl) {
    const [c0, c1] = await changes(ctrl, screen);
    if (c0 === c1) problem("control: without the fault nothing moved either, so the check is broken");
  } else problem("control: without the fault the garden didn't get ready, so the check is broken");
};

checks.skipfade = ["E75", "the poster hands over to the moving island even when the fade never runs (control: no fault)", handsOver("skipfade")];
checks.cancelfade = ["E116", "the poster hands over to the moving island when the fade is cancelled (control: no fault)", handsOver("cancelfade")];
checks.gpu = ["E117", "the island starts and moves despite GPU trouble while loading: shaders never reported compiled; context lost and restored (control: no fault)", handsOver("shaders", "contextlost")];
checks.oldsafari = ["E119", "with a Safari-15-era runtime (no requestIdleCallback, newer APIs deleted) the island starts and moves", async ({ browser, base, problem }) => {
  const page = await open(browser, base, problem, { device: PHONE, variant: "safari15" });
  if (!page) return;
  const [s0, s1] = await changes(page, screen);
  console.log(`${page.label}: on screen ${s0 === s1 ? "still" : "moving"}`);
  if (s0 === s1) problem(`${page.label}: nothing on screen moved in 8 s`);
  if (page.errors.length) problem(`${page.label}: page errors: ${page.errors.join("; ")}`);
}];
// Syntax can't be taken away from a new WebKit, so this one reads the built files: each script must
// come out of a Safari 15 lowering (oxc, via rolldown) the same as from an esnext one, i.e. use no
// syntax Safari 15 lacks (class static blocks need 16.4; an older Safari can't parse the file at all,
// the import() fails and the poster stays).
checks.syntax = ["E120", "every built script parses in Safari 15, the first with WebGL 2 (controls: a static-block fixture is caught, a plain one passes)", async ({ problem }) => {
  const { transform } = await import("rolldown/experimental");
  const { readFileSync, readdirSync } = await import("node:fs");
  const needsNewer = async (name, code) => (await transform(name, code, { target: "esnext" })).code !== (await transform(name, code, { target: "safari15" })).code;
  if (!(await needsNewer("f.js", readFileSync("evals/fixtures/safari15/static-block.js", "utf8")))) problem("control: a class static block wasn't caught, so the check is broken");
  if (await needsNewer("f.js", readFileSync("evals/fixtures/safari15/plain.js", "utf8"))) problem("control: a plain Safari 15 script was flagged, so the check is too strict");
  const files = readdirSync("dist/_astro").filter((f) => f.endsWith(".js"));
  if (!files.length) problem("control: no built scripts in dist/_astro");
  for (const f of files) {
    const code = readFileSync(`dist/_astro/${f}`, "utf8");
    const bad = await needsNewer(f, code);
    const hint = bad && /static\{/.test(code) ? " (it has class static blocks, Safari 16.4+)" : "";
    console.log(`${f}: ${bad ? "needs newer than Safari 15" + hint : "ok"}`);
    if (bad) problem(`${f} uses syntax Safari 15 can't parse${hint}`);
  }
}];
checks.stuck = ["E118", "a garden stuck loading still shows the ?timing panel, saying it's stuck and at which phase (control: a live garden's panel)", async ({ browser, base, problem }) => {
  // The 3D code's download never finishes: the garden can only stay on the poster. The panel
  // must still come up (after waiting long enough to call it stuck) so a phone can say why.
  const page = await newPage(browser, { device: PHONE });
  let held = 0;
  await page.route(/\/_astro\/scene\.[^/]*\.js$/, () => { held++; }); // never answered
  await page.goto(`${base}/?timing`, { waitUntil: "domcontentloaded" });
  let text = null;
  try { await page.waitForSelector("#garden-timing", { timeout: 25000 }); text = await page.evaluate(() => document.getElementById("garden-timing").innerText.replace(/\s+/g, " ")); } catch {}
  const state = await page.evaluate(() => document.getElementById("garden").dataset.state);
  console.log(`stuck: held ${held} request(s), state ${state}, panel ${text ? text.slice(0, 60) + "…" : "none"}`);
  if (!held) problem("control: the scene's code was never requested, so nothing was held back (check the route pattern)");
  if (!text) problem(`stuck at data-state="${state}" for 25 s and no ?timing panel came up`);
  else if (!/stuck/i.test(text) || !/download/.test(text)) problem(`the panel doesn't say it's stuck waiting for the download: "${text.slice(0, 120)}"`);
  const ctrl = await open(browser, base, problem, { query: "?timing", device: PHONE });
  if (ctrl) {
    try { await ctrl.waitForSelector("#garden-timing", { timeout: 20000 }); } catch { problem("control: a live garden shows no ?timing panel"); }
  }
}];

const which = process.argv[2];
if (!checks[which]) { console.error(`usage: node evals/safari.mjs ${Object.keys(checks).join("|")}`); process.exit(2); }
const [id, what, body] = checks[which];
await run(id, body, what);
