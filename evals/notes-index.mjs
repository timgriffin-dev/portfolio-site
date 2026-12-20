// Evals E76-E85 for specs/015-notes-index.md: plants hold notes; the island, each plant's page
// and /notes/ are tables of contents. One mode per eval: node evals/notes-index.mjs <mode>.
// All but `schema` and `content` run after `npm run build`.
//
// The contract (spec 015):
// - src/content/plants/<plant>.md: title, description, stage, date (+ optional updated, repos).
//   Every note's frontmatter names its plant: `plant: <plant>`. A missing or unknown plant fails
//   the build, naming `plant`.
// - /plants/<plant>/: <h1> the plant's title; `.stage` with the plant's stage; the description;
//   a <nav> labelled "Contents" holding <ol class="plant-notes">, one <li> per note, oldest first,
//   each with <a href="/notes/<note>/">, a <time datetime> and the note's stage.
// - Home: `ul.note-list` holds one `li.plant-entry` per plant (no covered ones), each with
//   `a.plant-link` to /plants/<plant>/, the plant's PlantIcon and its `.stage`. No link to a
//   single note anywhere on home. `.note-count` says "N plants · M notes".
//   A link to /notes/. All of it in the HTML, with no JavaScript.
// - Garden (?eval): window.__garden.plants() gives one open plant per plant, with
//   href /plants/<plant>/, the plant's stage and `notes` (how many); the hover label shows the
//   title, the stage and "N note(s)".
// - /notes/: every note once in `#by-date` (newest first) with its <time>, a link to its plant
//   and a link per tag to /notes/#tag-<tag>; `#by-tag` has an element id="tag-<tag>" for every
//   tag, followed by links to exactly the notes with that tag.
// - Note pages: `.note-plant a` to /plants/<plant>/, and a link per tag to /notes/#tag-<tag>.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
// The browser helpers load only for the modes that need them (`schema` and `content` run without
// npm ci's browser packages).
const { LAPTOP, launch, newPage, run, serve, waitForGarden } = ["schema", "content"].includes(process.argv[2])
  ? {} : await import("./lib/browser.mjs");

const mode = process.argv[2];
const NOTES = "src/content/notes";
const PLANTS = "src/content/plants";

// Frontmatter, enough for these files: one-line scalars and [a, b] lists.
function frontmatter(file) {
  const fm = readFileSync(file, "utf8").split("---")[1] ?? "";
  const get = (k) => {
    const v = fm.match(new RegExp(`^${k}:\\s*(.*?)\\s*$`, "m"))?.[1];
    if (v == null) return undefined;
    if (v.startsWith("[")) return v.slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    return v.replace(/^"((?:[^"\\]|\\.)*)"$/, "$1").replace(/^'(.*)'$/, "$1").replace(/\\"/g, '"');
  };
  return get;
}
const mdIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md") && !f.startsWith("__eval")) : []);
const notes = mdIn(NOTES).map((f) => {
  const g = frontmatter(`${NOTES}/${f}`);
  return { slug: f.replace(/\.md$/, ""), title: g("title"), stage: g("stage"), date: g("date"), plant: g("plant"), tags: g("tags") ?? [] };
});
const plants = mdIn(PLANTS).map((f) => {
  const g = frontmatter(`${PLANTS}/${f}`);
  return { slug: f.replace(/\.md$/, ""), title: g("title"), stage: g("stage"), description: g("description") };
});
const notesOf = (p) => notes.filter((n) => n.plant === p.slug).sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug));

const problems = [];
const problem = (p) => problems.push(p);
function finish(name, passMessage) {
  if (problems.length) {
    console.error(`FAIL (${name}):\n- ` + problems.join("\n- "));
    process.exit(1);
  }
  console.log(`PASS (${name}): ${passMessage}`);
  process.exit(0);
}
// Plants must exist for most checks; this is also the control that the folder is read.
function needPlants(name) {
  if (notes.length === 0) problem("control: no notes found in src/content/notes");
  if (plants.length === 0) problem(`no plants: ${PLANTS}/ is missing or empty`);
  if (problems.length) finish(name);
}
const html = (path) => {
  const f = `dist${path}index.html`;
  return existsSync(f) ? readFileSync(f, "utf8") : null;
};

