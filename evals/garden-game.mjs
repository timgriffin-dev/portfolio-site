// Spec 020 (Curly's garden game, #51): E146-E182. Run as `node evals/garden-game.mjs <part>`.
// Every browser page loads with ?eval: on a software GPU (the test browser) the garden otherwise
// shows only its poster (Garden.astro).
// Static parts (modules, tuning, sequences, features) read src/ and run the sim in Node, which
// strips TypeScript types itself. Browser parts run after `npm run build` and use the ?eval hooks
// the spec adds (spec 020, "Eval hooks"):
//   window.__garden: curly(t?), programs(), world(), setPlaneClock(s), planeWrapAt(), lightTypes()
//     (plus spec 016's layout(), groundAt(), project(), stats(), sky())
//   window.__game: freeze(on), ticks(n), frame(ms), state(), command(c), island(), catchIn(),
//     curly(), world(), started, set(opts), features(), drawn(), pick(x, y), sky()
// Island space throughout (x, z before the island's turn; y up); a yaw faces (sin yaw, cos yaw).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const part = process.argv[2];
const ROOT = resolve(".");
const GAME = "src/garden/game";
const NODE_ONLY = new Set(["modules", "tuning", "sequences", "features", "chunks"]);
const lib = NODE_ONLY.has(part) ? null : await import("./lib/browser.mjs");

// ---------------------------------------------------------------- shared helpers
const read = (p) => readFileSync(p, "utf8");
const lines = (p) => read(p).split("\n").length;
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const median = (a) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// A seeded random number generator (mulberry32), so a run picks the same spots every time.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
async function importTs(path, problem) {
  if (!existsSync(path)) { problem(`${path} doesn't exist (spec 020 adds it)`); return null; }
  try { return await import(pathToFileURL(resolve(path)).href); } catch (e) { problem(`${path} doesn't import in Node: ${e.message}`); return null; }
}
// Runs a Node-only part with the same PASS/FAIL output as lib/browser.mjs's run().
async function runNode(name, body, passMessage) {
  const problems = [];
  try { await body((p) => problems.push(p)); } catch (e) { problems.push(`error: ${e.message}`); }
  if (problems.length) { console.error(`FAIL (${name}):\n- ` + problems.join("\n- ")); process.exit(1); }
  console.log(`PASS (${name}): ${passMessage}`);
  process.exit(0);
}

// The signed-off tuning (804a90f), spec 020's Scope.
const TUNED = {
  walkSpeed: 1.7, turnRate: 14, hopTime: 0.5, hopArc: 0.45, hopMaxDist: 2.2, hopMaxUp: 1.3,
  catchWindow: 1.8, catchReach: 1.5, planePeriod: 24, planeGap: 1.6, planeDrop: 0.35, planeScale: 1.5,
  gravity: 14, rescueDrop: 0.9, birdSwoop: 0.75, birdTime: 2.0, birdFlap: 20, arriveDist: 0.3,
  gaitFade: 0.25, holdDelay: 0.22, repathEvery: 0.12, camDist: 12.5, camPitch: 34, camEase: 2.5,
  turnStop: 1, introTime: 1.4, planeBlend: 2.5, leaveTime: 2.5, lampGain: 0.1, lampReach: 1.8,
  viewTurn: 40, ringTime: 0.5, swimCost: 3, swimSpeed: 0.45, chestDepth: 0.2, paddleRate: 9,
  rippleEvery: 0.35, frogHop: 0.3, frogBack: 1.2, cutFly: 5.8, cutJump: 0.55, cutLow: 0.85,
  cutExit: 1.6, squashTime: 0.25, shiftMax: 1.5, shiftEase: 8, treeZoom: 0.3, treeEase: 1.2, treeShift: 0.24, rideIn: 0.4, loopTime: 1.6, rideSpring: 8, wanderAmp: 4, wanderHoverAmp: 6, wanderPeriod: 2.8, wanderStagger: 0.12,
};
function tuningProblems(T) {
  const out = [];
  if (!T || typeof T !== "object") return ["no TUNING object"];
  for (const [k, v] of Object.entries(TUNED)) if (T[k] !== v) out.push(`${k} is ${T[k]}, want ${v}`);
  for (const k of Object.keys(T)) if (!(k in TUNED)) out.push(`${k} isn't in the signed-off table (cloudTime and recovery are dropped)`);
  return out;
}

