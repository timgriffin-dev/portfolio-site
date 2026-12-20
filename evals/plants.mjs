// E10: the garden's plants come in four kinds, one per stage. Run after `npm run build`.
// Spec 015 moved "one 3D plant per plant, hover label, click opens it" to E80
// (evals/notes-index.mjs garden); this keeps the rest:
// - A fixture build with one plant per stage (evals/fixtures/stage-plants/) shows four
//   different plant kinds.
// Control: hovering and clicking empty sky shows no label and goes nowhere.
import { spawnSync } from "node:child_process";
import { copyFileSync, rmSync } from "node:fs";
import { LAPTOP, newPage, run, serve, waitForGarden } from "./lib/browser.mjs";

const PLANTS_DIR = "src/content/plants";

const plantsOf = (page) => page.evaluate(() => window.__garden?.plants?.() ?? null);
const label = (page) => page.evaluate(() => {
  const l = document.querySelector("#garden-label");
  if (!l) return null;
  const r = l.getBoundingClientRect();
  return r.width > 0 && getComputedStyle(l).visibility !== "hidden" && getComputedStyle(l).display !== "none" ? l.textContent : "";
});

await run("E10", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/?eval`);
  if (!(await waitForGarden(page))) return problem('#garden never reached data-state="ready"');
  if (!(await plantsOf(page))) return problem("window.__garden.plants() isn't available with ?eval");

  // Control: empty sky (top-left corner of the canvas) shows no label and doesn't navigate.
  const box = await (await page.$("#garden canvas")).boundingBox();
  await page.mouse.move(box.x + 8, box.y + 8);
  await new Promise((r) => setTimeout(r, 300));
  if (await label(page)) problem("control: hovering empty sky shows a label");
  const before = page.url();
  await page.mouse.click(box.x + 8, box.y + 8);
  await new Promise((r) => setTimeout(r, 1000));
  if (page.url() !== before) problem(`control: clicking empty sky navigated to ${page.url()}`);
  await page.close();

  // Four stages -> four kinds, from a separate build with one fixture plant per stage.
  const outDir = ".eval-dist-stages";
  const stages = ["seed", "sprout", "budding", "evergreen"];
  for (const s of stages) copyFileSync(`evals/fixtures/stage-plants/${s}.md`, `${PLANTS_DIR}/__eval-stage-${s}.md`);
  let b;
  try {
    b = spawnSync("npx", ["astro", "build", "--outDir", outDir], { encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } });
  } finally {
    for (const s of stages) rmSync(`${PLANTS_DIR}/__eval-stage-${s}.md`, { force: true });
  }
  if (b.status !== 0) return problem(`fixture build failed:\n${(b.stdout + b.stderr).split("\n").slice(-10).join("\n")}`);
  const srv = await serve(outDir);
  try {
    const fp = await newPage(browser, { viewport: LAPTOP });
    await fp.goto(`${srv.url}/?eval`);
    if (!(await waitForGarden(fp))) return problem("fixture build: garden never ready");
    const kinds = {};
    for (const s of stages) kinds[s] = (await plantsOf(fp))?.find((p) => p.slug === `__eval-stage-${s}`)?.kind;
    console.log("kinds by stage:", JSON.stringify(kinds));
    if (stages.some((s) => !kinds[s])) problem(`fixture build: a stage has no plant (${JSON.stringify(kinds)})`);
    else if (new Set(Object.values(kinds)).size !== 4) problem(`fixture build: stages share plant kinds (${JSON.stringify(kinds)})`);
  } finally {
    srv.close();
    rmSync(outDir, { recursive: true, force: true });
  }
}, { passMessage: "four stages give four kinds of plant; empty-sky control caught (one plant per plant: E80)" });
