// E36 (spec 008, #18): a cloud pulled and held for 1.25 s or longer always lets the birds out.
// Run after `npm run build`.
// - Laptop (mouse), ?eval&seed=7: 40 pulls each held 1.3 s by the page's clock -> 40 flocks.
// - Phone (touch): 10 such holds -> 10 flocks.
// Controls:
// - Pulls held 1.0 s (under the line) don't all let birds out (20 tries; at 1 in 5, about 4 do),
//   so the rule isn't really "any pull" or a lower line.
// - Tapping empty sky lets none out.
// - With reduce motion, a 1.3 s hold lets none out (no birds ever with reduce motion).
// Counts flocks with state().launches/pulls (spec 008); without them (today) it watches for birds
// in the air and stops at the first hold that let none out.
import { LAPTOP, PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";
import { counts, pickCloud, pull, sawFlock, state, wait } from "./lib/sky.mjs";

const LONG = 1300, UNDER = 1000;

// Holds `n` clouds for `ms` each; returns { flocks, tries, presses: [ms...] }. Stops early at the
// first quiet one when `stopOnQuiet` (the hold rule's failure needs no more tries).
async function holds(page, box, n, ms, { touch = false, stopOnQuiet = false } = {}) {
  let flocks = 0, tries = 0;
  const presses = [];
  // Until `n` holds land on a cloud: a press that misses (a cloud drifting away under the pointer)
  // isn't a try and doesn't use one up (up to 10 misses).
  for (let misses = 0; tries < n && misses < 10; ) {
    const c = await pickCloud(page, box);
    if (!c) break;
    const before = await counts(page);
    presses.push(await pull(page, c, ms, { touch }));
    tries++;
    let out;
    if (before) {
      await wait(150);
      const after = await counts(page);
      if (after.pulls === before.pulls) { tries--; presses.pop(); misses++; continue; } // missed the cloud: not a try
      out = after.launches > before.launches;
    } else out = await sawFlock(page);
    if (out) flocks++;
    else if (stopOnQuiet) break;
    await wait(300);
  }
  return { flocks, tries, presses };
}

await run("E36", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/?eval&seed=7`);
  if (!(await waitForGarden(page))) return problem("laptop: the garden never got ready");
  const box = await (await page.$("#garden")).boundingBox();
  if (!(await counts(page))) console.log("no state().launches/pulls yet: watching for birds instead");

  // Control: empty sky.
  const b0 = await counts(page);
  await page.mouse.click(box.x + 10, box.y + box.height - 10);
  await wait(300);
  if (b0 ? (await counts(page)).launches > b0.launches : (await state(page)).birds > 0) problem("control: tapping empty sky let birds out");

  const long = await holds(page, box, 40, LONG, { stopOnQuiet: true });
  console.log(`laptop: ${long.flocks} of ${long.tries} holds of ${LONG} ms let birds out (presses ${Math.min(...long.presses)}-${Math.max(...long.presses)} ms)`);
  if (long.presses.some((p) => p < 1250)) problem(`laptop: a hold measured under 1,250 ms in the page (${Math.min(...long.presses)} ms), so the eval held too briefly`);
  if (long.tries < 40 && long.flocks === long.tries) problem(`laptop: only ${long.tries} holds landed on a cloud (need 40)`);
  if (long.flocks < long.tries) problem(`laptop: hold ${long.tries} of ${LONG} ms let no birds out (${long.flocks} of ${long.tries} did)`);

  const under = await holds(page, box, 20, UNDER);
  console.log(`laptop control: ${under.flocks} of ${under.tries} pulls of ${UNDER} ms let birds out`);
  if (under.tries < 20) problem(`control: only ${under.tries} of 20 short holds landed on a cloud`);
  else if (under.flocks >= under.tries) problem(`control: every ${UNDER} ms pull let birds out, so the 1.25 s line isn't what decides`);
  await page.close();

  const phone = await newPage(browser, { viewport: PHONE });
  await phone.goto(`${base}/?eval&seed=7`);
  if (!(await waitForGarden(phone))) problem("phone: the garden never got ready");
  else {
    const pbox = await (await phone.$("#garden")).boundingBox();
    const p = await holds(phone, pbox, 10, LONG, { touch: true, stopOnQuiet: true });
    console.log(`phone: ${p.flocks} of ${p.tries} holds of ${LONG} ms let birds out`);
    if (p.tries < 10 && p.flocks === p.tries) problem(`phone: only ${p.tries} holds landed on a cloud (need 10)`);
    if (p.flocks < p.tries) problem(`phone: hold ${p.tries} of ${LONG} ms let no birds out (${p.flocks} of ${p.tries} did)`);
  }
  await phone.close();

  const still = await newPage(browser, { viewport: LAPTOP, reducedMotion: true });
  await still.goto(`${base}/?eval&seed=7`);
  if (!(await waitForGarden(still))) problem("reduce motion: the garden never got ready");
  else {
    const sbox = await (await still.$("#garden")).boundingBox();
    const s = await holds(still, sbox, 3, LONG);
    console.log(`reduce motion: ${s.flocks} of ${s.tries} holds let birds out`);
    if (s.tries < 1) problem("reduce motion: no hold landed on a cloud");
    if (s.flocks > 0) problem(`reduce motion: a ${LONG} ms hold let birds out`);
  }
}, { passMessage: "every hold of 1.3 s let birds out (40 laptop, 10 phone); 1.0 s pulls only sometimes; none from empty sky or with reduce motion" });