// What a sim file may not use, and may import (spec 020's module split).
const SIM_BANNED = [/\bdocument\b/, /\bwindow\b/, /\bperformance\b/, /\bDate\b/, /requestAnimationFrame/, /Math\.random/];
function simProblems(file, text) {
  const out = [], code = stripComments(text);
  for (const re of SIM_BANNED) if (re.test(code)) out.push(`${file} uses ${re.source.replace(/\\b/g, "").replace(/\\/g, "")}`);
  for (const m of code.matchAll(/(?:import|export)\s[^"'`]*?from\s*["'`]([^"'`]+)["'`]|import\(\s*["'`]([^"'`]+)["'`]/g)) {
    const spec = m[1] ?? m[2];
    const ok = /^\.\/[\w/-]+\.ts$/.test(spec) || /^\.\.\/cutscenes\/[\w-]+\.ts$/.test(spec) || spec === "../island-data.ts" || spec === "../../plane-path.ts";
    if (!ok) out.push(`${file} imports "${spec}" (sim may import only sim/, cutscenes/, island-data.ts's types and plane-path.ts)`);
  }
  return out;
}

// ---------------------------------------------------------------- browser helpers
async function openGarden(browser, base, problem, { viewport, scheme = "light", reduce = false, query = "eval", label = "laptop" } = {}) {
  const page = await lib.newPage(browser, { viewport: viewport ?? lib.LAPTOP, scheme, reducedMotion: reduce });
  await page.goto(`${base}/?${query}`);
  if (!(await lib.waitForGarden(page, "ready", 60000))) { problem(`${label}: #garden never reached data-state="ready"`); return null; }
  await new Promise((r) => setTimeout(r, 500));
  return page;
}
// Opens the homepage straight into play (?play), frozen, past the intro.
async function openPlay(browser, base, problem, opts = {}) {
  const label = opts.label ?? "laptop";
  const page = await openGarden(browser, base, problem, { ...opts, query: `play&eval${opts.query ? "&" + opts.query : ""}` });
  if (!page) return null;
  try {
    await page.waitForFunction(() => window.__game?.ticks, { timeout: 15000 });
  } catch {
    problem(`${label}: window.__game isn't available with ?play&eval (spec 020 adds the game and its hooks)`);
    await page.close();
    return null;
  }
  await page.evaluate(`(${inPage})()`);
  await page.evaluate(() => { __game.freeze(true); __r.until(() => __game.state().mode !== "intro", 600); __r.until(() => __game.state().mode === "idle", 900); });
  return page;
}
// In-page helpers, as window.__r.
function inPage() {
  const G = window.__game;
  window.__r = {
    until(test, max = 60 * 20) { for (let i = 0; i < max; i++) { if (test()) return i; G.ticks(1); } return -1; },
    idle(max = 60 * 20) { G.ticks(2); return window.__r.until(() => ["idle", "sit"].includes(G.state().mode), max); },
    hop(target) { G.command({ kind: "hop", target }); return window.__r.idle(); },
    move(x, z) { G.command({ kind: "move", x, z }); return window.__r.idle(); },
    plat(name) { return G.island().platforms.find((p) => p.name === name); },
    cell(x, z) {
      const g = G.island().grid, i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell);
      return g.rows[j]?.[i] ?? "#";
    },
    // Climb to the hop tree's top, then wait for a catchable moment (catchIn() 0). -1 if none.
    toTreeAndWait(extra = 0) {
      const R = window.__r;
      R.hop("hop bush"); R.hop("hop tree");
      for (let k = 0; k < 60; k++) {
        const n = G.catchIn();
        if (n >= 0) { G.ticks(n + extra); return n; }
        G.ticks(60);
      }
      return -1;
    },
    // Hop for the plane now and run until he's on it, falling, or 3 s pass.
    planeHop() {
      G.command({ kind: "plane" });
      window.__r.until(() => { const s = G.state(); return s.curly.on === "plane" || ["fall", "rescue"].includes(s.mode); }, 180);
      return G.state();
    },
  };
}

// ---------------------------------------------------------------- parts
const parts = {
  // E146: the module split.
  async modules() {
    await runNode("E146", async (problem) => {
      const need = ["index.ts", "island-data.ts", "sim/index.ts", "sim/tuning.ts", "sim/features.ts", "sim/sequence.ts",
        "cutscenes/joyride.ts", "render/view.ts", "input/pointer.ts", "input/keys.ts", "tune.ts"].map((f) => join(GAME, f));
      need.push("src/garden/curly.ts", "src/garden/plane-path.ts");
      for (const f of need) if (!existsSync(f)) problem(`${f} is missing`);
      const files = walk(GAME).filter((f) => /\.(ts|js)$/.test(f));
      for (const f of files) if (lines(f) > 400) problem(`${f} is ${lines(f)} lines (400 at most)`);
      for (const f of files.filter((f) => f.startsWith(join(GAME, "sim")))) for (const p of simProblems(f, read(f))) problem(p);
      for (const f of files.filter((f) => /\/(render|input)\//.test(f))) {
        const code = stripComments(read(f));
        const m = code.match(/\bstate(?:\.\w+)+\s*(?:[+\-*/]?=)(?!=)/);
        if (m) problem(`${f} changes the sim's state (${m[0].trim()}); render/ and input/ only read it`);
      }
      for (const f of walk("src")) {
        const t = read(f);
        for (const w of ["proto-game", "__play", "PROTOTYPE"]) if (t.includes(w)) problem(`${f} still has "${w}" (the prototype isn't merged)`);
      }
      // Controls: the checker catches a planted Math.random(); PATH is found where the island's read.
      const planted = simProblems(join(GAME, "sim/walk.ts"), (files.find((f) => f.includes("/sim/")) ? read(files.find((f) => f.includes("/sim/"))) : "export const a = 1;\n") + "\nexport const r = Math.random();\n");
      if (!planted.some((p) => p.includes("Math.random"))) problem("control: a planted Math.random() in a sim file wasn't caught");
      const pathRead = ["src/garden/scene.ts", join(GAME, "island-data.ts")].some((f) => existsSync(f) && /\bPATH\b/.test(read(f)));
      if (!pathRead) problem("control: PATH isn't read in scene.ts or island-data.ts, so the search is broken");
    }, "the game is split into sim, cutscenes, render, input and island data; the sim is pure; no file over 400 lines; no prototype left");
  },

  // E165: the tuning table.
  async tuning() {
    await runNode("E165", async (problem) => {
      const f = join(GAME, "sim/tuning.ts");
      const mod = await importTs(f, problem);
      if (!mod) return;
      for (const p of tuningProblems(mod.TUNING)) problem(p);
      const others = walk("src").filter((p) => !p.endsWith("sim/tuning.ts") && !p.endsWith("game/tune.ts")).map((p) => [p, read(p)]);
      for (const k of Object.keys(TUNED)) {
        if (k.startsWith("wander")) {
          const css = "--wander" + k.slice(6).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
          const idx = others.find(([p]) => p.endsWith("index.astro"));
          const unit = k === "wanderPeriod" || k === "wanderStagger" ? "s" : "px";
          if (!idx || !new RegExp(`${css}:\\s*${TUNED[k]}${unit}`).test(idx[1])) problem(`index.astro's ${css} default isn't ${TUNED[k]}${unit} (TUNING.${k})`);
        } else if (!others.some(([, t]) => new RegExp(`\\b${k}\\b`).test(t))) problem(`TUNING.${k} isn't used outside tuning.ts and tune.ts`);
      }
      if (!tuningProblems({ ...TUNED, catchWindow: 0.8 }).length) problem("control: a table with catchWindow 0.8 wasn't caught");
    }, "TUNING holds exactly the 56 values (48 signed off, plus the tagline dodge's 2, the tree zoom's 3, rideIn, rideSpring and loopTime), and each is used");
  },

  // E170: cutscenes are data, played by sequence.ts.
  async sequences() {
    await runNode("E170", async (problem) => {
      const jf = join(GAME, "cutscenes/joyride.ts");
      const joy = await importTs(jf, problem);
      if (joy) {
        const code = stripComments(read(jf));
        for (const w of [/\bfunction\b/, /=>/, /\bclass\b/]) if (w.test(code)) problem(`${jf} has ${w.source.replace(/\\b/g, "")}: a cutscene is data, its logic lives in sequence.ts`);
        const seq = Object.values(joy).find((v) => v && typeof v === "object" && Array.isArray(v.tracks));
        if (!seq) problem(`${jf} exports no Sequence (an object with tracks)`);
        const tricks = seq?.tricks ?? [];
        const want = { loop: [1.2, 2.8], roll: [2.9, 3.8], wave: [4.1, 5.0] };
        for (const [kind, [from, to]] of Object.entries(want)) {
          const t = tricks.find((x) => x.kind === kind);
          if (!t || !near(t.from, from, 1e-9) || !near(t.to, to, 1e-9)) problem(`the joyride's ${kind} isn't ${from}-${to} s (${JSON.stringify(t)})`);
        }
      }
      const sq = await importTs(join(GAME, "sim/sequence.ts"), problem);
      if (!sq) return;
      if (typeof sq.startSequence !== "function") return problem("sequence.ts doesn't export startSequence(seq)");
      const fixture = { name: "fixture", duration: 1, tracks: [{ key: "a", keys: [[0, 0], [1, 10]] }, { key: "b", keys: [[0, 2], [0.5, 4], [1, 2]] }], events: [{ at: 0.5, name: "ping" }] };
      const playOnce = () => {
        const p = sq.startSequence(fixture), out = [];
        for (let i = 1; i <= 60; i++) out.push(p.step());
        return out;
      };
      const a = playOnce(), b = playOnce();
      if (JSON.stringify(a) !== JSON.stringify(b)) problem("the fixture sequence played differently twice");
      const fired = a.findIndex((s) => (s.events ?? []).includes("ping")) + 1;
      if (fired !== 30) problem(`control: the event at 0.5 s fired at step ${fired}, want 30`);
      if (!near(a[29]?.values?.a, 5, 1e-6) || !near(a[59]?.values?.a, 10, 1e-6)) problem(`track a isn't 5 at 0.5 s and 10 at 1 s (${a[29]?.values?.a}, ${a[59]?.values?.a})`);
      if (!near(a[29]?.values?.b, 4, 1e-6)) problem(`track b isn't 4 at 0.5 s (${a[29]?.values?.b})`);
    }, "the joyride is data with its tricks at 1.2-2.8, 2.9-3.8 and 4.1-5.0 s; sequence.ts plays a fixture the same way twice, its event at step 30");
  },

  // E181: room for new features.
  async features() {
    await runNode("E181", async (problem) => {
      const reg = await importTs(join(GAME, "sim/features.ts"), problem);
      const simMod = await importTs(join(GAME, "sim/index.ts"), problem);
      const isl = await importTs(join(GAME, "island-data.ts"), problem);
      const fx = await importTs("evals/fixtures/game-feature.ts", problem);
      if (!reg || !simMod || !isl || !fx) return;
      const ids = (reg.FEATURES ?? []).map((f) => f.id);
      for (const id of ["walk", "hop", "bench", "plane", "joyride", "swim", "frog", "rescue", "sun"]) if (!ids.includes(id)) problem(`sim/features.ts doesn't list "${id}" (has ${ids.join(", ")})`);
      const layout = JSON.parse(read("evals/fixtures/island-layout.json"));
      const island = isl.fromLayout(layout);
      const day = fx.run({ createSim: simMod.createSim, FEATURES: reg.FEATURES, island, night: false });
      const night = fx.run({ createSim: simMod.createSim, FEATURES: reg.FEATURES, island, night: true });
      for (const [what, ok] of Object.entries(day.checks)) if (!ok) problem(`fixture feature by day: ${what}`);
      if (day.actorSeen) problem("the night-only actor was there by day");
      if (!night.actorSeen) problem("the night-only actor wasn't there at night");
    }, "the registry lists the game's features; a fixture feature adds a moving platform, a moving blocker, a sky tap target, a night-only actor and a sequence without touching other files");
  },

  // E149: chunks and sizes.
  async chunks() {
    await runNode("E149", async (problem) => {
      const dir = "dist/_astro";
      if (!existsSync(dir)) return problem("no dist/_astro: run npm run build first");
      const files = readdirSync(dir).filter((f) => f.endsWith(".js"));
      const scene = files.find((f) => /^scene\.[\w-]+\.js$/.test(f));
      if (!scene) return problem("control: the 3D chunk (scene.*.js) isn't found");
      // (Gzip at level 9, as E95 and the spec's budgets measure it.)
      const raw = (f) => statSync(join(dir, f)).size, gz = (f) => gzipSync(readFileSync(join(dir, f)), { level: 9 }).length;
      if (raw(scene) > 613_988) problem(`scene chunk ${raw(scene)} bytes raw > 613,988 (605,796 + 8 KB)`);
      // (154,637 is main's chunk at gzip level 9, 2026-12-07, as E95 measures; 154,481 was gzip's default level.)
      // (Spec 024 added 256 bytes: the scene split, with the plant signs back in layoutData.)
      if (gz(scene) > 157_965) problem(`scene chunk ${gz(scene)} bytes gzipped > 157,965 (154,637 + 3 KB + 256 B)`);
      const game = files.find((f) => /^game\.[\w-]+\.js$/.test(f));
      if (!game) return problem("no game chunk (dist/_astro/game.*.js)");
      const staticImports = (f) => [...read(join(dir, f)).matchAll(/(?:import|from)\s*["']\.\/([\w.-]+\.js)["']/g)].map((m) => m[1]);
      // What the page has loaded before the game isn't the game's: the scene chunk, the garden's entry
      // script, and any chunk that entry imports (since spec 022 a second page script shares Vite's
      // small import helper with it, so the helper is a file of its own instead of part of the entry).
      const garden = files.filter((f) => /^Garden\./.test(f));
      const loaded = new Set([scene, ...garden, ...garden.flatMap(staticImports)]);
      const seen = new Set([game]), todo = [game];
      while (todo.length) for (const g of staticImports(todo.pop())) if (!loaded.has(g) && !seen.has(g)) { seen.add(g); todo.push(g); }
      let r = 0, z = 0;
      for (const f of seen) { r += raw(f); z += gz(f); if (read(join(dir, f)).includes("WebGLRenderer")) problem(`${f} has its own copy of three.js (WebGLRenderer)`); }
      console.log(`game chunks: ${[...seen].join(", ")}: ${r} raw, ${z} gzipped`);
      if (r > 60 * 1024) problem(`the game's chunks are ${r} bytes raw > 60 KB`);
      // (21 KB since 2026-12-08, was 20 KB: spec 020, Decisions; #85 replaces it with a measured limit.)
      if (z > 21 * 1024) problem(`the game's chunks are ${z} bytes gzipped > 21 KB`);
      const tune = files.find((f) => /^tune\.[\w-]+\.js$/.test(f));
      if (!tune) problem("the tune panel isn't a chunk of its own (dist/_astro/tune.*.js)");
      else if (seen.has(tune)) problem("the game chunk imports the tune panel statically");
      const html = read("dist/index.html");
      const early = [html, ...[...html.matchAll(/(?:href|src)="\/(_astro\/[^"]+\.(?:css|js))"/g)].map((m) => read(join("dist", m[1])))];
      if (early.some((t) => /game\.[\w-]+\.js/.test(t))) problem("index.html, its CSS or its entry script names the game chunk");
      const sceneText = read(join(dir, scene));
      if (!sceneText.includes(game)) problem("the scene chunk never loads the game chunk");
      if (new RegExp(`from\\s*["']\\./${game.replace(/\./g, "\\.")}["']`).test(sceneText)) problem("the scene chunk imports the game chunk statically (it must be import())");
    }, "a game chunk of its own within 60 KB / 21 KB, no three.js copy, the tune panel separate, the scene chunk within budget, loaded only by import()");
  },

  // E147: the sim runs headless, deterministic, and agrees with the browser.
  async headless() {
    await lib.run("E147", async ({ browser, base, problem }) => {
      const simMod = await importTs(join(GAME, "sim/index.ts"), problem);
      const isl = await importTs(join(GAME, "island-data.ts"), problem);
      const page = await openPlay(browser, base, problem);
      if (!simMod || !isl || !page) return;
      const layout = await page.evaluate(() => __garden.layout());
      const island = isl.fromLayout(layout);
      const hop = (n) => island.platforms.find((p) => p.name === n);
      const script = [[30, { kind: "move", x: hop("hop bush").x + 0.9, z: hop("hop bush").z + 0.9 }], [300, { kind: "hop", target: "hop bush" }],
        [480, { kind: "hop", target: "hop tree" }], [700, { kind: "plane" }], [1300, { kind: "move", x: layout.pond.x, z: layout.pond.z }], [1700, { kind: "leave" }]];
      const runOnce = (shift = 0) => {
        const sim = simMod.createSim(island), out = [];
        for (let i = 0; i < 1800; i++) {
          // (The control shifts "leave": every earlier command lands while he's idle, so a shift there washes out.)
          const cmds = script.filter(([at]) => at + (at === 1700 ? shift : 0) === i).map(([, c]) => c);
          sim.step(cmds);
          out.push(JSON.stringify(sim.state));
        }
        return { out, sim };
      };
      const a = runOnce(), b = runOnce();
      const firstDiff = a.out.findIndex((s, i) => s !== b.out[i]);
      if (firstDiff >= 0) problem(`two Node runs differ from step ${firstDiff}`);
      const clone = simMod.createSim(island);
      for (let i = 0; i < 900; i++) clone.step(script.filter(([at]) => at === i).map(([, c]) => c));
      const copy = structuredClone(clone.state), stepped = simMod.createSim(island, { state: copy });
      for (let i = 900; i < 1800; i++) { const c = script.filter(([at]) => at === i).map(([, c]) => c); clone.step(c); stepped.step(c); }
      if (JSON.stringify(clone.state) !== JSON.stringify(stepped.state)) problem("a cloned state stepped with the same commands ends differently (hidden state outside the state)");
      const shifted = runOnce(1);
      if (shifted.out[1799] === a.out[1799]) problem("control: a command one step later didn't change the end state");
      const inBrowser = await page.evaluate((script) => {
        __game.reset?.();
        const out = [];
        for (let i = 0; i < 1800; i++) { for (const [at, c] of script) if (at === i) __game.command(c); __game.ticks(1); }
        return __game.state();
      }, script);
      const nodeEnd = a.sim.state;
      const off = (x, y) => Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z);
      if (!inBrowser?.curly || !(off(inBrowser.curly, nodeEnd.curly) <= 1e-9)) problem(`the browser's run ends ${inBrowser?.curly ? off(inBrowser.curly, nodeEnd.curly) : "?"} from Node's`);
    }, { passMessage: "the sim runs in Node, the same every time, with no hidden state, and agrees with the browser" });
  },

  // E148: a fixed 60 Hz step.
  async ["fixed-step"]() {
    await lib.run("E148", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const res = {};
        const target = __game.island().platforms.find((p) => p.name === "hop bush");
        for (const hz of [30, 60, 144]) {
          __game.reset();
          let t = 0, sent = false;
          while (t < 10) { if (!sent && t >= 0.5) { __game.command({ kind: "hop", target: "hop bush" }); sent = true; } __game.frame(1000 / hz); t += 1 / hz; }
          res[hz] = JSON.stringify(__game.state().curly);
        }
        __game.reset();
        let ten = 0; for (let i = 0; i < 10; i++) ten += __game.frame(1000 / 60);
        const long = __game.frame(1000);
        return { res, ten, long, target: !!target };
      });
      if (!r.target) problem("no hop bush in island()");
      if (r.res[30] !== r.res[60] || r.res[144] !== r.res[60]) problem(`30, 60 and 144 Hz frames end differently:\n  ${r.res[30]}\n  ${r.res[60]}\n  ${r.res[144]}`);
      if (r.ten !== 10) problem(`control: 10 frames of 16.67 ms took ${r.ten} steps, want 10`);
      if (r.long !== 6) problem(`a 1 s frame took ${r.long} steps, want 6 (the 0.1 s cap)`);
      // Hidden tab: no steps.
      await page.evaluate(() => __game.freeze(false));
      const s0 = await page.evaluate(() => __game.state().step);
      await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
      const s1 = await page.evaluate(() => __game.state().step);
      await new Promise((r) => setTimeout(r, 1000));
      const s2 = await page.evaluate(() => __game.state().step);
      if (s2 !== s1) problem(`while hidden the game took ${s2 - s1} steps in 1 s, want 0`);
      if (s1 < s0) problem("the step counter went backwards");
    }, { passMessage: "30, 60 and 144 Hz end the same; 10 frames = 10 steps; a 1 s frame = 6 steps; no steps while hidden" });
  },

  // E150: the game loads late.
  async loading() {
    await lib.run("E150", async ({ browser, base, problem }) => {
      const gameReqs = (page) => page.evaluate(() => {
        const ready = window.__readyAt ?? Infinity;
        return performance.getEntriesByType("resource").filter((e) => /\/_astro\/(game|tune)\./.test(e.name)).map((e) => ({ name: e.name.split("/").pop(), start: e.startTime, beforeReady: e.startTime < ready }));
      });
      const watchReady = () => {
        new MutationObserver(() => { const g = document.querySelector("#garden"); if (g?.dataset.state === "ready" && window.__readyAt === undefined) window.__readyAt = performance.now(); })
          .observe(document, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
        window.__ev = [];
        for (const n of ["garden:playing", "garden:stopped"]) addEventListener(n, () => window.__ev.push(n));
      };
      for (const [label, viewport] of [["laptop", lib.LAPTOP], ["phone", lib.PHONE]]) {
        const page = await lib.newPage(browser, { viewport });
        await page.evaluateOnNewDocument(watchReady);
        await page.goto(`${base}/?eval`);
        if (!(await lib.waitForGarden(page, "ready", 60000))) { problem(`${label}: never ready`); continue; }
        await new Promise((r) => setTimeout(r, 3000));
        for (const q of await gameReqs(page)) if (q.beforeReady) problem(`${label}: ${q.name} was fetched before the garden was ready`);
        await page.close();
      }
      // Save-Data: nothing until "have a wander".
      const page = await lib.newPage(browser);
      await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g", addEventListener() {} }, configurable: true }));
      await page.evaluateOnNewDocument(watchReady);
      await page.goto(`${base}/?eval`);
      if (!(await lib.waitForGarden(page, "ready", 60000))) return problem("save-data: never ready");
      await new Promise((r) => setTimeout(r, 4000));
      if ((await gameReqs(page)).length) problem("with Save-Data on, the game was prefetched before 'have a wander'");
      const btn = await page.$(".tagline button");
      if (!btn) return problem("no 'have a wander' button in the tagline");
      await btn.click();
      try { await page.waitForFunction(() => window.__ev.includes("garden:playing"), { timeout: 15000 }); } catch { problem("'have a wander' didn't start play (no garden:playing)"); }
      const after = await gameReqs(page);
      if (!after.some((q) => q.name.startsWith("game."))) problem("'have a wander' didn't fetch the game chunk");
      await new Promise((r) => setTimeout(r, 2000));
      if ((await gameReqs(page)).some((q) => q.name.startsWith("tune."))) problem("the tune chunk was fetched without ?tune");
      const tp = await lib.newPage(browser);
      await tp.goto(`${base}/?play&tune&eval`);
      await lib.waitForGarden(tp, "ready", 60000);
      await new Promise((r) => setTimeout(r, 4000));
      const tuned = await tp.evaluate(() => performance.getEntriesByType("resource").some((e) => /\/_astro\/tune\./.test(e.name)));
      if (!tuned) problem("control: with ?play&tune the tune chunk wasn't fetched");
    }, { passMessage: "no game code before ready; with Save-Data none until 'have a wander', which loads it; the tune chunk only with ?tune" });
  },

  // E151: Curly's cost in the first frame.
  async frame() {
    await lib.run("E151", async ({ browser, base, problem }) => {
      for (const [label, viewport, maxTris] of [["laptop", lib.LAPTOP, 21_600], ["phone", lib.PHONE, 18_600]]) {
        const page = await openGarden(browser, base, problem, { viewport, label });
        if (!page) continue;
        const r = await page.evaluate(() => ({ curly: window.__garden?.curly?.() ?? null, programs: window.__garden?.programs?.() ?? null, stats: window.__garden.stats() }));
        if (!r.curly || !r.programs) { problem(`${label}: __garden.curly() or programs() isn't available with ?eval (spec 020 adds them)`); continue; }
        const mine = new Set(r.curly.meshes.map((m) => m.name));
        const tris = r.curly.meshes.reduce((s, m) => s + m.triangles, 0);
        console.log(`${label}: Curly ${r.curly.meshes.length} meshes, ${tris} triangles; frame ${r.stats.calls} calls, ${r.stats.triangles} triangles`);
        if (r.curly.meshes.length < 5) problem(`${label} control: Curly has ${r.curly.meshes.length} meshes, so he wasn't found`);
        if (r.curly.meshes.length > 7) problem(`${label}: Curly is ${r.curly.meshes.length} draw calls > 7`);
        if (tris > 1200) problem(`${label}: Curly is ${tris} triangles > 1,200`);
        for (const m of r.curly.meshes) {
          const prog = r.programs.find((p) => p.key === m.program);
          if (!prog || !prog.users.some((u) => !mine.has(u))) problem(`${label}: Curly's ${m.name} uses a program no other garden mesh uses (a new first-frame shader)`);
        }
        if (r.stats.calls > 38) problem(`${label}: ${r.stats.calls} draw calls > 38`);
        if (r.stats.triangles > maxTris) problem(`${label}: ${r.stats.triangles} triangles > ${maxTris}`);
        await page.close();
      }
    }, { passMessage: "Curly is <= 7 draw calls and <= 1,200 triangles on programs already in use; the frame is within 38 calls" });
  },

  // E152: Curly's idle is cheap and still when it should be.
  async idle() {
    await lib.run("E152", async ({ browser, base, problem }) => {
      const page = await openGarden(browser, base, problem);
      if (!page) return;
      const c0 = await page.evaluate(() => window.__garden?.curly?.() ?? null);
      if (!c0) return problem("__garden.curly() isn't available with ?eval (spec 020 adds it)");
      await new Promise((r) => setTimeout(r, 2000));
      const c1 = await page.evaluate(() => __garden.curly());
      if (JSON.stringify(c1.pose) === JSON.stringify(c0.pose)) problem("control: on screen his pose didn't change over 2 s");
      if (!(c1.updates > c0.updates)) problem("on screen his idle didn't update");
      const off = await page.evaluate(() => { document.body.style.minHeight = "400vh"; scrollTo(0, document.body.scrollHeight); return document.querySelector("#garden").getBoundingClientRect().bottom; });
      if (off > 0) problem(`couldn't scroll the garden out of view (bottom at ${off})`);
      await new Promise((r) => setTimeout(r, 600));
      const u0 = await page.evaluate(() => __garden.curly().updates);
      await new Promise((r) => setTimeout(r, 2000));
      const u1 = await page.evaluate(() => __garden.curly().updates);
      if (u1 !== u0) problem(`out of view his idle updated ${u1 - u0} times in 2 s, want 0`);
      const same = await page.evaluate(() => JSON.stringify(__garden.curly(12.3).pose) === JSON.stringify(__garden.curly(12.3).pose) && JSON.stringify(__garden.curly(12.3).pose) !== JSON.stringify(__garden.curly(14.1).pose));
      if (!same) problem("sitPose(t) isn't a pure function of time (the same t gave different poses, or different t the same)");
      const still = await openGarden(browser, base, problem, { reduce: true, label: "reduce motion" });
      if (!still) return;
      const p0 = await still.evaluate(() => __garden.curly().pose);
      await new Promise((r) => setTimeout(r, 2000));
      const p1 = await still.evaluate(() => __garden.curly().pose);
      if (JSON.stringify(p0) !== JSON.stringify(p1)) problem("with reduce motion his pose changed over 2 s");
    }, { passMessage: "his idle runs on screen only, stays still with reduce motion, and sitPose(t) is pure" });
  },

  // E153: "have a wander".
  async tagline() {
    await lib.run("E153", async ({ browser, base, problem }) => {
      const page = await openGarden(browser, base, problem, { query: "eval" });
      if (!page) return;
      const t = await page.evaluate(() => {
        const b = document.querySelector(".tagline button");
        const se = [...document.querySelectorAll(".tagline span")].find((s) => s.textContent.trim() === "Software engineer");
        if (!b) return { none: true, seIsButton: !!se?.closest("button") };
        const cs = getComputedStyle(b), ref = getComputedStyle(se ?? b.parentElement);
        const ls = [...b.querySelectorAll(".l")];
        return {
          name: b.getAttribute("aria-label"), text: b.textContent.replace(/\s+/g, " ").trim(),
          font: [cs.fontFamily, cs.fontSize, cs.color], ref: [ref.fontFamily, ref.fontSize, ref.color],
          border: cs.borderTopWidth, bg: cs.backgroundColor, letters: ls.length, animated: ls.filter((l) => getComputedStyle(l).animationName !== "none").length,
          amp: cs.getPropertyValue("--wander-amp").trim(), period: cs.getPropertyValue("--wander-period").trim(), stagger: cs.getPropertyValue("--wander-stagger").trim(),
          seIsButton: !!se?.closest("button"),
        };
      });
      if (t.seIsButton) problem("control: 'Software engineer' is inside a button");
      if (t.none) return problem("'have a wander' isn't a button in the tagline");
      if (t.name !== "have a wander: play a little garden game") problem(`its name is "${t.name}"`);
      if (t.text !== "have a wander") problem(`it reads "${t.text}"`);
      if (JSON.stringify(t.font) !== JSON.stringify(t.ref)) problem(`its font and colour ${JSON.stringify(t.font)} aren't the tagline's ${JSON.stringify(t.ref)}`);
      if (t.border !== "0px" || !/rgba\(0, 0, 0, 0\)|transparent/.test(t.bg)) problem(`it has a box (border ${t.border}, background ${t.bg})`);
      if (t.letters !== 14 || t.animated !== 14) problem(`${t.letters} letter slots, ${t.animated} animated; want 14 and 14`);
      if (t.amp !== "4px" || t.period !== "2.8s" || t.stagger !== "0.12s") problem(`stroll ${t.amp}, ${t.period}, ${t.stagger}; want 4px, 2.8s, 0.12s`);
      await page.hover(".tagline button");
      const hov = await page.evaluate(() => getComputedStyle(document.querySelector(".tagline button")).getPropertyValue("--amp").trim());
      if (hov !== "6px") problem(`on hover the bob is ${hov}, want 6px`);
      const rm = await openGarden(browser, base, problem, { reduce: true, query: "eval", label: "reduce motion" });
      if (rm) {
        const r = await rm.evaluate(() => {
          const b = document.querySelector(".tagline button");
          if (!b) return null;
          const ls = [...b.querySelectorAll(".l")];
          return { animated: ls.filter((l) => getComputedStyle(l).animationName !== "none").length, dotted: [getComputedStyle(b).textDecorationStyle, getComputedStyle(b).borderBottomStyle].includes("dotted") };
        });
        if (!r) problem("reduce motion: no button");
        else { if (r.animated) problem(`reduce motion: ${r.animated} letters still animate`); if (!r.dotted) problem("reduce motion: no dotted underline"); }
      }
      const { launch } = lib;
      const nogl = await launch({ webgl: false });
      try {
        const p = await nogl.newPage();
        await p.goto(`${base}/?eval`);
        await new Promise((r) => setTimeout(r, 3000));
        const f = await p.evaluate(() => ({ button: !!document.querySelector(".tagline button"), text: document.querySelector(".tagline")?.textContent ?? "" }));
        if (f.button) problem("without WebGL it's still a button");
        if (!f.text.includes("have a wander")) problem("without WebGL the tagline lost 'have a wander'");
      } finally { await nogl.close(); }
    }, { passMessage: "'have a wander' is a text-styled button that strolls, still with reduce motion, plain text without WebGL" });
  },

  // E154: "done wandering".
  async toggle() {
    await lib.run("E154", async ({ browser, base, problem }) => {
      const page = await lib.newPage(browser);
      await page.evaluateOnNewDocument(() => { window.__ev = []; for (const n of ["garden:playing", "garden:stopped"]) addEventListener(n, () => window.__ev.push(n)); });
      await page.goto(`${base}/?eval`);
      if (!(await lib.waitForGarden(page, "ready", 60000))) return problem("never ready");
      const btn = await page.$(".tagline button");
      if (!btn) return problem("no 'have a wander' button");
      const read = () => page.evaluate(() => { const b = document.querySelector(".tagline button"); return { text: b.textContent.replace(/\s+/g, " ").trim(), name: b.getAttribute("aria-label"), focused: document.activeElement === b, ev: [...window.__ev] }; });
      const waitFor = (fn, ms = 20000) => page.waitForFunction(fn, { timeout: ms }).then(() => true, () => false);
      await btn.click();
      const texts = new Set();
      for (let i = 0; i < 60; i++) { texts.add((await read()).text); await new Promise((r) => setTimeout(r, 20)); }
      if (!(await waitFor(() => window.__ev.includes("garden:playing")))) problem("control: no garden:playing on start");
      await waitFor(() => document.querySelector(".tagline button").textContent.replace(/\s+/g, " ").trim() === "done wandering", 5000);
      let s = await read();
      if (s.text !== "done wandering") problem(`while playing it reads "${s.text}"`);
      if (s.name !== "done wandering: stop playing, back to the garden") problem(`while playing it's named "${s.name}"`);
      if (![...texts].some((t) => t !== "have a wander" && t !== "done wandering")) problem("it swapped at once, not letter by letter");
      await btn.click();
      if (!(await waitFor(() => window.__ev.includes("garden:stopped")))) problem("clicking 'done wandering' didn't end play (no garden:stopped)");
      await waitFor(() => document.querySelector(".tagline button").textContent.replace(/\s+/g, " ").trim() === "have a wander", 5000);
      s = await read();
      if (s.text !== "have a wander") problem(`after leaving it reads "${s.text}"`);
      if (!s.focused) problem("after leaving, focus isn't on the button");
      await page.evaluate(() => (window.__ev = []));
      await btn.click();
      await waitFor(() => window.__ev.includes("garden:playing"));
      await page.keyboard.press("Escape");
      if (!(await waitFor(() => window.__ev.includes("garden:stopped")))) problem("Esc didn't end play");
      await waitFor(() => document.querySelector(".tagline button").textContent.replace(/\s+/g, " ").trim() === "have a wander", 5000);
      await btn.click(); await new Promise((r) => setTimeout(r, 120));
      await btn.click(); await new Promise((r) => setTimeout(r, 120));
      await btn.click();
      await new Promise((r) => setTimeout(r, 6000));
      s = await read();
      if (s.text !== "done wandering") problem(`start, leave, start within 0.3 s ended reading "${s.text}", want "done wandering"`);
    }, { passMessage: "it toggles to 'done wandering' letter by letter, leaves by click or Esc, and survives quick toggles" });
  },

  // E155: no HUD.
  async ["no-hud"]() {
    await lib.run("E155", async ({ browser, base, problem }) => {
      const visible = () => [...document.querySelectorAll("body *")].filter((e) => {
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.opacity !== "0" && cs.display !== "none" && !e.closest(".tagline button");
      }).map((e) => e.tagName + (e.id ? "#" + e.id : "") + "." + [...e.classList].join(".") + ":" + e.textContent.trim().slice(0, 30));
      for (const [label, viewport] of [["laptop", lib.LAPTOP], ["phone", lib.PHONE]]) {
        const page = await openGarden(browser, base, problem, { viewport, label });
        if (!page) continue;
        const before = new Set(await page.evaluate(visible));
        await page.evaluate(() => { window.__gameFrozen = true; document.querySelector(".tagline button")?.click(); });
        try { await page.waitForFunction(() => window.__game?.ticks, { timeout: 15000 }); } catch { problem(`${label}: no __game after 'have a wander'`); continue; }
        const drawn = await page.evaluate(() => {
          const seen = new Set();
          for (let i = 0; i < 60 * 26; i += 10) { __game.ticks(10); for (const d of __game.drawn()) if (d.visible) seen.add(d.name); }
          return [...seen];
        });
        const after = await page.evaluate(visible);
        for (const e of after) if (!before.has(e)) problem(`${label}: new on screen in play: ${e}`);
        for (const n of drawn) if (!/^(curly|plane|shadow|frog|pad)/.test(n)) problem(`${label}: the game draws "${n}" with no input over a whole pass (a cue or HUD)`);
        const text = await page.evaluate(() => document.body.innerText);
        if (/Caught it|Too early|Too late|Tap to walk/.test(text)) problem(`${label}: a readout or instruction is on the page`);
      }
      const tuned = await openGarden(browser, base, problem, { query: "play&tune&eval", label: "?tune" });
      if (tuned) {
        await new Promise((r) => setTimeout(r, 3000));
        if (!(await tuned.evaluate(() => !!document.querySelector("[data-tune]")?.getBoundingClientRect().height))) problem("control: with ?tune no [data-tune] panel shows");
      }
    }, { passMessage: "nothing new on screen in play, no cue on the plane, no readout; ?tune shows its panel" });
  },

  // E156: seamless in and out (R5).
  async seamless() {
    await lib.run("E156", async ({ browser, base, problem }) => {
      for (const wrap of [false, true]) {
        const tag = wrap ? " (loop wraps 1 s into the blend)" : "";
        const page = await openGarden(browser, base, problem);
        if (!page) return;
        if (!(await page.evaluate(() => !!window.__garden.world))) return problem("__garden.world() isn't available (spec 020 adds it)");
        const turn0 = await page.evaluate(async () => { const a = __garden.state().angle; await new Promise((r) => setTimeout(r, 1000)); return __garden.state().angle - a; });
        await page.evaluate((wrap) => { if (wrap) __garden.setPlaneClock(__garden.planeWrapAt() - 1); window.__gameFrozen = true; dispatchEvent(new CustomEvent("garden:play")); }, wrap);
        try { await page.waitForFunction(() => window.__game?.frame, { timeout: 15000 }); } catch { problem(`no __game after garden:play${tag}`); return; }
        const enter = await page.evaluate(() => {
          const rec = [__game.started], turn = [];
          for (let i = 0; i < 60 * (2.5 + 0.3); i++) { __game.frame(1000 / 60); rec.push(__game.world()); turn.push(__game.state().islandTurn); }
          return { rec, turn };
        });
        const leave = await page.evaluate(async () => {
          const rec = [__game.world()];
          dispatchEvent(new CustomEvent("garden:leave"));
          let n = 0;
          while (__game.state().mode !== "done" && n++ < 60 * 20) { __game.frame(1000 / 60); rec.push(__game.world()); }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          return { rec, after: __garden.world(), curly: __garden.curly(), done: __game.state().mode === "done" };
        });
        const turn1 = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 2500)); const a = __garden.state().angle; await new Promise((r) => setTimeout(r, 1000)); return __garden.state().angle - a; });
        const check = (name, pts) => {
          const d = pts.slice(1).map((p, i) => d3(p, pts[i])), m = median(d), max = Math.max(...d);
          if (!(max <= 3 * m + 1e-6)) problem(`${name}${tag}: a frame moves ${max.toFixed(4)}, over 3x the median ${m.toFixed(4)}`);
        };
        check("enter: plane", enter.rec.map((r) => r.plane));
        check("enter: camera", enter.rec.slice(0, 60 * 1.4 + 2).map((r) => r.camera));
        check("leave: plane", [...leave.rec.map((r) => r.plane), leave.after.plane].slice(-(60 * 2.5 + 2)));
        check("leave: camera", [...leave.rec.map((r) => r.camera), leave.after.camera].slice(-(60 * 2.5 + 2)));
        if (!leave.done) problem(`leaving never finished${tag}`);
        const kid = d3(enter.rec[1].curly, enter.rec[0].curly);
        if (!(kid < 0.02)) problem(`Curly's first play frame is ${kid.toFixed(3)} from where the garden had him${tag}`);
        if (!(leave.curly.seatOff < 0.01)) problem(`after leaving he's ${leave.curly.seatOff} off the seat${tag}`);
        for (let i = 1; i < enter.turn.length; i++) if (enter.turn[i] > enter.turn[i - 1] + 1e-9) { problem(`the island's turn rose at frame ${i} of play's start${tag}`); break; }
        if (!(near(turn1, turn0, Math.abs(turn0) * 0.1))) problem(`the island turns ${turn1.toFixed(3)} rad/s after play, ${turn0.toFixed(3)} before${tag}`);
        await page.close();
      }
    }, { passMessage: "in and out, the plane and camera never jump (also across the loop's wrap); Curly leaves and returns to the seat exactly; the turn eases" });
  },

  // E157: off the bench towards the path, and back (R9).
  async bench() {
    await lib.run("E157", async ({ browser, base, problem }) => {
      const page = await lib.newPage(browser);
      await page.goto(`${base}/?play&eval`);
      if (!(await lib.waitForGarden(page, "ready", 60000))) return problem("never ready");
      try { await page.waitForFunction(() => window.__game?.ticks, { timeout: 15000 }); } catch { return problem("window.__game isn't available with ?play&eval (spec 020 adds it)"); }
      await page.evaluate(`(${inPage})()`);
      const r = await page.evaluate(() => {
        __game.freeze(true); __game.reset?.();
        const L = __garden.layout(), last = L.path[L.path.length - 1], bench = L.bench;
        let landed = null, prevOn = __game.state().curly.on;
        for (let i = 0; i < 60 * 12; i++) {
          __game.ticks(1);
          const s = __game.state();
          if (!landed && prevOn === "bench" && s.curly.on === "ground") landed = { x: s.curly.x, z: s.curly.z };
          prevOn = s.curly.on;
          if (landed && s.mode === "idle") break;
        }
        const end = __game.state().curly;
        // A plane ride, then "leave".
        __r.toTreeAndWait(); __r.planeHop(); __r.until(() => __game.state().mode === "idle", 60 * 20);
        __game.command({ kind: "leave" });
        let up = null, fast = 0; prevOn = __game.state().curly.on;
        for (let i = 0; i < 60 * 40; i++) {
          const before = __game.state().curly;
          __game.ticks(1);
          const s = __game.state();
          if (s.mode === "walk") fast = Math.max(fast, s.curly.speed);
          if (!up && s.curly.on === "bench" && prevOn === "ground") up = { x: before.x, z: before.z };
          prevOn = s.curly.on;
          if (s.mode === "done") break;
        }
        return { last, bench, landed, end, up, fast, final: __game.state(), stones: L.path };
      });
      const side = (p) => (p.x - r.bench.x) * (r.last.x - r.bench.x) + (p.z - r.bench.z) * (r.last.z - r.bench.z) > 0;
      const nearer = (p) => d2(p, r.last) < d2(r.bench, r.last);
      if (!r.landed) problem("he never hopped off the bench onto the ground");
      else {
        if (!side(r.landed) || !nearer(r.landed)) problem(`the hop-off lands at ${JSON.stringify(r.landed)}, not on the path's side nearer its last stone`);
        const stroll = d2(r.end, r.landed), onStone = Math.min(...r.stones.map((s) => d2(s, r.end)));
        if (!(stroll >= 1.2)) problem(`after hopping off he strolled ${stroll.toFixed(2)}, want >= 1.2`);
        if (!(onStone <= 0.15)) problem(`the stroll ended ${onStone.toFixed(2)} from a path stone`);
      }
      if (!r.up) problem("on leaving, he never hopped up onto the bench");
      else if (!side(r.up) || !nearer(r.up)) problem(`he hopped up from ${JSON.stringify(r.up)}, not the path's side`);
      if (!near(r.fast, 1.7 * 1.6, 0.1)) problem(`he walked back at ${r.fast.toFixed(2)}, want ${(1.7 * 1.6).toFixed(2)} (1.6x)`);
      if (r.final.mode !== "done" || r.final.curly.sitK !== 1) problem(`play ended in ${r.final.mode} with sitK ${r.final.curly.sitK}, want done and 1`);
    }, { passMessage: "off the bench on the path side, a stroll to a stone; after a ride he walks back at 1.6x and sits" });
  },

  // E158: sitting and watching.
  async watch() {
    await lib.run("E158", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const b = __game.island().bench;
        __r.hop("bench");
        const sat = __game.state();
        const cam = sat.camera, c = sat.curly;
        const toCam = Math.atan2(cam.x - c.x, cam.z - c.z);
        const g = __game.island().platforms.find((p) => p.name === "hop bush");
        __game.command({ kind: "move", x: g.x + 1.2, z: g.z + 1.2 });
        __game.ticks(8);
        const upAfter = __game.state().curly.sitK;
        __r.idle();
        __r.hop("hop bush"); __r.hop("hop tree");
        let worst = 0, samples = 0, settle = 0;
        for (let i = 0; i < 60 * 24; i++) {
          __game.ticks(1);
          const s = __game.state();
          const want = Math.atan2(s.plane.x - s.curly.x, s.plane.z - s.curly.z);
          if (Math.hypot(s.plane.x - s.curly.x, s.plane.z - s.curly.z) < 4) { if (++settle > 30) { worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(s.curly.yaw - want), Math.cos(s.curly.yaw - want)))); samples++; } }
          else settle = 0;
        }
        return { facing: b?.facing, sat: { sitK: c.sitK, yaw: c.yaw, on: c.on }, camSide: Math.cos(toCam - c.yaw), upAfter, worst, samples };
      });
      if (r.sat.on !== "bench" || r.sat.sitK !== 1) problem(`hopped onto the bench he isn't sat (${JSON.stringify(r.sat)})`);
      if (!(angDiff(r.sat.yaw, r.facing) <= 0.05)) problem(`sat on the bench he faces ${r.sat.yaw}, the bench ${r.facing}`);
      if (!(r.camSide > 0.5)) problem(`sat on the bench, the camera isn't on the side he faces (${r.camSide.toFixed(2)})`);
      if (r.upAfter !== 0) problem(`a tap away didn't stand him up within 0.12 s (sitK ${r.upAfter})`);
      if (!r.samples) problem("the plane never passed near the hop tree");
      else if (!(r.worst <= 0.15)) problem(`on the hop tree he turned ${r.worst.toFixed(2)} rad away from the plane`);
    }, { passMessage: "he sits facing the bench's way, the camera in front; a tap stands him; on the tree he watches the plane" });
  },

  // E159: walking round things (R10).
  async walk() {
    await lib.run("E159", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const { I, L } = await page.evaluate(() => ({ I: __game.island(), L: __garden.layout() }));
      const g = I.grid;
      const cellOf = (x, z) => [Math.floor((x - g.x0) / g.cell), Math.floor((z - g.z0) / g.cell)];
      const at = (x, z) => { const [i, j] = cellOf(x, z); return g.rows[j]?.[i] ?? "#"; };
      const blocked = g.rows.join("").split("#").length - 1;
      if (!(g.cell === 0.2 && g.n >= 40 && blocked > 0)) problem(`control: grid cell ${g.cell}, n ${g.n}, ${blocked} blocked cells`);
      const mustBlock = [...L.sheep.map((s) => ["sheep", s]), ...L.chickens.map((c) => ["chicken", c]), ...L.lamps.map((l) => ["lamp", l]),
        ...L.plants.map((p) => ["plant " + p.slug, p]), ...L.plants.filter((p) => p.sign).map((p) => ["sign " + p.slug, p.sign]),
        ...L.bushes.map(([x, z]) => ["bush", { x, z }]), ["hop tree", L.hops.find((h) => /tree/.test(h.name))], ["bench", L.bench]];
      for (const [what, p] of mustBlock) if (p && at(p.x, p.z) !== "#") problem(`the ${what} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) isn't blocked`);
      for (const s of [...L.path, ...(L.branches ?? []).flat()]) if (s && at(s.x, s.z) === "#") problem(`path stone (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) is blocked`);
      // A* on the eval's side, to compare costs.
      const n = g.n, cost = (c) => (c === "~" ? 3 : 1);
      function astar(a, b) {
        const key = ([i, j]) => j * n + i, open = new Map([[key(a), 0]]), gS = new Map([[key(a), 0]]);
        const h = ([i, j]) => { const dx = Math.abs(i - b[0]), dz = Math.abs(j - b[1]); return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
        while (open.size) {
          let best = null; for (const [k, f] of open) if (best === null || f < open.get(best)) best = k;
          open.delete(best);
          const i = best % n, j = Math.floor(best / n);
          if (i === b[0] && j === b[1]) return gS.get(best);
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const ni = i + di, nj = j + dj, c = g.rows[nj]?.[ni];
            if (!c || c === "#") continue;
            if (di && dj && (g.rows[j]?.[ni] === "#" || g.rows[nj]?.[i] === "#")) continue;
            const step = (di && dj ? Math.SQRT2 : 1) * cost(c), k = nj * n + ni, t = gS.get(best) + step;
            if (t < (gS.get(k) ?? Infinity)) { gS.set(k, t); open.set(k, t + h([ni, nj])); }
          }
        }
        return Infinity;
      }
      const opens = [];
      g.rows.forEach((row, j) => [...row].forEach((c, i) => c === "." && opens.push([i, j])));
      const R = rng(20);
      for (let w = 0; w < 20; w++) {
        const [ti, tj] = opens[Math.floor(R() * opens.length)];
        const tx = g.x0 + (ti + 0.5) * g.cell, tz = g.z0 + (tj + 0.5) * g.cell;
        const res = await page.evaluate((tx, tz) => {
          const s0 = __game.state().curly, trail = [[s0.x, s0.z]];
          __game.command({ kind: "move", x: tx, z: tz });
          for (let i = 0; i < 60 * 20; i++) { __game.ticks(1); const s = __game.state(); trail.push([s.curly.x, s.curly.z]); if (s.mode === "idle" && i > 2) break; }
          return trail;
        }, tx, tz);
        let len = 0, bad = null;
        for (let k = 1; k < res.length; k++) {
          const [x, z] = res[k], c = at(x, z);
          if (c === "#" && !bad) bad = [x, z];
          len += Math.hypot(x - res[k - 1][0], z - res[k - 1][1]) * cost(c);
        }
        if (bad) problem(`walk ${w + 1} entered a blocked cell at (${bad[0].toFixed(2)}, ${bad[1].toFixed(2)})`);
        const a = cellOf(res[0][0], res[0][1]), want = astar(a, [ti, tj]) * g.cell;
        if (len > want + 0.3) problem(`walk ${w + 1} cost ${len.toFixed(2)}, more than the A* route's ${want.toFixed(2)}`);
      }
      const sheep = L.sheep[0];
      const end = await page.evaluate((x, z) => { __r.move(x, z); return __game.state().curly; }, sheep.x, sheep.z);
      let bestOpen = null, bd = Infinity;
      for (const [i, j] of opens) { const x = g.x0 + (i + 0.5) * g.cell, z = g.z0 + (j + 0.5) * g.cell, d = Math.hypot(x - sheep.x, z - sheep.z); if (d < bd) { bd = d; bestOpen = { x, z }; } }
      if (!(d2(end, bestOpen) <= 0.15)) problem(`a tap on a sheep sent him to (${end.x.toFixed(2)}, ${end.z.toFixed(2)}), not the nearest open cell (${bestOpen.x.toFixed(2)}, ${bestOpen.z.toFixed(2)})`);
    }, { passMessage: "every prop is blocked and every stone open; 20 walks keep to open cells at A* cost; a blocked tap goes to the nearest open cell" });
  },

  // E160: no stutter at the stop (R3).
  async stops() {
    // The checker, shared with its control.
    const stopProblems = (trace, target) => {
      const out = [], moving = trace.filter((s) => s.speed > 1e-6), lastMove = trace.indexOf(moving[moving.length - 1]);
      const tail = trace.slice(Math.max(1, lastMove - 19), lastMove + 1);
      for (let k = 1; k < tail.length; k++) {
        const a = trace[trace.indexOf(tail[k]) - 1], b = tail[k];
        if (angDiff(a.yaw, b.yaw) > Math.PI / 2) out.push("the facing flips near the stop");
        if (b.speed > a.speed + 1e-9) out.push(`the speed rises near the stop (${a.speed.toFixed(3)} -> ${b.speed.toFixed(3)})`);
        const dx = b.x - a.x, dz = b.z - a.z, tx = target.x - a.x, tz = target.z - a.z;
        if (dx * tx + dz * tz < -1e-9) out.push("he moves back along the path near the stop");
      }
      const after = trace.slice(lastMove);
      let zeroAt = -1;
      for (let k = 1; k < after.length; k++) {
        if (after[k].gait.phase < after[k - 1].gait.phase - 1e-9) { out.push(`the walk cycle runs backwards after the stop (${after[k - 1].gait.phase.toFixed(2)} -> ${after[k].gait.phase.toFixed(2)})`); break; }
        if (after[k].gait.weight > after[k - 1].gait.weight + 1e-9) { out.push("the gait weight rises after the stop"); break; }
        if (zeroAt < 0 && after[k].gait.weight === 0) zeroAt = k;
      }
      if (zeroAt < 0 || zeroAt > 30) out.push(`the gait weight took ${zeroAt < 0 ? "more than " + after.length : zeroAt} steps to reach 0 (30 at most)`);
      return [...new Set(out)];
    };
    await lib.run("E160", async ({ browser, base, problem }) => {
      // Control: the prototype's old decay (bob *= 0.001^dt) fails the checker.
      const old = [];
      let phase = 0, x = 0;
      for (let k = 0; k < 60; k++) { const sp = k < 40 ? 1.7 : 0; x += sp / 60; phase = sp ? phase + 19 / 60 : phase * Math.pow(0.001, 1 / 60); old.push({ x, z: 0, yaw: Math.PI / 2, speed: sp, gait: { phase, weight: sp ? 1 : Math.max(0, 1 - (k - 40) / 15) } }); }
      if (!stopProblems(old, { x: 10, z: 0 }).some((p) => p.includes("backwards"))) problem("control: the old decay's trace wasn't caught");
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const I = await page.evaluate(() => __game.island());
      const stones = (await page.evaluate(() => __garden.layout().path));
      const targets = [stones[2], stones[10], stones[16], I.platforms.find((p) => p.name === "hop bush")].map((p, i) => i === 3 ? { x: p.x + 1, z: p.z + 1 } : p);
      for (const t of targets) {
        const trace = await page.evaluate((t) => {
          __game.command({ kind: "move", x: t.x, z: t.z });
          const out = [];
          for (let i = 0; i < 60 * 15; i++) { __game.ticks(1); const c = __game.state().curly; out.push({ x: c.x, z: c.z, yaw: c.yaw, speed: c.speed, gait: c.gait }); if (out.length > 40 && c.speed === 0 && c.gait.weight === 0) break; }
          for (let i = 0; i < 20; i++) { __game.ticks(1); const c = __game.state().curly; out.push({ x: c.x, z: c.z, yaw: c.yaw, speed: c.speed, gait: c.gait }); }
          return out;
        }, t);
        if (trace.filter((s) => s.speed > 0).length < 25) problem(`the walk to (${t.x.toFixed(2)}, ${t.z.toFixed(2)}) was too short to test`);
        for (const p of stopProblems(trace, t)) problem(`walk to (${t.x.toFixed(2)}, ${t.z.toFixed(2)}): ${p}`);
      }
    }, { passMessage: "four walks stop smoothly: no flip, no speed-up, no backstep; the gait fades forwards within 0.5 s" });
  },

  // E161: hold to follow.
  async follow() {
    await lib.run("E161", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const c = __game.state().curly;
        let x = c.x + 0.5, z = c.z;
        __game.command({ kind: "hold", x, z });
        const reps = [], on = [];
        for (let i = 0; i < 60; i++) { x += 0.02; __game.command({ kind: "hold", x, z }); __game.ticks(1); const s = __game.state(); on.push(!!s.follow?.on); reps.push(s.follow?.repaths ?? 0); }
        __game.command({ kind: "release" });
        const end = __game.state().curly, followed = on.some(Boolean);
        const gaps = []; let last = -1;
        reps.forEach((n, i) => { if (i && n > reps[i - 1]) { if (last >= 0) gaps.push(i - last); last = i; } });
        __r.idle();
        const t0 = __game.state().curly;
        __game.command({ kind: "hold", x: t0.x - 0.8, z: t0.z });
        let tapFollow = false;
        for (let i = 0; i < 9; i++) { __game.ticks(1); tapFollow ||= !!__game.state().follow?.on; }
        __game.command({ kind: "release" });
        return { followed, moved: Math.hypot(end.x - c.x, end.z - c.z), minGap: gaps.length ? Math.min(...gaps) : null, repaths: reps[reps.length - 1], tapFollow };
      });
      if (!r.followed) problem("a 1 s hold with the pointer moving never followed");
      if (!(r.moved > 0.5)) problem(`following, he moved ${r.moved.toFixed(2)}`);
      if (!(r.repaths >= 2)) problem(`following repathed ${r.repaths} times`);
      if (r.minGap !== null && r.minGap < Math.round(0.12 * 60)) problem(`repaths came ${r.minGap} steps apart, want >= ${Math.round(0.12 * 60)} (0.12 s)`);
      if (r.tapFollow) problem("a 0.15 s press followed (holdDelay is 0.22 s)");
    }, { passMessage: "a held, moving pointer is followed, repathing at most every 0.12 s; a short tap isn't" });
  },

  // E162: hops (R4, R10).
  async hops() {
    await lib.run("E162", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const I = __game.island();
        const tops = I.platforms.map((p) => ({ name: p.name, kind: p.kind, top: p.top, drawn: __garden.groundAt(p.x, p.z) }));
        const hops = [];
        const watchHop = (target) => {
          const s0 = __game.state();
          __game.command({ kind: "hop", target });
          let inAir = 0, peak = -Infinity, from = null;
          for (let i = 0; i < 60 * 15; i++) {
            const before = __game.state();
            __game.ticks(1);
            const s = __game.state();
            if (s.mode === "hop") { if (!from) from = before.curly.y; inAir++; peak = Math.max(peak, s.curly.y); }
            else if (from !== null) { hops.push({ target, from, to: s.curly.y, peak, air: inAir / 60, top: I.platforms.find((p) => p.name === target)?.top, on: s.curly.on }); from = null; inAir = 0; peak = -Infinity; }
            if (["idle", "sit"].includes(s.mode) && i > 3 && from === null && s.curly.on === target) break;
          }
          return s0;
        };
        // From the grass, a tree tap does nothing.
        __r.move(I.platforms.find((p) => p.name === "hop bush").x + 1.0, I.platforms.find((p) => p.name === "hop bush").z + 1.0);
        const g0 = __game.state().curly;
        __game.command({ kind: "hop", target: "hop tree" }); __game.ticks(60);
        const g1 = __game.state().curly;
        watchHop("hop bush"); watchHop("hop tree");
        const onHopTree = __game.state().curly.on;
        __r.move(g0.x, g0.z);
        const noteTree = I.platforms.find((p) => p.kind === "tree" && p.name !== "hop tree");
        let onNote = null;
        if (noteTree) {
          const bush = I.platforms.filter((p) => p.kind === "bush").sort((a, b) => Math.hypot(a.x - noteTree.x, a.z - noteTree.z) - Math.hypot(b.x - noteTree.x, b.z - noteTree.z))[0];
          watchHop(bush.name); watchHop(noteTree.name); onNote = __game.state().curly.on === noteTree.name;
        }
        __r.move(g0.x, g0.z);
        watchHop("bench");
        return { tops, hops, treeFromGrass: Math.hypot(g1.x - g0.x, g1.z - g0.z) + Math.abs(g1.y - g0.y), onHopTree, noteTree: noteTree?.name, onNote, kinds: I.platforms.map((p) => [p.name, p.kind]) };
      });
      for (const t of r.tops) if (t.drawn === null || !(Math.abs(t.top - t.drawn) <= 0.06)) problem(`${t.name}'s top ${t.top?.toFixed(3)} isn't the drawn ${t.drawn?.toFixed?.(3)} (0.06)`);
      if (r.treeFromGrass > 0.01) problem(`a tap on the hop tree from the grass moved him ${r.treeFromGrass.toFixed(2)} (it should do nothing)`);
      if (r.onHopTree !== "hop tree") problem(`the hop bush then the hop tree left him on ${r.onHopTree}`);
      if (!r.noteTree) problem("no note tree among the platforms");
      else if (!r.onNote) problem(`a bush then the note tree ${r.noteTree} didn't get him to its top`);
      if (r.hops.length < 4) problem(`only ${r.hops.length} hops were seen`);
      // The prototype's arc (spec 020, Decisions, "Hop height"): a parabola of height hopArc + |dy|/2
      // over the straight line, so its peak above the higher end grows with the climb.
      const protoRise = (a, b) => {
        const d = b - a, h = 0.45 + Math.abs(d) / 2, k = Math.min(1, Math.max(0, (d + 4 * h) / (8 * h)));
        return a + d * k + 4 * h * k * (1 - k) - Math.max(a, b);
      };
      let flat = 0;
      for (const h of r.hops) {
        const rise = h.peak - Math.max(h.from, h.to), want = protoRise(h.from, h.to);
        if (!near(rise, want, 0.01)) problem(`the hop to ${h.target} peaks ${rise.toFixed(3)} above its higher end, want ${want.toFixed(3)} (the prototype's arc)`);
        if (!near(rise, 0.45, 0.01)) flat++;
        if (h.air < 0.6 * 0.5 - 1 / 60 || h.air > 0.5 + 1 / 60) problem(`the hop to ${h.target} took ${h.air.toFixed(3)} s in the air, want 0.30-0.50`);
        if (h.top !== undefined && !(Math.abs(h.to - h.top) <= 0.01)) problem(`he landed on ${h.target} at ${h.to.toFixed(3)}, its top is ${h.top.toFixed(3)}`);
      }
      // (Control: the flat arc, peaking 0.45 above the higher end whatever the climb, is told apart.)
      if (!flat) problem("control: every hop peaked 0.45 above its higher end, so the flat arc wouldn't be caught");
      const names = r.kinds.map(([n]) => n);
      for (const n of ["bench", "hop bush", "hop tree"]) if (!names.includes(n)) problem(`${n} isn't a platform`);
      if (r.kinds.filter(([, k]) => k === "bush").length < 4) problem(`only ${r.kinds.filter(([, k]) => k === "bush").length} bushes are platforms (the hop bush and the three others)`);
    }, { passMessage: "tops match the drawn meshes; hops take the prototype's arc (hopArc + |dy|/2) in 0.3-0.5 s and land on the top; the tree takes a bush step" });
  },

  // E163: island space (R4).
  async ["island-space"]() {
    await lib.run("E163", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      await page.evaluate(() => __game.set({ islandTurn: 0.6 }));
      const r = await page.evaluate(() => {
        const a0 = __game.state().islandAngle, worst = { d: 0 };
        const watch = (cmd) => {
          __game.command(cmd);
          for (let i = 0; i < 60 * 12; i++) {
            __game.ticks(1);
            const s = __game.state(), c = __game.curly();
            if (!["hop", "fall"].includes(s.mode)) { const d = Math.abs(c.worldFeet[1] - c.worldGround); if (d > worst.d) { worst.d = d; worst.mode = s.mode; } }
            if (s.mode === "idle" && i > 3) break;
          }
        };
        const b = __game.island().platforms.find((p) => p.name === "hop bush");
        watch({ kind: "move", x: b.x + 1, z: b.z + 1 });
        const picks = [];
        for (const [x, z] of [[b.x + 1.5, b.z + 0.5], [0.3, 0.6], [-1.5, 1.2]]) {
          const y = __garden.groundAt(x, z), p = __garden.project(x, y, z), got = __game.pick(p.x, p.y);
          picks.push({ want: [x, z], got: got ? [got.x, got.z] : null });
        }
        watch({ kind: "hop", target: "hop bush" }); watch({ kind: "hop", target: "hop tree" });
        const s = __game.state();
        return { worst, picks, onTree: s.curly.on, y: s.curly.y, top: __game.island().platforms.find((p) => p.name === "hop tree").top, turned: Math.abs(s.islandAngle - a0) };
      });
      if (!(r.turned >= 1)) problem(`the forced turn only turned the island ${r.turned.toFixed(2)} rad`);
      if (!(r.worst.d <= 0.01)) problem(`his feet were ${r.worst.d.toFixed(3)} off the surface in world space (${r.worst.mode})`);
      for (const p of r.picks) if (!p.got || Math.hypot(p.got[0] - p.want[0], p.got[1] - p.want[1]) > 0.05) problem(`a click on (${p.want.join(", ")}) picked ${JSON.stringify(p.got)}`);
      if (r.onTree !== "hop tree" || !(Math.abs(r.y - r.top) <= 0.01)) problem(`the climb on the turning island ended on ${r.onTree} at ${r.y}`);
    }, { passMessage: "on a turning island his feet stay on the surface, clicks pick the right spot, the hop lands on the tree top" });
  },

  // E164: Curly's proportions (R7).
  async proportions() {
    await lib.run("E164", async ({ browser, base, problem }) => {
      const page = await lib.newPage(browser);
      await page.goto(`${base}/?play&eval`);
      if (!(await lib.waitForGarden(page, "ready", 60000))) return problem("never ready");
      try { await page.waitForFunction(() => window.__game?.ticks, { timeout: 15000 }); } catch { return problem("window.__game isn't available with ?play&eval (spec 020 adds it)"); }
      await page.evaluate(`(${inPage})()`);
      const r = await page.evaluate(() => {
        __game.freeze(true);
        const out = [], take = (when) => { const c = __game.curly(); out.push({ when, h: c.height / c.rest.height, w: c.width / c.rest.width, d: c.depth / c.rest.depth, s: __game.state().curly.scale }); };
        __r.until(() => __game.state().curly.on === "ground", 60 * 5); __game.ticks(60); take("a second after the hop off the bench");
        __r.idle();
        const b = __game.island().platforms.find((p) => p.name === "hop bush");
        __r.move(b.x + 1.1, b.z + 0.9); take("after a walk");
        __r.hop("hop bush"); take("after a hop");
        __r.hop("hop tree"); for (let k = 0; k < 60 && __game.catchIn() < 0; k++) __game.ticks(60);
        __game.ticks(Math.max(0, __game.catchIn())); __r.planeHop();
        __r.until(() => __game.state().mode === "idle", 60 * 20); __game.ticks(60); take("after the joyride's landing");
        const c = __game.curly();
        return { out, rest: c.rest, head: c.head };
      });
      // (The signed-off model, 804a90f, is 0.642 tall, hair to shoes; "about 0.55" in its notes was a guess. 2%.)
      if (!(r.rest.height >= 0.63 && r.rest.height <= 0.655)) problem(`he's ${r.rest.height?.toFixed(3)} tall, want 0.63-0.655`);
      if (!near(r.head?.r, 0.135, 0.003)) problem(`his head is ${r.head?.r}, want 0.135`);
      for (const o of r.out) {
        const worst = Math.max(...[o.h, o.w, o.d].map((v) => Math.abs(v - 1)), ...(o.s ?? [9]).map((v) => Math.abs(v - 1)));
        if (!(worst <= 0.02)) problem(`${o.when}, he's off his rest shape by ${(worst * 100).toFixed(1)}% (${JSON.stringify(o)})`);
      }
    }, { passMessage: "0.63-0.655 tall with a 0.135 head, and back to his rest shape after every move" });
  },

  // E166: the plane's line (R10).
  async ["plane-line"]() {
    await lib.run("E166", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        __game.ticks(60 * 3);
        const t = __game.island().platforms.find((p) => p.name === "hop tree"), L = __garden.layout();
        let best = { d: Infinity }, inner = Infinity;
        for (let i = 0; i < 60 * 24; i++) {
          __game.ticks(1);
          const p = __game.state().plane, d = Math.hypot(p.x - t.x, p.z - t.z);
          if (d < best.d) best = { d, y: p.y, p3: Math.hypot(p.x - t.x, p.y - t.top, p.z - t.z) };
          inner = Math.min(inner, Math.hypot(p.x, p.z));
        }
        return { best, inner, top: t.top, radius: L.radius };
      });
      if (!(r.best.d >= 1.6 - 0.05)) problem(`the plane passes ${r.best.d.toFixed(2)} from the hop tree, want at least planeGap 1.6`);
      if (!near(r.top - r.best.y, 0.35, 0.08)) problem(`at its closest it's ${(r.top - r.best.y).toFixed(2)} below the tree top, want 0.35 (+-0.08)`);
      if (!(r.best.p3 <= 2.2 + 1.0)) problem(`at its closest it's ${r.best.p3.toFixed(2)} from the tree top, out of reach (3.2)`);
      if (!(r.inner >= r.radius + 0.25)) problem(`the plane's line comes ${r.inner.toFixed(2)} from the island's centre, inside the rim + 0.25`);
    }, { passMessage: "the plane's line passes beyond the hop tree, 0.35 below its top, in reach, outside the rim" });
  },

  // E167: the catch.
  async catch() {
    await lib.run("E167", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const hit = await page.evaluate(() => (__r.toTreeAndWait() < 0 ? null : { on: __r.planeHop().curly.on }));
      if (!hit) return problem("from the hop tree, catchIn() never found a catchable moment");
      if (hit.on !== "plane") problem(`a plane hop at catchIn() left him on ${hit.on}`);
      const page2 = await openPlay(browser, base, problem);
      if (!page2) return;
      const r = await page2.evaluate(() => {
        __r.hop("hop bush"); __r.hop("hop tree");
        __r.until(() => __game.catchIn() === 0, 60 * 30);
        let span = 0; while (__game.catchIn() === 0 && span < 600) { __game.ticks(1); span++; }
        const drawn = __game.drawn().filter((d) => d.visible).map((d) => d.name);
        __game.ticks(42);
        const s = __r.planeHop();
        return { span, mode: s.mode, on: s.curly.on, drawn };
      });
      if (!near(r.span / 60, 1.8, 2 / 60)) problem(`the catchable span is ${(r.span / 60).toFixed(3)} s, want 1.8 (+-2 steps)`);
      if (r.on === "plane" || !["fall", "rescue"].includes(r.mode)) problem(`a hop 0.7 s after the window didn't miss (${r.mode}, on ${r.on})`);
      for (const n of r.drawn) if (!/^(curly|plane|shadow|frog|pad)/.test(n)) problem(`while catchable the game draws "${n}" (no catch cue)`);
      // The wider catch (spec 020, Decisions: "the threshold is too tight") still needs a hop, and
      // not one from across the island: up the hop tree through a whole pass with no plane hop he
      // stays put; from the island's far side (away from the plane's line) no moment in a whole
      // pass is catchable, and a plane hop from there misses.
      const page3 = await openPlay(browser, base, problem);
      if (!page3) return;
      const f = await page3.evaluate(() => {
        const G = __game;
        __r.hop("hop bush"); __r.hop("hop tree");
        let stayed = true;
        for (let i = 0; i < 60 * 26; i++) { G.ticks(1); if (G.state().curly.on !== "hop tree") { stayed = false; break; } }
        const I = G.island(), rot = I.planeLine.rot, g = I.grid, far = [];
        g.rows.forEach((row, j) => [...row].forEach((ch, i) => {
          if (ch !== ".") return;
          const x = g.x0 + (i + 0.5) * g.cell, z = g.z0 + (j + 0.5) * g.cell;
          far.push({ x, z, toward: -(x * Math.sin(rot) + z * Math.cos(rot)) }); // how far towards the plane's line
        }));
        far.sort((a, b) => a.toward - b.toward);
        const out = [];
        for (const c of far.filter((_, i) => i % 7 === 0).slice(0, 6)) {
          __r.move(c.x, c.z);
          let any = -1;
          for (let k = 0; k < 13 && any < 0; k++) { const n = G.catchIn(); if (n >= 0) any = k * 120 + n; else G.ticks(120); }
          out.push({ x: +G.state().curly.x.toFixed(2), z: +G.state().curly.z.toFixed(2), any });
        }
        // (Control: with a reach and a hop height across the island, the same spot is catchable.)
        const T = G.tuning(), keep = { catchReach: T.catchReach, hopMaxUp: T.hopMaxUp };
        Object.assign(T, { catchReach: 10, hopMaxUp: 10 });
        let control = -1;
        for (let k = 0; k < 13 && control < 0; k++) { const n = G.catchIn(); if (n >= 0) control = n; else G.ticks(120); }
        Object.assign(T, keep);
        const s = __r.planeHop();
        return { stayed, out, control, last: { mode: s.mode, on: s.curly.on } };
      });
      if (!f.stayed) problem("up the hop tree through a whole pass, with no plane hop, he left the tree");
      for (const o of f.out) if (o.any >= 0) problem(`from (${o.x}, ${o.z}), on the island's far side, the plane is catchable`);
      if (f.out.length < 6) problem(`only ${f.out.length} far spots were tried`);
      if (f.control < 0) problem("control: with catchReach and hopMaxUp 10 the far side still wasn't catchable");
      if (f.last.on === "plane" || !["fall", "rescue"].includes(f.last.mode)) problem(`a plane hop from the far side didn't miss (${f.last.mode}, on ${f.last.on})`);
    }, { passMessage: "a hop at catchIn() catches; the window is 1.8 s; 0.7 s late misses; no catch without a hop or from the far side; no cue" });
  },

  // E168: the joyride (R1), plus the same ride with Reduce Motion (spec 020, Decisions: no tricks).
  async joyride() {
    // In the page: catch the plane and record the ride until control comes back.
    const rideOnce = (poke) => {
      const n = __r.toTreeAndWait();
      if (n < 0) return { caught: false };
      __game.command({ kind: "plane" });
      __r.until(() => __game.state().curly.on === "plane", 180);
      const rec = [], sky = __game.sky();
      let back = -1;
      for (let i = 0; i < 60 * 12; i++) {
        if (poke && (i === 30 || i === 200)) __game.command({ kind: "move", x: 0.5, z: 0.5 });
        __game.ticks(1);
        const s = __game.state(), c = __game.curly();
        rec.push({ s: JSON.stringify(s), cut: s.cutscene, q: s.plane.q, roll: s.plane.roll, pitch: s.plane.pitch, p: [s.plane.x, s.plane.y, s.plane.z], seatOff: c.cockpitFromMesh && c.cockpit ? Math.hypot(...c.cockpit.map((v, k) => v - c.cockpitFromMesh[k])) : null });
        if (!s.locked) { back = i + 1; break; }
      }
      return { caught: true, rec, back, sky, spring: __game.tuning().rideSpring };
    };
    await lib.run("E168", async ({ browser, base, problem }) => {
      for (const night of [false, true]) {
        const tag = night ? "night" : "day";
        const runs = [];
        for (const poke of [true, false]) {
          const page = await openPlay(browser, base, problem, { scheme: night ? "dark" : "light" });
          if (!page) return;
          runs.push(await page.evaluate(rideOnce, poke));
          await page.close();
        }
        const [a, b] = runs;
        if (!a.caught) { problem(`${tag}: never caught the plane`); continue; }
        if (a.rec.length !== b.rec.length || a.rec.some((x, i) => x.s !== b.rec[i].s)) problem(`${tag}: commands during the joyride changed it (or two runs differ)`);
        if (!(a.back / 60 >= 6 && a.back / 60 <= 8)) problem(`${tag}: control came back ${(a.back / 60).toFixed(2)} s after the catch, want 6-8`);
        const seated = a.rec.filter((x) => x.cut?.seated);
        if (!seated.length) problem(`${tag}: he was never seated in the cockpit (cutscene.seated)`);
        const worst = Math.max(...seated.map((x) => x.seatOff ?? Infinity));
        if (!(worst <= 1e-6)) problem(`${tag}: he came ${worst} off the cockpit (from the plane mesh's transform)`);
        // Turn integrated from the plane's orientation inside each trick window.
        const turn = (from, to, rec = a.rec) => {
          let sum = 0;
          for (let i = 1; i < rec.length; i++) {
            const t = rec[i].cut?.t; if (t === undefined || t < from || t > to) continue;
            const q0 = rec[i - 1].q, q1 = rec[i].q, dot = Math.abs(q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3]);
            sum += 2 * Math.acos(Math.min(1, dot));
          }
          return sum;
        };
        // Each trick's whole turn. The plane follows the ride through a damped spring (rideSpring), so a
        // trick finishes a moment after its window: its lag behind a steady turn, 2 / rideSpring (0.25 s
        // at 8, 0.5 s at 4; spec 020, Decisions). The loop is counted from its start to its end plus that
        // lag but never into the barrel roll (from 2.9 s); the roll as the plane's roll alone (the ride
        // feeds it into its own angle, so the loop's tail can't count towards it), to its end plus the lag.
        const lag = 2 / a.spring, wrapA = (x) => Math.atan2(Math.sin(x), Math.cos(x));
        const axis = (k, from, to) => {
          let sum = 0;
          for (let i = 1; i < a.rec.length; i++) { const t = a.rec[i].cut?.t; if (t !== undefined && t >= from && t <= to) sum += wrapA(a.rec[i][k] - a.rec[i - 1][k]); }
          return Math.abs(sum);
        };
        const loopEnd = Math.min(2.8 + lag, 2.9), loopTurn = turn(1.2, loopEnd), rollTurn = axis("roll", 2.9, 3.8 + lag);
        if (!(loopTurn >= 6.2)) problem(`${tag}: the loop turns ${loopTurn.toFixed(2)} rad (1.2-${loopEnd.toFixed(2)} s), want >= 6.2`);
        if (!(rollTurn >= 6.2)) problem(`${tag}: the barrel roll turns ${rollTurn.toFixed(2)} rad (its roll, 2.9-${(3.8 + lag).toFixed(2)} s), want >= 6.2`);
        // (Control: in the loop's window the plane's roll turns far less than a whole turn.)
        if (axis("roll", 1.2, loopEnd) > 1.5) problem(`${tag}: control: the plane's roll turned ${axis("roll", 1.2, loopEnd).toFixed(2)} rad in the loop's window`);
        let take = 0, ride = 0;
        for (let i = 1; i < a.rec.length; i++) {
          const c0 = a.rec[i - 1].cut, c1 = a.rec[i].cut;
          if (!c0 || !c1 || c1.pathYaw === undefined) continue;
          const rate = angDiff(c1.pathYaw, c0.pathYaw) * 60;
          if (c1.t < 1.2) take = Math.max(take, rate);
          if (c1.t < 5.8) ride = Math.max(ride, rate);
        }
        if (!(take > 0 && take <= 6)) problem(`${tag}: the take-off turns at ${take.toFixed(2)} rad/s, want 6 or less`);
        if (!(ride <= 15)) problem(`${tag}: the ride's sharpest bend is ${ride.toFixed(2)} rad/s, want 15 or less`);
        if (!night) {
          const puffs = (a.sky?.puffs ?? []).map((p) => {
            let best = { d: Infinity };
            for (const x of a.rec) { const d = d3(x.p, [p.x, p.y, p.z]); if (d < best.d) best = { d, t: x.cut?.t }; }
            return { on: best.d <= p.r, t: best.t };
          });
          const on = puffs.filter((p) => p.on);
          if (on.length < 3) problem(`day: ${on.length} cloud puffs on the plane's path, want >= 3`);
          for (const p of on) if ([[1.2, 2.8], [2.9, 3.8], [4.1, 5.0]].some(([f, t]) => p.t >= f && p.t <= t)) problem(`day: a puff sits inside a trick (at ${p.t?.toFixed(2)} s)`);
        } else if (!((a.sky?.stars ?? 0) >= 40)) problem(`night: ${a.sky?.stars} stars round the joyride, want >= 40`);
        // Reduce Motion: the same 6-8 s ride, but no loop or roll (under half a turn in each window).
        if (!night) {
          const page = await openPlay(browser, base, problem, { reduce: true, label: "reduce motion" });
          if (!page) return;
          const r = await page.evaluate(rideOnce, false);
          await page.close();
          if (!r.caught) { problem("reduce motion: never caught the plane"); continue; }
          if (!(r.back / 60 >= 6 && r.back / 60 <= 8)) problem(`reduce motion: control came back ${(r.back / 60).toFixed(2)} s after the catch, want 6-8`);
          for (const [kind, f, t] of [["loop", 1.2, 2.8], ["barrel roll", 2.9, 3.8]]) {
            const x = turn(f, t, r.rec);
            if (!(x < 3.1)) problem(`reduce motion: the plane turns ${x.toFixed(2)} rad in the ${kind}'s window, want under 3.1 (no trick)`);
          }
        }
      }
    }, { passMessage: "day and night: locked, 6-8 s, seated exactly, a whole loop and roll, smooth turns, puffs between tricks, stars at night; with Reduce Motion the same ride without the tricks" });
  },

  // E169: the drop-off, and no pop after (R1).
  async dropoff() {
    await lib.run("E169", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        if (__r.toTreeAndWait() < 0) return null;
        __r.planeHop();
        let jumped = -1; const after = [];
        for (let i = 0; i < 60 * 16; i++) {
          __game.ticks(1);
          const s = __game.state();
          if (jumped < 0 && s.curly.on !== "plane" && s.cutscene) jumped = i;
          if (jumped >= 0) after.push([s.plane.x, s.plane.y, s.plane.z]);
          if (jumped >= 0 && i - jumped > 60 * 6) break;
        }
        __r.until(() => __game.state().mode === "idle", 60 * 5);
        const c = __game.state().curly;
        return { c, cell: __r.cell(c.x, c.z), drop: __game.island().dropSpot, after };
      });
      if (!r) return problem("never caught the plane");
      // (Where he lands: the drop-off spot by the sheep and chickens, spec 020, Decisions; it was a path
      // stone. E197 checks the spot itself.)
      const d = d2(r.drop, r.c);
      if (!(d <= 0.15)) problem(`he landed ${d.toFixed(3)} from the drop-off spot (0.15 at most)`);
      if (r.cell !== ".") problem(`he landed on cell "${r.cell}", not land`);
      const steps = r.after.slice(1).map((p, i) => d3(p, r.after[i])), m = median(steps), max = Math.max(...steps);
      if (!(max <= 3 * m + 1e-6)) problem(`after the drop-off the plane jumps ${max.toFixed(3)} in a frame (median ${m.toFixed(3)})`);
    }, { passMessage: "he lands on the drop-off spot by the flock; the plane rejoins its line without a pop" });
  },

  // E171: swimming (R2).
  async swim() {
    await lib.run("E171", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const I = __game.island(), P = I.pond;
        const open = (x, z) => __r.cell(x, z) === ".";
        const spot = (ang) => { for (let k = 0.3; k < 1.5; k += 0.1) { const x = P.x + Math.cos(ang) * (P.r + k), z = P.z + Math.sin(ang) * (P.r + k); if (open(x, z)) return { x, z }; } return null; };
        let a = null, b = null;
        for (let ang = 0; ang < Math.PI && !(a && b); ang += 0.2) { a = spot(ang); b = spot(ang + Math.PI); }
        __r.move(a.x, a.z);
        __game.command({ kind: "move", x: b.x, z: b.z });
        let wet = false;
        for (let i = 0; i < 60 * 20; i++) { __game.ticks(1); const s = __game.state(); wet ||= s.curly.swimming; if (s.mode === "idle" && i > 3) break; }
        __game.command({ kind: "move", x: P.x, z: P.z });
        let ripples = 0, deepSpeed = 0, deepY = null, wading = 0, wadingDeep = 0, deepPose = false;
        for (let i = 0; i < 60 * 20; i++) {
          __game.ticks(1); const s = __game.state();
          ripples = Math.max(ripples, s.ripples ?? 0);
          if (s.curly.swimming && Math.hypot(s.curly.x - P.x, s.curly.z - P.z) < P.r * 0.6) { deepSpeed = Math.max(deepSpeed, s.curly.speed); deepY = s.curly.y; deepPose ||= s.curly.deep; }
          // Wading in at the edge (his feet less than half his chest depth under): no swimming pose.
          if (s.curly.swimming && P.surface - s.curly.y < 0.1) { wading++; if (s.curly.deep) wadingDeep++; }
          if (s.mode === "idle" && i > 3) break;
        }
        const inPond = __game.state().curly;
        __r.move(b.x, b.z);
        const out = __game.state().curly;
        return { a, b, wet, inPond, ripples, deepSpeed, deepY, wading, wadingDeep, deepPose, surface: P.surface, out, outCell: __r.cell(out.x, out.z) };
      });
      if (r.wet) problem("a bank-to-bank walk went through the pond");
      if (!r.inPond.swimming) problem("a tap in the pond didn't leave him swimming");
      if (r.deepY === null || !near(r.surface - r.deepY, 0.2, 0.01)) problem(`swimming deep, his feet are ${r.deepY === null ? "?" : (r.surface - r.deepY).toFixed(3)} below the surface, want 0.2`);
      if (!near(r.deepSpeed, 0.45 * 1.7, 0.02)) problem(`he swims at ${r.deepSpeed.toFixed(3)}, want ${(0.45 * 1.7).toFixed(3)}`);
      if (!(r.ripples > 0)) problem("no ripples while swimming");
      if (!r.deepPose) problem("out of his depth he isn't in the swimming pose (curly.deep)");
      if (!(r.wading > 0)) problem("no wading steps at the pond's edge were seen");
      else if (r.wadingDeep) problem(`wading at the edge he took the swimming pose on ${r.wadingDeep} of ${r.wading} steps`);
      if (r.out.swimming || r.outCell !== ".") problem(`a tap on the grass left him ${r.out.swimming ? "swimming" : "on " + r.outCell}`);
    }, { passMessage: "round the pond on foot; in it he swims at chest depth and swim speed with ripples, and climbs out" });
  },

  // E172: the frog (R2).
  async frog() {
    await lib.run("E172", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const I = __game.island(), P = I.pond, start = __game.state().frog;
        __game.command({ kind: "move", x: P.x, z: P.z });
        let enteredAt = null;
        for (let i = 0; i < 60 * 20; i++) { __game.ticks(1); const s = __game.state(); if (!enteredAt && s.curly.swimming) enteredAt = { x: s.curly.x, z: s.curly.z }; if (s.frog.place === "bank" && s.mode === "idle") break; }
        __game.ticks(60);
        const out = __game.state().frog;
        // Out of the water: to the nearest open land beyond the rim on his side.
        const ang = Math.atan2(enteredAt.z - P.z, enteredAt.x - P.x);
        let target = null;
        for (let k = 0.3; k < 1.5 && !target; k += 0.1) { const x = P.x + Math.cos(ang) * (P.r + k), z = P.z + Math.sin(ang) * (P.r + k); if (__r.cell(x, z) === ".") target = { x, z }; }
        __game.command({ kind: "move", x: target.x, z: target.z });
        let outStep = null, backStep = null;
        for (let i = 0; i < 60 * 20; i++) {
          __game.ticks(1); const s = __game.state();
          if (outStep === null && !s.curly.swimming) outStep = i;
          if (outStep !== null && backStep === null && s.frog.place !== "bank") backStep = i;
          if (s.frog.place === "pad" && i > 30) break;
        }
        return { start: start.place, out, outCell: __r.cell(out.x, out.z), enteredAt, P, stones: [...__garden.layout().path, ...(__garden.layout().branches ?? []).flat()], back: (backStep - outStep) / 60, end: __game.state().frog.place };
      });
      if (r.start !== "pad") problem(`the frog starts on "${r.start}", not its pad`);
      if (r.out.place !== "bank" || !(r.out.hops >= 2 && r.out.hops <= 3)) problem(`the frog didn't hop out onto the bank in 2-3 hops (${JSON.stringify(r.out)})`);
      if (r.outCell !== ".") problem(`the frog sits on cell "${r.outCell}", not land`);
      if (Math.min(...r.stones.map((s) => d2(s, r.out))) < 0.25) problem("the frog sits on a path stone");
      if ((r.out.x - r.P.x) * (r.enteredAt.x - r.P.x) + (r.out.z - r.P.z) * (r.enteredAt.z - r.P.z) >= 0) problem("the frog hopped out on his side of the pond, not the far bank");
      if (!near(r.back, 1.2, 0.1)) problem(`the frog started back ${r.back.toFixed(2)} s after he was out, want 1.2`);
      if (r.end !== "pad") problem(`the frog ended on "${r.end}", not its pad`);
    }, { passMessage: "the frog hops from its pad to the far bank in 2-3 hops and back 1.2 s after he's out" });
  },

  // E173: birds fly him home.
  async rescue() {
    await lib.run("E173", async ({ browser, base, problem }) => {
      for (const f of walk("src")) {
        const t = stripComments(read(f));
        if (/\bcloudTime\b|\brecovery\b|["']fade["']\s*[|:)]/.test(t)) problem(`${f} still has the cloud or fade recovery`);
      }
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        __r.hop("hop bush"); __r.hop("hop tree");
        const stand = __game.state().curly;
        __r.until(() => __game.catchIn() === 0, 60 * 30);
        while (__game.catchIn() === 0) __game.ticks(1);
        __game.ticks(42);
        __game.command({ kind: "plane" });
        let fallTop = null, rescueAt = null, reachedAt = null, setAt = null, birds = 0, drop = null, cloud = null;
        for (let i = 0; i < 60 * 15; i++) {
          __game.ticks(1); const s = __game.state();
          if (s.mode === "fall" && fallTop === null) fallTop = s.curly.y;
          if (s.mode === "rescue" && rescueAt === null) { rescueAt = i; drop = fallTop - s.curly.y; cloud = s.rescue?.cloud; }
          if (rescueAt !== null) { birds = Math.max(birds, s.birds.length); if (reachedAt === null && s.rescue?.phase === "carry") reachedAt = i; if (setAt === null && s.rescue?.phase === "set") setAt = i; }
          if (rescueAt !== null && s.mode === "idle") break;
        }
        const end = __game.state().curly, programs = __garden.programs();
        const birdUsers = programs.find((p) => p.users.includes("rescue-birds"));
        const rim = [];
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; __game.command({ kind: "move", x: Math.cos(a) * 6, z: Math.sin(a) * 6 }); for (let i = 0; i < 60 * 8; i++) { __game.ticks(1); const m = __game.state().mode; if (m === "fall" || m === "rescue") rim.push(k); if (m === "idle" && i > 3) break; } }
        return { drop, cloud, birds, swoop: (reachedAt - rescueAt) / 60, carry: (setAt - reachedAt) / 60, stand, end, shared: birdUsers ? birdUsers.users.length > 1 : null, rim };
      });
      if (r.drop === null) return problem("a missed plane hop never led to a rescue");
      if (!near(r.drop, 0.9, 0.05)) problem(`he fell ${r.drop.toFixed(2)} before the rescue, want 0.9`);
      if (!(Number.isInteger(r.cloud) && r.cloud >= 0)) problem(`no cloud let the birds out (${r.cloud})`);
      if (r.birds !== 3) problem(`${r.birds} birds came, want 3`);
      if (!near(r.swoop, 0.75, 2 / 60)) problem(`the swoop took ${r.swoop.toFixed(3)} s, want 0.75`);
      if (!near(r.carry, 2.0, 2 / 60)) problem(`the carry took ${r.carry.toFixed(3)} s, want 2.0`);
      if (!(Math.hypot(r.end.x - r.stand.x, r.end.y - r.stand.y, r.end.z - r.stand.z) <= 0.02)) problem("he wasn't set down at his last standing spot");
      if (r.shared === null) problem("the rescue birds ('rescue-birds') aren't drawn as one mesh");
      else if (!r.shared) problem("the rescue birds use a program nothing else uses");
      if (r.rim.length) problem(`walking to the rim made him fall (directions ${[...new Set(r.rim)].join(", ")})`);
    }, { passMessage: "a miss: a 0.9 fall, three birds from a cloud, 0.75 s swoop, 2 s carry, home exactly; walks never fall; no other recovery" });
  },

  // E174: lamplight (R8).
  async lamplight() {
    await lib.run("E174", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        __game.set({ night: true }); __game.ticks(60 * 3);
        const L = __garden.layout(), lamps = L.lamps;
        const stand = (x, z) => { __r.move(x, z); const c = __game.state().curly; const k = __game.curly(); return { x: c.x, z: c.z, w: k.lampWeight, e: k.emissive }; };
        const near = (lamp) => { for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, x = lamp.x + Math.cos(a) * 0.4, z = lamp.z + Math.sin(a) * 0.4; if (__r.cell(x, z) === ".") return stand(x, z); } return null; };
        const a = near(lamps[0]);
        const plantLamp = L.plants.find((p) => p.lamp)?.lamp;
        const b = plantLamp ? near(plantLamp) : null;
        let far = null;
        const g = __game.island().grid;
        outer: for (let j = 0; j < g.rows.length; j += 3) for (let i = 0; i < g.n; i += 3) {
          if (g.rows[j][i] !== ".") continue;
          const x = g.x0 + (i + 0.5) * g.cell, z = g.z0 + (j + 0.5) * g.cell;
          if (lamps.every((l) => Math.hypot(l.x - x, l.z - z) > 2.2)) { far = stand(x, z); break outer; }
        }
        const back = a ? stand(a.x, a.z) : null;
        __game.set({ night: false }); __game.ticks(60 * 3);
        const day = __game.curly();
        return { a, b, far, day: { w: day.lampWeight, e: day.emissive }, lamps, lights: __garden.lightTypes?.() ?? null };
      });
      const want = (p) => Math.min(1, r.lamps.reduce((s, l) => { const d = Math.hypot(l.x - p.x, l.z - p.z); return d < 1.8 ? s + (1 - d / 1.8) ** 2 : s; }, 0));
      const tint = [0xff, 0xf0, 0xdc].map((v) => (v / 255) * 0.1);
      if (!r.a) problem("no open spot 0.4 from the first lamp");
      else {
        if (!near(r.a.w, want(r.a), 0.01)) problem(`0.4 from a lamp his lamp weight is ${r.a.w}, want ${want(r.a).toFixed(3)}`);
        r.a.e?.forEach((v, k) => { if (!near(v, tint[k] * want(r.a), 0.005)) problem(`0.4 from a lamp his emissive is ${JSON.stringify(r.a.e)}, want ${JSON.stringify(tint.map((t) => +(t * want(r.a)).toFixed(4)))}`); });
      }
      if (r.b && !(r.b.w > 0)) problem("a plant's lamp doesn't light him");
      if (!r.far) problem("no open spot over 2.2 from every lamp");
      else if (r.far.w !== 0 || r.far.e.some((v) => v !== 0)) problem(`far from every lamp his glow is ${r.far.w} (${JSON.stringify(r.far.e)}), want 0`);
      if (r.day.w * 1 !== 0 && r.day.e.some((v) => v !== 0)) problem(`by day his lamp glow is ${JSON.stringify(r.day.e)}, want 0`);
      if (!r.lights) problem("__garden.lightTypes() isn't available (spec 020 adds it)");
      else if (r.lights.includes("PointLight")) problem("the scene has a PointLight (the lamplight is faked)");
    }, { passMessage: "lamplight follows (1 - d/1.8)^2 as a pale #fff0dc at 0.10, plant lamps too, 0 far away and by day, no PointLight" });
  },

  // E175: sun and moon (R6).
  async sun() {
    await lib.run("E175", async ({ browser, base, problem }) => {
      const page = await openGarden(browser, base, problem);
      if (!page) return;
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); document.querySelector(".tagline button")?.click(); });
      try { await page.waitForFunction(() => window.__game?.state, { timeout: 15000 }); } catch { return problem("no __game after 'have a wander'"); }
      await new Promise((r) => setTimeout(r, 3000));
      const sky = await page.evaluate(() => __garden.sky());
      await page.mouse.move(sky.sun.x + 30, sky.sun.y);
      await new Promise((r) => setTimeout(r, 200));
      const cursor = await page.evaluate(() => getComputedStyle(document.querySelector("#garden canvas")).cursor);
      if (cursor !== "pointer") problem(`30 px from the sun in play the cursor is "${cursor}", want pointer`);
      await page.mouse.click(sky.sun.x, sky.sun.y);
      await new Promise((r) => setTimeout(r, 2500));
      let s = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, night: __garden.world().night, game: __game.state().night }));
      if (s.theme !== "dark" || !(s.night >= 0.999)) problem(`2.5 s after tapping the sun: theme ${s.theme}, night blend ${s.night}`);
      const moon = await page.evaluate(() => __garden.sky().moon);
      await page.mouse.click(moon.x, moon.y);
      await new Promise((r) => setTimeout(r, 2500));
      s = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, night: __garden.world().night }));
      if (s.theme === "dark" || !(s.night <= 0.001)) problem(`2.5 s after tapping the moon: theme ${s.theme}, night blend ${s.night}`);
      await page.mouse.click(sky.sun.x, sky.sun.y);
      await new Promise((r) => setTimeout(r, 2500));
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector(".tagline button")?.textContent.replace(/\s+/g, " ").trim() === "have a wander", { timeout: 20000 }).catch(() => {});
      const kept = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.length + sessionStorage.length }));
      if (kept.theme !== "dark") problem("the night chosen in play didn't stay after leaving");
      if (kept.stored) problem(`the choice was written to storage (${kept.stored} keys)`);
    }, { passMessage: "in play the sun and moon switch day and night with the page, a pointer within 44 px; it lasts the visit, unsaved" });
  },

  // E176: Curly's look.
  async look() {
    await lib.run("E176", async ({ browser, base, problem }) => {
      for (const scheme of ["light", "dark"]) {
        const page = await openGarden(browser, base, problem, { scheme, label: scheme });
        if (!page) return;
        const r = await page.evaluate(() => window.__garden?.curly?.() ?? null);
        if (!r) return problem("__garden.curly() isn't available (spec 020 adds it)");
        const colours = new Set((r.colours ?? []).map((c) => c.toLowerCase()));
        for (const [what, c] of [["hair", "#74472a"], ["skin", "#f1cba6"]]) if (!colours.has(c)) problem(`no ${what} ${c} in his vertex colours`);
        for (const what of ["top", "denim", "shoes"]) if (!r.parts?.includes(what)) problem(`no ${what} on him`);
        if (r.meshes.filter((m) => /arm/.test(m.name)).length !== 2) problem(`${r.meshes.filter((m) => /arm/.test(m.name)).length} arms, want 2`);
        // The night glow (#3a2010), plus half the lamplight on his body (the prototype's), in linear
        // light, shown in sRGB. By day, nothing.
        const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
        const want = scheme === "dark" ? [0x3a, 0x20, 0x10].map((c, k) => srgb(lin(c / 255) + (r.emissive?.[k] ?? 0) / 2)) : [0, 0, 0];
        if (!r.hairEmissive || r.hairEmissive.some((v, k) => !near(v, want[k], 0.01))) problem(`${scheme}: his hair glows ${JSON.stringify(r.hairEmissive)}, want ${JSON.stringify(want.map((v) => +v.toFixed(3)))}`);
        if (scheme === "light") {
          const views = await page.evaluate(() => window.__garden.crownCheck?.() ?? []);
          for (const view of views) if (view.skin > 0) problem(`from ${view.from}, ${view.skin} skin pixels show on his crown`);
          if (views.length < 5) problem("his crown wasn't checked from above at 4 angles and low behind (__garden.crownCheck())");
          const bald = await page.evaluate(() => window.__garden.crownCheck?.(true) ?? []);
          if (!bald.some((v) => v.skin > 0)) problem("control: with his hair off, crownCheck() still saw no skin");
        }
        await page.close();
      }
    }, { passMessage: "brown hair, tan skin, the top, denim and shoes, two arms, a night glow on the hair, no bald spot" });
  },

  // E177: the cockpit pose.
  async cockpit() {
    await lib.run("E177", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const r = await page.evaluate(() => {
        const before = __game.curly().wheel;
        if (__r.toTreeAndWait() < 0) return null;
        __game.command({ kind: "plane" });
        let worst = Infinity, wheelSeen = false, wheelOutside = false;
        for (let i = 0; i < 60 * 10; i++) {
          __game.ticks(1);
          const s = __game.state(), c = __game.curly();
          if (s.cutscene?.seated) { wheelSeen ||= !!c.wheel; if (c.wheel) worst = Math.min(worst, Math.hypot(...c.head.c.map((v, k) => v - c.wheel[k])) - 0.07); }
          else if (c.wheel) wheelOutside = true;
          if (!s.locked && i > 60) break;
        }
        return { worst, wheelSeen, wheelOutside, before };
      });
      if (!r) return problem("never caught the plane");
      if (!r.wheelSeen) problem("no wheel while he flies");
      if (r.before || r.wheelOutside) problem("the wheel shows when he isn't flying");
      if (!(r.worst >= 0.03)) problem(`his head comes ${r.worst.toFixed(3)} from the wheel (0.03 clear at least)`);
    }, { passMessage: "his head stays clear of the wheel through the joyride; the wheel only while he flies" });
  },

  // E178: keyboard.
  async keyboard() {
    await lib.run("E178", async ({ browser, base, problem }) => {
      const page = await openGarden(browser, base, problem);
      if (!page) return;
      let reached = false;
      for (let i = 0; i < 30 && !reached; i++) { await page.keyboard.press("Tab"); reached = await page.evaluate(() => document.activeElement?.matches?.(".tagline button") ?? false); }
      if (!reached) return problem("Tab never reached 'have a wander'");
      await page.keyboard.press("Enter");
      try { await page.waitForFunction(() => window.__game?.state, { timeout: 15000 }); } catch { return problem("Enter on 'have a wander' didn't start play"); }
      await page.waitForFunction(() => __game.state().mode === "idle", { timeout: 20000 }).catch(() => problem("play never became idle"));
      const seen = [];
      // (A key is a command, applied at the sim's next step: wait two steps before reading.)
      const settle = async () => { const s0 = await page.evaluate(() => __game.state().step); await page.waitForFunction((s0) => __game.state().step > s0 + 1, { timeout: 5000 }, s0).catch(() => {}); };
      for (let i = 0; i < 3; i++) { await page.keyboard.press("Tab"); await settle(); seen.push(await page.evaluate(() => __game.state().focus ?? null)); }
      if (seen.some((f) => !f)) problem(`Tab in play didn't move between targets (${JSON.stringify(seen)})`);
      if (new Set(seen).size < 2) problem(`Tab stayed on one target (${JSON.stringify(seen)})`);
      const ring = await page.evaluate(() => __game.drawn().find((d) => /^ring/.test(d.name) && d.visible) ?? null);
      if (!ring) problem("no ring on the focused target");
      const target = seen[seen.length - 1];
      await page.keyboard.press("Enter");
      await page.waitForFunction((t) => __game.state().curly.on === t && __game.state().mode === "idle", { timeout: 20000 }, target).catch(() => problem(`Enter didn't send him to ${target}`));
      // Up a note tree (named by its note, not "tree"), Tab offers the plane, as from the hop tree.
      // No note tree can be climbed on today's island, so this runs the keyboard's own code in
      // Node on the live layout, with him set on the tree's top. (Control: from a bush, no plane.)
      const simMod = await importTs(join(GAME, "sim/index.ts"), problem), isl = await importTs(join(GAME, "island-data.ts"), problem);
      const keysMod = await importTs(join(GAME, "input/keys.ts"), problem);
      if (simMod && isl && keysMod) {
        const island = isl.fromLayout(await page.evaluate(() => __garden.layout()));
        const tabs = (on) => {
          const sim = simMod.createSim(island), p = island.platforms.find((q) => q.name === on);
          for (let i = 0; i < 900 && sim.state.mode !== "idle"; i++) sim.step([]);
          Object.assign(sim.state.curly, { x: p.x, y: p.top, z: p.z, on: p.name, sitK: 0 });
          let handler = null;
          const add = globalThis.addEventListener, remove = globalThis.removeEventListener;
          globalThis.addEventListener = (_t, f) => { handler = f; }; globalThis.removeEventListener = () => {};
          const seen = [];
          try {
            keysMod.keys({}, {}, (c) => { if (c.kind === "focus") { sim.state.focus = c.target; seen.push(c.target); } }, () => sim);
            for (let i = 0; i < 10; i++) handler({ key: "Tab", shiftKey: false, preventDefault() {}, stopPropagation() {} });
          } finally { globalThis.addEventListener = add; globalThis.removeEventListener = remove; }
          return seen;
        };
        const tree = island.platforms.find((p) => p.kind === "tree" && !/tree/.test(p.name));
        if (!tree) problem("no note tree on the island");
        else if (!tabs(tree.name).includes("plane")) problem(`up the note tree ${tree.name}, Tab never offers the plane (${JSON.stringify(tabs(tree.name))})`);
        if (tabs("bush 2").includes("plane")) problem("control: from bush 2, Tab offered the plane");
      }
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector(".tagline button")?.textContent.replace(/\s+/g, " ").trim() === "have a wander", { timeout: 30000 }).catch(() => problem("Esc didn't end play"));
      if (!(await page.evaluate(() => document.activeElement?.matches?.(".tagline button")))) problem("after Esc, focus isn't back on the button");
    }, { passMessage: "Tab and Enter start play, move between targets with a ring, and send him; from a note tree Tab reaches the plane; Esc leaves with focus back" });
  },

  // E179: taps in play aren't plant clicks.
  async taps() {
    await lib.run("E179", async ({ browser, base, problem }) => {
      for (const [label, viewport] of [["laptop", lib.LAPTOP], ["phone", lib.PHONE]]) {
        const page = await openGarden(browser, base, problem, { viewport, label });
        if (!page) continue;
        const ta0 = await page.evaluate(() => getComputedStyle(document.querySelector("#garden canvas")).touchAction);
        await page.evaluate(() => document.querySelector(".tagline button")?.click());
        try { await page.waitForFunction(() => window.__game?.state && __game.state().mode === "idle", { timeout: 20000 }); } catch { problem(`${label}: play didn't start`); continue; }
        const ta1 = await page.evaluate(() => getComputedStyle(document.querySelector("#garden canvas")).touchAction);
        if (ta1 !== "none") problem(`${label}: touch-action in play is ${ta1}`);
        if (ta0 === "none") problem(`${label}: touch-action is none outside play`);
        // (The same plant the control taps: the front-most with a page on screen. The covered seedling opens
        // nothing on a mouse click even out of play, so a tap on it couldn't fail.)
        const front = () => page.evaluate(() => __garden.plants().filter((p) => p.href && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight).sort((a, b) => b.y - a.y)[0]);
        const plant = await front();
        if (!plant) { problem(`${label}: no plant with a page on screen in play`); await page.close(); continue; }
        const url = page.url(), at0 = await page.evaluate(() => __game.state().curly);
        if (label === "phone") await page.touchscreen.tap(plant.x, plant.y); else await page.mouse.click(plant.x, plant.y);
        await new Promise((r) => setTimeout(r, 1500));
        const st = await page.evaluate(() => ({ card: !!document.querySelector("#garden-card")?.getBoundingClientRect().height, c: __game.state().curly, mode: __game.state().mode }));
        if (page.url() !== url) problem(`${label}: a tap on a plant in play left the page`);
        if (st.card) problem(`${label}: a tap on a plant in play opened its card`);
        if (Math.hypot(st.c.x - at0.x, st.c.z - at0.z) < 0.05 && st.mode === "idle") problem(`${label}: a tap on a plant in play didn't move him`);
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => document.querySelector(".tagline button")?.textContent.replace(/\s+/g, " ").trim() === "have a wander", { timeout: 30000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 3000));
        // (The plane's loop can pass in front of a plant at the back, hence the front-most.)
        const plant2 = await front();
        if (!plant2) { problem(`${label} control: no plant with a page on screen`); await page.close(); continue; }
        if (label === "phone") await page.touchscreen.tap(plant2.x, plant2.y); else await page.mouse.click(plant2.x, plant2.y);
        await new Promise((r) => setTimeout(r, 1500));
        const opened = page.url() !== url || (await page.evaluate(() => !!document.querySelector("#garden-card")?.getBoundingClientRect().height));
        if (!opened) problem(`${label} control: after leaving, a plant tap didn't open it`);
        await page.close();
      }
    }, { passMessage: "in play a plant tap moves him and opens nothing; touch-action none only in play; after leaving, plants open again" });
  },

  // E180: phones.
  async phone() {
    await lib.run("E180", async ({ browser, base, problem }) => {
      const dist = {};
      for (const [label, viewport] of [["laptop", lib.LAPTOP], ["phone", lib.PHONE]]) {
        const page = await openPlay(browser, base, problem, { viewport, label });
        if (!page) return;
        dist[label] = await page.evaluate(() => { const s = __game.state(), c = s.curly, k = s.camera; return Math.hypot(k.x - c.x, k.y - c.y, k.z - c.z); });
        if (label !== "phone") { await page.close(); continue; }
        await page.evaluate(() => __game.freeze(false));
        const g = await page.evaluate(() => { const c = __game.state().curly, y = __garden.groundAt(c.x + 0.8, c.z + 0.4); return { ...__garden.project(c.x + 0.8, y, c.z + 0.4), c }; });
        await page.touchscreen.tap(g.x, g.y);
        await new Promise((r) => setTimeout(r, 2500));
        const moved = await page.evaluate((c0) => { const c = __game.state().curly; return Math.hypot(c.x - c0.x, c.z - c0.z); }, g.c);
        if (!(moved > 0.3)) problem(`phone: a tap on the grass moved him ${moved.toFixed(2)}`);
        // (Beside the hop bush first: a phone's camera frames him closely, and from the path the bush is off screen.)
        await page.evaluate(() => { const p = __game.island().platforms.find((q) => q.name === "hop bush"); __game.command({ kind: "move", x: p.x + 1, z: p.z + 1 }); });
        await new Promise((r) => setTimeout(r, 300));
        await page.waitForFunction(() => __game.state().mode === "idle" && __game.state().curly.speed === 0, { timeout: 15000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 1500));
        const b = await page.evaluate(() => { const p = __game.island().platforms.find((q) => q.name === "hop bush"); return __garden.project(p.x, p.top, p.z); });
        await page.touchscreen.tap(b.x, b.y);
        await page.waitForFunction(() => __game.state().curly.on === "hop bush", { timeout: 15000 }).catch(() => problem("phone: a tap on the hop bush didn't hop him onto it"));
        await page.evaluate(() => __game.freeze(true));
        const spots = await page.evaluate(() => { const g = __game.island().grid, out = []; const R = [[0.2, 0.2], [0.8, 0.2], [0.5, 0.5], [0.2, 0.8], [0.8, 0.8], [0.5, 0.15], [0.5, 0.85]]; for (const [u, v] of R) { const i = Math.floor(u * g.n), j = Math.floor(v * g.n), dj = v > 0.5 ? -1 : 1; for (let k = 0; k < 6; k++) { if (g.rows[j + dj * k]?.[i] === ".") { out.push({ x: g.x0 + (i + 0.5) * g.cell, z: g.z0 + (j + dj * k + 0.5) * g.cell }); break; } } } return out; });
        let closest = Infinity;
        for (const s of spots) {
          const d = await page.evaluate((s) => {
            __r.move(s.x, s.z);
            const b = document.querySelector(".tagline button").getBoundingClientRect();
            let m = Infinity;
            for (let i = 0; i < 60 * 24; i += 6) {
              __game.ticks(6);
              const p = __game.state().plane, q = __garden.project(p.x, p.y, p.z);
              const dx = Math.max(b.left - q.x, 0, q.x - b.right), dy = Math.max(b.top - q.y, 0, q.y - b.bottom);
              m = Math.min(m, Math.hypot(dx, dy));
            }
            return m;
          }, s);
          console.log(`spot (${s.x.toFixed(1)}, ${s.z.toFixed(1)}): the plane comes ${d.toFixed(0)} px from the tagline`);
          closest = Math.min(closest, d);
        }
        if (spots.length < 7) problem(`only ${spots.length} of 7 standing spots found`);
        if (!(closest >= 40)) problem(`phone: the plane's centre came ${closest.toFixed(0)} px from the tagline (40 at least)`);
        await page.close();
      }
      if (!near(dist.phone / dist.laptop, 1.2, 0.05)) problem(`the phone camera stands ${(dist.phone / dist.laptop).toFixed(2)}x as far back, want 1.2`);
    }, { passMessage: "on a phone taps walk and hop him, the camera is 1.2x back, and the tagline never covers the plane" });
  },

  // E182: ?tune.
  async tune() {
    await lib.run("E182", async ({ browser, base, problem }) => {
      const page = await openPlay(browser, base, problem, { query: "tune" });
      if (!page) return;
      await new Promise((r) => setTimeout(r, 1000));
      const p = await page.evaluate(() => {
        const panel = document.querySelector("[data-tune]");
        if (!panel) return null;
        const top = [...panel.querySelectorAll("[data-tune-top] input[type=range]")];
        const groups = [...panel.querySelectorAll("details")];
        const rows = [...panel.querySelectorAll("[data-key]")].map((r) => ({ key: r.dataset.key, label: r.querySelector("label")?.textContent.trim() ?? "", help: r.querySelector("[data-tune-help]")?.textContent.trim() ?? "" }));
        const topHelpShown = [...panel.querySelectorAll("[data-tune-top] [data-tune-help]")].every((h) => h.getBoundingClientRect().height > 0);
        const presets = [...panel.querySelectorAll("[data-tune-preset]")].map((b) => ({ name: b.dataset.tunePreset, text: b.textContent.trim(), help: b.querySelector("[data-tune-help]")?.textContent.trim() ?? b.closest("[data-tune-presets]")?.querySelector(`[data-tune-help="${b.dataset.tunePreset}"]`)?.textContent.trim() ?? "" }));
        return { top: top.length, labels: [...panel.querySelectorAll("[data-tune-top] label")].map((l) => l.textContent.trim()), groups: groups.map((g) => [g.querySelector("summary")?.textContent.trim(), g.open]), rows, topHelpShown, presets };
      });
      if (!p) return problem("no [data-tune] panel with ?play&tune");
      if (p.top !== 6) problem(`${p.top} sliders on top, want 6`);
      if (p.labels.some((l) => /[a-z][A-Z]/.test(l) || l.length < 6)) problem(`labels aren't plain English: ${JSON.stringify(p.labels)}`);
      for (const g of ["Movement", "Hops", "Plane", "Camera", "Look"]) { const x = p.groups.find(([s]) => s?.startsWith(g)); if (!x) problem(`no ${g} group`); else if (x[1]) problem(`the ${g} group starts open`); }
      // Every control says what it does, in a line of its own (visible, so it works on phones too).
      const tunedKeys = Object.keys(TUNED);
      const missing = tunedKeys.filter((k) => !p.rows.some((r) => r.key === k));
      if (missing.length) problem(`no slider for ${missing.join(", ")}`);
      const unclear = p.rows.filter((r) => r.help.length < 15 || r.help === r.label || /[a-z][A-Z]/.test(r.help));
      if (unclear.length) problem(`these controls don't say what they do in plain English (a [data-tune-help] line of 15+ characters): ${unclear.map((r) => r.key).join(", ")}`);
      if (!p.topHelpShown) problem("the six top sliders' help lines aren't visible");
      // Presets: Floaty and Zoomies, each explained, each still playable; Reset goes back to the signed-off feel.
      for (const name of ["floaty", "zoomies"]) {
        const b = p.presets.find((x) => x.name === name);
        if (!b) { problem(`no "${name}" preset ([data-tune-preset="${name}"]) (has ${p.presets.map((x) => x.name).join(", ") || "none"})`); continue; }
        if (b.help.length < 15) problem(`the ${name} preset doesn't say what it does (${JSON.stringify(b.help)})`);
        const r = await page.evaluate((name) => {
          document.querySelector(`[data-tune-preset="${name}"]`).click();
          const now = __game.tuning();
          const greens = [...document.querySelectorAll("[data-tune] [data-key]")].filter((row) => row.matches("[data-changed]")).map((row) => row.dataset.key);
          const hop = __r.hop("hop bush"), on = __game.state().curly.on;
          const home = __r.hop("bench"), onBench = __game.state().curly.on;
          return { now, greens, hop, on, home, onBench };
        }, name);
        const diff = tunedKeys.filter((k) => r.now?.[k] !== TUNED[k]);
        if (diff.length < 3) problem(`the ${name} preset changes ${diff.length} values, want 3 or more`);
        if (diff.some((k) => !r.greens.includes(k))) problem(`the ${name} preset's changes aren't all marked changed (data-changed): ${diff.filter((k) => !r.greens.includes(k)).join(", ")}`);
        if (r.hop < 0 || r.on !== "hop bush") problem(`with ${name}, a hop to the hop bush didn't land (on ${r.on})`);
        if (r.home < 0 || r.onBench !== "bench") problem(`with ${name}, a hop back to the bench didn't land (on ${r.onBench})`);
        const reset = await page.evaluate(() => {
          [...document.querySelectorAll("[data-tune] button")].find((b) => /^reset$/i.test(b.textContent.trim()))?.click();
          return { now: __game.tuning(), saved: Object.keys(localStorage).filter((k) => /tune/i.test(k)).map((k) => localStorage.getItem(k)) };
        });
        const off = tunedKeys.filter((k) => reset.now?.[k] !== TUNED[k]);
        if (off.length) problem(`after ${name} then Reset, these aren't back to the signed-off values: ${off.join(", ")}`);
        if (reset.saved.some((v) => v && v !== "{}")) problem(`after Reset something is still saved: ${reset.saved.join(" ")}`);
      }
      const changed = await page.evaluate(() => {
        const s = document.querySelector("[data-tune-top] input[type=range]");
        s.value = String(Number(s.value) + Number(s.step || 0.1) * 3); s.dispatchEvent(new Event("input", { bubbles: true }));
        const row = s.closest("[data-key]");
        return { key: row?.dataset.key, value: Number(s.value), green: getComputedStyle(row ?? s).color, live: __game.tuning?.()[row?.dataset.key] };
      });
      if (changed.live !== changed.value) problem(`moving the ${changed.key} slider didn't change TUNING live (${changed.live} vs ${changed.value})`);
      const copied = await page.evaluate(async () => {
        let text = null;
        navigator.clipboard.writeText = async (t) => { text = t; };
        [...document.querySelectorAll("[data-tune] button")].find((b) => /copy settings/i.test(b.textContent))?.click();
        await new Promise((r) => setTimeout(r, 200));
        return text;
      });
      if (!copied || copied.trim().split("\n").length !== 1 || !copied.includes(changed.key)) problem(`Copy settings gave ${JSON.stringify(copied)}, want one line for ${changed.key}`);
      await page.reload();
      await lib.waitForGarden(page, "ready", 60000);
      await new Promise((r) => setTimeout(r, 3000));
      const saved = await page.evaluate(() => { const k = Object.keys(localStorage).find((k) => /tune/i.test(k)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
      if (!saved || Object.keys(saved).length !== 1 || !(changed.key in saved)) problem(`after a reload the saved tuning is ${JSON.stringify(saved)}, want only ${changed.key}`);
      const hidden = await page.evaluate(async () => {
        [...document.querySelectorAll("[data-tune] button")].find((b) => /^hide$/i.test(b.textContent.trim()))?.click();
        await new Promise((r) => setTimeout(r, 300));
        const vis = [...document.querySelectorAll("[data-tune] *")].filter((e) => e.getBoundingClientRect().height > 0 && e.tagName !== "BUTTON").length;
        return { vis, button: [...document.querySelectorAll("[data-tune] button")].some((b) => b.textContent.trim() === "Tune" && b.getBoundingClientRect().height > 0) };
      });
      if (!hidden.button || hidden.vis > 2) problem(`Hide didn't fold the panel to a Tune button (${JSON.stringify(hidden)})`);
    }, { passMessage: "?tune: six sliders on top, closed groups, live changes, Copy settings and saves only what changed, Hide folds it" });
  },

  // E185: a tap on the bench hops him onto it from any side (the iPhone playtest of 9c4960a: "he wont hop
  // on it if hes behind it"). Phone and laptop, play started from the tagline (as a visitor does):
  // standing at its front (the path side), behind it and beside it, a click on its seat, its
  // backrest and one end (projected to the screen) ends with him on the bench. Control: a click on
  // the grass beside the bench walks him there and leaves him on the ground.
  async benchTaps() {
    await lib.run("E185", async ({ browser, base, problem }) => {
      for (const [label, viewport] of [["phone", lib.PHONE], ["laptop", lib.LAPTOP]]) {
        const page = await openGarden(browser, base, problem, { viewport, label });
        if (!page) continue;
        await page.evaluate(() => document.querySelector(".tagline button")?.click());
        try { await page.waitForFunction(() => window.__game?.state && __game.state().mode === "idle", { timeout: 30000 }); } catch { problem(`${label}: play didn't start`); await page.close(); continue; }
        await page.evaluate(() => {
          __game.freeze(true);
          const G = __game, I = G.island(), B = I.bench, f = { x: Math.sin(B.facing), z: Math.cos(B.facing) };
          window.__bench = {
            // Along the seat (a) and out of its front (c), island space.
            at: (a, c) => ({ x: B.x + f.z * a + f.x * c, z: B.z - f.x * a + f.z * c }),
            settle() { G.ticks(2); for (let i = 0; i < 1500 && !["idle", "sit"].includes(G.state().mode); i++) G.ticks(1); },
            standAt(p) {
              if (G.state().curly.on === "bench") { G.command({ kind: "move", x: I.benchHop.x, z: I.benchHop.z }); this.settle(); }
              G.command({ kind: "move", x: p.x, z: p.z }); this.settle(); G.ticks(180); // (the camera settles behind him)
              return G.state().curly;
            },
            screen: (a, y, c) => { const p = window.__bench.at(a, c); return __garden.project(p.x, B.top + y, p.z); },
          };
        });
        const spots = await page.evaluate(() => {
          const I = __game.island(), B = __bench;
          return { front: I.benchHop, behind: B.at(0, -0.9), side: B.at(1.0, 0) };
        });
        const tap = async (q) => { await page.mouse.click(q.x, q.y); return page.evaluate(() => { __bench.settle(); return __game.state().curly.on; }); };
        for (const [side, p] of Object.entries(spots)) {
          for (const [part, a, y, c] of [["seat", 0, 0, 0.05], ["backrest", 0, 0.35, -0.17], ["end", 0.5, 0.05, 0]]) {
            const stood = await page.evaluate((p) => __bench.standAt(p), p);
            if (stood.on !== "ground" && stood.on !== "water") { problem(`${label}: couldn't stand ${side} of the bench (on ${stood.on})`); continue; }
            const q = await page.evaluate(({ a, y, c }) => __bench.screen(a, y, c), { a, y, c });
            const on = await tap(q);
            if (on !== "bench") problem(`${label}: from ${side} of the bench, a click on its ${part} left him on ${on}`);
          }
        }
        // Control: the grass beside the bench is a walk, not a hop onto it.
        await page.evaluate(() => __bench.standAt(__bench.at(0, -0.9)));
        const grass = await page.evaluate(() => { const p = __bench.at(1.6, -0.6); return { q: __garden.project(p.x, __garden.groundAt(p.x, p.z) ?? 0, p.z), p }; });
        const on = await tap(grass.q);
        if (on !== "ground") problem(`${label} control: a click on the grass beside the bench left him on ${on}, not the ground`);
        await page.close();
      }
    }, { passMessage: "phone and laptop: from the bench's front, back and side, a click on its seat, backrest or end hops him onto it; the grass beside it is a walk" });
  },

  // E186: even motion at 30 Hz (the iPhone playtest in Low Power Mode: 33.0-34.0 ms frames, and 48 of 222
  // frames took 1 sim step where the rest took 2: uneven motion). The joyride is fed through the
  // game's own frame() with frame times like his, and again at an exact 30 Hz (each from a fresh
  // ?play, so it's the same ride). Frame by frame, from 0.6 s to 5.6 s into the ride, the plane and
  // Curly must move as they do at the exact 30 Hz, within 10% (MAX_OFF) of the ride's median move.
  // (Not frame-to-frame change: the loop's fast turn changes the move by 40% a frame even at an
  // exact 30 Hz, which is real motion, not judder.) Control: frames of 30.0 and 36.7 ms (1.8 and 2.2
  // steps, as uneven as his but outside what the frame clock rounds) are caught.
  async even() {
    const MAX_OFF = 0.1, TIM = [33.0, 33.4, 32.6, 34.0, 33.1, 32.8, 33.7, 32.9]; // (33.0-34.0 ms, either side of 33.3)
    await lib.run("E186", async ({ browser, base, problem }) => {
      const ride = async (scheme, frames) => {
        const page = await openPlay(browser, base, problem, { scheme });
        if (!page) return null;
        const rec = await page.evaluate((frames) => {
          const G = __game;
          if (__r.toTreeAndWait() < 0) return null;
          G.command({ kind: "plane" });
          __r.until(() => G.state().cutscene?.name === "joyride", 180);
          const rec = [];
          for (let i = 0; i < 400 && G.state().cutscene; i++) {
            const steps = G.frame(frames[i % frames.length]);
            const t = G.state().cutscene?.t ?? 99, w = G.world();
            if (t >= 0.6 && t <= 5.6) rec.push({ t, steps, plane: w.plane, curly: w.curly });
          }
          return rec;
        }, frames);
        await page.close();
        return rec;
      };
      const moves = (rec, key) => rec.slice(1).map((r, i) => r[key].map((v, k) => v - rec[i][key][k]));
      // The largest difference from the exact-30 Hz ride's move, frame by frame, as a share of its median move.
      const off = (rec, ref, key) => {
        const a = moves(rec, key), b = moves(ref, key), m = median(b.map((v) => Math.hypot(...v)));
        let w = { k: 0, t: 0 };
        for (let i = 0; i < Math.min(a.length, b.length); i++) { const k = Math.hypot(...a[i].map((v, j) => v - b[i][j])) / m; if (k > w.k) w = { k, t: rec[i + 1].t }; }
        return w;
      };
      for (const night of [false, true]) {
        const tag = night ? "night" : "day", scheme = night ? "dark" : "light";
        // (And at full speed, about 59 Hz on his iPhone: 16.8-17.1 ms frames against an exact 60 Hz.)
        if (!night) {
          const ref60 = await ride(scheme, [1000 / 60]), full = await ride(scheme, [16.9, 17.0, 16.8, 17.1, 16.9, 17.0]);
          if (!ref60 || !full) problem("day: the 59 Hz ride wasn't recorded");
          else {
            const steps = full.reduce((a, r) => ((a[r.steps] = (a[r.steps] ?? 0) + 1), a), {}), w = off(full, ref60, "plane");
            console.log(`day, 16.8-17.1 ms frames: sim steps per frame ${JSON.stringify(steps)}; the plane moves up to ${(w.k * 100).toFixed(1)}% of a move off the exact-60 Hz ride`);
            if (w.k > MAX_OFF) problem(`day: at 16.8-17.1 ms frames the plane moves ${(w.k * 100).toFixed(0)}% of a move off the even 60 Hz ride at t=${w.t.toFixed(2)} s (want <= ${MAX_OFF * 100}%)`);
          }
        }
        const ref = await ride(scheme, [1000 / 30]), tim = await ride(scheme, TIM);
        if (!ref || !tim || tim.length < 100) { problem(`${tag}: the ride wasn't recorded (${tim?.length ?? 0} frames)`); continue; }
        const steps = tim.reduce((a, r) => ((a[r.steps] = (a[r.steps] ?? 0) + 1), a), {});
        console.log(`${tag}, 33-34 ms frames: sim steps per frame ${JSON.stringify(steps)}`);
        for (const key of ["plane", "curly"]) {
          const w = off(tim, ref, key);
          console.log(`  the ${key} moves up to ${(w.k * 100).toFixed(1)}% of a median move off the exact-30 Hz ride (at t=${w.t.toFixed(2)} s)`);
          if (w.k > MAX_OFF) problem(`${tag}: at 33-34 ms frames the ${key} moves ${(w.k * 100).toFixed(0)}% of a move off the even 30 Hz ride at t=${w.t.toFixed(2)} s (want <= ${MAX_OFF * 100}%)`);
        }
        if (!night) {
          const c = await ride(scheme, [30.0, 36.67]), w = c ? off(c, ref, "plane") : { k: 0 };
          console.log(`  control, 30.0/36.7 ms frames: ${(w.k * 100).toFixed(1)}% off`);
          if (!(w.k > MAX_OFF)) problem(`control: frames of 1.8 and 2.2 steps weren't caught (${(w.k * 100).toFixed(1)}%)`);
        }
      }
    }, { passMessage: `at 33-34 ms frames (an iPhone at 30 Hz) the joyride moves frame by frame as at an exact 30 Hz, and at 16.8-17.1 ms (59 Hz) as at an exact 60 Hz, within ${MAX_OFF * 100}% of a move; 1.8/2.2-step frames are caught` });
  },

  // E187: up the hop tree the camera stands back (playtest: "the camera angle gets weird. i think it has to
  // zoom out a little when curly is on the plane hop tree"). Phone and laptop, play from the
  // tagline: up the hop tree, through the plane's approach (3 s before it's catchable, and the
  // catchable span), the plane's centre and his head and feet stay at least MARGIN of the frame
  // from every edge; and once he's back on the ground the camera stands where it did before.
  // Control: with treeZoom 0 (the camera before) the phone misses the margin.
  async treecam() {
    const MARGIN = 0.3;
    await lib.run("E187", async ({ browser, base, problem }) => {
      const measure = async (viewport, zoom) => {
        const page = await openGarden(browser, base, problem, { viewport });
        if (!page) return null;
        await page.evaluate(() => document.querySelector(".tagline button")?.click());
        try { await page.waitForFunction(() => window.__game?.state && __game.state().mode === "idle", { timeout: 30000 }); } catch { problem("play didn't start"); await page.close(); return null; }
        const r = await page.evaluate((zoom) => {
          const G = __game; G.freeze(true);
          if (zoom !== null) G.tuning().treeZoom = zoom;
          const dist = () => { const v = G.state().view; return Math.hypot(v.world.x - v.look.x, v.world.y - v.look.y, v.world.z - v.look.z); };
          const idle = () => { G.ticks(2); for (let i = 0; i < 1500 && !["idle", "sit"].includes(G.state().mode); i++) G.ticks(1); };
          G.command({ kind: "hop", target: "hop bush" }); idle(); G.ticks(180);
          const before = dist();
          G.command({ kind: "hop", target: "hop tree" }); idle(); G.ticks(120);
          const c = document.querySelector("#garden canvas").getBoundingClientRect();
          const m = (q) => Math.min((q.x - c.left) / c.width, (c.right - q.x) / c.width, (q.y - c.top) / c.height, (c.bottom - q.y) / c.height);
          const out = { plane: 9, head: 9, feet: 9, samples: 0 };
          for (let i = 0; i < 60 * 24; i += 3) {
            const k = G.catchIn();
            if (k >= 0 && k <= 180) {
              const s = G.state();
              out.plane = Math.min(out.plane, m(__garden.project(s.plane.x, s.plane.y, s.plane.z)));
              out.head = Math.min(out.head, m(__garden.project(s.curly.x, s.curly.y + 0.64, s.curly.z)));
              out.feet = Math.min(out.feet, m(__garden.project(s.curly.x, s.curly.y, s.curly.z)));
              out.samples++;
            }
            G.ticks(3);
          }
          out.up = dist();
          G.command({ kind: "hop", target: "hop bush" }); idle(); G.ticks(180);
          out.back = dist(); out.before = before;
          return out;
        }, zoom);
        await page.close();
        return r;
      };
      for (const [label, viewport] of [["phone", lib.PHONE], ["laptop", lib.LAPTOP]]) {
        const r = await measure(viewport, null);
        if (!r) continue;
        console.log(`${label}: up the hop tree the camera stands ${(r.up / r.before).toFixed(2)}x as far back; through the approach the plane stays ${r.plane.toFixed(3)} of the frame from an edge, his head ${r.head.toFixed(3)}, his feet ${r.feet.toFixed(3)}; back down, ${(r.back / r.before).toFixed(2)}x`);
        if (r.samples < 20) problem(`${label}: only ${r.samples} moments of the plane's approach were seen`);
        for (const k of ["plane", "head", "feet"]) if (!(r[k] >= MARGIN)) problem(`${label}: through the plane's approach the ${k === "plane" ? "plane" : `his ${k}`} came ${r[k].toFixed(3)} of the frame from an edge (want >= ${MARGIN})`);
        if (!(r.up > r.before * 1.1)) problem(`${label}: up the hop tree the camera didn't stand back (${(r.up / r.before).toFixed(2)}x)`);
        if (!near(r.back / r.before, 1, 0.02)) problem(`${label}: back down from the tree the camera stands ${(r.back / r.before).toFixed(2)}x as far back, want 1`);
      }
      const c = await measure(lib.PHONE, 0);
      if (c && c.plane >= MARGIN) problem(`control: with treeZoom 0 the phone kept the plane ${c.plane.toFixed(3)} from an edge (the camera before should miss ${MARGIN})`);
    }, { passMessage: `up the hop tree the camera stands back: the plane's approach and he stay >= ${MARGIN} of the frame from every edge, phone and laptop, and it comes back in after; treeZoom 0 is caught` });
  },

  // E188: the plane goes home, and comes in, round the island, not through it (playtest: "the plane
  // returns its normal path, but it flies right through the island", and "same with the start wandering"). The play line (24 s a pass)
  // and the garden's loop (50 s) drift apart, so leaving after 30-135 s of play starts the plane's
  // way home from all round the island, some of it low beside the hop tree. Every step until play
  // is over, wherever the plane is over the island (island space, __garden.groundAt: its ground,
  // plants and trees), it's at least CLEAR above it. Control: a straight line between the same
  // start and end of each way home is checked the same way, and some cross the island.
  async rejoin() {
    const CLEAR = 0.5;
    await lib.run("E188", async ({ browser, base, problem }) => {
      let straightHits = 0;
      for (const secs of [30, 45, 60, 75, 90, 105, 120, 135]) {
        const page = await openPlay(browser, base, problem);
        if (!page) return;
        const r = await page.evaluate(({ secs, CLEAR }) => {
          const G = __game;
          G.ticks(secs * 60);
          const tree = G.island().platforms.find((p) => p.name === "hop tree"), s0 = G.state().plane;
          G.command({ kind: "leave" });
          const path = [], low = { c: 99, at: null }; // (99: never over the island; Infinity would come back as null)
          for (let i = 0; i < 60 * 30 && G.state().mode !== "done"; i++) {
            G.ticks(1);
            const p = G.state().plane;
            path.push([p.x, p.y, p.z]);
            const gy = __garden.groundAt(p.x, p.z);
            if (gy !== null && p.y - gy < low.c) low.c = p.y - gy, low.at = [p.x, p.y, p.z].map((v) => +v.toFixed(2));
          }
          // (Control: the straight line between the same two ends.)
          const [a, b] = [path[0], path[path.length - 1]];
          let straight = 99;
          for (let k = 0; k <= 60; k++) {
            const q = a.map((v, j) => v + (b[j] - v) * (k / 60)), gy = __garden.groundAt(q[0], q[2]);
            if (gy !== null) straight = Math.min(straight, q[1] - gy);
          }
          return { low, straight, steps: path.length, nearTree: Math.hypot(s0.x - tree.x, s0.z - tree.z), from: [s0.x, s0.y, s0.z].map((v) => +v.toFixed(1)) };
        }, { secs, CLEAR });
        await page.close();
        console.log(`leave after ${secs} s: from ${JSON.stringify(r.from)} (${r.nearTree.toFixed(1)} from the hop tree), home in ${r.steps} steps; least clearance over the island ${r.low.c < 99 ? r.low.c.toFixed(2) : "never over it"}; a straight line: ${r.straight < 99 ? r.straight.toFixed(2) : "never over it"}`);
        if (r.low.c < CLEAR) problem(`leaving after ${secs} s of play, the plane went ${r.low.c.toFixed(2)} above the island at ${JSON.stringify(r.low.at)} (want >= ${CLEAR})`);
        if (r.straight < CLEAR) straightHits++;
      }
      if (!straightHits) problem("control: no straight line between the same ends crossed the island, so these leaves don't test the way home");

      // Both ways, in Node on the live layout, over the garden as play starts: 12 island angles x
      // 10 plane clocks (the homepage's island turns and its plane loops, so the way in starts
      // anywhere), the way in (the first planeBlend s) and the way home after 40 and 70 s. The
      // island here: its ground, and the top of any bush, tree or bench under the plane. Control:
      // straight lines between the same ends, both ways, cross it.
      const simMod = await importTs(join(GAME, "sim/index.ts"), problem), isl = await importTs(join(GAME, "island-data.ts"), problem);
      if (!simMod || !isl) return;
      const page = await openPlay(browser, base, problem);
      if (!page) return;
      const I = isl.fromLayout(await page.evaluate(() => __garden.layout()));
      await page.close();
      const above = (p) => {
        if (!isl.onIsland(p.x, p.z, -0.3)) return 99;
        let top = isl.groundY(I, p.x, p.z);
        for (const q of I.platforms) if (Math.hypot(p.x - q.x, p.z - q.z) < q.r + 0.4) top = Math.max(top, q.top);
        return p.y - top;
      };
      const straight = (a, b) => { let m = 99; for (let k = 0; k <= 60; k++) m = Math.min(m, above({ x: a.x + (b.x - a.x) * k / 60, y: a.y + (b.y - a.y) * k / 60, z: a.z + (b.z - a.z) * k / 60 })); return m; };
      const worst = { in: { c: 99 }, out: { c: 99 } }, lines = { in: 0, out: 0 };
      for (let ai = 0; ai < 12; ai++) for (let ci = 0; ci < 10; ci++) {
        const enter = { angle: (ai / 12) * Math.PI * 2, clock: ci * 5, turn: 0 };
        const way = (sim, n, key, tag) => {
          const path = [];
          for (let i = 0; i < n && sim.state.mode !== "done"; i++) {
            sim.step([]);
            const p = { ...sim.state.plane }, c = above(p);
            path.push(p);
            if (c < worst[key].c) worst[key] = { c, tag, at: [p.x, p.y, p.z].map((v) => +v.toFixed(2)) };
          }
          if (straight(path[0], path[path.length - 1]) < CLEAR) lines[key]++;
        };
        way(simMod.createSim(I, { enter }), Math.round(60 * 2.5), "in", `in, island at ${enter.angle.toFixed(2)} rad, plane clock ${enter.clock} s`);
        for (const secs of [40, 70]) {
          const sim = simMod.createSim(I, { enter });
          for (let i = 0; i < secs * 60; i++) sim.step([]);
          sim.step([{ kind: "leave" }]);
          way(sim, 60 * 30, "out", `home after ${secs} s, island at ${enter.angle.toFixed(2)} rad, plane clock ${enter.clock} s`);
        }
      }
      for (const key of ["in", "out"]) {
        const w = worst[key];
        console.log(`Node, the way ${key}: least height over the island ${w.c < 99 ? `${w.c.toFixed(2)} (${w.tag})` : "never over it"}; straight lines between the same ends crossed it ${lines[key]} times`);
        if (w.c < CLEAR) problem(`the plane's way ${key} went ${w.c.toFixed(2)} above the island (${w.tag}, at ${JSON.stringify(w.at)}; want >= ${CLEAR})`);
        if (!lines[key]) problem(`control: no straight line crossed the island on the way ${key}, so the sweep doesn't test it`);
      }
    }, { passMessage: `the plane's way in and way home stay >= ${CLEAR} above the island: leaving after 30-135 s in the browser, and both ways over 120 garden starts in Node; straight lines between the same ends cross it` });
  },

  // E189: the joyride moves smoothly all the way through (playtest of 27280b7, with even frames: "first
  // flip is choppy"; of a12f3a5: "at the end of the flight, curly's plane tilts quickly a couple times
  // to auto adjust"). In Node on the live layout, the sim stepped at 60 Hz from just before the catch
  // to 2.5 s after control comes back (the plane rejoining its line):
  // - the plane's rotation per step (from its orientation) changes by at most MAX_TURN degrees from one
  //   step to the next, all the way;
  // - it turns at most MAX_RATE degrees a step, except in the barrel roll (2.9-3.8 s, a whole turn in
  //   0.9 s by design) and its settling (to 4.1 s);
  // - from 1.5 s before control comes back to the end, its roll never turns back by more than 1 degree
  //   (no wobble);
  // - the camera's and its look-at point's velocities change by at most MAX_CAM units/s a step up to
  //   the loop's end, and the plane's speed by at most MAX_SPEED before the loop.
  // Controls: a 15 degree snap, a 0.2 unit camera jump, a 0.03 unit jump in the plane's position and
  // a 3 degree roll wobble added to the recorded steps are caught.
  async flip() {
    const MAX_TURN = 3, MAX_RATE = 6.5, MAX_CAM = 1.5, MAX_SPEED = 0.5;
    await lib.run("E189", async ({ browser, base, problem }) => {
      const simMod = await importTs(join(GAME, "sim/index.ts"), problem), isl = await importTs(join(GAME, "island-data.ts"), problem);
      const planeMod = await importTs(join(GAME, "sim/plane.ts"), problem);
      const page = await openPlay(browser, base, problem);
      if (!simMod || !isl || !planeMod || !page) return;
      const I = isl.fromLayout(await page.evaluate(() => __garden.layout()));
      await page.close();
      const sim = simMod.createSim(I), S = () => sim.state;
      const step = (c = []) => sim.step(c);
      const settle = () => { step(); step(); for (let i = 0; i < 1500 && !["idle", "sit"].includes(S().mode); i++) step(); };
      for (let i = 0; i < 900 && S().mode !== "idle"; i++) step();
      step([{ kind: "hop", target: "hop bush" }]); settle(); step([{ kind: "hop", target: "hop tree" }]); settle();
      let n = -1;
      for (let k = 0; k < 60 && n < 0; k++) { n = planeMod.catchIn(S(), sim.ctx); if (n < 0) for (let i = 0; i < 60; i++) step(); }
      if (n < 0) return problem("never a catchable moment from the hop tree");
      for (let i = 0; i < n; i++) step();
      step([{ kind: "plane" }]);
      // Record from a few steps before the ride to 2.5 s after the plane is handed back to its line.
      const rec = [];
      let ended = -1;
      for (let i = 0; i < 60 * 14; i++) {
        const s = S(), cut = s.cutscene?.name === "joyride" ? s.cutscene : null;
        if (rec.some((r) => r.t !== null) && !cut && ended < 0) ended = rec.length;
        rec.push({ t: cut ? cut.t : null, q: [...s.plane.q], roll: s.plane.roll, cam: { ...s.view.world }, look: { ...s.view.look }, at: { x: s.plane.x, y: s.plane.y, z: s.plane.z } });
        if (ended >= 0 && rec.length - ended > 150) break;
        step();
      }
      const start = rec.findIndex((r) => r.t !== null);
      if (start < 2 || ended < 0) return problem(`the ride wasn't recorded (start ${start}, end ${ended})`);
      // Ride time for every step (after the ride, counting on), and the window from 1.5 s before the end.
      const ride = rec.slice(start - 2).map((r, i) => ({ ...r, rt: (i - 2) / 60 }));
      const end = ended - (start - 2);
      const deg = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;
      const vel = (a, b) => ({ x: (b.x - a.x) * 60, y: (b.y - a.y) * 60, z: (b.z - a.z) * 60 });
      const d3v = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      const wrapD = (d) => ((((d * 180) / Math.PI + 540) % 360) - 180);
      const measure = (rs) => {
        const w = { turn: { v: 0, t: 0 }, rate: { v: 0, t: 0 }, cam: { v: 0, t: 0 }, look: { v: 0, t: 0 }, speed: { v: 0, t: 0 }, wobble: { n: 0, at: [] } };
        for (let i = 2; i < rs.length; i++) {
          const r = rs[i], rate = deg(rs[i - 1].q, r.q), turn = Math.abs(rate - deg(rs[i - 2].q, rs[i - 1].q));
          const upd = (k, v) => { if (v > w[k].v) w[k] = { v, t: r.rt }; };
          upd("turn", turn);
          if (!(r.rt >= 2.9 && r.rt <= 4.1)) upd("rate", rate);
          if (r.rt <= 2.8) {
            upd("cam", d3v(vel(rs[i - 1].cam, r.cam), vel(rs[i - 2].cam, rs[i - 1].cam)));
            upd("look", d3v(vel(rs[i - 1].look, r.look), vel(rs[i - 2].look, rs[i - 1].look)));
          }
          if (r.rt <= 1.2) upd("speed", Math.abs(Math.hypot(...Object.values(vel(rs[i - 1].at, r.at))) - Math.hypot(...Object.values(vel(rs[i - 2].at, rs[i - 1].at)))));
        }
        // Roll turning back (a swing of more than 1 degree, then the other way) from 1.5 s before the end.
        let dir = 0, from = null;
        for (let i = Math.max(1, end - 90); i < rs.length; i++) {
          const d = wrapD(rs[i].roll - rs[i - 1].roll);
          if (Math.abs(d) < 1e-6) continue;
          const sg = Math.sign(d);
          if (from === null) from = rs[i - 1].roll;
          if (dir && sg !== dir) { const swing = Math.abs(wrapD(rs[i - 1].roll - from)); if (swing > 1) { w.wobble.n++; w.wobble.at.push(`${rs[i - 1].rt.toFixed(2)} s (${swing.toFixed(1)} deg)`); } from = rs[i - 1].roll; }
          dir = sg;
        }
        return w;
      };
      const w = measure(ride);
      console.log(`the whole ride: the plane's rotation per step changes by up to ${w.turn.v.toFixed(2)} deg (t=${w.turn.t.toFixed(2)} s); it turns up to ${w.rate.v.toFixed(2)} deg a step outside the barrel roll (t=${w.rate.t.toFixed(2)}); ${w.wobble.n} roll wobbles round the hand-back${w.wobble.n ? ": " + w.wobble.at.join(", ") : ""}; to the loop's end the camera's velocity changes by up to ${w.cam.v.toFixed(2)} units/s, its look-at point's by ${w.look.v.toFixed(2)}; before the loop the plane's speed by ${w.speed.v.toFixed(2)}`);
      if (w.turn.v > MAX_TURN) problem(`the plane's rotation per step jumps ${w.turn.v.toFixed(1)} deg at t=${w.turn.t.toFixed(2)} s (want <= ${MAX_TURN})`);
      if (w.rate.v > MAX_RATE) problem(`the plane turns ${w.rate.v.toFixed(1)} deg in a step at t=${w.rate.t.toFixed(2)} s (want <= ${MAX_RATE} outside the barrel roll)`);
      if (w.wobble.n) problem(`the plane's roll wobbles ${w.wobble.n} time(s) round the hand-back: ${w.wobble.at.join(", ")}`);
      if (w.cam.v > MAX_CAM) problem(`the camera's velocity jumps ${w.cam.v.toFixed(2)} units/s at t=${w.cam.t.toFixed(2)} s (want <= ${MAX_CAM})`);
      if (w.look.v > MAX_CAM) problem(`the camera's look-at velocity jumps ${w.look.v.toFixed(2)} units/s at t=${w.look.t.toFixed(2)} s (want <= ${MAX_CAM})`);
      if (w.speed.v > MAX_SPEED) problem(`the plane's speed jumps ${w.speed.v.toFixed(2)} units/s in a step at t=${w.speed.t.toFixed(2)} s, before the loop (want <= ${MAX_SPEED})`);
      // Controls: a 15 degree snap about x, a 0.2 unit camera jump and a 0.03 unit position jump 20
      // steps in; and a 3 degree roll wobble just after the hand-back.
      const snapped = ride.map((r, i) => {
        if (i === end + 10 || i === end + 20) return { ...r, roll: r.roll + (i === end + 10 ? 0.05 : -0.05) };
        if (i !== 20) return r;
        const h = (15 * Math.PI) / 360, [x, y, z, ww] = r.q, c = Math.cos(h), sn = Math.sin(h);
        return { ...r, q: [ww * sn + x * c, y * c + z * sn, z * c - y * sn, ww * c - x * sn], cam: { ...r.cam, y: r.cam.y + 0.2 }, at: { ...r.at, x: r.at.x + 0.03 } };
      });
      const cw = measure(snapped);
      if (!(cw.turn.v > MAX_TURN)) problem(`control: a 15 degree snap wasn't caught (${cw.turn.v.toFixed(2)})`);
      if (!(cw.cam.v > MAX_CAM)) problem(`control: a 0.2 unit camera jump wasn't caught (${cw.cam.v.toFixed(2)})`);
      if (!(cw.speed.v > MAX_SPEED)) problem(`control: a 0.03 unit jump in the plane's position wasn't caught (${cw.speed.v.toFixed(2)})`);
      if (!cw.wobble.n) problem("control: a 3 degree roll wobble after the hand-back wasn't caught");
    }, { passMessage: `the whole ride is smooth: rotation per step changes <= ${MAX_TURN} deg, <= ${MAX_RATE} deg a step outside the barrel roll, no roll wobble round the hand-back; the camera's velocities <= ${MAX_CAM} units/s to the loop's end; the plane's speed <= ${MAX_SPEED} before it; a snap, jumps and a wobble are caught` });
  },

  // E196: on a phone up the hop tree, he and the plane's approach sit low enough to see and tap
  // (playtest: "the camera should reset so curly and the plane arent at the top of the screen").
  // 375 x 812, play from the tagline, up the hop tree; at several moments of the wait (0, 9 and 17 s
  // up there), through the last 1.5 s before the plane's catchable and the catchable span: the plane
  // and his head and feet stay at least SAFE px inside the safe area (the canvas from a 47 px notch
  // down, and not within 48 px of the tagline's box), and his feet sit 55-65% down that canvas.
  // Control: with treeShift 0 (the framing before) his feet sit higher than 55%.
  async treesafe() {
    const SAFE = 24;
    await lib.run("E196", async ({ browser, base, problem }) => {
      const look = async (wait, shift) => {
        const page = await openGarden(browser, base, problem, { viewport: lib.PHONE, label: "phone" });
        if (!page) return null;
        await page.evaluate(() => document.querySelector(".tagline button")?.click());
        try { await page.waitForFunction(() => window.__game?.state && __game.state().mode === "idle", { timeout: 30000 }); } catch { problem("play didn't start"); await page.close(); return null; }
        const r = await page.evaluate(({ wait, shift }) => {
          const G = __game; G.freeze(true);
          if (shift !== null) G.tuning().treeShift = shift;
          const idle = () => { G.ticks(2); for (let i = 0; i < 1500 && !["idle", "sit"].includes(G.state().mode); i++) G.ticks(1); };
          G.command({ kind: "hop", target: "hop bush" }); idle(); G.command({ kind: "hop", target: "hop tree" }); idle();
          G.ticks(60 * wait);
          let k = -1;
          for (let j = 0; j < 30 && k < 0; j++) { k = G.catchIn(); if (k < 0) G.ticks(60); }
          if (k < 0) return null;
          if (k > 90) G.ticks(k - 90);
          const c = document.querySelector("#garden canvas").getBoundingClientRect(), b = document.querySelector(".tagline button").getBoundingClientRect();
          const top = Math.max(c.top, 47), bottom = Math.min(c.bottom, innerHeight);
          const inside = (q) => {
            const edge = Math.min(q.x - c.left, c.right - q.x, q.y - top, bottom - q.y);
            const off = Math.hypot(Math.max(b.left - 48 - q.x, 0, q.x - b.right - 48), Math.max(b.top - 48 - q.y, 0, q.y - b.bottom - 48));
            return off > 0 ? edge : -1;
          };
          const out = { plane: 999, him: 999, feet: [9, -9], n: 0 };
          for (let i = 0; i < 90 + 72; i += 3) {
            const s = G.state();
            const f = __garden.project(s.curly.x, s.curly.y, s.curly.z), h = __garden.project(s.curly.x, s.curly.y + 0.64, s.curly.z);
            out.plane = Math.min(out.plane, inside(__garden.project(s.plane.x, s.plane.y, s.plane.z)));
            out.him = Math.min(out.him, inside(f), inside(h));
            const fr = (f.y - top) / (bottom - top);
            out.feet = [Math.min(out.feet[0], fr), Math.max(out.feet[1], fr)];
            out.n++;
            G.ticks(3);
          }
          return out;
        }, { wait, shift });
        await page.close();
        return r;
      };
      for (const wait of [0, 9, 17]) {
        const r = await look(wait, null);
        if (!r) { problem(`after ${wait} s up the tree: no catchable moment`); continue; }
        console.log(`phone, ${wait} s up the hop tree: the plane's approach stays ${r.plane.toFixed(0)} px inside the safe area, he ${r.him.toFixed(0)} px; his feet ${r.feet.map((v) => (v * 100).toFixed(0)).join("-")}% down the canvas`);
        if (r.plane < SAFE) problem(`${wait} s up the tree: the plane's approach came ${r.plane.toFixed(0)} px inside the safe area (want >= ${SAFE}; negative: under the tagline or off screen)`);
        if (r.him < SAFE) problem(`${wait} s up the tree: he came ${r.him.toFixed(0)} px inside the safe area (want >= ${SAFE})`);
        if (!(r.feet[0] >= 0.55 && r.feet[1] <= 0.65)) problem(`${wait} s up the tree: his feet sat ${r.feet.map((v) => (v * 100).toFixed(0)).join("-")}% down the canvas (want 55-65%)`);
      }
      const c = await look(0, 0);
      if (c && c.feet[0] >= 0.55) problem(`control: with treeShift 0 his feet still sat ${(c.feet[0] * 100).toFixed(0)}% down (the framing before should be higher)`);
    }, { passMessage: `on a phone up the hop tree, at three moments, he and the plane's approach stay >= ${SAFE} px inside the safe area and his feet sit 55-65% down; treeShift 0 is caught` });
  },

  // E197: the plane drops him by the sheep and chickens, in the open, day and night (playtest of
  // a12f3a5: "its just hard to see curly at night. he should get dropped of by the sheep and
  // chickens"). Day and night, a full ride from the hop tree: he lands on the drop-off spot, on open
  // walkable grass within HERD of an animal but at least ROOM past each one's own room, at least SIGN
  // from every plant's sign, BED past every plant's bed and LAMP from every lamp. Control: the spot
  // before (the path stone nearest the island's middle, at the seedling's sign) fails the same check.
  async dropoffHerd() {
    const HERD = 1.5, ROOM = 0.35, SIGN = 1.2, BED = 0.8, LAMP = 0.6;
    await lib.run("E197", async ({ browser, base, problem }) => {
      for (const night of [false, true]) {
        const tag = night ? "night" : "day";
        const page = await openPlay(browser, base, problem, { scheme: night ? "dark" : "light" });
        if (!page) return;
        const r = await page.evaluate(({ HERD, ROOM, SIGN, BED, LAMP }) => {
          const G = __game, I = G.island(), L = __garden.layout(), d = I.dropSpot;
          const herd = [...L.sheep.map((q) => ({ ...q, r: L.sheepClear * q.s, kind: "sheep" })), ...L.chickens.map((q) => ({ ...q, r: L.chickenClear * q.s, kind: "chicken" }))];
          const check = (p) => {
            const why = [];
            const gap = Math.min(...herd.map((q) => Math.hypot(p.x - q.x, p.z - q.z)));
            if (gap > HERD) why.push(`${gap.toFixed(2)} from the nearest animal`);
            for (const q of herd) if (Math.hypot(p.x - q.x, p.z - q.z) < q.r + ROOM) why.push(`on a ${q.kind}`);
            for (const q of L.plants) {
              if (Math.hypot(p.x - q.stand.x, p.z - q.stand.z) < SIGN) why.push(`${q.slug}'s sign`);
              if (Math.hypot(p.x - q.x, p.z - q.z) < q.r + BED) why.push(`${q.slug}'s bed`);
              if (q.lamp && Math.hypot(p.x - q.lamp.x, p.z - q.lamp.z) < LAMP) why.push(`${q.slug}'s lamp`);
            }
            for (const l of L.lamps) if (Math.hypot(p.x - l.x, p.z - l.z) < LAMP) why.push("a lamp");
            if (__r.cell(p.x, p.z) !== ".") why.push("not open grass");
            return why;
          };
          const before = L.path.reduce((a, b) => (Math.hypot(b.x, b.z) < Math.hypot(a.x, a.z) ? b : a));
          if (__r.toTreeAndWait() < 0) return { caught: false };
          G.command({ kind: "plane" });
          __r.until(() => G.state().cutscene?.landed, 60 * 12);
          G.ticks(30);
          const c = G.state().curly;
          return { caught: true, why: check(d), landed: Math.hypot(c.x - d.x, c.z - d.z), on: c.on, drop: [d.x, d.z].map((v) => +v.toFixed(2)), control: check(before), before: [before.x, before.z].map((v) => +v.toFixed(2)) };
        }, { HERD, ROOM, SIGN, BED, LAMP });
        await page.close();
        if (!r.caught) { problem(`${tag}: never caught the plane`); continue; }
        console.log(`${tag}: drop-off ${JSON.stringify(r.drop)}, he landed ${r.landed.toFixed(3)} from it, on ${r.on}${r.why.length ? "; " + r.why.join(", ") : ""}`);
        if (r.landed > 0.05) problem(`${tag}: he landed ${r.landed.toFixed(2)} from the drop-off`);
        if (r.on !== "ground") problem(`${tag}: he landed on ${r.on}`);
        if (r.why.length) problem(`${tag}: the drop-off ${JSON.stringify(r.drop)}: ${r.why.join(", ")}`);
        if (!night && !r.control.length) problem(`control: the spot before ${JSON.stringify(r.before)} passed the check`);
      }
    }, { passMessage: `day and night he lands on open grass within ${HERD} of the sheep and chickens, clear of them, >= ${SIGN} from every sign, ${BED} past every bed and ${LAMP} from every lamp; the spot before is caught` });
  },

  // E198: the game draws the island's turn itself (E168 failed now and then: Curly 0.17-0.26 off the
  // cockpit by day). The island's turn was applied only by the garden's own frame, while the plane is
  // placed from the sim's turn each step, so a step drawn before that frame put him on an island
  // turned a little the other way. From play's start, the intro (the island's turn easing to a stop),
  // the climb, the catch and the ride run in one go, with no browser frame between: whenever he's
  // seated he's within 1e-6 of the cockpit as drawn. Control: the island turned 0.03 rad by hand after
  // a step (as a stale frame would) puts him visibly off it.
  async onedraw() {
    await lib.run("E198", async ({ browser, base, problem }) => {
      const page = await lib.newPage(browser, { viewport: lib.LAPTOP });
      await page.goto(`${base}/?play&eval`);
      try { await page.waitForFunction(() => window.__game?.ticks && window.__garden?.nudgeIsland, { timeout: 60000 }); } catch { return problem("no __game or __garden.nudgeIsland with ?play&eval"); }
      await page.evaluate(`(${inPage})()`);
      const r = await page.evaluate(() => {
        const G = __game; G.freeze(true);
        __r.until(() => G.state().mode !== "intro", 600); __r.until(() => G.state().mode === "idle", 900);
        if (__r.toTreeAndWait() < 0) return null;
        G.command({ kind: "plane" });
        let worst = 0, seated = 0, control = null;
        for (let i = 0; i < 60 * 7; i++) {
          G.ticks(1);
          const s = G.state();
          if (!s.cutscene?.seated) continue;
          const c = G.curly(), off = Math.hypot(...c.cockpit.map((v, k) => v - c.cockpitFromMesh[k]));
          worst = Math.max(worst, off); seated++;
          if (seated === 60) { __garden.nudgeIsland(0.03); const c2 = G.curly(); control = Math.hypot(...c2.cockpit.map((v, k) => v - c2.cockpitFromMesh[k])); G.ticks(1); }
        }
        return { worst, seated, control };
      });
      await page.close();
      if (!r) return problem("never a catchable moment");
      console.log(`one run from play's start: seated ${r.seated} steps, at most ${r.worst.toExponential(2)} off the cockpit; with the island turned 0.03 rad by hand, ${r.control?.toFixed(3)} off`);
      if (r.seated < 60) problem(`only ${r.seated} seated steps`);
      if (!(r.worst <= 1e-6)) problem(`in one run from play's start he came ${r.worst.toFixed(3)} off the cockpit (the island's turn not drawn with the step)`);
      if (!(r.control > 0.01)) problem(`control: the island turned 0.03 rad by hand put him only ${r.control} off the cockpit`);
    }, { passMessage: "in one run from play's start (no browser frame between) he stays exactly in the cockpit; an island turned by hand is caught" });
  },

  // E184: the joyride starts smoothly on a phone (the iPhone playtest stuttered into the first flip).
  // Phone, CPU slowed 4x (as E38), day and night, the first ride after a fresh load: from the
  // catch to the end of the loop no frame is over MAX_FRAME, and the whole ride links no shader
  // program and uploads no geometry (both were done on its first frames: the puffs' see-through
  // shader and ~50 meshes). Controls, in the same page: a shader compiled on the garden's own
  // context during a ride window is counted, and a 150 ms block during it is caught.
  async ridesmooth() {
    const MAX_FRAME = 80;
    const count = () => {
      window.__gl = { link: 0, upload: 0, what: [] };
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
        for (const [f, k] of [["linkProgram", "link"], ["compileShader", "link"], ["bufferData", "upload"], ["shaderSource"]]) {
          const o = C.prototype[f];
          C.prototype[f] = function (...a) {
            // (What it was, for the report: a shader's defines, a buffer's size, and when.)
            const t = window.__game?.state?.().cutscene?.t?.toFixed(2);
            if (f === "shaderSource") window.__gl.what.push(`t=${t} shader ${a[1].split("\n").filter((l) => /^#define (SHADER_NAME|USE_|FLAT|OPAQUE)/.test(l)).map((l) => l.slice(8).trim()).join(",")}`);
            // (Counted only while a cutscene plays: the garden's own late shaders aren't the ride's.)
            else if (t !== undefined) { window.__gl[k]++; if (f === "bufferData") window.__gl.what.push(`t=${t} buffer ${a[1]?.byteLength ?? a[1]} bytes`); }
            return o.apply(this, a);
          };
        }
      }
    };
    // In the page: catch the plane (frozen), then let it run in real time, timing every frame.
    const ride = async (control) => {
      const G = __game;
      const n = __r.toTreeAndWait();
      if (n < 0) return { caught: false };
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      window.__gl.link = window.__gl.upload = 0; window.__gl.what = [];
      G.command({ kind: "plane" });
      G.freeze(false);
      const early = [], t0 = performance.now();
      let last = t0, loopEnd = -1;
      await new Promise((done) => {
        const f = (now) => {
          const s = G.state(), t = s.cutscene?.t ?? null;
          if (t !== null && t <= 2.6) early.push(now - last);
          if (control && t !== null && t > 1 && !control.done) {
            control.done = true;
            const gl = document.querySelector("#garden canvas").getContext("webgl2");
            const sh = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(sh, "void main(){gl_Position=vec4(0.);}"); gl.compileShader(sh);
            const e = performance.now() + 150; while (performance.now() < e);
          }
          if (t !== null && t > 2.6 && loopEnd < 0) loopEnd = early.length;
          last = now;
          if (now - t0 > 15000 || (loopEnd >= 0 && !s.cutscene)) done(); else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
      G.freeze(true);
      return { caught: true, longest: Math.round(Math.max(0, ...early)), frames: early.length, link: window.__gl.link, upload: window.__gl.upload, what: window.__gl.what.slice(0, 12) };
    };
    await lib.run("E184", async ({ browser, base, problem }) => {
      for (const night of [false, true]) {
        const tag = night ? "night" : "day";
        const page = await lib.newPage(browser, { viewport: lib.PHONE, scheme: night ? "dark" : "light" });
        const cdp = await page.createCDPSession();
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await page.evaluateOnNewDocument(count);
        await page.goto(`${base}/?play&eval`);
        try { await page.waitForFunction(() => window.__game?.ticks, { timeout: 60000 }); } catch { problem(`${tag}: no __game with ?play&eval`); await page.close(); continue; }
        await page.evaluate(`(${inPage})()`);
        await page.evaluate(() => { __game.freeze(true); __r.until(() => __game.state().mode !== "intro", 600); __r.until(() => __game.state().mode === "idle", 900); });
        const a = await page.evaluate(ride, null);
        if (!a.caught) { problem(`${tag}: never caught the plane`); await page.close(); continue; }
        console.log(`${tag} (phone, CPU x4, first ride): longest frame ${a.longest} ms over ${a.frames} frames from the catch to the loop's end; ${a.link} shader compiles/links and ${a.upload} geometry uploads in the ride`);
        if (a.frames < 30) problem(`${tag}: only ${a.frames} frames timed through the loop`);
        if (a.longest > MAX_FRAME) problem(`${tag}: a ${a.longest} ms frame between the catch and the loop's end, want <= ${MAX_FRAME} (phone, CPU x4)`);
        if (a.link || a.upload) console.log(`  ${a.what.join("\n  ")}`);
        if (a.link) problem(`${tag}: the joyride compiled or linked ${a.link} shader(s) mid-ride (warm them before)`);
        if (a.upload) problem(`${tag}: the joyride uploaded ${a.upload} geometry buffer(s) mid-ride (build them before)`);
        if (!night) {
          // Controls: a shader compiled and a 150 ms block made in the second ride's loop are caught.
          await page.evaluate(() => { __r.until(() => __game.state().mode === "idle", 1200); });
          const c = await page.evaluate(ride, {});
          if (!c.caught) problem("control: never caught the plane a second time");
          else {
            if (!(c.longest >= 150)) problem(`control: a 150 ms block in the ride wasn't caught (longest ${c.longest} ms)`);
            if (!(c.link >= 1)) problem("control: a shader compiled mid-ride wasn't counted");
          }
        }
        await page.close();
      }
    }, { passMessage: `phone, CPU x4, day and night: the first joyride has no frame over ${MAX_FRAME} ms through the loop, and compiles no shader and uploads no geometry mid-ride; controls caught` });
  },
};

// Two parts with the same name: the second silently replaces the first in the object literal, so
// one eval's run line would run another's checks (E169 ran E197's). Refuse to run at all, and check
// the check against a planted duplicate every time (its control).
function duplicateParts(src) {
  const body = src.slice(src.indexOf("const parts = {"), src.lastIndexOf("\nconst fn = parts[part]"));
  const names = [...body.matchAll(/^  async (\w+|\["[^"]+"\])\(\) \{/gm)].map((m) => m[1].replace(/^\["|"\]$/g, ""));
  return names.filter((n, i) => names.indexOf(n) !== i);
}
{
  const dups = duplicateParts(read(new URL(import.meta.url).pathname));
  if (dups.length) { console.error(`FAIL: evals/garden-game.mjs has more than one part named ${dups.join(", ")}`); process.exit(1); }
  const planted = duplicateParts("const parts = {\n  async a() {\n  },\n  async [\"b-c\"]() {\n  },\n  async a() {\n  },\n};\nconst fn = parts[part]");
  if (planted.join() !== "a") { console.error(`FAIL: control: the duplicate-part check missed a planted duplicate (${JSON.stringify(planted)})`); process.exit(1); }
}
const fn = parts[part];
if (!fn) {
  console.error(`usage: node evals/garden-game.mjs <part>\n  parts: ${Object.keys(parts).join(", ")}`);
  process.exit(2);
}
await fn();
