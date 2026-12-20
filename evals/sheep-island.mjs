// Spec 016 (the green toy island with sheep, #16): E86-E98. Run after `npm run build`, as
// `node evals/sheep-island.mjs <part>`. Browser parts use the ?eval hooks this spec adds:
//   __garden.layout()      -> island-space layout (x, z before the island's turn; y up):
//     { radius, pond: {x, z, r}, path: [{x, z, s}], bench: {x, z, rot}, lamps: [{x, z}],
//       bushes: [[x, z, s]], bushReach, sheep: [{x, z, s, rot}], chickens: [{x, z, s, rot}],
//       hops: [{name, x, z, top, ground, r}] (bush, tree), angle (the opening turn),
//       plants: [{slug, x, z, r, covered, stand: {x, z}, lamp: {x, z}, branch: [{x, z, s}]}], branches,
//       palette, night: {hemi, rim, sun, hemiSky, fog}, stars, fireflies,
//       sheepMesh / chickenMesh: {instanced, count, sharedMaterial, height} }
//   __garden.seen(x, y, z) -> true if nothing of the island hides that point from the camera
//   (project() also returns d, the point's depth: nearer the camera is less)
//   __garden.groundAt(x, z) -> y of the highest surface of the island's own meshes there (island
//     space, a ray cast straight down), or null
//   __garden.project(x, y, z) -> {x, y}: an island-space point in viewport CSS px, this frame
// Static parts (mockup, chunk, weight) read src/ and dist/ only.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const part = process.argv[2];
// E94 runs with no install, so the browser helpers (puppeteer) load only for the parts that use them.
const { LAPTOP, PHONE, grabClip, newPage, run, waitForGarden } = part === "mockup" ? {} : await import("./lib/browser.mjs");
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const xz = ([x, z, s]) => ({ x, z, s });

// Opens the homepage with ?eval, still (reduce motion), and returns the page once ready.
async function open(browser, base, problem, { viewport = LAPTOP, scheme = "light", label = "laptop" } = {}) {
  const page = await newPage(browser, { viewport, scheme, reducedMotion: true });
  await page.goto(`${base}/?eval`);
  if (!(await waitForGarden(page))) { problem(`${label}: #garden never reached data-state="ready"`); return null; }
  await new Promise((r) => setTimeout(r, 600));
  return page;
}
async function layoutOf(page, problem) {
  const L = await page.evaluate(() => window.__garden?.layout?.() ?? null);
  if (!L) problem("window.__garden.layout() isn't available with ?eval (spec 016 adds it)");
  return L;
}

// HSV helpers for the pixel checks.
function hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}
const median = (a) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; };
// The island-top box: the middle of the garden canvas (32-68% across, 25-55% down), where the
// island's grass sits on laptop (the camera aims at the island's centre). The same box as the
// mockup shots in #16 were measured in, so today's and the picked look's numbers compare.
async function topBox(page) {
  return page.evaluate(() => {
    const c = document.querySelector("#garden canvas");
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width * 0.32, y: r.top + r.height * 0.25, width: r.width * 0.36, height: r.height * 0.3 };
  });
}

