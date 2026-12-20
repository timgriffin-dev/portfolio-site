# 008: Birds come out less often; a long hold always lets them out

**Status:** done; approved by Tim (2026-12-05); E39 passed on the preview (Tim, 2026-12-05)
**Progress:** 3 of 3 phases done (E39: Tim on the preview, "looks good", 2026-12-05; evals shown failing first; built 2026-12-05: full run 35 of 35 pass; E34 missed by ~30 ms in earlier runs, on `main` too, see Decisions)
**Risk** (set by Tim, 2026-12-05): low / low
- How bad if it's wrong? low: one toy on the homepage garden (when birds come out of a pulled cloud), on a branch with a Vercel preview; `main` stays live. Nothing else in the scene changes.
- How likely are the evals to miss a mistake? low: the evals count exactly what the rule says (every long hold, the short-pull rate over 300 seeded pulls, the first flock's main-thread cost). What they can't say is whether 1 in 5 *feels* right; Tim judges that on the preview (phase 3).

## Goal

Pulling a cloud lets a flock of birds out too often (Tim, 2026-12-04, timgriffin-dev/portfolio-site#18). Make it rarer on an ordinary pull, and give a sure way to call them: **a cloud pulled and held for 1.25 s or longer always lets the birds out when let go.**

## How it works today

In `src/garden/scene.ts` (`pointerup`, when a cloud is `held`): every release of a cloud, tug or tap, rolls `Math.random() < 1/2`, and after two quiet releases in a row the next one always lets birds out (`quiet >= 2`). How long it was held plays no part. With that "never three quiet" rule the real rate is **4 in 7, about 57%** of all releases (a three-state chain: quiet 0, 1, 2). E36's baseline run measured it too: 9-10 of 20 one-second pulls let birds out. With reduce motion there are never birds. `birds()` in `src/garden/play.ts` keeps up to three flocks in the air; a fourth reuses the oldest.

## Scope

- **Short pulls (released before 1.25 s): 1 in 5 (20%), no streak rule.** Proposed because:
  - it turns the birds into a find rather than the normal result: most pulls just stretch and wobble the cloud;
  - a visitor who plays still sees them: at 1 in 5, about two in three people who tug five times see a flock, nine in ten by ten tugs;
  - the streak rule ("never three quiet in a row") goes: the long hold is now the sure way, and the streak rule is what pushed today's rate from 50% to 57%. Without it the rate is simply the roll.
  - Alternatives if 1 in 5 feels off on the preview: 1 in 4 (25%) or 1 in 6 (17%). One number in the code; E37's bounds move with it.
- **Long holds: a press on a cloud that lasts 1.25 s or more always lets the birds out when let go**, from where it was grabbed, as today. Measured with the pointer events' own timestamps, `pointerdown` to `pointerup`. A still press counts as well as a pulled one (on a phone they're the same gesture; nothing for the visitor to get wrong). A long hold doesn't roll the dice.
- **Unchanged:** taps and tugs on a cloud are both "pulls"; no birds with reduce motion; a cancelled press (a swipe that became a page scroll) lets none out; clouds hidden behind the island can't be grabbed (E20); up to three flocks in the air.
- **Spec 007's start stays fast.** The birds' shader is still compiled after the fade, not before the first frame. A long hold pressed the moment the garden is ready releases 1.25 s later, after that compile has started; E38 checks that the first flock then causes no freeze on a phone with a 4x slower CPU.
- **Eval hooks** (only with `?eval`, like the existing ones): `?eval&seed=N` makes the short-pull roll come from the seeded generator in `src/garden/random.ts` instead of `Math.random`, so the rate eval gives the same answer every run; only short-pull releases draw from it. `__garden.state()` adds `launches` (flocks let out so far) and `pulls` (cloud releases so far). Visitors still get `Math.random`.
- **E20 updated in this spec:** it tugged up to 12 times expecting at least one flock; at 1 in 5 that would miss about 7% of runs. It now tugs up to 40 times (misses about 0.01%), and its "about every other time" wording becomes "sometimes". E37 checks the rate itself. Still passes today.

### Option for Tim: a cue at 1.25 s (Tim, 2026-12-05: no cue)

Nothing tells the visitor a hold has reached 1.25 s; the birds simply always come. If Tim wants a hint that fits the garden's quiet style: **at 1.25 s the held cloud swells very slightly (about 4%) and settles**, like a held breath, with no sound, text or glow. Off with reduce motion. Claude's lean is **no cue**: the hold is a little secret to find, and a cue explains it away. If added, it's one small change with its own eval (the cloud's scale at 1.3 s vs 1.0 s).

## Out of scope

