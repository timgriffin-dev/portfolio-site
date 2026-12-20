// E17: the garden poster is current and lines up with the live garden. Run after `npm run build`.
// - public/garden/poster.json's fingerprint matches what the poster is drawn from today (scene
//   code, garden box, plants' and notes' frontmatter, Three.js version). If not: npm run garden:poster.
// - All four posters are in dist/ and each is at most 60 KB.
// - On laptop and phone, by day and night, the poster (seen with WebGL off) and the live garden's
//   first frame (?eval&still, so it doesn't turn) differ on at most 5% of pixels (WebP and scaling blur fine grass by about 3%), so the
//   swap from poster to live scene doesn't jump.
// Controls: adding a note, or a plant, changes the fingerprint; the day poster compared with the night
// garden must read as different.
import { existsSync, readFileSync, statSync } from "node:fs";
import { posterInputs } from "../scripts/poster-inputs.mjs";
import { LAPTOP, PHONE, diffShare, grab, launch, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MAX_KB = 60;
const MAX_DIFF = 0.05;
const pct = (d) => `${(d * 100).toFixed(1)}%`;

await run("E17", async ({ browser, base, problem }) => {
  const now = posterInputs();
  const made = existsSync("public/garden/poster.json") ? JSON.parse(readFileSync("public/garden/poster.json", "utf8")).inputs : null;
  if (made !== now) problem(`the poster is stale (made from ${made ?? "nothing"}, now ${now}): run npm run build && npm run garden:poster`);
  if (posterInputs([["src/content/notes/__eval-extra.md", "---\ntitle: x\nstage: seed\nplant: battleship-lite\n---\n"]]) === now)
    problem("control: adding a note didn't change the fingerprint");
  if (posterInputs([["src/content/plants/__eval-extra.md", "---\ntitle: x\nstage: seed\n---\n"]]) === now)
    problem("control: adding a plant didn't change the fingerprint");

  for (const size of ["wide", "narrow"])
    for (const scheme of ["light", "dark"]) {
      const f = `dist/garden/poster-${size}-${scheme}.webp`;
      if (!existsSync(f)) { problem(`${f} is missing`); continue; }
      const kb = statSync(f).size / 1024;
      if (kb > MAX_KB) problem(`${f} is ${kb.toFixed(1)} KB (max ${MAX_KB})`);
    }

  const gl = await launch({ webgl: true });
  try {
    for (const [name, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
      const shots = {};
      for (const scheme of ["light", "dark"]) {
        const still = await newPage(browser, { viewport, scheme });
        await still.goto(`${base}/`);
        await still.waitForFunction(() => document.querySelector(".garden-poster img")?.complete);
        const poster = await grab(still, "#garden");
        await still.close();
        const live = await newPage(gl, { viewport, scheme });
        await live.goto(`${base}/?eval&still`);
        if (!(await waitForGarden(live))) { problem(`${name} ${scheme}: the live garden never got ready`); await live.close(); continue; }
        const frame = await grab(live, "#garden");
        await live.close();
        shots[scheme] = { poster, frame };
        const d = diffShare(poster, frame);
        console.log(`${name} ${scheme}: poster vs live first frame differ on ${pct(d)}`);
        if (d > MAX_DIFF) problem(`${name} ${scheme}: the poster doesn't match the live garden (${pct(d)} differ, max ${pct(MAX_DIFF)})`);
      }
      if (shots.light && shots.dark) {
        const d = diffShare(shots.light.poster, shots.dark.frame);
        if (d <= MAX_DIFF) problem(`${name} control: day poster vs night garden read as matching (${pct(d)})`);
      }
    }
  } finally {
    await gl.close();
  }
}, { webgl: false, passMessage: "the poster is current, small, and matches the live garden's first frame; controls caught" });
