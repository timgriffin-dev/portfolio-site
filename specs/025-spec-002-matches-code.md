# 025: Spec 002 says what the garden's code does

**Status:** approved (Tim, in lead, 2026-12-11)
**Progress:** 1 of 1 phases done
**Risk** (confirmed by Tim on approval, 2026-12-11):
- How bad if it's wrong? **low**: only `specs/002-garden-island.md` changes, and no code. At worst a reader of the public repo still finds a stale line in an old spec.
- How likely are the evals to miss a mistake? **low**: each eval reads the fact from the code and checks the spec says the same, so the spec can't drift back in these places unnoticed. They don't check spec 002's other lines, which later specs (003, 004, 016) already record changing.

## Goal

Go public, step 4 of 3-5 (portfolio-site #44). A cold review found spec 002, the garden island, contradicts the code in three places readers of the public repo would notice: it puts the sun in the upper left (the code has it upper right since spec 003), it still describes still rain when a cloud is tapped with reduce motion (rain was dropped), and its plant scales (1.7, 1.9, 1.45, 1.25) aren't the ones in `src/garden/plants.ts:140`. Bring those lines in line with the code, changing no behaviour.

## Scope

Edits to `specs/002-garden-island.md` only, each kept to the line it fixes:

- **Sun and light.** The island bullet (line 17): "Warm sun from the upper right". The easter-egg bullet (line 39): the sun is "upper right, where the light comes from"; and its "Only the garden changes … not the rest of the page" says spec 004 made the switch cover the whole page (the Decisions row already says so; the Scope line didn't). The Night decision (line 119): "moonlight from overhead", as `DAY_NIGHT.sunAt` has it (`[1, 12, 3]`), not "from the upper right". Each change notes the spec that made it (003 for the sun, 004 for the switch).
- **Rain.** The reduce-motion bullet (line 44) loses "tapping a cloud shows still rain for a moment and no flash": `src/garden` has no rain. Line 42's "rain and lightning were tried and dropped" stays, as history.
- **Plant scales.** The Plants decision (line 117) gives today's scales from `plantGeometry`, "seed 2.3×, sprout 2.6×, flower 1.95×, tree 1.6×", and the cloche's 2.3× from `clocheGeometry`. The phase 3 numbers stay as history in words ("first 1.7, 1.9, 1.45 and 1.25, then raised by about a third; see Notes stand out"), so the "N×" form appears once.
- Spec 002's header gets one line: "Corrected by spec 025 (2026-12-11) to match the code; later specs (003, 004, 016) record what changed after it shipped."

## Out of scope

- Any code change: the code is the truth here.
- Rewriting spec 002 to today's garden. Later specs record what changed after it shipped (the lamps, path, palette, sheep in 016; the whole-page switch in 004); spec 002 stays the record of what it built, corrected only where it contradicts the code without a later spec saying so.
- Other specs. If the review turns up the same kind of drift elsewhere, it goes in a follow-up.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E244 | The sun and light are where the code puts them | `node evals/spec-002.mjs light` | Exit 0: the code's daylight (`DAY_NIGHT.sunAt[0]`) and sun are upper right and its moonlight (`sunAt[1]`) overhead; spec 002 has no sun or light "upper left", says "Warm sun from the upper right", places the easter egg's sun "(upper right", says "moonlight from overhead", and its easter-egg bullet names spec 004. Control: the old lines in `evals/fixtures/spec-002-before.md` are flagged (7 problems) | yes: 7 problems (two "upper left" lines, the upper-right moonlight, and the four missing statements) |
| E245 | No rain described | `node evals/spec-002.mjs rain` | Exit 0: no file under `src/garden` has the word "rain", and every line of spec 002 that says "rain" also says "dropped". Control: the old reduce-motion line in the fixture is flagged | yes: line 44's still rain is flagged |
| E246 | The plant scales are the code's | `node evals/spec-002.mjs scales` | Exit 0: spec 002 gives "seed N×, sprout N×, flower N×, tree N×" exactly once, equal to the `k` table `plantGeometry` scales by (2.3, 2.6, 1.95, 1.6), and the cloche's scale equal to `clocheGeometry`'s `k` (2.3). Control: the fixture's old row is flagged (5 problems) | yes: all four scales differ and the cloche's is missing |
| CI | Nothing else changes | The PR's checks (1/6)–(6/6) | All green. Only `specs/002-garden-island.md` changes in the build, so the full suite is the guard that behaviour didn't | no (guard): passes on `main`; not counted |

**Baseline run:** https://github.com/timgriffin-dev/portfolio-site/actions/runs/48839836529 (E244-E246 failing first on GitHub's machines at 961a1d3, the commit that added them: the Checks workflow run by hand with `baseline`, which succeeds only if every check fails; run 2026-12-11 during the build)

Each eval was also shown passing on a throwaway edit of spec 002 with exactly the scope's changes (then reverted), so the checks are satisfiable as written.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Edit the five lines of spec 002 and add the header line; push and let CI run | E244, E245, E246; CI green |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| How far to correct spec 002 | Only lines that contradict the code with no later spec recording the change, plus the moonlight and whole-page switch lines found while checking the named three | Keeps the spec small and the history readable; a full rewrite would duplicate specs 003, 004 and 016 |
| Keep the old numbers? | Yes, in words, as history | Readers see why the plants are big without two conflicting "N×" lists |
| Evals | Static: read the fact from the code, check the spec states it, with the spec's old lines as a control fixture | If the code changes again, the eval fails and says which line of spec 002 to fix |
| Eval IDs | E244–E246 | Next free after E243 (spec 024); E238–E239 stay spare for spec 023 |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Also fix the moonlight and easter-egg lines, beyond the issue's three? | no | yes: same kind of contradiction, one line each | high | low: two extra sentences in an old spec |
