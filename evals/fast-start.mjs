// E34: the live island appears sooner on a phone (spec 007, issue #21), checked so the machine's
// speed can't decide it (spec 011, issues #28 and #36). Run after `npm run build`.
// Phone-sized page, CPU slowed 4x, cache off (a first visit), day, 5 loads.
//
// 1. Busy guard: how many cores other work keeps busy (CPU use from os.cpus(), less E34's own node and
//    Chrome processes), read over 1 s before, over each load (about 1-3 s apiece), and over 1 s after;
//    the highest counts, so a job that starts and stops mid-measurement is seen too. Not the 1-minute load
//    average: it lags, so the evals run just before (npm ci, builds, Chrome) made a quiet machine read
//    6-9 (spec 011 Decisions). Over
//    a third of the cores and the clock limits aren't judged: E34 fails with "machine busy", since
//    under load the clock can't tell a regression from main (spec 011, measurement 3). A third, not
//    half: on Tim's 8-core (16-thread) laptop the clock already broke at load 6-7.5 (spec 011 phase 2).
//    FAST_START_BUSY overrides the reading (for E54's control only).
//    A load missing its live or ready time is its own failure ("load N: no ... time"), never a lost cut.
// 2. Lost cuts: each spec-007 speed-up has a sign that doesn't depend on the machine's speed:
//      fade:     the median live -> ready gap is at most 700 ms (0.3 s fade ~300 or ~550; 0.9 s ~900)
//      shaders:  the day's first frame compiles at most 7 shaders (`garden: shader count`; all of them, 11)
//      download: the 3D code (scene.*.js) starts fetching before the `garden: idle` mark
//    Each prints its own "lost cut: <name>" line. E53 undoes each one in a real build to prove it.
// 3. Clock backstop, medians: live (canvas gets `shown`) <= 800 ms, ready (#garden data-state="ready")
//    <= 1,400 ms, in ms since the page started loading, at the machine's normal speed. Calibrated: a
//    fixed piece of work in node is timed before each load (the reference). Its median over REF_MS is
//    the ratio. Up to 1.15 (quiet noise) the limits stay as written; up to 1.25 they stretch by
//    1 + 0.25 x (ratio - 1), at most x1.0625 (live 850, ready 1,488); over 1.25, or no reading, the
//    clock isn't judged: E34 fails "machine slow" (naming battery power when that's why). The
//    reference overstates how much the page slows (battery: reference 2-3x, live 1.3x), hence the
//    small k and the narrow band. FAST_START_REF_MS forces the reading (E68's control only).
//    What it catches: a new slowdown bigger than the limit minus today's quiet median: about 225 ms
//    (275 at the widest stretch) on the "performance" power profile (median ~575), 60-150 ms
//    (110-200) on "balanced" (median 650-740). The known regressions are the lost-cut checks' job. Numbers: spec 011 Decisions.
// On any failure it prints the median of each load phase, so the failure says where the time went.
// The eval's Chrome is a stand-in (localhost, software GPU); Tim's iPhone with ?timing (E35) is the real check.
// Control: a fixture whose canvas shows at 1.5 s and is ready at 2 s must fail the clock check.
import { readdirSync, readFileSync } from "node:fs";
import { availableParallelism, cpus } from "node:os";
import { PHONE, newPage, run } from "./lib/browser.mjs";

const MAX_LIVE = 800; // was 650; spec 011 Decisions
const MAX_READY = 1400; // was 1,000; spec 011 Decisions
const MAX_FADE_GAP = 700;
const MAX_DAY_SHADERS = 7; // exactly today's count: a new first-frame shader is a deliberate change (spec 011)
const RUNS = 5;
// The reference's normal time: the top of its quiet readings inside E34-style runs on Tim's laptop,
// plugged in ("balanced" 111-139 ms, "performance" medians 125-127; spec 011), so quiet noise never
// stretches the limits. A machine whose reference is over 1.25x this always fails "machine slow".
const REF_MS = 140;
const DEAD_BAND = 1.15; // ratios up to this are noise: limits as written
const MAX_SLOW = 1.25; // over this the machine is too slow to judge
const K = 0.25; // how much of the reference's slowdown the page shows (battery: live 1.25x at reference 2.0x)
const CORES = availableParallelism();
const BUSY = CORES / 3; // spec 011 phase 2: half the cores let a broken clock through
const BUILD = ["renderer", "land", "stones, roots, bushes", "grass", "flowers", "plants", "night", "clouds"];

