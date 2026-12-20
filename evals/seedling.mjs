// E12: Some Lights On shows as a covered seedling. Run after `npm run build`.
// - The garden has exactly one covered plant. Hovering it shows "Some Lights On" and "coming soon";
//   clicking it goes nowhere.
// - No file in dist/ links to its private repo.
// Control: the same dist/ search finds a link we know is there (/notes/battleship-lite/).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { LAPTOP, newPage, run, waitForGarden } from "./lib/browser.mjs";
import { privateRepoLink } from "./lib/private-repo.mjs";

const files = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))
  .filter((f) => /\.(html|js|xml|txt|json|css)$/.test(f));
const filesContaining = (re) => files("dist").filter((f) => re.test(readFileSync(f, "utf8")));

await run("E12", async ({ browser, base, problem }) => {
  if (filesContaining(/\/notes\/battleship-lite\//).length === 0) problem("control: the dist/ search can't find /notes/battleship-lite/, so it's broken");
  const leaks = filesContaining(privateRepoLink());
  if (leaks.length) problem(`links to the private repo in: ${leaks.join(", ")}`);

  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/?eval`);
  if (!(await waitForGarden(page))) return problem('#garden never reached data-state="ready"');
  const covered = ((await page.evaluate(() => window.__garden?.plants?.() ?? null)) ?? []).filter((p) => p.covered);
  if (covered.length !== 1) return problem(`${covered.length} covered plants (need exactly 1)`);
  const s = covered[0];
  await page.mouse.move(s.x, s.y);
  await new Promise((r) => setTimeout(r, 400));
  const text = (await page.evaluate(() => document.querySelector("#garden-label")?.textContent ?? "")).toLowerCase();
  if (!text.includes("some lights on") || !text.includes("coming soon")) problem(`hover label "${text}" lacks "Some Lights On" or "coming soon"`);
  const before = page.url();
  await page.mouse.click(s.x, s.y);
  await new Promise((r) => setTimeout(r, 1000));
  if (page.url() !== before) problem(`clicking the covered seedling navigated to ${page.url()}`);
}, { passMessage: "one covered seedling labelled Some Lights On / coming soon, no click-through, no repo link; control search works" });
