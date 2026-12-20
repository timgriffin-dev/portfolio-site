# 004: The homepage below the garden

**Status:** approved (Tim picked the look from mock-ups, 2026-12-04)
**Progress:** 2 of 3 phases done (Tim shipped it straight to the live site; his look there is phase 3)
**Risk:**
- How bad if it's wrong? low: styling only, on a branch; `main` stays live.
- How likely are the evals to miss a mistake? medium: scripts can check readability, icons and the fades, not taste. Tim's look covers that.

## Goal

Tim wants the site to look nicer, starting with the homepage below the garden. Today the notes list is in the browser's default font with orange links that match nothing on the island, and the garden ends in a hard edge (worst on an iPhone at night: a navy sky stopping dead on a dark page). Make the page below the garden quiet and of a piece with the garden and the name in the sky.

## Scope

Tim chose option C ("quiet") from three mock-ups, plus soft edges on the garden:
- **Notes heading** in the same spaced capitals as the name (Jost), with a line under it: "1 note growing" (or "N notes growing").
- **Each note:** a small plant icon for its stage (seed, sprout, flower, tree, matching the island), the title in Jost in leaf green, the stage name in small spaced capitals, the description under it. Thin lines between notes; no boxes.
- **Colours from the garden:** links leaf green (dark green by day, pale green at night) instead of orange, site-wide.
- **Footer** in small spaced capitals.
- **The sun/moon switch changes the whole page** (Tim, 2026-12-04), not just the garden: with soft edges, a day garden fading into a dark page looked broken. For this visit only: nothing is stored, and a reload or a note page follows the device's setting again.
- **Sky to the top:** the garden starts at the very top of the page (no strip of page above it). On phones the sky runs up behind the clock while the name stays as far down as before (E22: at least 48 px).
- **Soft edges:** the garden fades into the page at the bottom on every screen, and at the sides too on wide screens (where the page shows beside it). No hard edge by day or night.

## Out of scope

- Note pages' layout (a later spec; they do pick up the new link colour and footer).
- Repo activity (now spec 005, see NOTES.md).

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1–E25 | Specs 001–003 still hold | `/harness:evals` | All pass, Lighthouse ≥ 95 included | no: they pass today |
| E26 | Every note shows its stage's plant | `npm run eval:note-list` | On the homepage, there's one list item per note in the collection; each has a plant icon whose stage matches the note's; the heading is in Jost; a line says how many notes are growing, with the right number. Control: the number of notes is read from `src/content/notes` and is above 0 | yes: confirmed 2026-12-04 (no icons, heading not in Jost, no count line) |
| E27 | The list is readable, day and night | `npm run eval:list-contrast` | Link, description, stage label and footer text each reach 4.5:1 contrast (WCAG AA) against the page background, by day and night. Control: a pale pair (light green on cream) must fail the same check | passes on today's orange links (a guardrail); shown failing 2026-12-04 with a pale green link (1.6:1) |
| E28 | The garden has no hard edges | `npm run eval:soft-edges` | By day and night, on laptop and phone: the garden's bottom row of pixels is within a small difference of the page background, and on a laptop so are its left and right edges halfway down. Control: a row 40% of the way down (open sky) does differ from the page, so the check can see a difference | yes: confirmed 2026-12-04 (hard bottom edge at night, about 40 off the page colour; hard sides on a laptop) |

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 ✅ | E26–E28 with their controls; shown failing | none yet (done 2026-12-04) |
| 2 ✅ | Build: quiet list with icons, garden colours, footer, soft edges; posters without the fade | E26–E28; E1–E25 still pass (done 2026-12-04) |
| 3 | Tim's look | Tim's look check |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Look | Option C, "quiet" (Tim's pick from three: cards, a stepping-stone path, quiet) | Calm, lets the garden lead; matches the spaced-capitals name |
| Stage icons | Small inline SVGs drawn to match the island's plants, hidden from screen readers (the stage is also written as text) | No extra files to download; the word is what screen readers read |
| Soft edges | A CSS mask fading the garden to transparent, so the page shows through whatever its colour | Works by day and night without matching colours by hand; one rule |
| Jost everywhere | Loaded from the shared layout, so note pages' footer gets it too; only downloaded where a page uses it | The footer changed on every page |
| Sun/moon switches the page | The switch sets `data-theme` on the page, which overrides the device's setting for this visit; page colours fade over the same 1.6 s. E18 now checks the page switches too (it used to check the page didn't) | Tim chose "just this page" over remembering the choice: remembering needs a script that runs before the page draws, which breaks the no-blocking-JavaScript rule (E6) or flashes the wrong colours on note pages |
| Bug: birds from nowhere | A press grabs a cloud only if it's the nearest thing under the pointer (island and plants block clouds behind them). E20 now parks a cloud behind the island and checks four drags there turn the island and let no birds out | Tim saw birds fly "randomly from the sky" (2026-12-04): drags on the island grabbed clouds drifting behind it. Reproduced first: 0 of 4 drags turned the island, 2 let birds out |
| Path and bench | The stepping-stone path runs from the front-left edge in an S-bend past the lamps, round the near side of the pond, to a wooden bench on the far bank that looks back across the water at the garden; small side paths branch off to every plant (Some Lights On included), added automatically for new notes | Tim, 2026-12-04: the old path stopped halfway; then the bench's back faced the path's end; and Some Lights On had no path. A path should lead somewhere, and every plant should be reachable |
| No stone rings | Note plants keep the glow and white marker; the ring of pale stones round them is gone, and so is the ring of pebbles round the pond, which is a touch bigger (radius 1.15 to 1.3) | Tim wasn't keen on either ring: too fussy |
| More natural (Tim, 2026-12-04) | Path stones flatter, set into the grass, in warm mixed greys and tans, unevenly spaced; lamp posts weathered wood and a little shorter, with a fourth at the end of the path by the bench; the pond level all the way round with a mossy rim, reeds, cattails and three lily pads; plant markers pale wood with a white card pinned on (Tim's ask), Some Lights On's sign too | Things that read as "placed by a computer": identical evenly spaced stones, black metal posts, and water filling only the low side of a sloping bowl |
| Spec numbering | This is 004; repo activity becomes 005 | Tim asked for polish first |

## Open questions

None.
