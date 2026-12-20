# 015: Index the notes: plants hold notes, the island is the table of contents

**Status:** approved (Tim, 2026-12-06, relayed by lead: "approve 59")
**Progress:** 4 of 5 phases done (phases 1-4 built; review fixes in; home lists plants only and Making the garden fast lists strategies (Tim, 2026-12-07); phase 5: full run on AC in performance mode 2026-12-07, 62 of 62 pass (E3 reshaped and rerun); left: Tim reads the preview)
**Risk** (proposed by Claude; Tim approved the spec without changing it):
- How bad if it's wrong? medium (proposed): it changes what a plant is, the homepage list, the garden's click targets and a dozen guard evals at once; nothing is lost (note URLs stay), but a slip shows on the homepage, and the posters must be remade.
- How likely are the evals to miss a mistake? medium (proposed): the evals pin structure, links, order, counts, keyboard reach and the build failing on bad data, but not whether the new notes read well or the plant pages look good. That is Tim's read on the preview.

## Goal

Tim, 2026-12-06: "my notes need to be indexed and at the plant/island level, we need basically table of contents" (timgriffin-dev/portfolio-site#59). Today one note is one plant and there's no list of notes, which won't hold up as the site grows (the speed work, going public, later a game). A **plant becomes a project or topic that holds several notes**; the island (home) is the table of contents of plants, each plant's page is the table of contents of its notes, and `/notes/` lists every note by date and tag.

## Scope

### Content model (the migration)

The smallest change that works: **a second collection, `plants`, and one new required field on notes.** Note files stay where they are and **note URLs don't change** (`/notes/battleship-lite/` keeps working, as do E3, E4, E29, E49, E50 and the link Tim may have shared).

| | Before | After |
|---|---|---|
| A plant is | a note | a project or topic: `src/content/plants/<plant>.md` |
| Plant frontmatter | (none) | `title`, `description`, `stage` (how far along the **project** is), `date` (planted), optional `updated`, optional `repos` |
| Plant body | (none) | optional short intro, shown on its page above the contents |
| Note frontmatter | `title, description, date, updated?, stage, tags?, repo?/repos?` | the same **plus `plant: <plant>`** (required). The note's `stage` stays the writing's stage |
| Bad data | bad `stage` fails the build (E2) | also: a note naming no plant, or a plant with no file, fails the build and the error names `plant` (E76). Use `reference("plants")` and, if Astro doesn't fail the build on a missing entry, a check that throws |
| Some Lights On | hard-coded covered seedling in `Garden.astro` | unchanged (stays hard-coded, no page, no link: private until launch) |
| Plant ↔ 3D spot | `plantSpots(note slugs)` | `plantSpots(plant slugs)`. The Battleship Lite plant keeps slug `battleship-lite`, so it stays where it grows today |

Migration steps: add `plants` to `src/content.config.ts`; add `src/content/plants/battleship-lite.md` and `this-site.md`; add `plant: battleship-lite` to `battleship-lite.md`; switch `Garden.astro` to read plants (with each plant's note count) instead of notes. Eval fixtures that add notes (`evals/fixtures/stage-notes/*`, `bad-stage.md`, the poster control in `poster.mjs`) get a `plant:` line, and E10's four-stages build adds fixture plants instead of notes.

### Pages

- **Island (home)**: the 3D garden grows **one plant per plant**, its look from the plant's stage. Hover label: title, stage, "N notes". Click (laptop) or the phone card's link opens `/plants/<plant>/`. `window.__garden.plants()` adds `notes` (count); `href` is `/plants/<plant>/`.
  Under it, the existing list becomes the table of contents: `ul.note-list` with one `li.plant-entry` per plant (most recently updated note first): PlantIcon and `.stage` of the plant's stage, `a.plant-link` with the title, and the description; **no note links** (the notes show once you go into the plant). `.note-count` reads "N plants · M notes". Then a link "All notes by date and tag →" to `/notes/`. All static HTML, readable with JavaScript off, every link reachable by Tab with a visible focus ring. Some Lights On stays out of this list, as today.
- **Plant page** `/plants/<plant>/` (new, `src/pages/plants/[plant].astro`): `<h1>` title, `.stage` (plant's stage), description, repo pills (as on note pages) from the plant's `repos`, the optional intro, then `<nav aria-labelledby>` "Contents": `ol.plant-notes`, one `<li>` per note **oldest first** (a project reads like a story), with link, `<time datetime>`, the note's stage and description. Plain HTML, site header, canonical and Open Graph tags, in the sitemap.
- **Notes index** `/notes/` (new, `src/pages/notes/index.astro`): `<h1>Notes</h1>`; `#by-date`: every note newest first, with date, a link to its plant and its tags as links to `/notes/#tag-<tag>`; `#by-tag`: a heading `id="tag-<tag>"` per tag (A to Z) followed by a list of exactly the notes with that tag. One page, no JavaScript, no tag pages (enough for dozens of notes; tag pages can come later).
- **Note pages**: under the title, `.note-plant`: "Part of <a href="/plants/<plant>/">Plant title</a>", and the note's tags as links to `/notes/#tag-<tag>`. Nothing else changes.

### Content

- Plant **Battleship Lite** (`battleship-lite`): holds its one note. Stage `evergreen` (Tim: "if its done its a tree").
- Plant **This site** (`this-site`): stage `budding`, `repos: [timgriffin-dev/portfolio-site]`, description along the lines of "How this garden is built: speed, going public, and what I learn on the way."
- Note **Making the garden fast** (`making-the-garden-fast`, plant `this-site`, stage `seed`, tags e.g. `[performance, threejs]`): the site's most important performance strategies as a short list, each one or two plain lines on what it is and why it helps (a still picture first with the 3D after, plain HTML pages, the 3D code loaded only when needed, and so on), plus how speed is checked. Only claims true of the code; no measured numbers that would need upkeep (Tim, 2026-12-07, relayed by lead: "the before and after isnt really helpful. its gonna be a mess to maintain. id rather just have the most important performance strategies listed").
- Note **Going public** (`going-public`, plant `this-site`, stage `seed`, tags e.g. `[open-source]`): why the repo goes public and what that took (README and license, cleaning up, the private game staying private). Written from what's merged when built. Never names or links the private harness repo (E49 guards it).

### Evals

`evals/notes-index.mjs` (one mode per eval), fixtures `evals/fixtures/unknown-plant.md` and `no-plant.md`, entries E76-E84 in `evals/evals.toml`, and `evals/lighthouse.mjs` takes pages on the command line (default unchanged). Written with this spec.

### Guard evals the build updates (same intent, new shape)

| Eval | Today | After |
|---|---|---|
| E10 | one 3D plant per note, href `/notes/<slug>/` | per-plant parts move to E80; E10 keeps "four stages give four kinds" (fixture plants) and the empty-sky control |
| E26 | one list item per note, "N notes growing" | checks icons per plant entry (E78 owns the count) |
| E31, E25, E47 | the phone card's Read link and clicks open `/notes/<slug>/` | open `/plants/<plant>/` |
| E17 | poster fingerprint from notes | also from plants; posters remade (`npm run garden:poster`) since a plant is added |
| E42, E43 | `notePaths()` in `evals/lib/header.mjs` | unchanged; E84 checks the new pages' header |

## Out of scope

- Tag pages, search, prev/next links between a plant's notes, RSS.
- Moving Some Lights On into the plants collection (stays hard-coded and private).
- Repo activity making plants fuller (NOTES.md idea; would now hang off the plant's first repo).
- The speed work itself (#56, #58); this spec only writes the note that tracks it.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E68 | Specs 001-012 still hold, with the guards above updated | `/harness:evals` | As before. Timing evals (E5, E33, E34, E52-E54, E68) on AC in performance mode | no (guard), not run for the baseline |
| E76 | Content model | `node evals/notes-index.mjs schema` | `src/content/plants/` has plants; every note's `plant` names one; a fixture note with an unknown plant, and one with none, each fail the build with an error naming `plant`. Control: the real build passes | yes: "src/content/plants/ is missing or empty", "battleship-lite: no `plant:`", "the build passed with a note naming a plant that doesn't exist", "…with a note with no plant" (baseline 2026-12-06) |
| E77 | Plant pages | `npm run build && node evals/notes-index.mjs plant-pages` | Each plant has `/plants/<plant>/` with `<h1>`, `<title>`, stage, description, canonical and OG tags, a sitemap entry, and a Contents nav listing exactly its notes oldest first with date and stage. Control: plants and notes found | yes: "no plants: src/content/plants/ is missing or empty" |
| E78 | The island's table of contents | `npm run build && node evals/notes-index.mjs home-toc` | One `li.plant-entry` per plant with link, icon and stage of the plant; no link to any single note anywhere on the homepage; count "N plants · M notes"; a link to `/notes/`; Some Lights On never linked. Control: plants found | yes: "no plants" |
| E79 | Readable without 3D, by keyboard | `npm run build && node evals/notes-index.mjs no-3d` | With JavaScript off, the homepage links every plant and `/notes/`; Tab reaches each with a visible focus ring and never lands in the garden. Control: Tab reaches links | yes: "no plants" |
| E80 | One 3D plant per plant | `npm run build && node evals/notes-index.mjs garden` | `plants()` has exactly one open plant per plant (not per note) with the plant's stage, `notes` count and href `/plants/<plant>/`; hover label has title, stage, "N notes"; click opens the plant page. Control: the covered seedling is there | yes: "no plants" |
| E81 | `/notes/` by date and tag | `npm run build && node evals/notes-index.mjs notes-index` | Every note once in `#by-date`, newest first, with `<time>`, plant link and tag links; `#by-tag` has `id="tag-<tag>"` per tag listing exactly its notes. Control: tags found | yes: "no plants" |
| E82 | Note pages link up | `npm run build && node evals/notes-index.mjs note-links` | Every note page's `.note-plant` links and names its plant; its tags link to `/notes/#tag-<tag>` targets that exist. Control: each page's `<h1>` found | yes: "no plants" |
| E83 | The plants and notes Tim asked for | `node evals/notes-index.mjs content` | Plants This site and Battleship Lite; This site holds Making the garden fast (≥ 3 strategies as "**Name.** why", covering picture first, 3D code only when needed and plain HTML pages; no table, no KB/ms numbers) and Going public; Battleship Lite holds just its note. Control: notes found | yes: "no plant this-site", "no plant battleship-lite", "Battleship Lite holds []", "no note making-the-garden-fast", "no note going-public" |
| E84 | New pages are plain and fast | `npm run build && node evals/notes-index.mjs plain && node evals/lighthouse.mjs /notes/ /plants/this-site/ /plants/battleship-lite/` | `/notes/` and each plant page have no `<script>` but JSON-LD and have the site header (control: the homepage's script is found); then Lighthouse mobile ≥ 95 in all four categories on those pages. Lighthouse is a timing eval: AC, performance mode | yes: "no plants" (fails before Lighthouse runs) |
| E85 | A stage can go back | `npm run build && node evals/notes-index.mjs stage-back` | A build with a plant moved one stage down (Battleship Lite: evergreen to budding) passes and shows the lower stage on the home list (icon and text), its page, and the 3D plant (stage and kind). Control: the real build shows the original stage | yes: "no plants" (baseline 2026-12-06) |
| Tim (no ID) | It reads and looks right | Tim on the Vercel preview, phone and laptop | The plant pages and home list read as a table of contents; the two new notes say what he'd say; the island still looks right with one more plant | not counted: Tim's judgement |

Baseline (2026-12-06, on battery so E84's Lighthouse half never ran): all nine counted evals (E76-E84) fail, eight at the "no plants" gate. To check the evals look past that gate, they were run again with a throwaway `src/content/plants/battleship-lite.md` and `plant:` on the note (not committed). Each still failed on the missing feature: E76 "the build passed with a note naming a plant that doesn't exist" and "…with no plant"; E77 "dist/plants/battleship-lite/index.html missing"; E78 "0 plant entries", "no link to /notes/"; E79 "with JavaScript off, the homepage has no link to /plants/battleship-lite/", "Tab never reaches /notes/"; E80 "3D stage sprout, plant's stage evergreen", "href /notes/battleship-lite/", "plants() says undefined notes"; E81 "dist/notes/index.html missing"; E82 ".note-plant link is undefined", "tag links []"; E84 "/notes/: not built". E85, added after Tim's answers, fails at "no plants" (baseline 2026-12-06).

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Content model: `plants` collection, `plant:` on notes, build fails on a bad plant; the Battleship Lite plant; fixtures get `plant:` | E76 |
| 2 | Plant pages, `/notes/` index, note pages link their plant and tags | E77, E81, E82, E84 |
| 3 | Home list becomes the table of contents; garden grows one plant per plant; update guards E10, E26, E31, E25, E47; remake posters (E17) | E78, E79, E80, E85 |
| 4 | Plant This site and its two notes | E83 |
| 5 | Full eval run (timing ones on AC); Tim reads the preview | E1-E85, Tim's read |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| How plants are stored | A second collection `src/content/plants/`, notes point at one with `plant:` | Smallest change: note files and URLs don't move; a plant can have its own title, stage, intro and repos. Folders per plant (`notes/<plant>/<note>.md`) would change every note URL |
| Plant stage | Set by hand in the plant's frontmatter: the project's **current status** | How far a project is along can't be worked out from its notes; the note keeps its own stage for the writing |
| Stages can go backwards | Nothing in the content model, pages, garden or evals assumes a stage only moves forward: no "highest stage" field, no check against an earlier stage, nothing cached by stage that a lower one would break. E85 moves a plant back a stage and checks it shows | Tim, 2026-12-06, relayed by lead: "in this world, statuses can go backwards. if we decide there's way more to do, then we'll re status it" |
| Battleship Lite's plant stage | `evergreen` (its note stays `sprout`) | Tim, 2026-12-06, relayed by lead: "if its done its a tree" |
| Note URLs | Stay `/notes/<note>/` | No broken links, guards E3/E4/E29/E49/E50 untouched |
| Contents order | Plant page: a plant's notes oldest first; `/notes/`: newest first | A project reads like a story; the index is for "what's new" |
| Home lists plants only | Each plant's icon, title link, stage and description; no note links. The notes are on the plant's page and `/notes/` | Tim, 2026-12-07, relayed by lead: "hide them": sub notes shouldn't show on the home page; the contents show once you go into the plant |
| E3 after "hide them" (build) | E3 now checks each note is linked from its plant's page and the homepage links that plant, instead of the homepage linking the note | The homepage no longer links notes; a note is still one click from home, through its plant |
| Home order of plants | Most recently updated note first | The living plants come first |
| `/notes/` shape | One page, by date then by tag, anchors `#tag-<tag>` | No JavaScript, no extra pages; enough for dozens of notes |
| Count line | "N plants · M notes" | Says both levels in one line |
| Some Lights On | Unchanged, hard-coded, not in the list | CLAUDE.md privacy rule; moving it is churn with no gain |
| Making the garden fast | A list of the main performance strategies, no Before/After table (changed 2026-12-07; first built with Before numbers from `main`) | Tim, 2026-12-07, relayed by lead: "its gonna be a mess to maintain"; strategies stay true without upkeep |
| Spec number 015, eval IDs E76-E85 | Skip 013/014 and E69-E75 | 013 and 014 are on open spec branches (#42, #38); the brief reserved E76-E85 (#55). E85 went to the stage-back check, so Tim's preview read has no ID |
| E84 combines plain HTML and Lighthouse | One eval, plain check first | The plain check fails today without needing AC; Lighthouse only runs once pages exist |
| Missing plant fails the build how (build) | `src/lib/plants.ts` `garden()` throws, naming the note and `plant`; every page reads plants and notes through it | `reference("plants")` alone let a note naming a missing plant build (E76 caught it) |
| Garden order (build) | Plants grow in the order they joined the garden: by their first note, else their own date | This site was started in 2025 but joined after Battleship Lite; ordering by the plant's own date moved Battleship Lite's spot |
| Island's start angle (build) | Newest plant a little off centre on the other side: -0.6 rad (was +0.35) | With This site newest, +0.35 put Battleship Lite's new tree right in front of the Some Lights On cloche (E12 failed). Offsets -1.2 to +0.2 all keep the three plants clear on a laptop; -0.6 is the middle. Tim's look check on the preview |
| Hover picks a visible plant first (build) | A plant's own shape wins over another plant's (wider, invisible) hit area | A tree's hit area is wider than a small plant beside it |
| E10's fixture (build) | `evals/fixtures/stage-plants/` (one plant per stage) replaces `stage-notes/` | The spec's "fixture plants instead of notes"; stage notes would need a plant anyway |
| Tags (build) | Links to `/notes/#tag-<tag>` with the tag as written; Battleship Lite's `harness` tag stays (spec 010) | It names the project, not the repo, and links nowhere outside the site |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| 1. Plant pages at `/plants/<name>/`, or `/projects/<name>/`? | No | `/plants/` (stands until Tim says otherwise, per lead): matches the garden, and a plant can be a topic, not only a project | medium | Low before launch: one folder name and the evals' paths |
| 2. Home list heading: keep "Notes", or "Garden"? | No | Keep "Notes" (stands until Tim says otherwise, per lead): guards E42/E26 and the layout stay as they are, and the count line says "plants" | medium | Low: one word |
