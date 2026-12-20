# 010: Battleship Lite note without the harness link

**Status:** approved
**Progress:** 1 of 2 phases done (phase 1: the sentence replaced with Tim's approved wording, E49 and E50 pass; phase 2 waits on Tim reading the preview, E51). Full run 2026-12-06: 44 of 45 (E34 also fails on main, #36)
**Risk** (Tim approved Claude's proposed ratings with the spec, 2026-12-06):
- How bad if it's wrong? low: one sentence of copy in one note; no code, layout or build change, and a wrong word is fixed in a minute.
- How likely are the evals to miss a mistake? low: the link and the phrase are checked in the built HTML; whether the sentence reads well is Tim's call on the preview, not an eval's.

## Goal

The `harness` repo went private on 2026-12-05, so the Battleship Lite note's link to it now 404s for visitors (timgriffin-dev/portfolio-site#34). Remove the link and, since readers can no longer click through, say plainly what harness is: "something along the lines of a personal AI harness" (Tim, 2026-12-05).

## Scope

- `src/content/notes/battleship-lite.md:12`: drop the link on "harness" and reword the sentence so it says "personal AI harness". Tim approved lead's draft as written (2026-12-06):
  > That made it a good first project for my personal AI harness, the setup I'm building for working with AI coding agents: small, real, and a little out of date.
- A guard (E49) so no page links to the repo again while it's private.

## Out of scope

- The note's title ("...as my first harness project") and its `harness` tag stay as they are unless Tim says otherwise. They name the project, not the repo, and don't link anywhere.
- The rest of the note's text.
- Links in this repo's own docs (`CLAUDE.md`, specs) that mention the harness repo: they aren't on the site, and the people reading them can see the repo.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E48 | Specs 001-009 still hold | `/harness:evals` | All pass as before (E14, E35, E39, E46 are Tim's checks) | no: they pass today |
| E49 | No page links to the private harness repo | `npm run build && npm run eval:no-harness-link` | No `.html/.xml/.txt/.json` file in `dist/` contains the repo's URL in any form (http/https, `www.`, any case, trailing `/`, `.git`, `#`/`?`, sub-paths). Controls: five planted variants are caught and `harness-other` and `BattleshipLiteApp` are not; the same scan finds `github.com/timgriffin-dev/BattleshipLiteApp` in the built note, so an empty `dist/` can't pass | yes: confirmed 2026-12-05 (`dist/notes/battleship-lite/index.html` links to the harness repo's GitHub URL) |
| E50 | The note says what harness is, unlinked | `npm run build && npm run eval:harness-wording` | In the built note, the paragraph starting "It sat untouched" contains "personal AI harness" and no `<a>`; the source frontmatter still has the same title and a `harness` tag. Controls: the paragraph is found; the link check catches the paragraph as it was before this spec | yes: confirmed 2026-12-05 (no "personal AI harness"; the paragraph still links) |
| E51 (Tim) | The sentence reads well | Tim reads the note on the Vercel preview | Tim is happy with the wording | not counted: Tim's judgement |

Both counted evals were also checked the other way: with the lead's draft sentence applied locally (not committed), E49 and E50 pass.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Replace the linked sentence with the wording Tim confirms | E49, E50 |
| 2 | Push; Tim reads it on the preview | E51; E1-E50 all pass |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Wording | Lead's draft, as written | Tim, 2026-12-06: "approved, use the draft sentence as written" |
| Remove the link or point it elsewhere | Remove it | Nothing public to point at while the repo is private; the issue asks for removal |
| How strict E50 is on wording | Only the phrase "personal AI harness" and no link | Tim's own words are the requirement; the rest of the sentence stays his to tune without touching the eval |
| E49 scans all built text files, not just `href`s | Yes | A printed URL 404s just as a linked one does, and the scan costs nothing |
| E49 counted, not a guard | Counted | It fails today; after this spec it stays as the guard against a link coming back |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Should the title and `harness` tag change too? | No | Leave them | high: the brief says leave them | Low: the tag lists the note under harness; nothing links out |