// ---------------------------------------------------------------- E76: the content model
if (mode === "schema") {
  const build = () => spawnSync("npx", ["astro", "build"], { encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } });
  const tail = (r) => (r.stdout + r.stderr).split("\n").slice(-12).join("\n");
  if (plants.length === 0) problem(`${PLANTS}/ is missing or empty`);
  for (const n of notes) {
    if (!n.plant) problem(`${n.slug}: no \`plant:\` in its frontmatter`);
    else if (!plants.some((p) => p.slug === n.plant)) problem(`${n.slug}: plant "${n.plant}" has no file in ${PLANTS}/`);
  }
  // The copies' names, titles and bodies never say "plant", so only the real error can match:
  // ours for an unknown plant (src/lib/plants.ts), zod's for a missing field.
  for (const [fixture, copy, what, error] of [
    ["unknown-plant.md", "__eval-e76-a.md", "a note naming a plant that doesn't exist", /plant "no-such-plant" has no file/],
    ["no-plant.md", "__eval-e76-b.md", "a note with no plant", /plant: (?:Did not match union|Required)/],
  ]) {
    const at = `${NOTES}/${copy}`;
    copyFileSync(`evals/fixtures/${fixture}`, at);
    let r;
    try { r = build(); } finally { rmSync(at, { force: true }); }
    if (r.status === 0) problem(`the build passed with ${what}`);
    else if (!error.test((r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, "").replace(/\*\*/g, ""))) problem(`the build failed with ${what}, but not with the \`plant\` error (${error}):\n${tail(r)}`);
  }
  // Control, last, so dist/ is left from the real content: the build passes without the fixtures.
  const control = build();
  if (control.status !== 0) problem(`control: the real build fails:\n${tail(control)}`);
  finish("E76", `${plants.length} plants, every note names one; an unknown plant and a missing plant each fail the build naming \`plant\`; control build passes`);
}

// ---------------------------------------------------------------- E77: plant pages
if (mode === "plant-pages") {
  needPlants("E77");
  const sitemap = (existsSync("dist") ? readdirSync("dist") : []).filter((f) => /^sitemap.*\.xml$/.test(f)).map((f) => readFileSync(`dist/${f}`, "utf8")).join("\n");
  await run("E77", async ({ browser, base, problem }) => {
    for (const p of plants) {
      const url = `/plants/${p.slug}/`;
      if (!html(url)) { problem(`${url}: dist${url}index.html missing`); continue; }
      if (!sitemap.includes(`https://timgriffin.dev${url}`)) problem(`${url}: not in the sitemap`);
      const page = await newPage(browser);
      await page.goto(`${base}${url}`);
      const r = await page.evaluate(() => {
        const nav = [...document.querySelectorAll("nav")].find((n) => /contents/i.test(n.getAttribute("aria-label") ?? "") ||
          /contents/i.test(document.getElementById(n.getAttribute("aria-labelledby") ?? "")?.textContent ?? ""));
        return {
          h1: document.querySelector("h1")?.textContent.trim(),
          title: document.title,
          stage: document.querySelector(".stage")?.textContent.trim().toLowerCase(),
          text: document.querySelector("main")?.innerText ?? "",
          canonical: document.querySelector('link[rel="canonical"]')?.href,
          og: !!document.querySelector('meta[property="og:title"]'),
          items: nav ? [...nav.querySelectorAll("ol.plant-notes > li")].map((li) => ({
            href: li.querySelector("a")?.getAttribute("href"), time: li.querySelector("time")?.getAttribute("datetime"), text: li.textContent.toLowerCase(),
          })) : null,
        };
      });
      if (r.h1 !== p.title) problem(`${url}: <h1> is "${r.h1}", want "${p.title}"`);
      if (!r.title.includes(p.title)) problem(`${url}: <title> "${r.title}" lacks the plant's title`);
      if (r.stage !== p.stage) problem(`${url}: stage shows "${r.stage}", want "${p.stage}"`);
      if (p.description && !r.text.includes(p.description)) problem(`${url}: the description isn't shown`);
      if (!r.canonical?.endsWith(url) || !r.og) problem(`${url}: no canonical URL or Open Graph title`);
      if (!r.items) { problem(`${url}: no <nav> labelled Contents`); continue; }
      const want = notesOf(p).map((n) => `/notes/${n.slug}/`);
      const got = r.items.map((i) => i.href);
      if (JSON.stringify(got) !== JSON.stringify(want)) problem(`${url}: contents ${JSON.stringify(got)}, want oldest first ${JSON.stringify(want)}`);
      for (const [i, n] of notesOf(p).entries()) {
        const it = r.items[i];
        if (!it) continue;
        if (!it.time?.startsWith(n.date)) problem(`${url}: ${n.slug} has <time datetime="${it.time}">, want ${n.date}`);
        if (!it.text.includes(n.stage)) problem(`${url}: ${n.slug}'s entry doesn't say its stage (${n.stage})`);
      }
      await page.close();
    }
  }, { passMessage: `${plants.length} plant pages, each with title, stage, description, SEO tags, sitemap entry and its notes oldest first` });
}

