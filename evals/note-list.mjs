// E26: every plant on the home list shows its stage's plant icon (spec 004; spec 015 made the
// list one entry per plant; the notes are on the plant's page). Run after `npm run build`.
// On the homepage: one `li.plant-entry` per plant in src/content/plants; each has a plant icon
// (.plant[data-stage]) whose stage matches the plant's, hidden from screen readers (the stage is
// written as text); the Notes heading is in Jost. (The count line and the no-note-links
// check are E78's.)
// Control: the number of plants read from src/content/plants is above 0.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { LAPTOP, newPage, run } from "./lib/browser.mjs";

const DIR = "src/content/plants";
const plants = (existsSync(DIR) ? readdirSync(DIR) : []).filter((f) => f.endsWith(".md") && !f.startsWith("__eval")).map((f) => {
  const fm = readFileSync(`${DIR}/${f}`, "utf8").split("---")[1] ?? "";
  return { slug: f.replace(/\.md$/, ""), stage: fm.match(/^stage:\s*"?(\w+)"?/m)?.[1] };
});

await run("E26", async ({ browser, base, problem }) => {
  if (plants.length === 0) return problem(`control: no plants found in ${DIR}`);
  const page = await newPage(browser, { viewport: LAPTOP });
  await page.goto(`${base}/`);
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(() => ({
    items: [...document.querySelectorAll(".note-list > li.plant-entry")].map((li) => ({
      href: li.querySelector("a.plant-link")?.getAttribute("href"),
      icon: li.querySelector(".plant[data-stage] svg") ? li.querySelector(".plant").dataset.stage : null,
      iconHidden: li.querySelector(".plant")?.getAttribute("aria-hidden") === "true",
    })),
    headingFont: getComputedStyle(document.getElementById("notes-heading")).fontFamily,
  }));
  if (r.items.length !== plants.length) problem(`${r.items.length} plant entries for ${plants.length} plants`);
  for (const p of plants) {
    const item = r.items.find((i) => i.href === `/plants/${p.slug}/`);
    if (!item) { problem(`${p.slug}: not in the list`); continue; }
    if (item.icon !== p.stage) problem(`${p.slug}: plant icon is "${item.icon}", plant stage is "${p.stage}"`);
    else if (!item.iconHidden) problem(`${p.slug}: the plant icon isn't hidden from screen readers (the stage is written as text)`);
  }
  if (!/jost/i.test(r.headingFont)) problem(`the Notes heading isn't in Jost (${r.headingFont})`);
}, { passMessage: `${plants.length} plant(s), each with its stage's plant icon; Jost heading; control found plants` });