// CPU time (ms) used by this process and everything under it (Chrome and its helpers), counting
// children already reaped (cutime, cstime). Linux /proc; elsewhere 0, so the reading includes E34's own.
const TICK_MS = 10; // Linux USER_HZ is 100
function ownCpu() {
  let pids;
  try { pids = readdirSync("/proc").filter((d) => /^\d+$/.test(d)); } catch { return 0; }
  const kids = new Map(), used = new Map();
  for (const pid of pids) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      const f = stat.slice(stat.lastIndexOf(")") + 2).split(" "); // f[1] ppid, f[11..14] utime stime cutime cstime
      used.set(+pid, (+f[11] + +f[12] + +f[13] + +f[14]) * TICK_MS);
      if (!kids.has(+f[1])) kids.set(+f[1], []);
      kids.get(+f[1]).push(+pid);
    } catch {} // gone already
  }
  let ms = 0;
  for (const todo = [process.pid]; todo.length; ) {
    const pid = todo.pop();
    ms += used.get(pid) ?? 0;
    todo.push(...(kids.get(pid) ?? []));
  }
  return ms;
}
// A snapshot of all CPU time and idle time (ms, summed over cores) and E34's own.
const snap = () => ({ ...cpus().reduce((a, c) => ({ idle: a.idle + c.times.idle, all: a.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 }), own: ownCpu() });
// Cores kept busy by other work between two snapshots.
const busyBetween = (a, b) => (CORES * Math.max(0, b.all - a.all - (b.idle - a.idle) - (b.own - a.own))) / Math.max(1, b.all - a.all);
// The reference: fixed arithmetic, 110-140 ms here. It slows with the CPU's clock and with other work
// on its core, but not one for one with the page (spec 011 Decisions), so only K of it counts.
function reference() {
  const t = performance.now();
  let x = 0;
  const a = new Float64Array(4096);
  for (let i = 0; i < 6e6; i++) { x = (x * 1103515245 + 12345) % 2147483647; a[i & 4095] += Math.sqrt(x); }
  if (a[0] < 0) console.log(x); // keeps the loop from being optimised away
  return performance.now() - t;
}
// Limits for a reference reading: as written up to the dead band, then stretched a little, never
// tightened; null (fail as slow) when too slow or when there's no usable reading.
function limits(ref) {
  if (!Number.isFinite(ref) || ref <= 0) return null;
  const ratio = ref / REF_MS;
  if (ratio > MAX_SLOW) return null;
  const scale = ratio > DEAD_BAND ? 1 + K * (ratio - 1) : 1;
  return { ratio, scale, live: Math.round(MAX_LIVE * scale), ready: Math.round(MAX_READY * scale) };
}
// Whether the machine runs on battery (Linux: a mains supply reports online 0), which slows the CPU
// (spec 011: about 1.3 GHz of 3.3, the reference 2-3x slower). Unknown elsewhere.
function onBattery() {
  try {
    const dir = "/sys/class/power_supply";
    const mains = readdirSync(dir).filter((d) => readFileSync(`${dir}/${d}/type`, "utf8").trim() === "Mains");
    return mains.length > 0 && mains.every((d) => readFileSync(`${dir}/${d}/online`, "utf8").trim() === "0");
  } catch { return false; }
}
const forcedRef = process.env.FAST_START_REF_MS !== undefined ? Number(process.env.FAST_START_REF_MS) : null;
const forced = process.env.FAST_START_BUSY ? Number(process.env.FAST_START_BUSY) : null;
async function busyOverOneSecond() {
  const a = snap();
  await new Promise((r) => setTimeout(r, 1000));
  return busyBetween(a, snap());
}

const watch = () => {
  window.__t = {};
  const poll = () => {
    const g = document.getElementById("garden");
    if (!window.__t.live && g?.querySelector("canvas.shown")) window.__t.live = performance.now();
    if (!window.__t.ready && g?.dataset.state === "ready") window.__t.ready = performance.now();
    if (!window.__t.ready || !window.__t.live) requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
};

// What the page itself recorded: the garden's marks and measures, and when the 3D code was fetched.
const signs = (build) => {
  const mark = (n) => performance.getEntriesByName(`garden: ${n}`, "mark")[0];
  const span = (n) => performance.getEntriesByName(`garden: ${n}`, "measure")[0]?.duration;
  const code = performance.getEntriesByType("resource").find((r) => /\/scene\.[^/]*\.js(\?|$)/.test(r.name));
  const steps = build.map(span);
  return {
    shaders: mark("shader count")?.detail ?? null,
    idle: mark("idle")?.startTime ?? null,
    fetch: code ? code.startTime : null,
    phases: {
      code: mark("code")?.startTime,
      "build steps": steps.every((x) => x !== undefined) ? steps.reduce((a, b) => a + b, 0) : undefined,
      shaders: span("shaders"),
      "first frame": span("first frame"),
      fade: mark("ready") && mark("fade start") ? mark("ready").startTime - mark("fade start").startTime : undefined,
    },
  };
};

async function once(browser, url) {
  const ref = forcedRef ?? reference();
  const page = await newPage(browser, { viewport: PHONE });
  await page.setCacheEnabled(false);
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluateOnNewDocument(watch);
  await page.goto(url);
  try {
    await page.waitForFunction(() => window.__t.ready && window.__t.live, { timeout: 30000 });
  } catch {}
  const t = await page.evaluate(() => window.__t);
  const s = await page.evaluate(signs, BUILD);
  await page.close();
  return { ...t, ...s, ref };
}

const median = (values) => {
  const v = values.map((x) => (Number.isFinite(x) ? x : Infinity)).sort((a, b) => a - b);
  return Math.round(v[Math.floor(v.length / 2)]);
};
// Like median, but a missing or unusable reading stays NaN (so limits() fails it as slow).
const medianRef = (values) => (values.every(Number.isFinite) ? median(values) : NaN);

// The live -> ready gap counts only loads that have both times; a load missing one is reported on its own.
function summarise(runs) {
  const live = median(runs.map((r) => r.live)), ready = median(runs.map((r) => r.ready));
  const ref = medianRef(runs.map((r) => r.ref)), lim = limits(ref);
  const whole = runs.filter((r) => Number.isFinite(r.live) && Number.isFinite(r.ready));
  const gap = whole.length ? median(whole.map((r) => r.ready - r.live)) : null;
  const missing = runs.flatMap((r, i) => {
    const no = ["live", "ready"].filter((k) => !Number.isFinite(r[k]));
    return no.length ? [`load ${i + 1}: no ${no.join(" or ")} time (the garden never got there, or E34's watcher missed it)`] : [];
  });
  return { runs, live, ready, gap, missing, ref, lim, clockOk: !!lim && live <= lim.live && ready <= lim.ready };
}

// The lost-cut checks, from the loads alone (no clock limits).
function lostCuts(g) {
  const out = [...g.missing];
  if (g.gap !== null && g.gap > MAX_FADE_GAP) out.push(`lost cut: fade (live -> ready ${g.gap} ms, median of ${g.runs.length - g.missing.length} loads with both times; max ${MAX_FADE_GAP}: the fade is longer than spec 007's 0.3 s)`);
  const shaders = g.runs.map((r) => r.shaders);
  if (shaders.some((n) => n === null || n === undefined)) out.push(`no "garden: shader count" mark in some loads (${shaders.join(", ")})`);
  else if (shaders.some((n) => n > MAX_DAY_SHADERS)) out.push(`lost cut: shaders (the day's first frame compiled ${shaders.join(", ")} shaders; max ${MAX_DAY_SHADERS}: a new one is a deliberate change, raised here by its spec)`);
  if (g.runs.some((r) => r.fetch == null || r.idle == null)) out.push(`the 3D code's fetch or the "garden: idle" mark is missing in some loads`);
  else {
    const late = g.runs.filter((r) => r.fetch > r.idle);
    if (late.length) out.push(`lost cut: download (the 3D code started fetching after the "garden: idle" mark in ${late.length} of ${g.runs.length} loads: ${late.map((r) => `${Math.round(r.fetch)} vs idle ${Math.round(r.idle)}`).join(", ")} ms)`);
  }
  return out;
}

async function measure(browser, url) {
  const runs = [];
  let busy = 0; // the busiest single load, in cores of other work
  for (let i = 0; i < RUNS; i++) {
    const a = snap();
    runs.push(await once(browser, url));
    busy = Math.max(busy, busyBetween(a, snap()));
  }
  return { ...summarise(runs), busy };
}

// Control for the calibration: normal and faster keep the written limits, noise up to the dead band
// doesn't stretch them, 1.25x stretches by 1.0625, and over 1.25x or no usable reading fails as slow.
{
  const at = (ref) => { const l = limits(ref); return l ? `${l.live}/${l.ready}` : null; };
  const want = [[140, "800/1400"], [90, "800/1400"], [161, "800/1400"], [175, "850/1488"], [176, null], [NaN, null], [Infinity, null], [0, null]];
  const wrong = want.filter(([ref, w]) => at(ref) !== w);
  if (wrong.length || Number.isFinite(medianRef([120, NaN, 130, 125, 128]))) {
    console.error(`FAIL (E34):\n- control: the calibrated limits are wrong for reference ${wrong.map(([r, w]) => `${r} ms (got ${at(r)}, want ${w})`).join(", ") || "with a missing reading"}, so the check is broken`);
    process.exit(1);
  }
}

// Control for missing times: loads without a live or ready time must be named as such, never as
// "lost cut: fade" (a missing time once made the gap NaN, then Infinity).
{
  const ok = { live: 650, ready: 950, shaders: 7, idle: 80, fetch: 40 };
  const got = lostCuts(summarise([ok, ok, { ...ok, ready: undefined }, { ...ok, live: undefined, ready: undefined }, ok]));
  const named = got.filter((p) => p.startsWith("load ")).length === 2;
  if (!named || got.some((p) => p.startsWith("lost cut"))) {
    console.error(`FAIL (E34):\n- control: two loads missing times weren't named on their own (got: ${got.join("; ") || "nothing"}), so the check is broken`);
    process.exit(1);
  }
}

for (let i = 0; i < 3; i++) reference(); // warm up (JIT)
let applied; // the limits the garden was judged by, for the pass message

await run("E34", async ({ browser, base, problem }) => {
  const before = forced ?? (await busyOverOneSecond());

  const control = await measure(browser, `${base}/__fixtures/slow-garden.html`);
  if (control.clockOk || !Number.isFinite(control.live)) problem(`control: a garden live at 1.5 s and ready at 2 s wasn't caught (live ${control.live}, ready ${control.ready} ms), so the check is broken`);

  const g = await measure(browser, `${base}/?eval`);
  const during = Math.max(control.busy, g.busy);
  const after = forced ?? (await busyOverOneSecond());
  const busy = forced ?? Math.max(before, during, after);
  console.log(`garden (phone, 4x slower CPU, cold, day, median of ${RUNS}): live at ${g.live} ms, ready at ${g.ready} ms, live -> ready ${g.gap} ms; ${busy.toFixed(1)} of ${CORES} cores busy with other work (before ${forced ?? before.toFixed(1)}, busiest load ${forced ?? during.toFixed(1)}, after ${forced ?? after.toFixed(1)}); reference ${g.ref} ms (normal ${REF_MS})${g.lim ? `, limits x${g.lim.scale.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}: live <= ${g.lim.live}, ready <= ${g.lim.ready} ms` : ""}`);
  const failed = () => {
    const names = Object.keys(g.runs[0].phases);
    const parts = names.map((n) => `${n} ${median(g.runs.map((r) => r.phases[n]))}`);
    console.log(`  load phases (median ms; code is when it arrived, the rest how long each took): ${parts.join(", ")}`);
  };
  const bad = (msg) => (problem(msg), (g.failed = true));

  // Missing times and lost cuts: judged whatever the machine's speed.
  for (const p of lostCuts(g)) bad(p);

  // The clock: only judged on a quiet machine.
  if (busy > BUSY) bad(`machine busy (${busy.toFixed(1)} of ${CORES} cores busy): E34's clock limits aren't judged on a busy machine; rerun when it's quiet`);
  else if (!g.lim) bad(`machine slow (${Number.isFinite(g.ref) ? `the reference took ${g.ref} ms, over ${MAX_SLOW}x its normal ${REF_MS}` : "the reference gave no usable reading"}${onBattery() ? "; the machine is on battery" : ""}): E34's clock limits aren't judged on a machine this slow; rerun when it's back to speed${onBattery() ? " (plug it in)" : ""}`);
  else {
    const at = g.lim.scale > 1 ? `, calibrated x${g.lim.scale.toFixed(2)}` : "";
    if (g.live > g.lim.live) bad(`the live island starts showing at ${g.live} ms (max ${g.lim.live}${at})`);
    if (g.ready > g.lim.ready) bad(`the garden is ready at ${g.ready} ms (max ${g.lim.ready}${at})`);
  }
  if (g.failed) failed();
  applied = g.lim;
}, { passMessage: () => `no lost cut (fade gap <= ${MAX_FADE_GAP} ms, <= ${MAX_DAY_SHADERS} day shaders, 3D code fetched before idle); live by ${applied.live} ms and ready by ${applied.ready} ms (x${+applied.scale.toFixed(4)} for a reference of ${Math.round(applied.ratio * REF_MS)} ms; phone, 4x slower CPU, cold, median of ${RUNS}); controls caught` });
