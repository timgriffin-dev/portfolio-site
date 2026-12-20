# 011: A steady fast-start check (E34)

**Status:** approved by Tim, 2026-12-06 ("Approve low / medium"); built
**Progress:** 2 of 2 phases done (phase 1: E34 rewritten; phase 2: busy threshold measured and lowered to a third of the cores, busy reading switched to CPU use over 1 s; full run 2026-12-06: 48 of 48 pass)
**Risk** (set by Tim, 2026-12-06):
- How bad if it's wrong? **low**: only the eval changes; no site code, nothing a visitor sees. The worst case is an eval that waves through a slower start, and E53 below proves it still catches every speed-up spec 007 made.
- How likely are the evals to miss a mistake? **medium**: the known regressions are caught by name, whatever the machine's speed (E53). A new, unknown slowdown passes the clock check if it stays under the limit minus today's quiet median: about 225 ms on the "performance" power profile (live ~575, limit 800) and 60–150 ms on "balanced" (live 650–740). At the calibration's widest stretch (×1.0625, live limit 850) that grows to about 275 ms on "performance" and 110–200 ms on "balanced". (The first draft said 100–150 ms; the recheck of 2026-12-06 found the true numbers.)

## Goal

E34 guards spec 007's fast start (the live island shows soon after the page loads, on a phone with a 4× slower CPU). Since 2026-12-05 it fails on every run, on `main` and on every PR, at 657–687 ms against its 650 ms limit (timgriffin-dev/portfolio-site#28, #36), so it blocks every PR's eval run. Find out whether the site got slower or the check is fragile, and make E34 a check that fails only when the fast start really got lost.

## What the measurements say (2026-12-06)

All on this machine, Node 26, the pinned Chrome 158 with its software GPU, E34's own setup (phone size, 4× slower CPU, cache off). Raw data and the scripts: `~/.cache/e34-bisect/` (`bench.mjs` takes turns between builds every round, so machine load hits them all alike).