- How the birds look or fly, how many fly per flock, and where they go.
- The plane, bees and other sky play.
- A first tug pressed during the 0.3 s fade, before the birds' shader is compiled (a short tug, released before 1.25 s, at 1 in 5): possible today too, and now rarer. Not measured here; a follow-up if Tim ever sees a hitch then.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E35 | Specs 001-007 still hold | `/harness:evals` | All pass. Guards that matter here: E16 (no task over 100 ms, 4x slower CPU), E20 (sometimes birds, never every time, in up to 40 tugs; none from a cloud behind the island), E21 (no birds unless a cloud is pulled), E30 (pulling a cloud doesn't pause the island), E34 (fast start) | no: E20 (as updated) passes today; the rest unchanged |
| E36 | A hold of 1.25 s or more always lets birds out | `npm run eval:bird-hold` | `?eval&seed=7`. Laptop (mouse): 40 of 40 cloud holds of 1.3 s (by the page's clock, each ≥ 1,250 ms) let a flock out; phone (touch): 10 of 10. Controls: 20 pulls held 1.0 s don't all let birds out (expected about 4); tapping empty sky lets none out; with reduce motion, 3 holds of 1.3 s let none out | yes: confirmed 2026-12-05 (laptop: hold 2 let none out; phone: hold 4 let none out; control: 9 of 20 one-second pulls let birds out) |
| E37 | Short pulls let birds out about 1 in 5 | `npm run eval:bird-odds` | 100 short pulls (about 0.15 s) on each of `?eval&seed=1`, `2`, `3`, counted with `state().launches` and `pulls` (a pull that missed the cloud doesn't count): 14-27% of all 300 let birds out (a fair 20% lands there about 99.7% of the time; the fixed seeds make it the same every run), and each seed's 100 within 8-34%. Controls: seed 1 run again gives the same flock-or-not sequence for its first 30 pulls (the seed is in effect); 2 holds of 1.3 s add exactly 2 to `launches` (the counter sees flocks) | yes: confirmed 2026-12-05 (no seed or counters; today 12 of 20 short pulls, 60%, let birds out) |
| E38 | The first flock doesn't freeze the page | `npm run eval:bird-stutter` | Phone, 4x slower CPU (as E16): a cloud is pressed the moment `#garden` is ready and held 1.3 s; at least one flock comes out, and from the press to 2 s after letting go no task is over 100 ms and total blocking ≤ 150 ms. Control: a 200 ms block made in the page in the same kind of window is caught | no: guard, passes today (first flock on the first hold; longest task under 50 ms) |
| E39 | It feels right | Tim, on the preview | Graded by Tim: an ordinary pull mostly just wobbles the cloud; a long hold always brings birds; nothing stutters | yes, by Tim's report in #18 |

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Evals E36-E38 written and shown failing first (E36, E37) or passing as a guard (E38); E20 updated to 40 tugs (done 2026-12-05) | (none) |
| 2 | Build: short pulls 1 in 5 with no streak rule; holds of 1.25 s always release; `?eval&seed=` and `launches`/`pulls` hooks; no cue (Tim, 2026-12-05) (done 2026-12-05) | E36, E37; E1-E38 all pass |
| 3 | Preview; Tim pulls clouds on laptop and phone (done 2026-12-05: "looks good") | E39 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Short-pull rate | 1 in 5 (20%) (Tim, 2026-12-05) | See Scope. Today is about 57% |
| Streak rule ("never three quiet") | Dropped (Tim, 2026-12-05) | The long hold is the sure way now; the streak rule only raised the rate |
| What counts as a long hold | Press to release ≥ 1.25 s, on a cloud, moved or not; from the events' timestamps | Tim's rule; a still press and a pull are the same gesture on a phone. The page's clock, not the eval's, decides |
| Seeded luck in evals | `?eval&seed=N` only; visitors keep `Math.random` | Fixed seeds make the rate check give the same answer every run instead of failing at random |
| E36 counting holds (build) | Keep holding until 40 holds land on a cloud (up to 10 misses), like E37 | Its loop spent one of the 40 on a press that missed a drifting cloud, so one miss failed it even with 39 of 39 flocks. The bar is unchanged |
| E34 during the build | Not changed here | Passed in the final full run; earlier it missed by about 30 ms (live at 671-682 ms vs 650) on this branch and the same on `main` (0ff0ef6: 673, 675 ms) on the same machine; at spec 007's merge it read 600 ± 20. Spec 008 doesn't touch the load path |
| Today's rate, measured | E36's baseline control: 9-10 of 20 one-second pulls let birds out (two runs); E37's baseline: 12 of 20 short pulls (60%) (2026-12-05) | Matches the 4-in-7 sum |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Is 1 in 5 the right rate for a short pull? | Answered: 1 in 5 (Tim, 2026-12-05); can still be tuned on the preview (`BIRD_ODDS` in `src/garden/scene.ts`) | | | |
| A cue at 1.25 s (the cloud swells slightly)? | Answered: no cue (Tim, 2026-12-05) | | | |
| Risk low / low? | Answered: low / low (Tim, 2026-12-05) | | | |