// ---------------------------------------------------------------- E78: the island's table of contents
if (mode === "home-toc") {
  needPlants("E78");
  await run("E78", async ({ browser, base, problem }) => {
    const page = await newPage(browser);
    await page.goto(`${base}/`);
    const r = await page.evaluate(() => ({
      entries: [...document.querySelectorAll("ul.note-list > li.plant-entry")].map((li) => ({
        href: li.querySelector("a.plant-link")?.getAttribute("href"),
        icon: li.querySelector(".plant[data-stage]")?.dataset.stage,
        stage: li.querySelector(".stage")?.textContent.trim().toLowerCase(),
      })),
      noteLinks: [...document.querySelectorAll('a[href^="/notes/"]')].map((a) => a.getAttribute("href")).filter((h) => h !== "/notes/"),
      count: document.querySelector(".note-count")?.textContent.replace(/\s+/g, " ").trim(),
      allNotes: [...document.querySelectorAll('main a[href="/notes/"]')].length,
    }));
    if (r.entries.length !== plants.length) problem(`${r.entries.length} plant entries in the home list, want ${plants.length}`);
    for (const p of plants) {
      const e = r.entries.find((x) => x.href === `/plants/${p.slug}/`);
      if (!e) { problem(`${p.slug}: no entry linking /plants/${p.slug}/`); continue; }
      if (e.icon !== p.stage || e.stage !== p.stage) problem(`${p.slug}: icon "${e.icon}" / stage "${e.stage}", want "${p.stage}"`);
    }
    if (r.noteLinks.length) problem(`the homepage links single notes (they belong on the plant's page): ${r.noteLinks.join(", ")}`);
    if (r.entries.some((e) => /some-lights-on/.test(e.href ?? "")))
      problem("Some Lights On has an entry with a link (it stays a covered seedling)");
    const want = `${plants.length} plant${plants.length === 1 ? "" : "s"} · ${notes.length} note${notes.length === 1 ? "" : "s"}`;
    if (r.count !== want) problem(`the count line says "${r.count}", want "${want}"`);
    if (r.allNotes === 0) problem("no link to /notes/ on the homepage");
  }, { passMessage: `${plants.length} plant entries with stage and icon, no single-note links; count line right; links /notes/` });
}

// ---------------------------------------------------------------- E79: without 3D, by keyboard
if (mode === "no-3d") {
  needPlants("E79");
  const want = [...plants.map((p) => `/plants/${p.slug}/`), "/notes/"];
  await run("E79", async ({ browser, base, problem }) => {
    const page = await newPage(browser);
    await page.setJavaScriptEnabled(false);
    await page.goto(`${base}/`);
    const hrefs = await page.evaluate(() => [...document.querySelectorAll("main a")].map((a) => a.getAttribute("href")));
    for (const h of want) if (!hrefs.includes(h)) problem(`with JavaScript off, the homepage has no link to ${h}`);
    await page.close();

    const kb = await newPage(browser);
    await kb.goto(`${base}/`);
    const reached = new Set();
    let unringed = [], gardenFocused = false;
    for (let i = 0; i < 80; i++) {
      await kb.keyboard.press("Tab");
      const f = await kb.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body) return null;
        const s = getComputedStyle(a);
        return { href: a.getAttribute("href"), inGarden: !!a.closest("#garden"), ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" };
      });
      if (!f) continue;
      if (f.inGarden) gardenFocused = true;
      if (f.href) { reached.add(f.href); if (!f.ring) unringed.push(f.href); }
    }
    if (reached.size === 0) problem("control: Tab never reached a link");
    for (const h of want) if (!reached.has(h)) problem(`Tab never reaches ${h}`);
    unringed = [...new Set(unringed)].filter((h) => want.includes(h));
    if (unringed.length) problem(`no visible focus ring on: ${unringed.join(", ")}`);
    if (gardenFocused) problem("Tab lands inside the garden box (it's decorative; the list is the way in)");
  }, { passMessage: `every plant and /notes/ link is in the HTML with JavaScript off and reached by Tab with a focus ring; control: Tab reaches links` });
}