1. **The site didn't get slower.** Six builds from the commit where E34 passed through today's `main`, 15 loads each, taking turns:

   | Build | What it added | live p10 / p50 / p90 | ready p50 |
   |---|---|---|---|
   | 0ff0ef6 | spec 007 merged (E34 passed then at about 580–620) | 653 / 673 / 683 | 972 |
   | 5fca906 | birds (#27) | 656 / 667 / 687 | 970 |
   | 2d0dcd3 | island mark, link card, phone fixes (#33) | 662 / 671 / 684 | 969 |
   | 500ae17 | posters remade (#33) | 654 / 678 / 688 | 969 |
   | 9071425 | #33 merged | 658 / 674 / 690 | 970 |
   | cd3cdc9 | today's `main` (#35) | 668 / 679 / 684 | 979 |

   Every load phase (code, build steps, shaders, first frame) is within a few ms across all six. The diff since 0ff0ef6 doesn't touch the load path either: #33 added header markup, meta tags, icons and a tiny reload script; #27 changed only what happens after a click. **The same code on the same pinned Chrome now runs 60–70 ms slower than it did on 2026-12-05.** The Node version makes no difference (v22 and v26 taking turns: 669–722 ms either way). The cause is the machine's state (a laptop on the "balanced" power profile; heat or power are the likely suspects), and it can't be pinned down after the fact.

2. **Why the clock moves with the machine:** about 380 of the ~670 ms is the software GPU compiling shaders (~270 ms) and drawing the first frame (~108 ms). That runs in Chrome's GPU process, which the 4× CPU slowdown doesn't touch, so it runs at whatever speed the host CPU has right now. Spec 007 already recorded `live` at 600 ± 20 ms after its cuts, which left only 30–50 ms of headroom under 650.

3. **Under load the clock means nothing.** With 12 of the 16 cores busy (load average 13, like #28's 14): `main` live 1,340–1,820 ms, ready ~2,000. A build with the night shaders compiled before the first frame again (a real regression) measured *faster* than `main` there (1,270–1,790).

4. **What each spec-007 speed-up is worth in this Chrome.** Each undone in a real build (the patches in `evals/fixtures/lost-cuts/`), 10 loads each, taking turns with `main`:

   | Undone | live p50 | ready p50 | live → ready | Shaders before first frame | 3D code fetch starts |
   |---|---|---|---|---|---|
   | nothing (`main`) | 674 | 971 | ~300 | 7 | ~42 ms, before idle (~86) |
   | **fade** back to 0.9 s | 669 | 1,567 | ~900 | 7 | before idle |
   | **shaders**: all compiled before the first frame | 745 | 1,250 | ~510 | 11 | before idle |
   | **download** waits for idle again | 670 | 976 | ~300 | 7 | ~66 ms, **after** idle |

   So the clock alone catches the fade (via `ready`) and the shaders (+71 ms) but **can never catch the download one**: on localhost the download is instant. On an iPhone it was 159 ms (spec 007). Each cut has its own sign that doesn't depend on the machine's speed: the live → ready gap, the shader count the garden already marks (`garden: shader count`), and the 3D code's fetch start against the `garden: idle` mark.

5. **The clock drifts within the hour, too.** An hour after table 1, on a machine just as quiet (load 2–4), the same `main` build read live 681–736 (median 707, up from 674). Ready had also turned **bimodal**: the 0.3 s fade reported done after either ~300 ms or ~520–600 ms (in 0–1 of 15 loads per build earlier; 5–8 of 10 now). That happens just as often on 0ff0ef6 (spec 007) as on `main`, so it's the machine's state again, not #27 or #33. Measured again in that state, 10 loads each:

   | Undone | live min / p50 / max | ready p50 | live → ready | Shaders | Fetch before idle |
   |---|---|---|---|---|---|
   | nothing (`main`) | 681 / 707 / 736 | 1,231 | 291–555 | 7 | 10 of 10 |
   | fade | 695 / 724 / 738 | 1,623 | 899–916 | 7 | 10 of 10 |
   | shaders | 785 / 804 / 828 | 1,288 | 470–521 | 11 | 10 of 10 |
   | download | 692 / 718 / 743 | 1,252 | 297–580 | 7 | **0 of 10** |

   The three lost-cut signs stay just as crisp; only the clock moved. Across all 190 quiet loads of `main`-equivalent builds: live 644–736, ready up to 1,320, live → ready up to 602.

## Scope

E34 (`evals/fast-start.mjs`) is rewritten to check spec 007's speed-ups directly and keep the clock as a backstop:

1. **Busy guard first.** How many cores other work keeps busy (CPU use from `os.cpus()`, less E34's own node and Chrome processes), read over 1 s before, over each single load (about 1–3 s apiece), and over 1 s after; the highest counts. (The draft said the 1-minute load average, `os.loadavg()`; phase 2 replaced it with CPU use, since the load average lags, the review added a reading across the measurement, and the recheck made it per load, so a short job isn't averaged away: see Decisions.) Over a third of the cores (`os.availableParallelism() / 3`; half in the first draft, lowered by phase 2's measurements) means the clock limits aren't judged: E34 **fails** with `machine busy (X of N cores busy): E34's clock limits aren't judged on a busy machine; rerun when it's quiet`. `FAST_START_BUSY` overrides the reading (`FAST_START_LOADAVG` in the draft), for E54's control only.
2. **Median of 5 loads** (was 3): one slow load no longer decides. Costs about 6 s.
3. **Lost-cut checks**, each printing its own `lost cut: <name> (...)` line with the numbers when it fails:
   - `lost cut: fade`: the median live → ready gap is over **700 ms** (today ~300 or ~550; 0.9 s fade 896–916).
   - `lost cut: shaders`: in any load, the `garden: shader count` mark's `detail` is over **7** by day (today exactly 7; all compiled first, 11). A new shader in the day's first frame then has to be a deliberate change, raised here with a line in that spec's Decisions.
   - `lost cut: download`: in any load, the 3D code (`scene.*.js`, from Resource Timing) starts fetching after the `garden: idle` mark (today ~45 ms before; undone, always after).
4. **Clock backstop**: median live ≤ **800 ms**, median ready ≤ **1,400 ms** at the machine's normal speed, **calibrated** (Tim, 2026-12-06: "Calibrate (Recommended)"): a fixed piece of work in node (the reference) is timed before each load, and its median over the normal 140 ms gives the ratio. Up to 1.15 the limits stay as written. Up to 1.25 they stretch by 1 + 0.25 × (ratio − 1), at most ×1.0625 (live 850, ready 1,488). Over 1.25, or with no usable reading, E34 fails `machine slow` without judging the clock, naming battery power when that's why. `FAST_START_REF_MS` forces the reading, for E68's control only. What the clock catches is in the Risk line: about 225–275 ms on "performance", 60–200 ms on "balanced"; the known regressions are the lost-cut checks' job.
5. **On any failure, print the median of each load phase** (code, build steps, shaders, first frame, fade), so the failure says where the time went.
6. Keep the slow-garden control (live 1.5 s, ready 2 s must fail the clock check).
7. Update E34's `checks` line in `evals/evals.toml` and the header comment in `fast-start.mjs`; add a pointer from spec 007's "E34's limits" decision to this spec.

## Out of scope

- Any change to the site or the garden (the code isn't slower; see above).
- ~~Making the clock machine-independent with a calibration run~~: brought into scope after the review's full run, when the backstop flaked again (Scope 4, Decisions).
- Finding out exactly why the machine's speed drifts (power profile, heat).
- Why the 0.3 s fade sometimes reports done ~250 ms late in the evals' Chrome (measurement 5). It happens on spec 007's own build too, so it isn't new; whether a visitor ever sees it is a question for a follow-up.
- The other timing evals (E16 and friends) under load: not shown failing; a follow-up if they do.
- E35 (Tim's iPhone reading) is unchanged and still the real check of speed on a phone.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1–E33, E35–E50 | Specs 001–010 still hold | `/harness:evals` | All pass. No site code changes, so nothing should move | no (guard): spec 010's full run on 2026-12-06 passed 44 of 45, E34 the only failure |
| E34 | The fast start, rewritten (Scope 1–6) | `npm run eval:fast-start` | On a quiet machine at normal speed: no load missing a time, no lost cut (fade gap ≤ 700 ms, ≤ 7 day shaders, code fetched before idle), median live ≤ 800 and ready ≤ 1,400 ms over 5 loads (stretched at most ×1.0625 by the calibration); built-in controls (calibrated limits, missing times) and the slow-garden control fail as they should | yes: baseline below |
| E52 | E34 is steady on a quiet machine | `for i in 1 2 3 4 5; do npm run eval:fast-start \|\| exit 1; done` (after build) | 5 of 5 E34 runs pass on `main` as it is | yes: baseline below |
| E53 | E34 catches each speed-up undone, by name | `npm run eval:lost-cuts` (`evals/lost-cuts.sh`) | Each real patched build (`evals/fixtures/lost-cuts/{fade,shaders,download}.patch`) fails E34 with its own `lost cut: <name>` line and neither of the other two. A patch that no longer applies fails E53 (remake it; don't drop it) | yes: baseline below |
| E54 | A busy machine is named, not timed | `FAST_START_BUSY=99 npm run eval:fast-start` (`FAST_START_LOADAVG` at baseline) | E34 fails, says `machine busy`, and prints no clock verdict (`(max `) | yes: baseline below |
| E68 | A slow machine is named, not timed (added by the recheck, 2026-12-06) | `FAST_START_REF_MS=999 npm run eval:fast-start` | E34 fails, says `machine slow`, and prints no clock verdict (`(max `) | no (guard): f1d963f already said `machine slow` for a 999 ms reading; what the recheck found missing was a control for it, and a NaN reading that passed silently (now fails as slow, in E34's built-in control) |

**Baseline, 2026-12-06** (`run_evals.py --baseline --only E34 E52 E53 E54`, Node 26, load 2–3): 0 of 4 pass, as it should be.

- **E34** fails on the 650 ms limit: `the live island starts showing at 732 ms (max 650)`, `the garden is ready at 1271 ms (max 1000)` (median of 3).
- **E52** fails on its first E34 run, the same way.
- **E53** fails all three: each patched build fails E34 only on the clock (fade: live 731, ready 1,620; shaders: live 804, ready 1,319; download: live 716, ready 1,243), never with `lost cut: <name>`. The download build fails only because `main` fails too.
- **E54** fails: with `FAST_START_LOADAVG=99`, E34 reports live 738 and ready 1,274 against its limits, not `machine busy`.

Control for E53's "nothing found" (no `lost cut:` line): the patches do apply and build, and the bench shows each one moves its own sign (shaders 7 → 11, fetch before idle 10/10 → 0/10, fade gap ~300 → ~910), so the missing lines come from E34, not from a broken patch.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Rewrite E34 as in Scope 1–7 | E34, E53, E54 |
| 2 | Confirm the busy threshold: run E34 with 0, 4, 8 and 12 busy loops (`timeout 120 sh -c 'while :; do :; done' &`), record live and ready medians and the load average in Decisions; if the clock already breaks below half the cores, lower the threshold and say why. Then E52 and a full run | E52; E1–E54 all pass |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Fix the site or re-baseline the check? | The check | Measured above: six builds across #27, #33 and #35 are within a few ms; 0ff0ef6, which passed E34 at merge, fails it today |
| The known regressions are checked by their own signs, not the clock | Lost-cut checks for fade, shaders and download | Each is machine-independent and caught in every load (table 4). The clock can't catch the download cut at all on localhost, and under load it can't tell a regression from `main` |
| Live limit | **800 ms** (was 650) | The clock drifts 30–70 ms on a quiet machine, within an hour as well as from one day to the next (measurements 1 and 5). Quiet single loads span 644–736, and medians 667–738. 800 leaves ~60 ms over the worst median seen, and, as first measured, failed a new slowdown of about 100–150 ms (674 + 150, 707 + 150); on the "performance" power profile (live ~575) it lets about 225 ms through: see the Risk line. A tighter 725 was the first draft; the second measurement put `main`'s median at 707–738, so it would have flaked within the hour |
| Ready limit | **1,400 ms** (was 1,000) | The fade can report done ~250 ms late depending on the machine's state (measurement 5), on spec 007's own build too. Quiet `main`'s ready reaches 1,320 in single loads; 1,400 leaves 80 over that. The fade itself is checked by the gap, not by this |
| Fade limit | Live → ready **≤ 700 ms** (median) | 0.3 s fade: 283–602 in every quiet load, two modes (~300, ~550); 0.9 s fade: 896–916. 700 sits between with ~100 ms of room each way. Compiling every shader first gives 470–521, so it isn't blamed for the fade (E53 checks that) |
| Day shader cap | **≤ 7**, no slack. **Settled by Tim, 2026-12-06** (his approval accepted the lean) | Exactly today's count. A new first-frame shader costs time on an iPhone (~80 ms each, spec 007), so adding one should be a conscious choice, not slip through |
| Median of 3 → 5 | 5 | Single loads have outliers (ready up to 1,298 on a quiet machine); 5 halves the chance one decides. +6 s per run |
| Busy machine | Fail, naming the load; never pass on the structure alone. **Settled by Tim, 2026-12-06** (his approval accepted the lean) | A pass that skipped the clock would hide a real slowdown on busy days; a named failure says what to do. E34 still prints any lost cut it sees when busy |
| Busy threshold | **A third of the logical cores** (`availableParallelism() / 3`: 5.3 on this 16-thread, 8-core laptop), lowered from half by phase 2 | Measured 2026-12-06 with the reading forced to 0 so the clock was always judged, N busy loops started 60–120 s before (load read before / after E34): **0** loops, load 2.6 / 2.4: live 613, ready 919, pass. **4**: 3.5 / 4.3: live 703, ready 997, pass. **6**: 6.1 / 7.5 (unconfirmed: the raw logs, `~/.cache/spec-011-logs/busy2.txt`, give exactly the readings of the first 8-loop run, 6.12 / 7.52, so treat these two numbers as doubtful; the live and ready times are this run's own): live 815, ready 1,402, fails the clock. **8**: 6.1 / 7.5: live 1,463, ready 1,771; after a longer warm-up 7.7 / 8.3: live 974, ready 1,527. **12**: 9.6 / 11.8: live 1,682, ready 1,995. The clock breaks from 6 loops, at readings of 6.1–7.5, all under half the cores (8), so half would have let today's confusing failure through. A third (5.3) sits between the last good reading (4.3) and the first bad one (6.1). The lost-cut checks held under every load (gap 301–611, 7 shaders, fetch before idle), so a busy run still names a lost cut |
| Busy reading | **CPU use, over 1 s before and after and over each load** (busy cores = cores × non-idle share, `os.cpus()`), not the 1-minute load average | The first full run (2026-12-06) failed E34 and E52 "machine busy" at load 6.0–8.7 while the clock read live 602, ready 891: the runner runs evals one after another, and the load average still counted the `npm ci`, builds and Chrome of the evals just before (and E34's own). Sampled over 1 s, the same busy loops read: **0** loops 2.5 busy cores (live 603, ready 908, pass); **4**: 4.2 (693 / 987, pass); **5**: 5.8 (766 / 1,334, named busy); **6**: 7.4 (807 / 1,368, named busy, where the clock alone would have failed); **8**: 8.4 (989 / 1,520, named busy). The third-of-the-cores threshold (5.3) splits them the same way |
| Review fixes (2026-12-06, review of dda5722; Tim: "fix everything, fix first, then rerun") | (1) A load missing its live or ready time fails as `load N: no ... time`; the fade gap counts only loads with both (a missing time had made the gap NaN, then Infinity, and blamed the fade). A built-in control feeds two such loads and expects them named, never `lost cut: fade`. (2) The busy reading also spans the whole measurement, less E34's own node and Chrome CPU (`/proc`, children included), so a job that starts and stops between the two 1 s windows is seen. Quiet readings: before 1.0–2.9, during 1.1–2.3, after 1.0–3.0 busy cores. (3) `FAST_START_LOADAVG` renamed `FAST_START_BUSY`; E34's `checks` says busy cores. (4) The 6-loop readings flagged as doubtful in the threshold row. (5) E54 also checks no clock verdict (`(max `) is printed | Findings from the review; Tim asked for all five |
| E53's scratch copies (#50) | Under `~/.cache/lost-cuts` (`LOST_CUTS_DIR` overrides), not `/tmp` | Three site copies and builds filled a small `/tmp` during the spec step |
| Clock calibration (Tim, 2026-12-06: "Calibrate (Recommended)"; reworked after the recheck) | Reference: fixed arithmetic in node before each load, median over **REF_MS = 140**. Ratio ≤ **1.15**: limits as written. ≤ **1.25**: × (1 + **0.25** × (ratio − 1)), at most ×1.0625. Over 1.25 or not a finite reading: `machine slow`. Built-in control: 140 and 90 ms keep 800 / 1,400; 161 ms (dead band) keeps them; 175 ms gives 850 / 1,488; 176 ms, NaN, Infinity and 0 fail as slow; a missing reading in one load fails as slow. E68 checks `machine slow` end to end | **The reference doesn't track the page one for one**, so it gets little weight. Pairs (reference ratio → live ratio): on battery 2.0 → 1.25 and 3.2 → 1.3; 8 busy loops 2.2 → 2.0; inside E34 on a quiet machine the reference reads ~1.2× its standalone time (125 vs 102 ms) with live at its fastest. K = 0.25 is the battery fit, the case calibration is for (a slowed CPU with nothing busy; contention is the busy guard's job). **Why 140**: the top of the quiet readings in E34-style runs, plugged in: "balanced" 111–139 ms over 18 loads (bench, reference then load: 10 quiet, 8 with 4 busy loops, under the busy threshold), "performance" medians 125–127 over 4 E34 runs (20 loads), 2026-12-06. Taking the top, plus the 1.15 dead band, means quiet noise never loosens the limits; only a reference over 161 ms does. **The cap**: 1.25 (175 ms). Battery readings (242–380 ms) always fail `machine slow`, and so does any machine whose reference is normally over 175 ms: REF_MS is this laptop's number, and a slower machine fails `machine slow` every time until it's re-measured there. **Worst case that passes at the cap**: live limit 850, so a new slowdown of about 275 ms on "performance" (quiet live ~575) or 110–200 ms on "balanced" (650–740). The first version (limits × ratio, cap 1.5, REF_MS 120) could stretch to 1,200 ms; the recheck found it stretched ×1.04 with nothing slow |
| Controls | Real patched builds (E53), not fixtures | They prove the checks catch the real code undone. Patches go stale as the code moves; E53 fails loudly when they do, so they get remade rather than silently skipped |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| On a busy machine, should E34 fail ("machine busy") or skip the clock and pass on the lost-cut checks alone? **Settled: fail** (Tim, 2026-12-06) | No | Fail | medium | Fail: a busy machine still blocks PR runs, but with a clear message to rerun. Skip: an unknown slowdown could pass on a busy day |
| Is half the cores the right busy threshold? **Settled by phase 2: no, a third** (see Decisions) | No, phase 2 measures it | Yes | medium | Too high: busy runs fail on the clock with a confusing number (today's problem). Too low: quiet-enough runs get refused |
| Should the day shader cap have slack (say 8)? **Settled: no, exactly 7** (Tim, 2026-12-06) | No | No, exactly 7 | medium | A legitimate new shader fails E34 until its spec raises the cap, one line |
