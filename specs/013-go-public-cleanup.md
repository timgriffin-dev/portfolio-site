# 013: Agent and private files out of the repo before it goes public

**Status:** approved: Tim, 2026-12-06, in chat, "Approve medium / medium" (as relayed in the build brief)
**Progress:** 3 of 4 phases done (phase 4 runs after merge)
**Risk:** medium / medium (Tim's ratings, same approval)
- How bad if it's wrong? medium: nothing changes on timgriffin.dev, but this moves how every later agent session gets its instructions and the harness plugin, and a careless move could lose Tim's NOTES.md (git history still has it, so it's recoverable). The `src/` edits are comments only, held by a guard (E64).
- How likely are the evals to miss a mistake? medium: the evals check files and git state (what's tracked, ignored, named), not that Claude Code really loads `CLAUDE.local.md` and the plugin in a new worktree, or that the rewritten comments still read well. The first is checked by real use after merge (E67), the second only by review.

## Goal

Tim is making this repo public to show how he works (timgriffin-dev/portfolio-site#42, second of #41-#45; it also closes #37, #46 and #48). A cold read said the repo reads as an agent's workspace: a private to-do list at the root, agent instructions with Tim's preferences and local setup, a tracked settings file that names the private harness repo, and "(Tim, date)" sign-offs through the code comments. Take those out of the public tree without losing anything, so agent sessions still work exactly as before.

## Scope

1. **`NOTES.md` becomes a git-ignored local file** (Tim, 2026-12-06: "git-ignored in place"). `git rm --cached NOTES.md`, add `/NOTES.md` to `.gitignore`. Before that, the build saves a byte-for-byte copy to `~/.cache/portfolio-site/go-public/NOTES.md`, because pulling the merge into `~/code/portfolio-site` deletes the tracked file there (phase 4 puts it back).
2. **`CLAUDE.md` becomes a short, neutral process doc; the rest moves to a git-ignored `CLAUDE.local.md`** (Tim, 2026-12-06: "Short CLAUDE.md + local"). Claude Code reads both.
   - `CLAUDE.md` (tracked, at most 40 lines): how work is done here (a numbered spec in `specs/` with a "done when" table of evals; evals in `evals/evals.toml`, shown failing first; each `run` line works by hand), the secret-scan hook (`git config core.hooksPath .githooks`, never `--no-verify`), work on a branch and never push to `main`, and the speed rule (note pages plain HTML; the 3D garden loads after the page with a list fallback). No `NOTES.md`, no harness, no local paths, no "Tim" by name, no private game.
   - `CLAUDE.local.md` (git-ignored): everything else from today's `CLAUDE.md` that sessions still need: read `NOTES.md` first, the harness plugin section (how to run `/harness:evals`, how to update it), the look rule (Tim loves the outdoors; daytime, low-poly), the privacy rule for `some-lights-on`, and that GitHub tokens go in Vercel settings only. Drop the stale parts: "harness (public)" and its link (#37; harness is private), and the "Planned order" list, which specs 001-012 have done.
3. **The harness plugin moves from tracked `.claude/settings.json` to git-ignored `.claude/settings.local.json`** (#46, #48). Same two keys (`extraKnownMarketplaces.harness`, `enabledPlugins."harness@harness"`). Delete the tracked `.claude/settings.json` (it holds nothing else) and update the `.gitignore` comment that says it's shared.
4. **New worktrees get the local files:** a tracked `.worktreeinclude` listing `CLAUDE.local.md`, `NOTES.md` and `.claude/settings.local.json`, so Claude Code copies them from the main checkout into each new worktree (sessions here run in worktrees). Add `/CLAUDE.local.md` to `.gitignore` (`.claude/settings.local.json` already is).
5. **Strip Tim's sign-offs from code comments in `src/`** (outside `src/content`): every "(Tim, YYYY-MM-DD)", "Tim's pick/ask/ideas", "(Tim: ...)", "Tim picked it" and similar. Keep the reason a comment gives and drop who decided it and when, e.g. `// a touch bigger (Tim, 2026-12-04)` becomes `// a touch bigger`. Rewrite a comment that only makes sense with the name ("so Tim can" becomes "so you can"; "Tim's iPhone" becomes "an iPhone"; "the profiles are Tim's" becomes "the profiles are the site's owner's"). Issue and spec references (`#20`, `spec 007`, `E20`) stay. Comments only: no code, no strings, no `Tim Griffin` in pages. Today that's 21 lines in `Garden.astro`, `SocialLinks.astro`, `index.astro`, `island.ts`, `plants.ts`, `play.ts`, `scene.ts`, `sky.ts` and `timing.ts`.
6. **Spec 012's wording nit** (`specs/012-readme-and-license.md:28`): replace "(the build's report lists it as a follow-up for lead to file)" with neutral words, e.g. "(its own follow-up issue)".
7. **Nothing tracked names the harness repo** (owner/name, any form). Besides `CLAUDE.md` and the settings file, the eval fixtures and specs name it today: `evals/no-harness-link.mjs` (3 forms), `evals/harness-wording.mjs`, `evals/readme.mjs`, `specs/010-harness-link.md`, `specs/012-readme-and-license.md`. Eval fixtures build the name from parts (`${OWNER}/${NAME}`, as `evals/go-public.mjs` does) so the checks still test the real string; specs say "the harness repo's owner/name" instead. Specs keep their Decisions tables and "Tim passed"-style records (Tim is fine with specs being visible).
8. **Evals E59-E66** (`evals/go-public.mjs`, block in `evals/evals.toml` above E49), written with this spec.

## Out of scope

- **Git history.** Making the repo public publishes its history, which still has `NOTES.md` and the harness repo's name. Tim, 2026-12-06: "accept the history". No rewrite.
- `evals/fast-start.mjs`, `package.json` and the end of `evals/evals.toml` (#28's PR #49 is changing them).
- `src/content/notes` (the notes' text; "Tim" there is authorship) and the code itself.
- The rest of #43-#45.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E58 | Specs 001-012 still hold | `/harness:evals` | As before. Not run for this spec: E55-E57 (cheap file checks) were run and pass; the rest need a site build, and a full run would skew #28's timing evals while it's in review. The build runs E49 and E50 once #28 is done, since their fixture strings change (scope 7) | no (guard); E55-E57 pass, rest not run |
| E59 | NOTES.md untracked and ignored | `node evals/go-public.mjs notes` | `git ls-files NOTES.md` is empty and `git check-ignore` says it's ignored. Controls: README.md is tracked and not ignored | yes: "NOTES.md is still tracked by git", "NOTES.md is not git-ignored" (baseline 2026-12-06) |
| E60 | CLAUDE.md is a short neutral process doc | `node evals/go-public.mjs claude-md` | Tracked `CLAUDE.md`, at most 40 lines, mentions `specs/`, `evals/evals.toml`, `core.hooksPath .githooks` and `--no-verify`; never `NOTES.md`, harness, `/home/` or `~/`, "Tim", `some-lights-on` or "(public" | yes: names NOTES.md, harness, Tim, the private game and "(public" (baseline 2026-12-06) |
| E61 | Local files ignored and copied to worktrees | `node evals/go-public.mjs local` | `CLAUDE.local.md`, `NOTES.md` and `.claude/settings.local.json` are each git-ignored, untracked, and a line of a tracked `.worktreeinclude` | yes: CLAUDE.local.md and NOTES.md not ignored, NOTES.md tracked, no `.worktreeinclude` (baseline 2026-12-06) |
| E62 | No tracked Claude settings name harness | `node evals/go-public.mjs settings` | No tracked file under `.claude/` has `extraKnownMarketplaces` or the word harness; `.claude/settings.local.json` is ignored. Control: the matcher catches a marketplace entry | yes: `.claude/settings.json` declares a marketplace and names harness (baseline 2026-12-06) |
| E63 | No sign-offs in src/ code comments | `node evals/go-public.mjs sign-offs` | No line of a tracked `.ts/.js/.mjs/.astro/.css` file under `src/` (outside `src/content`) matches `\bTim\b` unless followed by " Griffin". Controls: four planted sign-off forms caught; `<h1>Tim Griffin</h1>`, "Timer", `startTime` not; `src/pages/index.astro` scanned and its "Tim Griffin" found | yes: 21 lines in 9 files (baseline 2026-12-06) |
| E64 | Guard: comments only in src/ | `node evals/go-public.mjs comments-only` | With comments stripped and whitespace squeezed, every `src/` code file equals its version at the merge-base with `origin/main`. Controls: a comment-only change passes, a code change is caught, a URL in a string survives stripping | no (guard): passes today, as it must; it caught a sloppy scratch rewrite that renamed `setTimeout`. **Retired 2026-12-07 after PR #52 merged; it guarded that PR's comment-only rule and fails on any later code change by design.** Removed from `evals/evals.toml`; the `comments-only` mode stays in `evals/go-public.mjs` |
| E65 | No tracked file names the harness repo | `node evals/go-public.mjs harness-name` | No tracked text file contains the harness repo's owner/name in any form (URL, `www.`, any case, `.git`, bare `owner/name`, an escaped slash as in a regex literal). Controls: seven planted forms caught; `-other`, `.foo`, BattleshipLiteApp and "personal AI harness" not; README.md read; at least 50 files scanned | yes: 9 hits in `CLAUDE.md`, `.claude/settings.json`, three eval files and specs 010 and 012 (baseline 2026-12-06) |
| E66 | Spec 012 wording | `node evals/go-public.mjs spec-wording` | Spec 012's out-of-scope bullet about `.claude/settings.json` has neither "lead" nor "the build's report". Control: the bullet is found | yes: has both (baseline 2026-12-06) |
| E67 (machine) | The move lands and sessions still work | After merge, in `~/code/portfolio-site`: pull, then phase 4 | `NOTES.md` is back and matches the saved copy (`cmp`); `CLAUDE.local.md` and `.claude/settings.local.json` are there; `git status` is clean; a new agent session in a fresh worktree has the `/harness:*` skills and the `CLAUDE.local.md` instructions | not counted: needs the merge and a new session |

All counted evals were also checked the other way: in a scratch clone with the work roughly done (files untracked and ignored, a short `CLAUDE.md`, `.worktreeinclude`, sign-offs removed, the repo name built from parts), E59-E66 all pass. E59-E66 run in the real checkout, not the runner's copy: harness's runner copies files without `.git`, and these checks are about git state, so the script moves to `HARNESS_PROJECT_DIR` (it only reads).

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Save `NOTES.md` to `~/.cache/portfolio-site/go-public/`; untrack it; write `CLAUDE.local.md` (to the same cache folder too) and the short `CLAUDE.md`; move the plugin keys into `.claude/settings.local.json` (cache copy too) and delete `.claude/settings.json`; `.gitignore` and `.worktreeinclude` | E59, E60, E61, E62 |
| 2 | Strip the sign-offs in `src/` comments | E63 (E64 stays passing) |
| 3 | Repo name out of eval fixtures and specs 010/012; spec 012's wording nit | E65, E66 (E55-E57 stay passing; E49/E50 run once #28 is done) |
| 4 | After merge (Tim): pull in `~/code/portfolio-site`, copy the three files back from `~/.cache/portfolio-site/go-public/`, start one new worktree session to confirm | E67 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Where NOTES.md lives | Git-ignored, in place | Tim, 2026-12-06, in this session: "git-ignored in place" |
| How CLAUDE.md splits | Short neutral `CLAUDE.md`; preferences, plugin notes and private bits in git-ignored `CLAUDE.local.md` | Tim, 2026-12-06, in this session: "Short CLAUDE.md + local" |
| Git history | Accepted as is; no rewrite | Tim, 2026-12-06, in this session: "accept the history" |
| Plugin settings | `.claude/settings.local.json`, copied into worktrees by `.worktreeinclude` | The brief asked for a git-ignored local settings file. User-scope settings would also work but would load harness in every project, not just this one |
| Losing NOTES.md on pull | The build saves copies of all three local files outside the repo; phase 4 puts them back after the pull | Pulling a commit that untracks a file deletes it from the main checkout, even once it's ignored |
| What E63 forbids | "Tim" in `src/` code files except "Tim Griffin" | Catches every sign-off form seen ("(Tim, date)", "Tim's pick", "(Tim: ...)", "Tim picked") with one rule; pages print "Tim Griffin", so that's allowed |
| E64 as a guard | Comment-stripped compare against the merge-base | Holds the "comments only" rule from the brief; naive about `//` inside strings, but both sides are stripped the same way |
| Repo name in eval fixtures | Built from parts at run time | A repo-wide check (E65) can't allow the literal anywhere, and the checks must still test the real string |
| Does `.worktreeinclude` copy git-ignored files into new worktrees? | Yes (checked in the build) | Claude Code's docs (code.claude.com/docs/en/worktrees, "Copy gitignored files into worktrees"; and docs/en/desktop): a root `.worktreeinclude` in `.gitignore` syntax; "Only files that match a pattern and are also gitignored are copied". It applies to `claude --worktree`, subagent worktrees and desktop parallel sessions, but not when a `WorktreeCreate` hook replaces git's worktree creation. E67 still checks it in real use |
| Plugin update scope in `CLAUDE.local.md` | `claude plugin update harness@harness --scope local` | The plugin now lives in `.claude/settings.local.json`, which is local scope |
| Saved copies | `~/.cache/portfolio-site/go-public/`: `NOTES.md`, `CLAUDE.local.md`, `.claude/settings.local.json`, plus `CLAUDE.md.orig` and `.claude/settings.json.orig` (the tracked files before this change) | Phase 4 copies the first three back after the pull; the `.orig` files keep the full old text in case anything was dropped |
| Review fixes on PR #52 | E49/E56's regexes built from `OWNER`/`NAME`; E65 also catches the name with an escaped slash (a regex literal); E64 flags a `src/` code file deleted since the merge-base; `.worktreeinclude` lines root-anchored like `.gitignore`, and E61 accepts either form | The review found the name still spelled out inside regex literals, which E65 missed |
| Spec number 013, evals E59-E67 | Next after 012 and E58 | `origin/main` has 012 (E55-E58); #28's branch uses 011 and E52-E54 |
| Where the evals go | `evals/go-public.mjs` (new), block above E49 in `evals/evals.toml` | Same as spec 012: clear of #28's edits, so both merge cleanly; run with `node`, no package script |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Does Claude Code (desktop and CLI) copy `.worktreeinclude` files into new worktrees? | No | Answered in the build: yes, per Claude Code's docs (see Decisions); E67 checks it in real use | high | Medium: new worktree sessions would miss the plugin and local instructions. Fallback: put the plugin in user-scope settings and have `CLAUDE.md` say nothing more |
| Should the short `CLAUDE.md` keep its name, or be `CONTRIBUTING.md` with `CLAUDE.md` importing it? | No | Keep `CLAUDE.md` (Tim chose "Short CLAUDE.md + local") | high | Low: a rename later |
| Should comments keep dates without the name (e.g. "2026-12-04")? | No | No: drop the date with the name; issue/spec refs stay | medium | Low: the dates are in git and the specs |