// ---------------------------------------------------------------- E80: one 3D plant per plant
if (mode === "garden") {
  needPlants("E80");
  await run("E80", async ({ browser, base, problem }) => {
    const page = await newPage(browser, { viewport: LAPTOP });
    await page.goto(`${base}/?eval`);
    if (!(await waitForGarden(page))) return problem('#garden never reached data-state="ready"');
    const all = await page.evaluate(() => window.__garden?.plants?.() ?? null);
    if (!all) return problem("window.__garden.plants() isn't available with ?eval");
    const open = all.filter((p) => !p.covered);
    if (!all.some((p) => p.covered)) problem("control: the covered Some Lights On seedling is missing");
    if (open.length !== plants.length) problem(`${open.length} open 3D plants, want one per plant (${plants.length}), not one per note (${notes.length})`);
    for (const p of plants) {
      const g = open.filter((x) => x.slug === p.slug);
      if (g.length !== 1) { problem(`${p.slug}: ${g.length} 3D plants (need exactly 1)`); continue; }
      const [x] = g, n = notesOf(p).length;
      if (x.stage !== p.stage) problem(`${p.slug}: 3D stage ${x.stage}, plant's stage ${p.stage}`);
      if (x.href !== `/plants/${p.slug}/`) problem(`${p.slug}: href ${x.href}, want /plants/${p.slug}/`);
      if (x.notes !== n) problem(`${p.slug}: plants() says ${x.notes} notes, want ${n}`);
      await page.mouse.move(x.x, x.y);
      await new Promise((r) => setTimeout(r, 400));
      const label = await page.evaluate(() => { const l = document.querySelector("#garden-label"); return l && !l.hidden ? l.textContent : ""; });
      const noteWord = `${n} note${n === 1 ? "" : "s"}`;
      if (!label.includes(p.title) || !label.toLowerCase().includes(p.stage) || !label.includes(noteWord))
        problem(`${p.slug}: hover label "${label}" lacks title, stage or "${noteWord}"`);
      // Up to 3 tries: the paper plane can fly under the pointer at the moment of the click, and
      // a click on the plane is a trick, not the plant (a broken click fails all three).
      for (let t = 0; t < 3 && new URL(page.url()).pathname !== `/plants/${p.slug}/`; t++) {
        if (t) { await page.mouse.move(x.x + 1, x.y); await new Promise((r) => setTimeout(r, 600)); }
        await Promise.all([page.waitForNavigation({ timeout: 5000 }).catch(() => {}), page.mouse.click(x.x, x.y)]);
      }
      if (new URL(page.url()).pathname !== `/plants/${p.slug}/`) problem(`${p.slug}: click went to ${page.url()}`);
      await page.goto(`${base}/?eval`);
      await waitForGarden(page);
    }
  }, { passMessage: `one 3D plant per plant with its stage and note count; hover and click open the plant's page; control: the covered seedling is there` });
}

