// Evals for spec 025: spec 002 (the garden island) says what the code does. Parts
// (evals/evals.toml, E244-E246):
//   light, rain, scales
// Static checks only: each reads the facts from the code, then checks spec 002 says the same.
// Every part first runs its checker on a control: evals/fixtures/spec-002-before.md holds the
// lines spec 002 had before spec 025, and each checker must find them wrong.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const MODE = process.argv[2];
const SPEC = "specs/002-garden-island.md";
const BEFORE = "evals/fixtures/spec-002-before.md";
const read = (f) => readFileSync(f, "utf8");

const problems = [];
const fail = (m) => problems.push(m);

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

// --- light: the sun and the daylight are upper right, the moonlight from overhead -----------
function lightFacts() {
  const sky = read("src/garden/sky.ts");
  const m = sky.match(/sunAt:\s*\[\[\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\],\s*\[\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\]\]/);
  if (!m) return fail("light: can't find DAY_NIGHT.sunAt in src/garden/sky.ts");
  const [dx, dy, , nx, ny, nz] = m.slice(1).map(Number);
  if (!(dx > 0 && dy > 0)) fail(`light: the code's daylight isn't from the upper right (sunAt day ${m.slice(1, 4)})`);
  if (!(ny > 3 * Math.max(Math.abs(nx), Math.abs(nz)))) fail(`light: the code's moonlight isn't from overhead (sunAt night ${m.slice(4)})`);
  const sx = sky.match(/const sx = halfH \* aspect \* \(aspect < 1 \? (-?[\d.]+) : (-?[\d.]+)\)/);
  if (!sx) return fail("light: can't find where sky.ts places the sun");
  if (!(Number(sx[1]) > 0 && Number(sx[2]) > 0)) fail("light: the code's sun isn't on the right");
}

function lightProblems(text) {
  const out = [];
  for (const line of text.split("\n")) {
    if (/upper left/i.test(line) && /\b(sun|light)/i.test(line)) out.push(`says the sun or light is upper left: "${line.trim().slice(0, 90)}"`);
    if (/moonlight from the upper right/i.test(line)) out.push(`says the moonlight is from the upper right: "${line.trim().slice(0, 90)}"`);
  }
  if (!/Warm sun from the upper right/.test(text)) out.push('the island bullet doesn\'t say "Warm sun from the upper right"');
  if (!/low-poly sun \(upper right/.test(text)) out.push('the easter egg doesn\'t place the sun "(upper right"');
  if (!/moonlight from overhead/.test(text)) out.push('the Night decision doesn\'t say "moonlight from overhead"');
  const egg = text.split("\n").find((l) => l.includes("Easter egg: click the sun or the moon"));
  if (!egg || !/spec 004/i.test(egg)) out.push("the easter-egg bullet doesn't say spec 004 made the switch cover the whole page");
  return out;
}

// --- rain: no reduce-motion rain; rain is only ever mentioned as dropped ---------------------
function rainProblems(text) {
  return text.split("\n").filter((l) => /\brain\b/i.test(l) && !/dropped/i.test(l))
    .map((l) => `mentions rain as if it's there: "${l.trim().slice(0, 90)}"`);
}

function rainFacts() {
  const hits = files("src/garden").filter((f) => /\.(ts|js|mjs)$/.test(f) && /\brain\b/i.test(read(f)));
  if (hits.length) fail(`rain: the garden code still has rain (${hits.join(", ")})`);
}

// --- scales: the plant scales spec 002 gives are the ones plantGeometry uses -----------------
const STAGES = ["seed", "sprout", "budding", "evergreen"];
const SPEC_WORDS = { seed: "seed", sprout: "sprout", budding: "flower", evergreen: "tree" };

function codeScales() {
  const src = read("src/garden/plants.ts");
  const m = src.match(/const k = \{ seed: ([\d.]+), sprout: ([\d.]+), budding: ([\d.]+), evergreen: ([\d.]+) \}\[stage\];\s*const plant = mergeGeometries\(build\(\)\);\s*plant\.scale\(k, k, k\);/);
  const c = src.match(/export function clocheGeometry[\s\S]*?const k = ([\d.]+);[\s\S]*?geometry\.scale\(k, k, k\);/);
  if (!m || !c) { fail("scales: can't find the plant or cloche scale in src/garden/plants.ts"); return null; }
  return { ...Object.fromEntries(STAGES.map((s, i) => [s, Number(m[i + 1])])), cloche: Number(c[1]) };
}

function scaleProblems(text, code) {
  const out = [];
  const re = /seed ([\d.]+)×, sprout ([\d.]+)×, flower ([\d.]+)×, tree ([\d.]+)×/g;
  const all = [...text.matchAll(re)];
  if (all.length !== 1) return [`gives the four plant scales ${all.length} times (want exactly once, as "seed N×, sprout N×, flower N×, tree N×")`];
  STAGES.forEach((s, i) => {
    if (Number(all[0][i + 1]) !== code[s]) out.push(`says ${SPEC_WORDS[s]} ${all[0][i + 1]}×; plants.ts uses ${code[s]}`);
  });
  const row = text.split("\n").find((l) => l.includes(all[0][0]));
  const cl = row.match(/cloche[^|]*?([\d.]+)×/);
  if (!cl) out.push("the Plants row doesn't give the cloche's scale (\"cloche N×\")");
  else if (Number(cl[1]) !== code.cloche) out.push(`says the cloche is ${cl[1]}×; plants.ts uses ${code.cloche}`);
  return out;
}

// --- run ------------------------------------------------------------------------------------
const spec = read(SPEC), before = read(BEFORE);
const control = (name, found) => {
  if (found.length === 0) fail(`${name}: control failed: the checker finds nothing wrong in ${BEFORE}`);
  else console.log(`control ok: ${name} finds ${found.length} problem(s) in the old lines`);
};

if (MODE === "light") {
  lightFacts();
  control("light", lightProblems(before));
  lightProblems(spec).forEach((p) => fail(`light: spec 002 ${p}`));
} else if (MODE === "rain") {
  rainFacts();
  control("rain", rainProblems(before));
  rainProblems(spec).forEach((p) => fail(`rain: spec 002 ${p}`));
} else if (MODE === "scales") {
  const code = codeScales();
  if (code) {
    console.log(`plants.ts: seed ${code.seed}, sprout ${code.sprout}, budding ${code.budding}, evergreen ${code.evergreen}, cloche ${code.cloche}`);
    const ctl = scaleProblems(before, code);
    control("scales", ctl);
    scaleProblems(spec, code).forEach((p) => fail(`scales: spec 002 ${p}`));
  }
} else {
  fail(`unknown part "${MODE}" (light, rain, scales)`);
}

if (problems.length) {
  problems.forEach((p) => console.log("FAIL " + p));
  process.exit(1);
}
console.log(`PASS ${MODE}`);
