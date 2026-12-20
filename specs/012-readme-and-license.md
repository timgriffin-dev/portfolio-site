# 012: README and LICENSE for going public

**Status:** approved (Tim, 2026-12-06: "approved as is")
**Progress:** 1 of 2 phases done (phase 2: Tim reads the README on GitHub in both themes, E58)
**Risk** (Tim approved Claude's proposed ratings with the spec, 2026-12-06): low / medium
- How bad if it's wrong? low: two new docs files and no site code; nothing changes on timgriffin.dev, and a wrong sentence is fixed in a minute. The one thing that matters more is the license wording, which Tim chose in this session.
- How likely are the evals to miss a mistake? medium: the evals check that each section exists, says its key facts and links to real files, but not that the facts are true or that the README reads well. Whether the load story matches the code and whether it's good writing is Tim's read on GitHub (E58).

## Goal

Tim is making this repo public to show how he works (timgriffin-dev/portfolio-site#41, the first of #41-#45). A visitor landing on the repo should find, in one page: what the site is, a picture of the garden, how the page loads, how to run it and its evals, and the AI-assisted way of working (specs first, evals shown failing first, review before merge), framed on purpose rather than hidden. Add a `LICENSE` so the code can be reused and Tim's writing can't.

## Scope

- **`README.md`** (new, repo root), in this order:
  1. `# ` title, one-line pitch, and the **picture**: `public/garden/poster-wide-light.webp`, the daytime island, as one `<img>` with alt text (Tim, 2026-12-06, at E58; it was a light/dark `<picture>`, see Decisions). These are the stills the site itself shows before the 3D loads (`npm run garden:poster`), so the README picture stays current when they're remade. No new image file.
  2. `## What this is`: a digital garden at https://timgriffin.dev; notes are plants on a floating low-poly island, their stage (`seed | sprout | budding | evergreen`) from frontmatter; day in light mode, night in dark mode. Astro, static pages, Three.js only for the garden, Vercel.
  3. `## How it loads`: how a page stays fast. Read `src/components/Garden.astro` at build time and describe what it does then, not what this spec says. On `main` today (`cd3cdc9`): the poster shows at once with the page; a small inline script makes a WebGL 2 context, and with no WebGL (or a software GPU) the poster simply stays; otherwise the scene module, with Three.js inside it, is fetched with a dynamic `import()`, and the island is built once the browser is idle (`requestIdleCallback`, or a frame later on Safari) and the box is on screen (`IntersectionObserver`), then fades in over the poster. A plain note list sits under the island for phones, search engines and screen readers. Note pages ship no JavaScript besides JSON-LD. (The brief described the import as waiting for idle and visibility; in the code only the building waits. #28 may change this again, so the build checks the file.)
  4. `## Run it`: Node version from `package.json` `engines`, `npm ci`, `npm run dev`, `npm run build`, `npm run preview`; `npm run setup:chrome` for the browser evals.
  5. `## Evals`: every check the site must pass is listed in `evals/evals.toml`, each with its spec. Each one's `run` line is a plain shell command (mostly `npm run build && npm run eval:<name>`), so anyone can run one by hand. The runner that runs them all, each in a fresh copy, is part of my personal AI harness and **is not in this repo**: say so plainly. Never link to or name the harness repo.
  6. `## How I work`: framed as a deliberate, AI-assisted workflow: each change starts as a numbered spec in `specs/` whose "done when" is a table of evals; the evals are shown failing before any work (recorded in the spec); an AI coding agent builds phase by phase until they pass; a separate review checks the PR against the spec; Tim approves specs and merges. Link one good example spec (e.g. `specs/007-fast-start.md`).
  7. `## License`: code MIT (link `LICENSE`); the notes' text and pictures in `src/content/notes` are © Tim Griffin, all rights reserved.
- **`LICENSE`** (new): the standard MIT text, `Copyright (c) 2026 Tim Griffin`, followed by a short paragraph saying the notes in `src/content/notes` are not covered: All rights reserved.
- **Evals E55-E57** (`evals/readme.mjs`, entries in `evals/evals.toml`), written with this spec.

## Out of scope

- `CLAUDE.md`, `NOTES.md` and the other cleanup before going public (#42-#45), including `.claude/settings.json`, which names the harness repo as a plugin marketplace (its own follow-up issue).
- `src/`, `evals/fast-start.mjs` and E34 (#28's build is changing them now).
- A `license` field in `package.json` (#28 is editing that file; the root `LICENSE` is what GitHub reads).
- A new screenshot or GIF (Tim chose to reuse the posters).

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E54 | Specs 001-011 still hold | `/harness:evals` | As before. Not run for this spec: nothing here touches the site or the evals they run, and a full run would skew #28's timing evals while it builds | no (guard), not run |
| E55 | README has each section with its facts | `node evals/readme.mjs sections` | `README.md` has a `# ` title and the daytime wide poster above the first `## `, and never the night one; sections What this is, How it loads, Run it, Evals, How I work, License each contain their key phrases (e.g. Evals: `evals/evals.toml`, `npm run eval:`, "personal AI harness", "not in this repo"; License: MIT, `LICENSE`, `src/content/notes`, "all rights reserved"). Controls: a good fixture passes; a missing section, a missing day poster, an added night poster and a hidden runner are each caught | yes: "no README.md" (baseline 2026-12-06) |
| E56 | README links work; no harness repo | `node evals/readme.mjs links` | Every relative link, `src`, `srcset` and `href` in `README.md` exists in the repo (at least one must be found), and the README never contains the harness repo's owner/name (or its GitHub URL) in any form. Controls: a broken link and three forms of the repo name are caught; the same name with `-other` on the end is not | yes: "no README.md" (baseline 2026-12-06) |
| E57 | LICENSE is MIT for code, notes reserved | `node evals/readme.mjs license` | First line `MIT License`; `Copyright (c) 2026 Tim Griffin`; the MIT grant, notice and "AS IS" clauses; names `src/content/notes` and says "All rights reserved". Controls: a LICENSE that covers the notes, and an ISC one, are caught | yes: "no LICENSE" (baseline 2026-12-06) |
| E58 (Tim) | The README reads well and is true | Tim reads `README.md` on the branch on GitHub | The picture shows; the load story matches the site; it makes the case he wants a visitor to see | not counted: Tim's judgement |

All three counted evals were also checked the other way: in a scratch copy with a good draft README and LICENSE and the real poster files, E55-E57 pass.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Write `LICENSE` and `README.md` (load section from `Garden.astro` as it is when built) | E55, E56, E57 |
| 2 | Push; Tim reads it on GitHub in both themes | E58 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| License | MIT for the code; notes' text and pictures all rights reserved | Tim, 2026-12-06, in this session: "MIT code, notes reserved" |
| Picture | Reuse the daytime poster `public/garden/poster-wide-light.webp`, one `<img>` | Tim, 2026-12-06: "Reuse the poster", then at E58: "show the daytime island. i like it better. one picture". The first build used a light/dark `<picture>`, but GitHub picks its source from the computer's setting, not GitHub's theme, so the night island showed on a white GitHub page and nothing visibly switched. No new binary |
| Saying the runner is missing | Say it plainly, name it "my personal AI harness", don't link | Brief: harness is private; hiding a missing runner reads worse than naming it, and every `run` line still works by hand |
| How strict E55 is on wording | Fixed headings and a few key phrases each, not sentences | Checks the facts are there while leaving the prose to Tim (E58) |
| Spec number 012, eval IDs E55-E58 | Skip 011 and E52-E54 | `origin/main` tops out at 010/E50 (E51 is Tim's), but #28's spec branch already uses 011 and E52-E54 |
| Where the evals go | `evals/readme.mjs` (new) and a block in `evals/evals.toml` above E49 | Keeps clear of #28's edits (line 1 and the end of `evals.toml`, `package.json` scripts), so both merge cleanly; run with `node` directly, no package script |
| Note pages and JavaScript (build) | README says note pages ship no JavaScript at all | Checked at build: the only JSON-LD is on the home page (`src/pages/index.astro`); note pages have no `<script>`. The scope's "besides JSON-LD" was looser than the code |
| Load order (build) | Described from `Garden.astro` on `main` at `cd3cdc9`: poster, WebGL 2 check, `import()` at once, build on idle and on screen, fade in | The spec asked the build to read the file rather than trust the brief |
| Header comment in `evals.toml` | Not updated here | #28 rewrites line 1; whichever merges second adds the other's specs to it |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Does the `LICENSE` year say 2026 only, or the year the repo started? | No | 2026 (approved with the spec) | medium: the Astro redo is 2026; the old Next.js site may be older | Low: one number |
| Should the README say which AI agent (Claude Code) is used? | No | Yes, once, in How I work (approved with the spec) | medium | Low: Tim can drop it on read (E58) |
