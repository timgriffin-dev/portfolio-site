---
name: update-notes
description: Drafts updates to the garden's notes and plant pages from work merged since each was last updated, keeps every note a one-pager ending in its most important lessons and every plant page a summary ending in its creative choices, and opens a pull request for Tim to edit. Never merges. Use when asked to update the notes, bring a plant or "This site" current, or run update-notes.
---

# update-notes

Keeps the garden's writing current. Two kinds of page live in `src/content/`:

- **Plant (project) pages** (`src/content/plants/*.md`) are a **summary** of the project: what it is, what's new, and anything very interesting about it, then a `## Creativity` section. At least 30 words of summary, at most 600 words in all. Plant pages never get a "What I learned" section: the lessons live in notes.
- **Notes** (`src/content/notes/*.md`) are one-pagers about something that happened. Each holds the engineering lessons. Notes never get a Creativity heading: Creativity lives only on the plant page, because not every note is creative by nature.

The words are Tim's (all rights reserved). This skill only drafts them: every change goes out as a pull request he edits and approves.

## The note format

Every note:

1. Is one page: at most **600 words** of body (frontmatter doesn't count).
2. Says what the thing is and what happened first, in whatever shape suits it.
3. Ends in a `## What I learned` section, the last `##` section, with one or both of these `###` headings, in this order:
   - `### Software development`
   - `### AI engineering`

   Skip a heading when the note has nothing real for it; never pad one.
4. Has 1 to 3 bullets under each heading it has, at most three: THE most important lessons, not everything. Each bullet is at most 45 words, concrete, and tied to something that happened ("the Safari bug only showed on a real iPhone, so..."), never a platitude.

## The plant page format

1. The summary: what the project is, what's new, and anything very interesting.
2. Ends in a `## Creativity` section, the last section: about 3 to 6 bullets (1 at the least, 6 at most) on all the creative and design choices that went into the project, gathered across its notes and work. Each bullet is at most 45 words.

### What goes under Creativity

Creativity means the creative and design choices Tim made, and what he learned from them. Not technical wit.

- **It covers:**
  - look and feel: the toy look, the colours, the low-poly style;
  - characters and their personality: Curly, the sheep, the frog, an idea like the cat;
  - playful touches and surprises: the joyride, the hidden ideas;
  - how things should *feel*: calm, cosy, "have a wander";
  - what he cut or simplified for taste: dropping the boulders, a single tree to hop to.
- **It excludes:** clever technical solutions, however neat. Those go under Software development or AI engineering in a note.
- **Bad:** "A clever trick to reuse geometry." (That's a technical lesson.)
- **Good:** "Curly sits on the bench until you ask him to play; the invitation matters more than the controls."

If the new work had no real creative choices, leave Creativity as it is; don't invent one. When unsure, ask Tim in the pull request.

## Steps

1. **Find each page's date.** Read `updated` (or `date` if there's no `updated`) from the frontmatter of every note and plant.
2. **Find what merged since.** For each plant's repos (its `repos` list) and each note's `repo`/`repos`:
   - `git fetch origin && git log origin/main --merges --since=<date> --format='%h %ad %s' --date=short` for merge commits and the PRs they name;
   - `gh pr list --state merged --search "merged:>=<date>" --json number,title,body,closingIssuesReferences,mergedAt` for merged PRs (merged pull requests are the source of truth for what shipped);
   - the closed issues those PRs close (`gh issue view N --comments`), for the decisions and the why;
   - the spec each PR built (`specs/NNN-*.md`), for its Decisions table.
3. **Map each change.**
   - To its plant: does it change what the project is, add something new, or add something very interesting? Then it belongs in the plant's summary.
   - Creative and design choices go to the plant's `## Creativity` section, merged with what's there (keep at most 6, replacing weaker ones).
   - To the note(s) whose lessons it changes: a note's `plant`, its repos, what it's about. A lesson with no note to hold it is listed in the PR body under "no note yet". Never force it into a note it doesn't fit, and never put it on the plant page.
4. **Draft the updates** in Tim's first person ("I", "my"), plain and direct, the way the existing notes read:
   - keep his existing sentences wherever they're still true; change only what the new work changed;
   - **replace** lessons rather than piling them up: each heading keeps only the most important 1-3, so a new lesson pushes out a weaker one;
   - trim the body above the lessons until the note fits in 600 words;
   - plant pages stay summaries with their Creativity section: no lessons, no "What I learned".
5. **Bump `updated`** to today's date on every note and plant you changed (add the field if it's missing). Leave `date` alone: it's when the page was planted.
6. **Run the checks** from the repo root and fix what fails:
   - `node evals/notes-format.mjs words` (one page)
   - `node evals/notes-format.mjs lessons` (the format; plants as summaries)
   - `node evals/notes-format.mjs privacy` (the privacy rules below)
7. **Open a pull request** on a branch of its own (never `main`), titled `Notes: <what changed>`, with a short list of what changed on each page and why (which merged PR or issue), plus any "no note yet" lessons. Then stop.

## Never

- **Never merge**, never push to `main`, never publish. Tim edits and approves every word.
- Never write lessons on a plant page, or a Creativity heading in a note.
- Never invent a lesson, quote, or number that the merged work, issues or specs don't back.

## Privacy

This repo is public. On every note and plant:

- **The private AI workflow tool.** Never link it, name it, or name its plugin or step commands. Describe it only the way the Battleship Lite note does (`src/content/notes/battleship-lite.md`, its second paragraph): copy that wording, nothing more specific. (This file doesn't spell the wording out, because tracked files under `.claude/` may not name the tool.)
- **The unannounced game** under the glass cloche on the island: nothing beyond what `src/content/notes/going-public.md` already says (a covered seedling, a game in progress), and never its name.
- **Real people:** nothing private about any real person: who they are to you or to anyone else, their health, money, home or contact details. `node evals/people.mjs tree` checks the first of these in every file.
- **No new tags.** Never add `tags` to a note that has none, or a new tag to one that has some. Tags are being dropped.
