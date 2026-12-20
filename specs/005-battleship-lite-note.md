# 005: Rewrite the Battleship Lite note, and link notes to their code

**Status:** approved (Tim, 2026-12-04)
**Progress:** 3 of 3 phases done (Tim finished his rewrite, 2026-12-04)
**Risk:**
- How bad if it's wrong? low: one note's words and a small addition to note pages, on a branch.
- How likely are the evals to miss a mistake? medium for the words (Tim judges those), low for the link.

## Goal

Tim wants to rewrite the parts of the Battleship Lite note he isn't happy with, and readers should be able to get from a note to its code. Today the note's repo is only in its frontmatter, so no reader ever sees it.

## Scope

- **Tim's rewrite** of `src/content/notes/battleship-lite.md` (he's writing it himself).
- **"Code on GitHub" under the title** of every note page that names a repo: a link to each repo, the note's own project first. A note can name several (`repos: [owner/name, ...]`, as decided in NOTES.md); the single `repo` field keeps working.
- **Lower the island about 20 px on laptops** (from NOTES.md "Small tweaks to do"), if it still looks right.

## Out of scope

- Repo activity making plants fuller (later; NOTES.md).

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1–E28 | Specs 001–004 still hold | `/harness:evals` | All pass | no: they pass today |
| E29 | Notes link to their code | `npm run eval:note-repos` | For every note whose frontmatter names a repo (`repo` or `repos`), its page shows a link to `https://github.com/<owner/name>` for each, in the header under the title, before the note's text; a note naming none shows no such line. Control: the page's title (`h1`) is found, so a broken page can't pass | yes: confirmed 2026-12-04 (no link under the title) |
| Tim's read | The note says what he wants | Tim reads it on the preview or live site | He's happy with it | n/a: manual |

## Phases

| # | What | Evals |
|---|------|-------|
| 1 | E29, shown failing | none yet |
| 2 | Repo links on note pages; the island tweak | E29; E1–E28 still pass |
| 3 | Tim's rewrite in, then ship | Tim's read |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Where the link goes | A small line under the title: "Code on GitHub: BattleshipLiteApp" | Tim asked for it under the title; readers see it before they start reading |
| How the link looks | Small green pills, one per repo, with the GitHub mark, the repo name and a ↗ arrow; no underline; a soft green fill on hover (Tim, 2026-12-04) | Reads as a button, not a footnote. Links inside sentences keep their underline (colour alone isn't enough there); this one is a button on its own line |
| Several repos | `repos: [...]` list, own project first; the old single `repo` still works | NOTES.md: many notes will also point to harness |

## Open questions

None.
