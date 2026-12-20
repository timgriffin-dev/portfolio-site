// E37 (spec 008, #18): a short pull lets the birds out about 1 time in 5. Run after `npm run build`.
// With ?eval&seed=S (eval-only: the garden's luck comes from a seeded generator instead of
// Math.random), 100 short pulls (about 0.15 s) on each of seeds 1, 2 and 3:
// - over all 300, 14%-27% let birds out (1 in 5 = 20%; 300 tries put a fair 20% inside that
//   about 99.7% of the time, and the fixed seeds make the result the same on every run);
// - each seed's 100 within 8%-34%.
// Controls:
// - The seed is in effect: seed 1 run again gives the same flock-or-not sequence for its first 30.
// - The counter can see flocks: 2 holds of 1.3 s on seed 1 add 2 (E36's rule).
// Counts with state().launches/pulls (spec 008). Without them (today) it does 20 pulls with
// Math.random, watching for birds, to report today's rate, and fails.
import { LAPTOP, newPage, run, waitForGarden } from "./lib/browser.mjs";
import { counts, pickCloud, pull, sawFlock, wait } from "./lib/sky.mjs";

const SHORT = 150, N = 100, SEEDS = [1, 2, 3];
const LOW = 0.14, HIGH = 0.27, EACH_LOW = 0.08, EACH_HIGH = 0.34;

// `n` landed pulls of `ms`; returns the flock-or-not sequence.
async function pulls(page, box, n, ms) {
  const seq = [];
  for (let misses = 0; seq.length < n && misses < 30; ) {
    const c = await pickCloud(page, box);
    if (!c) { await wait(500); misses++; continue; }
    const before = await counts(page);
    await pull(page, c, ms);
    await wait(60);
    const after = await counts(page);
    if (after.pulls === before.pulls) { misses++; continue; }
    seq.push(after.launches > before.launches ? 1 : 0);
  }
  return seq;
}

async function open(browser, base, seed) {
  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/?eval${seed ? `&seed=${seed}` : ""}`);
  if (!(await waitForGarden(page))) return {};
  return { page, box: await (await page.$("#garden")).boundingBox() };
}

await run("E37", async ({ browser, base, problem }) => {
  const first = await open(browser, base, 1);
  if (!first.page) return problem("the garden never got ready");
  if (!(await counts(first.page))) {
    problem("no state().launches/pulls hooks, so short pulls can't be counted with a fixed seed");
    let flocks = 0, tries = 0;
    for (; tries < 20; tries++) {
      const c = await pickCloud(first.page, first.box);
      if (!c) break;
      await pull(first.page, c, SHORT);
      if (await sawFlock(first.page)) flocks++;
    }
    console.log(`today (Math.random): ${flocks} of ${tries} short pulls let birds out`);
    if (tries && flocks / tries > HIGH) problem(`today ${flocks} of ${tries} short pulls let birds out (${Math.round((100 * flocks) / tries)}%), over ${HIGH * 100}%`);
    return;
  }
  await first.page.close();

  let total = 0, all = 0;
  const seqs = {};
  for (const seed of SEEDS) {
    const { page, box } = await open(browser, base, seed);
    if (!page) { problem(`seed ${seed}: the garden never got ready`); continue; }
    const seq = await pulls(page, box, N, SHORT);
    seqs[seed] = seq;
    const k = seq.reduce((a, b) => a + b, 0);
    console.log(`seed ${seed}: ${k} of ${seq.length} short pulls let birds out`);
    if (seq.length < N) problem(`seed ${seed}: only ${seq.length} of ${N} pulls landed on a cloud`);
    else if (k / N < EACH_LOW || k / N > EACH_HIGH) problem(`seed ${seed}: ${k}% let birds out (want ${EACH_LOW * 100}-${EACH_HIGH * 100}%)`);
    total += k; all += seq.length;
    if (seed === 1) {
      const before = await counts(page);
      for (let i = 0; i < 2; i++) { const c = await pickCloud(page, box); if (c) await pull(page, c, 1300); await wait(300); }
      const after = await counts(page);
      if (after.launches - before.launches !== 2) problem(`control: 2 holds of 1.3 s added ${after.launches - before.launches} flocks, not 2`);
    }
    await page.close();
  }
  const rate = all ? total / all : 0;
  console.log(`all: ${total} of ${all} (${(rate * 100).toFixed(1)}%)`);
  if (rate < LOW || rate > HIGH) problem(`${(rate * 100).toFixed(1)}% of short pulls let birds out (want ${LOW * 100}-${HIGH * 100}%)`);

  const again = await open(browser, base, 1);
  if (again.page && seqs[1]) {
    const seq = await pulls(again.page, again.box, 30, SHORT);
    if (seq.join("") !== seqs[1].slice(0, 30).join("")) problem(`control: seed 1 gave a different sequence the second time (${seq.join("")} vs ${seqs[1].slice(0, 30).join("")}), so the seed isn't in effect`);
  }
}, { passMessage: "short pulls let birds out 14-27% of the time over 300 seeded tries; seed repeats; holds counted" });