// ---------------------------------------------------------------- E81: /notes/ by date and tag
if (mode === "notes-index") {
  needPlants("E81");
  const tags = [...new Set(notes.flatMap((n) => n.tags))].sort();
  if (tags.length === 0) problem("control: no note has tags");
  if (problems.length) finish("E81");
  await run("E81", async ({ browser, base, problem }) => {
    if (!html("/notes/")) return problem("dist/notes/index.html missing");
    const page = await newPage(browser);
    await page.goto(`${base}/notes/`);
    const r = await page.evaluate((tags) => {
      const byDate = document.getElementById("by-date");
      const byTag = document.getElementById("by-tag");
      const tagged = {};
      for (const t of tags) {
        const h = document.getElementById(`tag-${t}`);
        if (!h || !byTag?.contains(h)) { tagged[t] = null; continue; }
        // the notes listed after this tag's heading, up to the next tag heading
        const out = []; let el = h.nextElementSibling;
        while (el && !(el.id ?? "").startsWith("tag-")) { out.push(...[...el.querySelectorAll("a")].map((a) => a.getAttribute("href"))); el = el.nextElementSibling; }
        tagged[t] = out.filter((h) => /^\/notes\/[^#]+\/$/.test(h));
      }
      return {
        h1: document.querySelector("h1")?.textContent.trim(),
        dated: byDate ? [...byDate.querySelectorAll("li")].filter((li) => li.querySelector('a[href^="/notes/"]:not([href*="#"])')).map((li) => ({
          href: li.querySelector('a[href^="/notes/"]:not([href*="#"])').getAttribute("href"),
          time: li.querySelector("time")?.getAttribute("datetime"),
          plant: li.querySelector('a[href^="/plants/"]')?.getAttribute("href"),
          tags: [...li.querySelectorAll('a[href^="/notes/#tag-"]')].map((a) => a.getAttribute("href").slice("/notes/#tag-".length)),
        })) : null,
        tagged,
      };
    }, tags);
    if (r.h1 !== "Notes") problem(`<h1> is "${r.h1}", want "Notes"`);
    if (!r.dated) return problem("no #by-date list");
    const newest = [...notes].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug)).map((n) => `/notes/${n.slug}/`);
    if (JSON.stringify(r.dated.map((d) => d.href)) !== JSON.stringify(newest)) problem(`#by-date lists ${JSON.stringify(r.dated.map((d) => d.href))}, want newest first ${JSON.stringify(newest)}`);
    for (const n of notes) {
      const d = r.dated.find((x) => x.href === `/notes/${n.slug}/`);
      if (!d) continue;
      if (!d.time?.startsWith(n.date)) problem(`${n.slug}: <time> ${d.time}, want ${n.date}`);
      if (d.plant !== `/plants/${n.plant}/`) problem(`${n.slug}: plant link ${d.plant}, want /plants/${n.plant}/`);
      if (JSON.stringify([...d.tags].sort()) !== JSON.stringify([...n.tags].sort())) problem(`${n.slug}: tag links ${JSON.stringify(d.tags)}, want ${JSON.stringify(n.tags)}`);
    }
    for (const t of tags) {
      if (r.tagged[t] === null) { problem(`#by-tag has no id="tag-${t}"`); continue; }
      const want = notes.filter((n) => n.tags.includes(t)).map((n) => `/notes/${n.slug}/`).sort();
      if (JSON.stringify([...new Set(r.tagged[t])].sort()) !== JSON.stringify(want)) problem(`tag ${t}: lists ${JSON.stringify(r.tagged[t])}, want ${JSON.stringify(want)}`);
    }
  }, { passMessage: `/notes/ lists ${notes.length} notes newest first with date, plant and tags, and ${tags.length} tag sections each with exactly its notes; control: tags found` });
}

// ---------------------------------------------------------------- E82: note pages link up
if (mode === "note-links") {
  needPlants("E82");
  await run("E82", async ({ browser, base, problem }) => {
    const tagIds = await (async () => {
      const p = await newPage(browser);
      await p.goto(`${base}/notes/`);
      const ids = await p.evaluate(() => [...document.querySelectorAll('[id^="tag-"]')].map((e) => e.id));
      await p.close();
      return ids;
    })();
    for (const n of notes) {
      const page = await newPage(browser);
      await page.goto(`${base}/notes/${n.slug}/`);
      const r = await page.evaluate(() => ({
        h1: document.querySelector("h1")?.textContent.trim(),
        plant: document.querySelector(".note-plant a")?.getAttribute("href"),
        plantText: document.querySelector(".note-plant")?.textContent ?? "",
        tags: [...document.querySelectorAll('article a[href^="/notes/#tag-"]')].map((a) => a.getAttribute("href").slice("/notes/#tag-".length)),
      }));
      if (!r.h1) problem(`control: ${n.slug}'s page has no <h1>`);
      const p = plants.find((x) => x.slug === n.plant);
      if (r.plant !== `/plants/${n.plant}/`) problem(`${n.slug}: .note-plant link is ${r.plant}, want /plants/${n.plant}/`);
      else if (p && !r.plantText.includes(p.title)) problem(`${n.slug}: .note-plant doesn't name "${p.title}"`);
      if (JSON.stringify([...r.tags].sort()) !== JSON.stringify([...n.tags].sort())) problem(`${n.slug}: tag links ${JSON.stringify(r.tags)}, want ${JSON.stringify(n.tags)}`);
      for (const t of r.tags) if (!tagIds.includes(`tag-${t}`)) problem(`${n.slug}: tag link #tag-${t} has no target on /notes/`);
      await page.close();
    }
  }, { passMessage: `every note page links its plant by name and its tags to /notes/ sections that exist; control: each page's <h1> found` });
}

