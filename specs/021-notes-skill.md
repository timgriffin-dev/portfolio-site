# 021: Notes as one-pagers, kept current by a skill

**Status:** approved (Tim, 2026-12-08, in the lead chat: "approve portfolio-site #86 impact low miss medium")
**Progress:** 3 of 3 phases done (portfolio-site #51 finalised after PR #80 merged, 2026-12-08); E195 passed 2026-12-08 (Tim: "notes look good")
**Risk** (set by Tim on approval, 2026-12-08):
- How bad if it's wrong? low (notes are text in a PR Tim edits before merging; the worst case is a stale or clumsy note, or a privacy slip that E192 and Tim's read both guard)
- How likely are the evals to miss a mistake? medium (the checks see shape, length, banned names and keywords; whether a lesson is true, the most important, and in Tim's voice is only Tim's read, E195)

## Goal

Tim, 2026-12-08: "are we keeping the 'this site' note current? make a skill to update notes for us. notes should be one pagers max, with THE most important lessons learned from each thing in the following categories: software development, ai engineering, creativity".

Tim's answers to this spec's questions (through lead, 2026-12-08):
1. Lessons on every note or only project pages? "project should be a summary of project and anything very interesting. notes should contain the lessons"
2. One page = 600 words? "sure"
3. Reshape all three existing notes in the first PR? "yes go ahead"

So: every plant (project) page is a short summary of the project and anything very interesting; every note is a one-pager that ends in the most important lessons under three headings. A project skill drafts both from what merged, as a pull request Tim edits and approves. The first run brings "This site" current.

## Scope

1. **Plant (project) pages:** a summary of the project and anything very interesting about it, at least 30 words, then a last `## Creativity` section of 1 to 6 bullets (about 3 to 6) on all the creative and design choices that went into the project, each at most 45 words; at most **600 words** in all (E190, E191). No "What I learned" section: lessons live in notes (E191). Battleship Lite's plant, empty today, gets its summary in the first run.
2. **The note format** (every note):
   - one page: at most **600 words** of body (E190);
   - ends in a `## What I learned` section with one or both `###` headings, in order: **Software development**, **AI engineering**; a note skips a heading it has nothing real for, and never has a Creativity heading (E191);
   - **Creativity** (on plant pages only) means the creative and design choices Tim made and what he learned from them: look and feel, characters and their personality, playful touches and surprises, how things should feel, and what he cut or simplified for taste. Clever technical solutions go under a note's Software development or AI engineering instead. If the work had no real creative choices, the skill asks in its PR rather than inventing one;
   - 1 to 3 bullets under each heading (THE most important, not everything), each at most 45 words, concrete and tied to something that happened;
   - the rest of the note (what it is, what happened) stays above, in whatever shape suits it.
