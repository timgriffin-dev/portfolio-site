# 007: Fast start (the live island appears sooner on phones)

**Status:** approved (Tim, 2026-12-05)
**Progress:** 3 of 4 phases done (phase 4: Tim measures and looks on his iPhone, E35)
**Risk** (set by Tim, 2026-12-05, as proposed): low / medium
- How bad if it's wrong? low: homepage garden loading only, on a branch with a Vercel preview; `main` stays live, and the poster already covers the wait. The `?timing` panel only shows when asked for.
- How likely are the evals to miss a mistake? medium: the evals' Chrome has no network delay and a software GPU, so it can't show where an iPhone spends its time. Tim's `?timing` readings on his iPhone (E35) cover that.

## Goal

On a phone the still poster shows first and the live 3D island fades in once it has loaded, which takes a few seconds on Tim's iPhone (timgriffin-dev/portfolio-site#21; #22 is the same issue). Measure where that time goes on a real iPhone, then cut the slow steps so the island comes alive sooner.

## Scope

- **Phase 1, measure on the iPhone.** Tim has no dev tools on his phone, so `?timing` in the URL (e.g. `timgriffin.dev/?timing`) shows a small panel on the page once the garden is ready, or has given up, listing how long each load phase took. He reads it off or screenshots it. Nothing is sent anywhere; without `?timing` nothing shows.
  - **Phases shown** (ms since the page started loading): `page` (HTML parsed), `poster` (still picture shown), `idle` (the page went idle, so loading may start), `on screen` (the garden box is visible), `code` (the 3D code has arrived), each build step already marked in `src/garden/scene.ts` (renderer, land, stones, grass, flowers, plants, night, clouds), `shaders`, `first frame`, `fade start`, `ready` (fade done).
  - **Also shown:** the GPU name, screen size and pixel ratio, and whether the 3D code came over the network or from the cache (a first visit vs a reload). If the garden falls back to the poster, the panel says so and why (e.g. no WebGL, software GPU).
  - **Cost:** the step times are already recorded with `performance.measure`; adding a few marks costs nothing. The panel code loads only with `?timing`, so E11's 5 KB budget for the homepage's first JavaScript still holds.
  - **How Tim measures** (on the branch's Vercel preview, then the numbers go in this spec): in Safari, a private tab, open the preview with `?timing` and screenshot the panel (first visit); reload and screenshot again (cached). Three of each, phone held upright, on Wi-Fi; one more first visit on mobile data if easy. Claude reads the screenshots and writes the medians in Decisions.
- **Phases 2-3, cut the slow steps**, chosen by the iPhone numbers (see "How the numbers decide" below). Candidates:
  1. **A shorter fade.** The canvas fades in over 0.9 s, and `ready` waits for it. The poster matches the first live frame within 5% (E17), so a fade of about 0.3 s should look just as smooth. Likely worth doing whatever the numbers say: it's 0.9 s on every device.
  2. **Start sooner.** Loading waits for the page to go idle (on Safari a 200 ms timer, as it has no `requestIdleCallback`) and then for the box to be on screen. The 3D code could start downloading at once (`<link rel="modulepreload">` or an early `import()`), with only the building waiting for idle.
  3. **Less shader work before the first frame.** The night-only objects (moon, stars, glows, fireflies, lamps) are compiled before anything shows, even by day. Compiling only what the current sky needs first, then the rest after the island is shown, shortens the wait; a day/night switch must still not freeze (E16, E18). Also: fewer distinct materials (each is its own shader), and whether Safari compiles in parallel at all (if not, `compileAsync` gains nothing there).
  4. **A cheaper first build on phones.** The shadow map (1024 px on phones) and the pixel ratio (1.5) cost time on the first frame; small wild-flower and grass details could be added a moment after the island shows.
- Each change keeps today's guards: no freeze over 100 ms (E16), Lighthouse ≥ 95 (E5), the JavaScript budgets (E11), the poster matching the first frame (E17).

### How the numbers decide

| If the iPhone panel shows most time in... | Then do | Expected saving |
|---|---|---|
| `fade start` → `ready` (always 0.9 s) | Candidate 1 | about 0.6 s |
| start → `idle` / `on screen` | Candidate 2: start the download at once | up to the idle wait |
| `on screen` → `code` (first visit much slower than reload) | Candidate 2: preload the code | the download time |
| `clouds` → `shaders` | Candidate 3 | the night share of shader time |
| the build steps or `first frame` | Candidate 4 | depends on the step |

A step under about 100 ms on the iPhone isn't worth a change. Phase 2 is candidate 1 plus whichever single step is biggest; phase 3 takes the next one only if E34 or E35 still fails.

## Out of scope

- Making the garden itself draw faster once running (frame rate), and E16's freeze limits (unchanged).
- The poster itself (it already shows at once).
- A loading spinner or progress bar: the poster is the loading state.
- Sending timings anywhere (analytics, real-user monitoring): `?timing` only shows them on the page.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E32 | Specs 001-006 still hold | `/harness:evals` | All pass. Guards that matter here: E5 (Lighthouse ≥ 95), E11 (first JS ≤ 5 KB gz, garden ≤ 200 KB gz), E16 (no task over 100 ms, 4x slower CPU), E17 (poster matches the first live frame within 5%, which is what makes a short fade safe), E18 (day/night switch) | no: they pass today |
| E33 | `?timing` shows the load phases | `npm run eval:load-timing` | Phone and laptop, `?eval&timing`, cache off: `#garden-timing` is visible, fully on the first screen, text ≥ 12 px; it has every phase (`data-phase`, `data-ms`) with `idle` ≤ `on screen` ≤ `code` ≤ `shaders` ≤ `first frame` ≤ `fade start` ≤ `ready`, and `page`, `poster` before `ready`; its `ready` is within 150 ms of when the eval saw `data-state="ready"`; it names the GPU (SwiftShader), the screen size and pixel ratio, and network or cache. A software GPU without `?eval` falls back and the panel says so and why. Nothing-found: without `?timing`, no panel after ready + 1 s. Control: the `?timing` runs find it with the same selector | yes: confirmed 2026-12-05 (no panel on phone, laptop or fallback) |
| E34 | The live island appears sooner | `npm run eval:fast-start` | Phone, 4x slower CPU, cache off, median of 3 loads: the canvas starts showing (`canvas.shown`) by 650 ms (moved from 600 after phase 1's iPhone reading; see Decisions) and `#garden` is ready by 1,000 ms after the page starts loading. Control: a fixture live at 1.5 s and ready at 2 s fails the same check | yes: confirmed 2026-12-05 (live 749 ms, ready 1,650 ms; control caught) |
| E35 | Faster on Tim's iPhone | Tim, `?timing` on the preview (as in phase 1) | Graded by Tim: the median first-visit `ready` is at most half of phase 1's, and the island "comes alive quickly" to his eye, with no flash or jump from poster to live | yes, by phase 1's reading (to be recorded) |

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Evals E33-E34 shown failing (done 2026-12-05). Build `?timing`; Tim measures on his iPhone; the medians go in Decisions, and E34's limits are confirmed or moved (done 2026-12-05: one reading; live limit moved to 650 ms) | E33 |
| 2 | The shorter fade, plus the biggest step the iPhone shows (see "How the numbers decide"): shaders (done 2026-12-05) | E34 (or part of it) |
| 3 | The next biggest step, only if E34 or E35 still fails: start sooner (done 2026-12-05) | E34 |
| 4 | Preview; Tim measures and looks on his iPhone again | E35; E1-E34 all pass |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Approval and risk | Approved; risk low / medium as proposed | Tim, 2026-12-05 |
| Measure first, on a real iPhone | Phase 1 before any speed-up | Tim, 2026-12-05. The evals' Chrome loads from localhost on a software GPU, so it can't say where an iPhone's time goes |
| How Tim reads the numbers | `?timing` panel on the page | No dev tools on the phone; a screenshot is enough. Only shows when asked for, sends nothing |
| Where E34 measures | Phone size, 4x slower CPU, cache off, median of 3 | Same setup as E16; cold cache is a first visit; median smooths the software GPU's jitter |
| E34's limits | Live by **650 ms** (moved from the provisional 600), ready by 1,000 ms (kept). Before: 749 and 1,650 ms; after phases 2-3: about 580-620 and 900 ms | The iPhone reading puts the remaining time in shader compiling (about 80 ms per shader, one after another), which the evals' software GPU doesn't reproduce: in their Chrome the shader step barely moves with fewer shaders. After every cut that applies, `live` sits at 600 ± 20 ms run to run, so 600 would fail at random. 650 still needs about 100 ms of the cuts to hold, and catches a lost cut (a 0.9 s fade or eager night shaders put `ready` or `live` well over). The real check is E35 on the iPhone. **Superseded by spec 011** (2026-12-06): the clock drifted with the machine, so E34 now checks each cut by its own sign, with live ≤ 800 and ready ≤ 1,400 ms as a backstop |
| Phase 1 iPhone reading (Tim, 2026-12-05) | One first visit of the 3D code (page itself cached), Brave on iOS (WebKit, same engine as Safari), night, 390×659 @ dpr 3, Apple GPU: page 1,148, poster 1,357, idle 1,552, on screen 1,552, code 1,711, build steps to 1,778, **shaders 2,991 (1,213 ms)**, first frame 3,079, fade start 3,113, **ready 4,045 (fade 932 ms)** | One reading, not the planned six; it was decisive enough (shaders and fade are 2.1 of the 2.5 s after the garden starts). E35's check uses fresh readings, day and night |
| Phase 2 | Candidate 1: fade 0.9 s → 0.3 s. Candidate 3: only the shaders the first frame draws are compiled before it (the other sky's moon, stars, fireflies, glows and pools, and the birds follow once the fade is done); grass, flowers, bees and birds share one shader (white vertex or instance colours where they need none); a break only after a new shader, not after every object | Shaders and fade were the two biggest steps. Day's first frame went from 15 shaders to about 9 |
| Phase 3 | Candidate 2: the 3D code downloads at once; building still waits for idle and on screen. Safari waits for the first paint instead of a fixed 200 ms; on screen is checked directly instead of waiting a frame for the observer | E34's `live` was still over its limit; the iPhone showed 195 ms idle wait and 159 ms download in series |
| Panel extras | Also shows when the code finished downloading (`download`), whether the browser compiles shaders in parallel, and how many shaders were compiled before the first frame | So the next iPhone reading says whether Safari compiles in parallel and how many shaders it waited for |
| Measured in the evals' Chrome, 2026-12-05 (phone size) | Normal CPU: shaders ~310 ms, first frame ~30-90 ms, ready ~1,420 ms. 4x slower CPU: build steps ~220 ms, shaders ~350 ms, first frame ~135 ms, live ~750 ms, ready ~1,650-1,700 ms | Starting point; shader time barely changes with CPU (the software GPU does it), so it says little about an iPhone |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Does the 0.3 s fade look right? | No, Tim judges it in phase 4 (E35) | yes | medium | Too short could look like a flash; E17 keeps the poster and first frame matching, so a jump is unlikely |
| Where the panel sits on the phone | No | A small box at the bottom of the screen, over the notes list, so a screenshot shows the island and the numbers together | high | Cosmetic; only Tim sees it |