// ---------------------------------------------------------------- E83: the plants and notes Tim asked for
if (mode === "content") {
  const plant = (s) => plants.find((p) => p.slug === s);
  const note = (s) => notes.find((n) => n.slug === s);
  if (notes.length === 0) problem("control: no notes found");
  if (plant("this-site")?.title !== "This site") problem(`no plant "this-site" titled "This site" in ${PLANTS}/`);
  if (plant("battleship-lite")?.title !== "Battleship Lite") problem(`no plant "battleship-lite" titled "Battleship Lite"`);
  const bl = notes.filter((n) => n.plant === "battleship-lite").map((n) => n.slug);
  if (JSON.stringify(bl) !== '["battleship-lite"]') problem(`Battleship Lite holds ${JSON.stringify(bl)}, want just its one note`);
  for (const [slug, title] of [["making-the-garden-fast", "Making the garden fast"], ["going-public", "Going public"]]) {
    const n = note(slug);
    if (!n) { problem(`no note ${slug}`); continue; }
    if (!n.title?.startsWith(title)) problem(`${slug}: title "${n.title}" doesn't start with "${title}"`);
    if (n.plant !== "this-site") problem(`${slug}: plant "${n.plant}", want this-site`);
  }
  if (note("making-the-garden-fast")) {
    const body = readFileSync(`${NOTES}/making-the-garden-fast.md`, "utf8").split("---").slice(2).join("---");
    // No Before/After table (spec 015: numbers need upkeep), just the main strategies.
    if (body.split("\n").some((l) => /^\s*\|/.test(l))) problem("making-the-garden-fast: still has a table (it should list strategies, not numbers)");
    if (/\d\s*(?:KB|MB|ms)\b/i.test(body)) problem("making-the-garden-fast: has measured numbers (KB or ms) that would need upkeep");
    const items = body.split("\n").filter((l) => /^\s*(?:\d+\.|[-*])\s+\*\*[^*]+\*\*/.test(l));
    if (items.length < 3) problem(`making-the-garden-fast: ${items.length} strategies listed as "**Name.** why" (want at least 3)`);
    const text = items.join("\n");
    for (const [what, re] of [["a still picture first", /picture|poster/i], ["loading the 3D code only when needed", /import|only when/i], ["plain HTML pages", /plain HTML|no JavaScript/i]])
      if (!re.test(text)) problem(`making-the-garden-fast: no strategy about ${what}`);
  }
  finish("E83", "This site and Battleship Lite are plants; This site holds Making the garden fast (a list of its performance strategies) and Going public; Battleship Lite holds its one note");
}

// ---------------------------------------------------------------- E84 (part): new pages are plain HTML
if (mode === "plain") {
  needPlants("E84");
  const pages = ["/notes/", ...plants.map((p) => `/plants/${p.slug}/`)];
  for (const url of pages) {
    const h = html(url);
    if (!h) { problem(`${url}: not built`); continue; }
    const scripts = [...h.matchAll(/<script\b([^>]*)>/g)].filter((m) => !/application\/ld\+json/.test(m[1]));
    if (scripts.length) problem(`${url}: ${scripts.length} <script> tag(s) besides JSON-LD`);
    if (!/class="site-header"/.test(h)) problem(`${url}: no site header (island mark home, social links)`);
  }
  // Control: the homepage does have a script, so the search works.
  const home = html("/");
  if (!home || ![...home.matchAll(/<script\b([^>]*)>/g)].some((m) => !/ld\+json/.test(m[1]))) problem("control: no script found on the homepage");
  finish("E84 plain", `${pages.length} new pages ship no JavaScript and have the site header; control: the homepage script is found`);
}