3. **The skill** at `.claude/skills/update-notes/SKILL.md` (E193). When run, it:
   1. reads each note's and plant's `updated` (or `date`) and finds what merged since: `git log` on `main` (merge commits and their PRs), `gh pr list --state merged`, and the closed issues' decision comments;
   2. maps each change to its plant (the project summary: what it is, what's new, anything very interesting) and to the note(s) whose lessons it changes (a note's `plant`, its repos, what it's about); a lesson with no note to hold it is listed in the PR body as "no note yet", never forced in, and never put on the plant page;
   3. drafts the updates in Tim's first person, keeping his existing sentences where they're still true, and replaces lessons rather than piling them up, so each heading keeps only the most important 1-3; plant pages never get a "What I learned" section;
   4. bumps `updated` on what it changed;
   5. runs `node evals/notes-format.mjs words lessons privacy` (each part) and fixes what fails;
   6. opens a pull request on its own branch with a short list of what changed and why, for Tim to edit and approve. It **never merges**, never pushes to `main`, and never publishes: the notes are Tim's writing (all rights reserved).
4. **Privacy rules** the skill states and E192 checks on every note and plant:
   - never link or name the private AI workflow repo, its plugin or its step commands; "my personal AI harness", as the Battleship Lite note says it, is the limit;
   - nothing about the unannounced game beyond what `going-public.md` already says (a covered seedling, a game in progress), and never its name;
   - nothing private about any real person;
   - no new tags (`#76` drops them).
   - The skill file itself never contains the private tool's name, because E62 fails any tracked file under `.claude/` that does. It points to the Battleship Lite note for the allowed wording instead.
5. **First run, as part of the build:** reshape the three notes (`battleship-lite`, `going-public`, `making-the-garden-fast`) to the format, as drafts Tim edits; give the Battleship Lite plant a summary; and rewrite the "This site" plant as a summary covering what merged since 2026-12-06: the notes index (portfolio-site #59), the sheep island (portfolio-site #16), the Safari fix (portfolio-site #38), the email icon (portfolio-site #66) and the garden game (portfolio-site #51, PR #80) (E194). Lessons from that work go into the This site notes where they fit; any that don't are listed in the PR as "no note yet".

## Out of scope

- Running the skill on a schedule or after every merge. It's run by hand for now; a scheduled run can follow once Tim trusts the drafts.
- A general version in the private workflow repo. This skill is about Tim's notes, voice and categories, so it stays here.
- Dropping tags (`#76`), new notes for things with no note yet, and changes to how notes or plants render.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E190 | Every note and plant body is one page | `node evals/notes-format.mjs words` | Exit 0: every body <= 600 words (controls: 601 fails, 600 passes; >= 3 notes and 2 plants read) | no (guard): longest is `making-the-garden-fast`, under 600; it guards the reshaping, which adds lessons to it |
| E191 | Notes hold the lessons; plants are summaries with their Creativity | `node evals/notes-format.mjs lessons` | Exit 0: every note's last `##` is "What I learned" with Software development and/or AI engineering in that order, no Creativity heading, 1-3 bullets each, each <= 45 words; every plant has >= 30 words of summary, no "What I learned", and a last `## Creativity` section of 1-6 bullets, each <= 45 words (controls: a good note passes, as do notes with only one heading; notes with no section, no heading, swapped headings, a Creativity heading, four bullets or a section after fail; a good plant passes; a plant with lessons, no summary, no Creativity or seven Creativity bullets fails) | yes: all 3 notes have no "What I learned" and the Battleship Lite plant has no summary (baseline 2026-12-08) |
| E192 | No privacy leaks or new tags in notes and plants | `node evals/notes-format.mjs privacy` | Exit 0: no private repo link, name or step command, no game name, no family words, no tag a note didn't have on 2026-12-08 (controls: six planted leaks caught; "my personal AI harness" allowed) | no (guard): today's notes are clean; it guards the drafts |
| E193 | The skill exists with its rules | `node evals/notes-format.mjs skill` | Exit 0: `SKILL.md` has name `update-notes`, a description, and covers every rule in scope 1-4, including plant pages as summaries with a Creativity section and no lessons, notes without Creativity, and the Creativity definition with its good and bad examples; no private tool name in it | yes: the file doesn't exist (baseline 2026-12-08) |
| E194 | "This site" is current | `node evals/notes-format.mjs this-site` | Exit 0: `updated` >= 2026-12-08 and the text covers the notes index, sheep, Safari, email and the game by name (Curly or "have a wander"; control: a body where only the covered seedling names a game fails) | yes: updated 2026-12-06 and none of the five mentioned (baseline 2026-12-08) |
| E195 | The drafts are true, the most important, and Tim's voice | Tim reads the build PR's notes | Tim approves them (after his edits) | graded by Tim; not counted. **Passed** 2026-12-08: "notes look good" (Tim, lead chat) |

E192's "nothing found" has controls: it must catch a planted repo link, repo name, step command, game name, family mention and tag, and must allow the Battleship Lite wording. E190 and E191 read at least 3 notes and 2 plants or fail.

Baseline (2026-12-08, before any of the work): E191, E193 and E194 fail as listed; E190 and E192 pass (guards).

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Write the skill (`.claude/skills/update-notes/SKILL.md`), in Tim's terms, with the plant/note split, steps and privacy rules from scope 1-4 | E193 |
| 2 | First run, part one: reshape the three notes to the format (lessons added, trimmed to one page) and give the Battleship Lite plant its summary, as drafts for Tim | E191, E190 and E192 stay green |
| 3 | First run, part two: rewrite the "This site" plant as a summary covering portfolio-site #59, #16, #38, #66 and #51, with their lessons in its notes where they fit. May wait for PR #80 (#51) to merge; the build can land phases 1-2 first and add #51 when it merges | E194 (E190-E192 stay green) |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Spec number | 021 | 017, 019 and 020 are taken on open branches (#14, #71, #51) |
| Eval IDs | E190-E194 (E195 manual) | Spec 020 (#51) reserves E146-E185; renumbered from E183-E188 at lead's request |
| #51 before PR #80 merges (build) | Drafted in This site from issue #51 and PR #80, marked pending in the build PR | Brief: phase 3 goes ahead; Tim holds this PR or trims the game line until #80 merges |
| Where the Safari lesson goes (build) | A third Software development bullet in Making the garden fast | It's about the garden handing over from the poster; the notes index, sheep, email and game lessons have no note yet and are listed in the PR |
| Where the lessons live | End of every note, under `## What I learned`; never on plant pages, which are summaries | Tim, 2026-12-08: "project should be a summary of project and anything very interesting. notes should contain the lessons" |
| Plant summary length | 30 to 600 words | Tim says a project is a summary, so an empty plant page fails; 30 words is a few sentences |
| One page | 600 words of body (Tim: "sure") | About a printed page; the longest note today is under it, so it bites only as lessons are added |
| What Creativity means (after Tim's read, E195 part 1) | The creative and design choices Tim made (look and feel, characters, playful touches, how it should feel, what he cut for taste), not clever technical solutions; the skill carries a good and a bad example | Tim, 2026-12-08, relayed by lead: "not bad, but whe i say crativity - i mean more about the creative things i put into the game - not technical wit" |
| Where Creativity lives (after Tim's read, E195 part 2) | On each plant (project) page, as a last `## Creativity` section of about 3-6 bullets gathered across its notes and work; notes keep Software development and AI engineering only, at least one of the two | Tim, 2026-12-08, relayed by lead: "hmmm, maybe creativity doesnt belong in the notes section becaues not all notes are creative by nature. on the note home page, there should be a creativity section about all the creative stuff that went into it". Lead read "note home page" as the plant page, and Tim confirmed, 2026-12-08: "project page is right" |
| Plant Creativity bullet count (build) | 1 to 6 (aim for 3-6) | Lead asked for "about 3-6"; Battleship Lite has only two real creative choices, and the rule is never to invent one |
| "Most important" | 1-3 bullets per heading, each <= 45 words | Forces choosing; a bullet that needs more is a section of its own |
| Project skill, not a general one | `.claude/skills/update-notes/` in this repo | It's about Tim's notes, voice and categories; nothing reusable for other projects yet |
| Skill output | A pull request, never a merge or a push to `main` | The notes are Tim's writing; he edits and approves every word |
| Banned names in the eval | Built from parts, as in `go-public.mjs` | E65: no tracked file may name the private repo |
| Skill wording for the private tool | Doesn't name it; points to the Battleship Lite note's wording | E62 fails any tracked `.claude/` file that names it |
| Relations check | Flags a possessive followed by a relation word, and a bare list of relation words; the rule and its A to Z list are in `evals/lib/people.mjs` | Catches the common slip without listing names in a public file; Tim can reword |
| Timing evals | None | Text-only change; nothing renders differently |

## Open questions

All three were answered by Tim on 2026-12-08 (see Goal); none are open.

| Question | Answer |
|----------|--------|
| Lessons on every note, or only on project pages? | Notes hold the lessons; project pages are a summary and anything very interesting |
| One page = 600 words of body? | Yes |
| Reshape all three existing notes in the first PR? | Yes, as drafts he edits |