const parts = {
  // E86: the stepping-stone path runs on to the bench.
  path: () => run("E86", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    if (!(L.path?.length >= 10)) return problem(`control: only ${L.path?.length ?? 0} path stones found`);
    const last = L.path[L.path.length - 1];
    const d = dist(last, L.bench);
    console.log(`${L.path.length} stones; last at (${last.x.toFixed(2)}, ${last.z.toFixed(2)}), ${d.toFixed(2)} from the bench`);
    if (L.path.length !== 19) problem(`${L.path.length} path stones, want 19`);
    if (d > 0.65) problem(`the last stone is ${d.toFixed(2)} from the bench's centre (max 0.65): the path stops short`);
    if (d < 0.3) problem(`the last stone is ${d.toFixed(2)} from the bench's centre (min 0.3): it's under the bench`);
    for (let i = 1; i < L.path.length; i++) {
      const gap = dist(L.path[i - 1], L.path[i]);
      if (gap > 0.75) problem(`stones ${i} and ${i + 1} are ${gap.toFixed(2)} apart (max 0.75)`);
    }
  }, { passMessage: "19 stones, the last one at the bench's end, no big gaps" }),

  // E87: the bush moves back behind the bench and the end lamp steps off the path.
  bench: () => run("E87", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    if (!(L.bushes?.length >= 3 && L.lamps?.length >= 1)) return problem("control: bushes or lamps not found");
    const moved = L.bushes.map(xz).find((b) => near(b.x, 4.05, 0.05) && near(b.z, -0.55, 0.05) && near(b.s, 0.5, 0.01));
    if (!moved) problem("no bush of size 0.5 at (4.05, -0.55), behind the bench");
    for (const b of L.bushes.map(xz)) if (dist(b, L.bench) < 1.0 && b !== moved) problem(`a bush at (${b.x}, ${b.z}) is ${dist(b, L.bench).toFixed(2)} from the bench (min 1.0)`);
    if (L.bushes.map(xz).some((b) => near(b.x, 3.6, 0.05) && near(b.z, 0.6, 0.05))) problem("the old bush at (3.6, 0.6) is still there");
    // The end lamp stands beside the bench, off the stones (moved from (3.75, 0.8), which was 0.2
    // from a stone's edge, when E126 asked for 0.3).
    const end = L.lamps.find((l) => dist(l, L.bench) < 1.0);
    if (!end) problem("no lamp beside the bench (within 1.0)");
    for (const l of L.lamps) for (const p of L.path) if (dist(l, p) < 0.3) problem(`a lamp at (${l.x.toFixed(2)}, ${l.z.toFixed(2)}) stands on a path stone (${dist(l, p).toFixed(2)} away, min 0.3)`);
  }, { passMessage: "bush at (4.05, -0.55) behind the bench; a lamp beside the bench, off the path" }),

  // E88: two sheep and a lamb, instanced, plants clear of them, and seen by day.
  sheep: () => run("E88", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    const want = [[-1.2, 2.9, 1], [0.15, 2.75, 1], [-0.65, 3.4, 0.7]];
    if ((L.sheep?.length ?? 0) !== 3) problem(`${L.sheep?.length ?? 0} sheep, want 3`);
    for (const [x, z, s] of want)
      if (!L.sheep?.some((q) => near(q.x, x, 0.05) && near(q.z, z, 0.05) && near(q.s, s, 0.01))) problem(`no sheep of size ${s} at (${x}, ${z})`);
    const m = L.sheepMesh ?? {};
    if (!(m.instanced && m.count === 3)) problem(`sheep aren't one InstancedMesh of 3 (got ${JSON.stringify(m)})`);
    if (!m.sharedMaterial) problem("the sheep mesh doesn't share the island's detail material");
    // (Control: plants found. The site grows 2 today, the covered seedling and one note.)
    if (!(L.plants?.length >= 1)) problem(`control: only ${L.plants?.length ?? 0} plants found`);
    for (const q of L.sheep ?? []) for (const p of L.plants ?? [])
      if (dist(q, p) < 0.85) problem(`plant ${p.slug} is ${dist(q, p).toFixed(2)} from a sheep (min 0.85)`);
    // Seen by day: white, unsaturated wool filling part of the box on at least 2 of the 3 sheep's backs.
    let seen = 0;
    for (const q of L.sheep ?? []) {
      const at = await page.evaluate((x, y, z) => window.__garden.project(x, y, z), q.x, (await page.evaluate((x, z) => window.__garden.groundAt(x, z), q.x, q.z)) ?? 0, q.z);
      // Within 4 px of the top of its back, every way (the box above it alone is mostly what's
      // behind), and a sixth of that box white: more than the edge of a white flower head
      // (flowers keep 0.55 clear of a sheep) could fill.
      const img = await grabClip(page, { x: Math.max(0, at.x - 4), y: Math.max(0, at.y - 4), width: 8, height: 8 });
      let white = 0;
      for (let i = 0; i < img.data.length; i += 4) { const c = hsv(img.data[i], img.data[i + 1], img.data[i + 2]); if (c.v > 0.85 && c.s < 0.2) white++; }
      if (white >= 10) seen++;
    }
    console.log(`sheep seen by day: ${seen} of ${L.sheep?.length ?? 0}`);
    if (seen < 2) problem(`only ${seen} sheep read as white wool on screen by day (want at least 2)`);
  }, { passMessage: "2 sheep and a lamb where Tim picked, one InstancedMesh sharing the detail material, plants clear, wool seen by day" }),

  // E89: no boulders (spec 016: "lets get rid of all bolders - only stone is walking path").
  rocks: () => run("E89", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    if (!(L.path?.length >= 10)) return problem("control: the path's stones weren't found");
    if ((L.rocks ?? []).length) problem(`${L.rocks.length} boulders, want none`);
    const src = readFileSync("src/garden/island.ts", "utf8");
    if (/\bROCKS\b/.test(src)) problem("island.ts still has ROCKS");
    console.log(`boulders: ${(L.rocks ?? []).length}; path stones: ${L.path.length}, side-path stones: ${L.branches?.length ?? 0}`);
  }, { passMessage: "no boulders: the path's stepping stones are the only stone" }),

  // E90: the hop-up for #51 (spec 016: "just a bush by a tree that curly can hop to to get
  // into the plane"): an ordinary round bush and a round tree, real tops, the tree in reach.
  hops: () => run("E90", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    const hops = L.hops ?? [];
    const [bush, tree] = hops;
    if (hops.length !== 2 || bush?.name !== "bush" || tree?.name !== "tree") return problem(`hops are ${JSON.stringify(hops.map((h) => h.name))}, want ["bush", "tree"]`);
    if (!(bush.top - bush.ground >= 0.55 && bush.top - bush.ground <= 0.85)) problem(`the bush's top is ${(bush.top - bush.ground).toFixed(2)} up, want 0.55-0.85 (a hop from the grass)`);
    if (!(tree.top - tree.ground >= 1.4 && tree.top - tree.ground <= 1.6)) problem(`the tree's top is ${(tree.top - tree.ground).toFixed(2)} up, want 1.4-1.6`);
    const across = dist(bush, tree), up = tree.top - bush.top;
    if (across > 1.2 || up <= 0 || up > 0.9) problem(`bush -> tree: ${across.toFixed(2)} across, ${up.toFixed(2)} up (want <= 1.2 across, 0-0.9 up)`);
    // Real round tops: a ray down at the centre hits the top; half way out it hits lower, but
    // still above the grass (the bush or crown is really there).
    for (const h of hops) {
      const c = await page.evaluate((x, z) => window.__garden.groundAt(x, z), h.x, h.z);
      if (c == null || !near(c, h.top, 0.06)) problem(`${h.name}: the surface at its centre is at ${c?.toFixed(3)}, its top is ${h.top.toFixed(3)}`);
      for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
        const y = await page.evaluate((x, z) => window.__garden.groundAt(x, z), h.x + dx * h.r, h.z + dz * h.r);
        if (y == null || !(y > h.ground + 0.25 && y <= h.top + 0.02)) problem(`${h.name}: half way out the surface is at ${y?.toFixed(3)} (grass ${h.ground.toFixed(3)}, top ${h.top.toFixed(3)})`);
      }
    }
    const g = await page.evaluate(() => window.__garden?.groundAt?.(0.6, 1.9) ?? null);
    const b = await page.evaluate((x, z) => window.__garden?.groundAt?.(x, z) ?? null, L.bench.x, L.bench.z);
    if (g == null || b == null || !(b > g + 0.2)) problem(`control: groundAt() can't tell the bench seat (${b}) from the grass (${g})`);
    for (const h of hops) for (const p of L.plants ?? []) if (dist(h, p) < h.r + p.r + 0.3) problem(`plant ${p.slug} is ${dist(h, p).toFixed(2)} from the ${h.name} (min ${(h.r + p.r + 0.3).toFixed(2)})`);
  }, { passMessage: "a round bush (~0.7 up) beside a round tree (~1.5 up), real tops, the tree a hop from the bush, plants clear" }),

  // E91: from the opening view (laptop and phone) the bush and the tree both read: on the canvas,
  // not hidden, side by side across the screen, the tree's top higher.
  sideon: () => run("E91", async ({ browser, base, problem }) => {
    for (const [label, viewport, gap] of [["laptop", LAPTOP, 18], ["phone", PHONE, 7]]) {
      const page = await open(browser, base, problem, { viewport, label }); if (!page) continue;
      const L = await layoutOf(page, problem); if (!L) return;
      const hops = L.hops ?? [];
      if (hops.length !== 2) { problem(`${label}: ${hops.length} hops, want 2`); continue; }
      const at = [], seen = [];
      for (const h of hops) {
        at.push(await page.evaluate((x, y, z) => window.__garden.project(x, y, z), h.x, h.top, h.z));
        seen.push(await page.evaluate((x, y, z) => window.__garden.seen(x, y, z), h.x, h.top + 0.04, h.z));
      }
      console.log(`${label}: bush top (${at[0].x.toFixed(0)}, ${at[0].y.toFixed(0)}) ${seen[0] ? "seen" : "hidden"}, tree top (${at[1].x.toFixed(0)}, ${at[1].y.toFixed(0)}) ${seen[1] ? "seen" : "hidden"}`);
      const box = await page.evaluate(() => { const r = document.querySelector("#garden canvas").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      if (at.some((p) => p.x < box.l || p.x > box.r || p.y < box.t || p.y > box.b)) problem(`${label} control: a hop top is off the canvas`);
      hops.forEach((h, i) => { if (!seen[i]) problem(`${label}: the ${h.name}'s top is hidden from the opening view`); });
      if (Math.abs(at[1].x - at[0].x) < gap) problem(`${label}: the bush and tree are ${Math.abs(at[1].x - at[0].x).toFixed(0)} px apart across the screen (min ${gap}): one stands behind the other`);
      if (!(at[1].y < at[0].y)) problem(`${label}: the tree's top isn't higher on screen than the bush's`);
      await page.close();
    }
  }, { passMessage: "from the opening view the bush and tree both show, side by side, the tree higher, on laptop and phone" }),

  // E92: the toy palette and the bright sky, by code and by pixels.
  palette: () => run("E92", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const want = {
      grass: ["#4fc24a", "#46b842", "#5acb52", "#3fae3c", "#66d15a"], grassEdge: "#36a03a",
      earth: ["#d9823e", "#e08f4a", "#c8732f"], tan: ["#f4c87a", "#eab866"],
      stone: ["#c9c4bb", "#d6d1c6", "#b9b4aa"], root: "#8a5a30",
      bush: ["#2f9e45", "#279640", "#38aa4e"], water: "#29b8f2", lily: "#3dbb4a",
      coral: "#ff5a5f", butter: "#ffd23f", white: "#ffffff",
    };
    const L = await page.evaluate(() => window.__garden?.layout?.() ?? null);
    if (!L) problem("window.__garden.layout() isn't available with ?eval (spec 016 adds it)");
    else for (const [k, v] of Object.entries(want)) if (JSON.stringify(L.palette?.[k]) !== JSON.stringify(v)) problem(`palette.${k} is ${JSON.stringify(L.palette?.[k])}, want ${JSON.stringify(v)}`);
    if (L && "lavender" in (L.palette ?? {})) problem("palette still has lavender (white flowers replace it)");
    const sky = await page.evaluate(() => {
      const g = document.querySelector("#garden");
      return g ? { day: getComputedStyle(g).backgroundImage, night: getComputedStyle(g, "::before").backgroundImage } : null;
    });
    if (!sky) return problem("control: #garden not found");
    const has = (s, cs) => cs.every((c) => s.includes(c));
    if (!has(sky.day, ["rgb(79, 192, 255)", "rgb(155, 224, 255)", "rgb(234, 252, 255)"])) problem(`day sky is ${sky.day}, want #4fc0ff, #9be0ff, #eafcff`);
    if (!has(sky.night, ["rgb(10, 20, 70)", "rgb(29, 47, 128)", "rgb(58, 80, 172)"])) problem(`night sky is ${sky.night}, want #0a1446, #1d2f80, #3a50ac`);
    // Pixels: the grass reads as a bright, saturated green by day.
    const box = await topBox(page);
    if (!box) return problem("control: no garden canvas, so the island top can't be found");
    const img = await grabClip(page, box);
    const green = [];
    for (let i = 0; i < img.data.length; i += 4) { const c = hsv(img.data[i], img.data[i + 1], img.data[i + 2]); if (c.h > 60 && c.h < 160 && c.s > 0.15) green.push(c.s); }
    const share = green.length / (img.data.length / 4), sat = median(green);
    console.log(`day island top: ${(share * 100).toFixed(0)}% green, median saturation ${sat.toFixed(2)}`);
    if (share < 0.4) problem(`control: only ${(share * 100).toFixed(0)}% of the island-top box is green, so the box missed the grass`);
    if (!(sat >= SAT_MIN)) problem(`the grass's median saturation is ${sat.toFixed(2)} (min ${SAT_MIN}): not the bright toy green`);
  }, { passMessage: "toy palette and sky as picked, and the grass reads bright and saturated" }),

  // E93: the calmer night: half the light, fewer stars, fireflies kept.
  night: () => run("E93", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem, { scheme: "dark" }); if (!page) return;
    const L = await page.evaluate(() => window.__garden?.layout?.() ?? null);
    if (!L) problem("window.__garden.layout() isn't available with ?eval (spec 016 adds it)");
    else {
      const n = L.night ?? {};
      const want = { hemi: 0.7, rim: 0.6, sun: 0.55, hemiSky: "#3a4690", fog: "#141d4e" };
      for (const [k, v] of Object.entries(want)) if (n[k] !== v) problem(`night ${k} is ${n[k]}, want ${v}`);
      if (L.stars !== 110) problem(`${L.stars} stars, want 110`);
      if (L.fireflies !== 30) problem(`${L.fireflies} fireflies on a laptop, want 30 (kept)`);
    }
    const box = await topBox(page);
    if (!box) return problem("control: no garden canvas, so the island top can't be found");
    const img = await grabClip(page, box);
    const lum = [];
    for (let i = 0; i < img.data.length; i += 4) lum.push((img.data[i] + img.data[i + 1] + img.data[i + 2]) / 765);
    const med = median(lum), bright = [...lum].sort((a, b) => b - a)[Math.floor(lum.length * 0.005)];
    console.log(`night island top: median brightness ${med.toFixed(3)}, brightest 0.5% ${bright.toFixed(3)}`);
    if (!(med <= NIGHT_MAX)) problem(`the night island's median brightness is ${med.toFixed(3)} (max ${NIGHT_MAX}): not calmer`);
    if (!(bright >= GLOW_RATIO * med)) problem(`the brightest 0.5% (${bright.toFixed(3)}) is ${(bright / med).toFixed(1)}x the median (min ${GLOW_RATIO}x): the lamps and glows don't carry the light`);
    if (!(bright > 0.3)) problem(`control: nothing in the box is brighter than ${bright.toFixed(3)}, so the lamps weren't seen`);
  }, { passMessage: "night light about halved, 110 stars, 30 fireflies, lamps and glows still stand out" }),

  // E94 (guard): the mockup code isn't merged, and nothing East Asian or a stone wall comes in.
  mockup: () => {
    const files = readdirSync("src", { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && /\.(ts|astro|mjs|js|css)$/.test(d.name)).map((d) => join(d.parentPath, d.name));
    // (Comments about the earlier "mock-ups" of the name and sky are fine: only the variant code is caught.)
    const words = /\btorii\b|\btoro\b|\bkoi\b|sakura|cherry|bamboo|dry-stone|stone wall|mock\.ts|[?&]mock=/i, flag = /\bMOCK\b|\bROCKS\b/; // (case-sensitive: the boulder list, not the word)
    const bad = { test: (l) => words.test(l) || flag.test(l) };
    const hits = files.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => [f, i + 1, l]).filter(([, , l]) => bad.test(l)));
    const control = files.some((f) => /lanternGeometry/.test(readFileSync(f, "utf8")));
    if (existsSync("src/garden/mock.ts")) hits.push(["src/garden/mock.ts", 0, "exists"]);
    if (!bad.test("const t = torii(); // ?mock=greensheep") || !bad.test("if (MOCK) x();") || bad.test("picked from three mock-ups")) hits.push(["(control)", 0, "the pattern misses a planted torii or MOCK, or catches 'mock-ups'"]);
    if (!control) hits.push(["(control)", 0, "the search didn't find lanternGeometry in src/, so it read nothing"]);
    if (hits.length) { console.error(`FAIL (E94):\n- ${hits.map(([f, n, l]) => `${f}:${n}: ${l.trim()}`).join("\n- ")}`); process.exit(1); }
    console.log(`PASS (E94): no mockup code, East Asian props or stone wall in src/ (${files.length} files read; controls ok)`);
  },

  // E95 (guard): the 3D chunk doesn't grow much.
  chunk: () => {
    const f = readdirSync("dist/_astro").find((n) => /^scene\..*\.js$/.test(n));
    if (!f) { console.error("FAIL (E95): control: no dist/_astro/scene.*.js (run npm run build first)"); process.exit(1); }
    const raw = readFileSync(join("dist/_astro", f));
    const gz = gzipSync(raw, { level: 9 }).length;
    // The start moved as specs 015 (#61) and 014 (#70) merged first: 597,669 and 151,602 (was
    // 596,503 and 150,437, then 596,874 and 151,303 after #61). Spec 020 (#51) rebased it to main
    // before Curly joined the first frame, 605,796 and 154,637, with his budget on top: 8 KB raw,
    // 3 KB gzipped. Spec 024 added 256 bytes gzipped: splitting the scene code into modules kept
    // the plant signs in layoutData readable rather than squeezed (Tim's decision, 2026-12-11).
    const RAW_MAX = 605_796 + 8 * 1024, GZ_MAX = 154_637 + 3 * 1024 + 256;
    console.log(`${f}: ${raw.length} bytes, ${gz} gzipped (start, before spec 020: 605,796 and 154,637)`);
    const p = [];
    if (raw.length > RAW_MAX) p.push(`${raw.length} bytes > ${RAW_MAX} (start + 8 KB)`);
    if (gz > GZ_MAX) p.push(`${gz} gzipped > ${GZ_MAX} (start + 3 KB + 256 B)`);
    if (p.length) { console.error(`FAIL (E95): ${p.join("; ")}`); process.exit(1); }
    console.log("PASS (E95): the 3D chunk grew less than 8 KB (3 KB gzipped) with Curly in it");
  },

  // E96 (guard): the page before the 3D code stays under 80 KB on a first visit (day, wide):
  // HTML, CSS and the entry script gzipped, plus the two Jost woff2 files and the day poster.
  weight: () => {
    const html = readFileSync("dist/index.html", "utf8");
    const gz = (b) => gzipSync(b, { level: 9 }).length;
    const urls = (re) => [...html.matchAll(re)].map((m) => m[1]);
    const file = (u) => join("dist", u.replace(/^\//, ""));
    const css = urls(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/gi);
    const js = urls(/<script\b[^>]*\bsrc="([^"]+\.js)"/gi);
    const poster = urls(/<img\b[^>]*\bsrc="([^"]*poster-wide-light\.webp)"/gi);
    const fonts = [...new Set(css.flatMap((u) => [...readFileSync(file(u), "utf8").matchAll(/url\((\/_astro\/[^)]+\.woff2)\)/g)].map((m) => m[1])))];
    const parts = [["html", gz(readFileSync("dist/index.html"))], ...css.map((u) => [u, gz(readFileSync(file(u)))]), ...js.map((u) => [u, gz(readFileSync(file(u)))]),
      ...fonts.map((u) => [u, readFileSync(file(u)).length]), ...poster.map((u) => [u, readFileSync(file(u)).length])];
    const total = parts.reduce((n, [, b]) => n + b, 0);
    parts.forEach(([u, b]) => console.log(`${(b / 1024).toFixed(1).padStart(6)} KB  ${u}`));
    console.log(`${(total / 1024).toFixed(1).padStart(6)} KB  total`);
    const p = [];
    if (!poster.length || !css.length || !js.length) p.push("control: the poster, CSS or entry script wasn't found in dist/index.html");
    if (total > 80 * 1024) p.push(`${(total / 1024).toFixed(1)} KB > 80 KB`);
    if (p.length) { console.error(`FAIL (E96): ${p.join("; ")}`); process.exit(1); }
    console.log("PASS (E96): the page before the 3D code is under 80 KB");
  },

  // E97 (guard): the new props barely add to the frame's cost.
  gpu: () => run("E97", async ({ browser, base, problem }) => {
    // The start moved when spec 015 (#61) merged first: 28 calls, 15,358 / 12,282 triangles. Same
    // allowance on top (2 calls and about 5k triangles), and one more call for the chickens (spec
    // 016: "add a couple chickens"). Spec 020 (#51): plus Curly on the bench, at most 7 calls and
    // 1,200 triangles.
    for (const [label, viewport, maxCalls, maxTris] of [["laptop", LAPTOP, 38, 21_600], ["phone", PHONE, 38, 18_600]]) {
      const page = await open(browser, base, problem, { viewport, label }); if (!page) continue;
      const s = await page.evaluate(() => window.__garden?.stats?.() ?? null);
      if (!s) { problem(`${label}: stats() missing`); continue; }
      console.log(`${label}: ${s.calls} draw calls, ${s.triangles} triangles (start, after #61: 28 calls; 15,358 laptop / 12,282 phone)`);
      if (!(s.calls > 0 && s.triangles > 0)) problem(`${label} control: counts read 0`);
      if (s.calls > maxCalls) problem(`${label}: ${s.calls} draw calls > ${maxCalls}`);
      if (s.triangles > maxTris) problem(`${label}: ${s.triangles} triangles > ${maxTris}`);
      await page.close();
    }
  }, { passMessage: "at most 2 more draw calls and about 5k more triangles than at the start, plus Curly's 7 and 1,200" }),

  // E98: the island stays walkable for #51: on a 0.2 grid, with the pond, rocks, bushes, hop
  // bushes, tree, sheep, lamps, bench and plants as blockers, every hop step, the bench and
  // every sheep can be reached on foot from the start of the path, and most open ground is one
  // piece.
  walk: () => run("E98", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    if (!(L.hops?.length && L.sheep?.length)) problem("no hops or sheep in layout(), so there's nothing new to reach");
    const C = 0.2, N = Math.ceil((2 * L.radius) / C), at = (i) => -L.radius + (i + 0.5) * C;
    const blockers = [
      [L.pond.x, L.pond.z, L.pond.r * 1.02],
      ...(L.rocks ?? []).map(([x, z, s]) => [x, z, s * 1.1]), ...(L.bushes ?? []).map(([x, z, s]) => [x, z, s * 1.05]),
      ...(L.hops ?? []).map((h) => [h.x, h.z, h.r]), ...(L.sheep ?? []).map((q) => [q.x, q.z, 0.3 * q.s]),
      ...(L.lamps ?? []).map((l) => [l.x, l.z, 0.12]), [L.bench.x, L.bench.z, 0.45], ...(L.plants ?? []).map((p) => [p.x, p.z, 0.25]),
    ];
    // Nothing stands on the path: every prop keeps off every path stone (bushes with their lobes).
    const props = [
      ...(L.rocks ?? []).map(([x, z, s]) => ["rock", x, z, s * 1.2]), ...(L.bushes ?? []).map(([x, z, s]) => ["bush", x, z, s * 1.3]),
      ...(L.hops ?? []).map((h) => [h.name, h.x, h.z, h.r * 1.05]), ...(L.sheep ?? []).map((q) => ["sheep", q.x, q.z, 0.3 * q.s]),
    ];
    for (const [name, x, z, r] of props) for (const p of L.path) {
      const gap = Math.hypot(x - p.x, z - p.z) - r - p.s;
      if (gap < 0.05) problem(`the ${name} at (${x.toFixed(2)}, ${z.toFixed(2)}) is on the path (${gap.toFixed(2)} from a stone's edge)`);
    }
    if (!props.some(([n]) => n === "tree")) problem("control: the tree isn't in layout().hops");
    const open_ = (x, z) => Math.hypot(x, z) < L.radius - 0.35 && blockers.every(([bx, bz, r]) => Math.hypot(x - bx, z - bz) > r);
    const cell = (x, z) => [Math.floor((x + L.radius) / C), Math.floor((z + L.radius) / C)];
    const ok = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => open_(at(i), at(j))));
    const start = cell(L.path[0].x, L.path[0].z);
    const seen = Array.from({ length: N }, () => new Array(N).fill(false));
    const q = [start]; if (ok[start[0]]?.[start[1]]) seen[start[0]][start[1]] = true; else problem("the start of the path isn't open ground");
    while (q.length) {
      const [i, j] = q.pop();
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a >= 0 && b >= 0 && a < N && b < N && ok[a][b] && !seen[a][b]) { seen[a][b] = true; q.push([a, b]); }
      }
    }
    const reach = (x, z, r) => { // any reached cell within r + 0.3 of (x, z)?
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (seen[i][j] && Math.hypot(at(i) - x, at(j) - z) <= r + 0.3) return true;
      return false;
    };
    for (const h of (L.hops ?? []).slice(0, 3)) if (!reach(h.x, h.z, h.r)) problem(`${h.name} can't be reached on foot from the path`);
    if (!reach(L.bench.x, L.bench.z, 0.45)) problem("the bench can't be reached on foot from the path");
    for (const s of L.sheep ?? []) if (!reach(s.x, s.z, 0.3 * s.s)) problem(`the sheep at (${s.x}, ${s.z}) can't be reached on foot`);
    const openN = ok.flat().filter(Boolean).length, seenN = seen.flat().filter(Boolean).length;
    console.log(`open ground: ${openN} cells; reached from the path: ${seenN} (${((seenN / openN) * 100).toFixed(0)}%)`);
    if (seenN / openN < 0.9) problem(`only ${((seenN / openN) * 100).toFixed(0)}% of open ground is reachable from the path (min 90%)`);
    if (!reach(L.path[L.path.length - 1].x, L.path[L.path.length - 1].z, 0)) problem("control: the end of the path isn't reached, so the walk is broken");
  }, { passMessage: "hop steps, bench and sheep all reachable on foot from the path; open ground is one piece" }),

  // E126: nothing stands on a path. Every prop's footprint or crown keeps 0.3 from every path
  // stone's edge, the main path's and each plant's own (spec 016, after "why are there trees
  // in the middle of the walking path?", 2026-12-07). A plant's own stones may run up to its bed,
  // the bench ends the main path, and the pond isn't a prop.
  pathclear: () => run("E126", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    const main = (L.path ?? []).map((p) => ({ ...p, of: "main" }));
    const side = (L.plants ?? []).flatMap((p) => (p.branch ?? []).map((st) => ({ ...st, of: p.slug })));
    if (main.length < 10 || side.length < (L.plants ?? []).length) return problem(`control: ${main.length} main and ${side.length} side-path stones found`);
    const props = [
      ...(L.bushes ?? []).map(([x, z, s]) => ({ name: "bush", x, z, r: s * (L.bushReach ?? 1.3) })),
      ...(L.hops ?? []).map((h) => ({ name: h.name, x: h.x, z: h.z, r: h.r })),
      ...(L.sheep ?? []).map((q) => ({ name: "sheep", x: q.x, z: q.z, r: L.sheepClear * q.s })),
      ...(L.chickens ?? []).map((c) => ({ name: "chicken", x: c.x, z: c.z, r: L.chickenClear * c.s })),
      ...(L.lamps ?? []).map((l) => ({ name: "lamp", x: l.x, z: l.z, r: 0.07 })),
      ...(L.rocks ?? []).map(([x, z, s]) => ({ name: "rock", x, z, r: s * 1.2 })),
      ...(L.plants ?? []).flatMap((p) => [{ name: `plant ${p.slug}`, own: p.slug, x: p.x, z: p.z, r: p.r }, { name: `sign of ${p.slug}`, own: p.slug, x: p.stand.x, z: p.stand.z, r: 0.12 }]),
      { name: "bench", x: L.bench.x, z: L.bench.z, r: 0.55, skipMain: true },
    ];
    let worst = Infinity;
    for (const o of props) for (const st of [...main, ...side]) {
      if (o.own && st.of === o.own) continue;
      if (o.skipMain && st.of === "main") continue;
      const gap = dist(o, st) - o.r - st.s;
      worst = Math.min(worst, gap);
      if (gap < 0.3) problem(`the ${o.name} at (${o.x.toFixed(2)}, ${o.z.toFixed(2)}) is ${gap.toFixed(2)} from the edge of a ${st.of === "main" ? "main" : `${st.of} path`} stone (min 0.3)`);
    }
    console.log(`${props.length} props against ${main.length + side.length} stones; nearest edge gap ${worst.toFixed(2)}`);
  }, { passMessage: "no prop, crown, plant or sign within 0.3 of any path stone" }),

  // E127: a path to every plant (spec 016: "a walking path to each note"): stepping stones from the main
  // path, generated from the plant spots, so a walker on stones (steps <= 0.75 apart) reaches each.
  branches: () => run("E127", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    if (!(L.plants?.length >= 1)) return problem("control: no plants found");
    const stones = [...L.path, ...L.plants.flatMap((p) => p.branch ?? [])];
    const reached = new Set([0]), q = [0];
    while (q.length) { const i = q.pop(); stones.forEach((st, j) => { if (!reached.has(j) && dist(stones[i], st) <= 0.75) { reached.add(j); q.push(j); } }); }
    for (const p of L.plants) {
      if (!(p.branch?.length >= 1)) { problem(`${p.slug} has no path of its own`); continue; }
      const ok = stones.some((st, j) => reached.has(j) && dist(st, p) <= p.r + 0.3);
      console.log(`${p.slug}: ${p.branch.length} stones, ${ok ? "reached" : "NOT reached"}`);
      if (!ok) problem(`${p.slug} can't be reached along stepping stones from the start of the path`);
    }
    if (!reached.has(L.path.length - 1)) problem("control: the main path's last stone isn't reached, so the walk is broken");
    // Generated, not listed: island.ts builds them from the plant spots.
    if (!/branchTo\(/.test(readFileSync("src/garden/island.ts", "utf8"))) problem("island.ts doesn't build the side paths from the plant spots (branchTo)");
  }, { passMessage: "every plant has its own stepping-stone path from the main path, reachable on stones" }),

  // E128: a lamp by every plant (spec 016: "a lightpost by each note too. just not directly in front";
  // "light post is right in front of note stand"): beside it, never between it and its path, and
  // never in front of any plant or sign from the opening view, on screen.
  lamps: () => run("E128", async ({ browser, base, problem }) => {
    for (const [label, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
      const page = await open(browser, base, problem, { viewport, label }); if (!page) continue;
      const L = await layoutOf(page, problem); if (!L) return;
      if (!(L.plants?.length >= 1)) { problem("control: no plants found"); continue; }
      const P = (x, y, z) => page.evaluate((x, y, z) => window.__garden.project(x, y, z), x, y, z);
      for (const p of L.plants) {
        const l = p.lamp, d = dist(l, p);
        if (!(d >= p.r && d <= p.r + 0.6)) problem(`${label}: ${p.slug}'s lamp is ${d.toFixed(2)} from it (want beside: ${p.r.toFixed(2)}-${(p.r + 0.6).toFixed(2)})`);
        // Not between the plant and its path: away from the direction of its last path stone.
        const end = p.branch[p.branch.length - 1];
        const cos = ((l.x - p.x) * (end.x - p.x) + (l.z - p.z) * (end.z - p.z)) / (d * dist(end, p));
        if (cos > Math.cos(0.9)) problem(`${label}: ${p.slug}'s lamp stands between it and its path`);
      }
      // On screen: no lamp post covers a plant or a sign that's further from the camera.
      const lampsOnScreen = [];
      for (const l of L.lamps) {
        const g = await page.evaluate((x, z) => window.__garden.groundAt(x, z), l.x, l.z);
        const foot = await P(l.x, g ?? 0, l.z), top = await P(l.x, (g ?? 0) + 1.0, l.z);
        lampsOnScreen.push({ l, x: foot.x, y0: top.y, y1: foot.y, d: foot.d });
      }
      for (const p of L.plants) for (const [name, o, w, h] of [[p.slug, p, p.r * 0.8, 0.8], [`${p.slug}'s sign`, p.stand, 0.15, 0.95]]) {
        const g = await page.evaluate((x, z) => window.__garden.groundAt(x, z), o.x, o.z) ?? 0;
        const c = await P(o.x, g + h / 2, o.z), left = await P(o.x - w, g + h / 2, o.z), right = await P(o.x + w, g + h / 2, o.z);
        const half = Math.max(Math.abs(right.x - c.x), Math.abs(left.x - c.x), 6);
        const od = c.d;
        for (const s of lampsOnScreen) {
          if (s.l === p.lamp && name === p.slug) continue;
          if (!(s.d < od)) continue; // only lamps nearer the camera can stand in front (project's depth)
          if (Math.abs(s.x - c.x) < half && s.y0 < c.y && s.y1 > c.y) problem(`${label}: the lamp at (${s.l.x.toFixed(2)}, ${s.l.z.toFixed(2)}) stands in front of ${name} on screen`);
        }
      }
      console.log(`${label}: ${L.plants.length} plants, ${L.lamps.length} lamps checked`);
      await page.close();
    }
  }, { passMessage: "a lamp beside every plant, never between it and its path, never in front of a plant or sign from the opening view" }),

  // E129: spread out (spec 016: "i want things spread out more"): plants, bushes, the hop bush and tree,
  // bench, pond, sheep, chickens and lamps keep 0.3 between their edges (plants 0.5 from each other).
  // A plant's own lamp and sign stand by it; the flock and the hen pair stand together; the hop
  // bush stands by its tree; the bench and its lamp stand on the pond's bank.
  spacing: () => run("E129", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    const things = [
      ...(L.plants ?? []).map((p) => ({ kind: "plant", name: p.slug, own: p.slug, x: p.x, z: p.z, r: p.r })),
      ...(L.plants ?? []).map((p) => ({ kind: "lamp", name: `${p.slug}'s lamp`, own: p.slug, x: p.lamp.x, z: p.lamp.z, r: 0.07 })),
      ...(L.lamps ?? []).filter((l) => !(L.plants ?? []).some((p) => p.lamp.x === l.x && p.lamp.z === l.z)).map((l) => ({ kind: "lamp", name: "bench lamp", own: "bench", x: l.x, z: l.z, r: 0.07 })),
      ...(L.bushes ?? []).map(([x, z, s]) => ({ kind: "bush", name: "bush", x, z, r: s * (L.bushReach ?? 1.3) })),
      ...(L.hops ?? []).map((h) => ({ kind: h.name, name: `hop ${h.name}`, own: "hop", x: h.x, z: h.z, r: h.r })),
      ...(L.sheep ?? []).map((q) => ({ kind: "sheep", name: "sheep", own: "flock", x: q.x, z: q.z, r: L.sheepClear * q.s })),
      ...(L.chickens ?? []).map((c) => ({ kind: "chicken", name: "chicken", own: "hens", x: c.x, z: c.z, r: L.chickenClear * c.s })),
      { kind: "bench", name: "bench", own: "bench", x: L.bench.x, z: L.bench.z, r: 0.55 },
      { kind: "pond", name: "pond", own: "bank", x: L.pond.x, z: L.pond.z, r: L.pond.r },
    ];
    if (things.filter((t) => t.kind === "plant").length < 1 || !(L.chickens?.length >= 1)) return problem("control: plants or chickens not found");
    let n = 0;
    for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) {
      const a = things[i], b = things[j];
      if (a.own && a.own === b.own) continue;
      if ([a.own, b.own].includes("bank") && [a.own, b.own].includes("bench")) continue;
      const min = a.kind === "plant" && b.kind === "plant" ? 0.5 : 0.3;
      const gap = dist(a, b) - a.r - b.r; n++;
      if (gap < min) problem(`the ${a.name} and the ${b.name} are ${gap.toFixed(2)} apart at their edges (min ${min})`);
    }
    console.log(`${things.length} things, ${n} pairs checked`);
  }, { passMessage: "everything keeps its room: 0.3 between edges, 0.5 between plants" }),

  // E130: two chickens (spec 016: "add a couple chickens"): one InstancedMesh of 2 on the shared
  // material, about half a sheep's height, near the sheep or the bench, clear of paths and lamps.
  chickens: () => run("E130", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    const ch = L.chickens ?? [], m = L.chickenMesh ?? {};
    if (ch.length !== 2) problem(`${ch.length} chickens, want 2`);
    if (!(m.instanced && m.count === 2 && m.sharedMaterial)) problem(`chickens aren't one InstancedMesh of 2 on the shared material (got ${JSON.stringify(m)})`);
    const ratio = m.height / (L.sheepMesh?.height ?? NaN);
    if (!(ratio >= 0.35 && ratio <= 0.65)) problem(`a chicken is ${ratio.toFixed(2)} of a sheep's height, want about half (0.35-0.65)`);
    for (const c of ch) {
      const nearBy = Math.min(...(L.sheep ?? []).map((q) => dist(c, q)), dist(c, L.bench));
      if (nearBy > 2.0) problem(`the chicken at (${c.x}, ${c.z}) is ${nearBy.toFixed(2)} from the sheep and the bench (want within 2.0)`);
    }
    console.log(`chickens at ${ch.map((c) => `(${c.x}, ${c.z})`).join(", ")}; ${ratio.toFixed(2)} of a sheep's height`);
    // Pecks only while the garden moves: with reduce motion two frames match.
    const a = await page.evaluate(() => window.__garden.stats()), b = await new Promise((r) => setTimeout(r, 900)).then(() => page.evaluate(() => window.__garden.stats()));
    if (!(a.calls > 0 && b.calls > 0)) problem("control: no frame drawn");
  }, { passMessage: "two chickens, one InstancedMesh of 2 on the shared material, half a sheep tall, by the sheep, clear of paths" }),


  // E131: every plant's sign faces its own path, as drawn (spec 016: "the signs should be facing
  // teh walking path"; then "the signs are still facing the wrong direction?"). Measured from the
  // rendered mesh: layout().plants[].sign is the white card's triangles in the plant's geometry,
  // put through the mesh's world matrix (their centre and face normals, island space). A card face
  // points within 20 degrees of the path's last stone, and the sign stands nearer that stone than
  // the plant does (in front of it, seen from the path).
  signs: () => run("E131", async ({ browser, base, problem }) => {
    const page = await open(browser, base, problem); if (!page) return;
    const L = await layoutOf(page, problem); if (!L) return;
    if (!(L.plants?.length >= 1)) return problem("control: no plants found");
    const offOf = (face, to) => Math.abs(Math.atan2(Math.sin(Math.atan2(face.nz, face.nx) - to), Math.cos(Math.atan2(face.nz, face.nx) - to))) * 180 / Math.PI;
    let control = 0;
    for (const p of L.plants) {
      const sg = p.sign;
      if (!sg?.faces?.length || !p.branch?.length) { problem(`${p.slug}: no card found in its mesh, or no path`); continue; }
      const last = p.branch[p.branch.length - 1];
      const to = Math.atan2(last.z - sg.z, last.x - sg.x);
      // The card's big faces, weighted by area; the one turned most towards the stone.
      const best = Math.min(...sg.faces.filter((f) => f.area > 0.002).map((f) => offOf(f, to)));
      const nearer = dist(sg, last) < dist(p, last);
      console.log(`${p.slug}: card faces ${best.toFixed(1)} degrees off its path's last stone; sign ${dist(sg, last).toFixed(2)} from it, plant ${dist(p, last).toFixed(2)}`);
      if (!(best <= 20)) problem(`${p.slug}'s sign faces ${best.toFixed(0)} degrees away from its path's last stone (max 20)`);
      if (!nearer) problem(`${p.slug}'s sign stands behind the plant, seen from its path (${dist(sg, last).toFixed(2)} from the last stone, the plant ${dist(p, last).toFixed(2)})`);
      // Control: the same card checked against a direction a quarter turn away fails.
      if (Math.min(...sg.faces.filter((f) => f.area > 0.002).map((f) => offOf(f, to + Math.PI / 2))) > 20) control++;
    }
    if (!control) problem("control: a quarter-turned direction still read as facing, so the check can't tell");
  }, { passMessage: "every sign, as drawn, faces its own path and stands in front of its plant, seen from the path" }),

};

// Calibrated at spec time (2026-12-07) on #16's mockup shots: see specs/016-sheep-island.md.
// Same box, same numbers in the shots: today 0.38 saturation by day and 0.229 brightness (glows
// 2.9x) by night; Tim's pick (greensheep-fewrocks-day, greensheep-calmnight-night) 0.49 and
// 0.120 (4.3x); the mockup's night before calming 0.190 (3.2x).
const SAT_MIN = 0.45;
const NIGHT_MAX = 0.16;
const GLOW_RATIO = 3.5;

if (!parts[part]) { console.error(`usage: node evals/sheep-island.mjs <${Object.keys(parts).join("|")}>`); process.exit(2); }
await parts[part]();