// ---------------------------------------------------------------- E85: a stage can go back
// Tim, 2026-12-06: "statuses can go backwards". A plant's stage is its current status, so
// lowering it (a tree back to budding) must build and show the lower stage everywhere: home
// list icon and stage, plant page, and the 3D plant's stage and kind.
// Control: the real build shows the plant's own (higher) stage.
if (mode === "stage-back") {
  needPlants("E85");
  const ORDER = ["seed", "sprout", "budding", "evergreen"];
  const KINDS = { seed: "mound", sprout: "sprout", budding: "flower", evergreen: "tree" };
  const p = plants.find((x) => ORDER.indexOf(x.stage) > 0);
  if (!p) { problem("no plant above seed to move back"); finish("E85"); }
  const back = ORDER[ORDER.indexOf(p.stage) - 1];
  const file = `${PLANTS}/${p.slug}.md`;
  const original = readFileSync(file, "utf8");
  const outDir = ".eval-dist-stage-back";
  let b;
  try {
    writeFileSync(file, original.replace(/^stage:.*$/m, `stage: ${back}`));
    b = spawnSync("npx", ["astro", "build", "--outDir", outDir], { encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } });
  } finally {
    writeFileSync(file, original);
  }
  if (b.status !== 0) { problem(`moving ${p.slug} from ${p.stage} back to ${back} fails the build:\n${(b.stdout + b.stderr).split("\n").slice(-10).join("\n")}`); finish("E85"); }
  const look = async (browser, base) => {
    const page = await newPage(browser, { viewport: LAPTOP });
    await page.goto(`${base}/?eval`);
    const home = await page.evaluate((href) => {
      const li = [...document.querySelectorAll("li.plant-entry")].find((l) => l.querySelector("a.plant-link")?.getAttribute("href") === href);
      return li ? { icon: li.querySelector(".plant[data-stage]")?.dataset.stage, stage: li.querySelector(".stage")?.textContent.trim().toLowerCase() } : null;
    }, `/plants/${p.slug}/`);
    const ready = await waitForGarden(page);
    const g = ready ? (await page.evaluate(() => window.__garden?.plants?.() ?? []))?.find((x) => x.slug === p.slug && !x.covered) : null;
    await page.goto(`${base}/plants/${p.slug}/`);
    const pageStage = await page.evaluate(() => document.querySelector(".stage")?.textContent.trim().toLowerCase());
    await page.close();
    return { home, g, pageStage };
  };
  const check = (r, want, where) => {
    if (!r.home) problem(`${where}: no home entry for ${p.slug}`);
    else if (r.home.icon !== want || r.home.stage !== want) problem(`${where}: home entry shows ${r.home.icon}/${r.home.stage}, want ${want}`);
    if (r.pageStage !== want) problem(`${where}: plant page says "${r.pageStage}", want ${want}`);
    if (!r.g) problem(`${where}: no 3D plant for ${p.slug}`);
    else if (r.g.stage !== want || r.g.kind !== KINDS[want]) problem(`${where}: 3D plant is ${r.g.stage}/${r.g.kind}, want ${want}/${KINDS[want]}`);
  };
  const browser = await launch();
  try {
    for (const [root, want, where] of [["dist", p.stage, "control (real build)"], [outDir, back, `moved back to ${back}`]]) {
      const srv = await serve(root);
      try { check(await look(browser, srv.url), want, where); } finally { srv.close(); }
    }
  } catch (e) {
    problem(`error: ${e.message}`);
  } finally {
    await browser.close();
    rmSync(outDir, { recursive: true, force: true });
  }
  finish("E85", `${p.slug} moved from ${p.stage} back to ${back} builds and shows ${back} on the home list, its page and the island; control shows ${p.stage}`);
}

console.error(`usage: node evals/notes-index.mjs schema|plant-pages|home-toc|no-3d|garden|notes-index|note-links|content|plain|stage-back (got "${mode}")`);
process.exit(2);
