# 014: The garden moves on every iPhone

**Status:** approved (Tim, 2026-12-07: "approved, risk medium/medium"). Revised 2026-12-07, twice, before approval: Reduce Motion is off on Tim's iPhone, which moves; a second iPhone stayed still in Safari, device, iOS version and settings unknown.
**Progress:** 5 of 5 phases done
**Risk** (Tim approved Claude's proposed ratings with the spec, 2026-12-07): medium / medium
- How bad if it's wrong? medium: it changes the build target, how the homepage's garden hands over from the poster to the live scene on every browser, and what Reduce Motion visitors see. A mistake could flash at load or leave the poster up as now; note pages, the list view and `main` are untouched until merge.
- How likely are the evals to miss a mistake? medium: headless WebKit on Linux isn't an iPhone, so each cause is simulated (an older Safari's syntax read from the built files; its runtime, Low Power Mode, older GPUs, stalls and lost contexts injected into WebKit). The evals prove each simulated case is handled, not that the simulation matches the second phone. Nobody can test more devices, so the panel's new lines are how a future report gets settled.

## Goal

On one iPhone the garden moves in Safari (Tim's); on another it stayed still. Find every cause that leaves one phone's garden still and handle each, so no iPhone that can run WebGL 2 shows a still island, and the `?timing` panel names the cause on any phone that still does.

## What the WebKit runs found

Playwright's WebKit 27.2 (`webkit-2388`, the engine in Safari and every iPhone browser), `iPhone 15` emulation unless said, on this branch's build (main `058e6c5` merged) and on https://timgriffin.dev, 2026-12-06/07. "Still" means two screenshots of `#garden` are identical; the poster is a still of the scene's first frame, so a garden that never hands over looks exactly like #38.

| Cause that could leave one phone still | How it was simulated | Today | Handled by |
|---|---|---|---|
| **Older iOS (15.0 to 16.3) can't parse the 3D code.** three's `Vector2`/`Vector3`/`Matrix3` use class static blocks (`static{this.prototype.isVector2=!0}`), Safari 16.4+. Older Safari throws a SyntaxError on the scene chunk, `import()` fails, the garden falls back and the poster stays. iPhone 6s/7/SE (1st) stop at iOS 15; an 8/X not updated past 16.3 is the same | Syntax can't be removed from a new WebKit, so the built scripts are lowered to `safari15` with oxc (rolldown's transform) and compared with an `esnext` lowering: `scene.*.js` differs (static blocks), the other two don't | **still** (poster), by inspection of the build | Build target `safari15` (phase 1), E120 |
| Older iOS runtime: no `requestIdleCallback`, none of the APIs added since Safari 15 (`Array.prototype.at`, `findLast`, `Object.hasOwn`, `structuredClone`, `OffscreenCanvas`, `scheduler`, …) | Deleted in WebKit before the page runs | moving | Guard E119 |
| Older iOS, 14 and earlier: no WebGL 2 | `getContext("webgl2")` returns null | still (poster), by design: three r187 has no WebGL 1 renderer; the panel says `no WebGL 2` | Out of scope (see Decisions) |
| Low Power Mode (Safari capped at 30 fps) or a slow phone (~8 fps) | `requestAnimationFrame` throttled | moving (the loop is driven by elapsed time) | Guard E69 |
| The GPU check refusing an older or weaker GPU | Renderer reported as `Apple A9 GPU`, `PowerVR SGX 554`, or not at all (`WEBGL_debug_renderer_info` missing) | moving (only software renderers are refused) | Guard E69 |
| Reduce Motion on | `prefers-reduced-motion: reduce` | **still** by spec 002's design (no turn, no drift) | Option A (phase 5), E70, E71 |
| The canvas fade doesn't run (no `transitionend`) | `#garden canvas { transition: none }` | **still**: the scene turns under the poster, `data-state` stays `loading`, no panel | Phase 2, E75 |
| The fade is cancelled part way (`transitioncancel`) | The canvas taken out of rendering for one frame right after it gets `.shown` | **still**, as above | Phase 2, E116 |
| The GPU never reports a shader compiled (`COMPLETION_STATUS_KHR` stays false) | `getProgramParameter` patched | **still**: `compileAsync` never resolves, no canvas, no panel | Phase 2, E117 |
| The WebGL context is lost while the scene builds (an iPhone short of memory does this; older phones have less) | `WEBGL_lose_context` at the `garden: code` mark, restored 0.5 s later | **still** for good: `fallback`, panel `the 3D code failed` | Phase 2, E117 |
| The 3D code never arrives | The `scene.*.js` request held | still (poster), `loading`, **no panel** | Phase 3 (panel), E118 |
| `requestIdleCallback`, `import()`, IntersectionObserver, a lost context *after* the garden is live, scrolling, resizing, Back | Run as is, or with the API deleted, or `loseContext()` after `ready` | moving | Guards E69, E119 |

The most likely causes for one phone and not another, from the table: an iOS older than 16.4 (the syntax), Reduce Motion, or a load-time stall (the hand-off, the GPU, memory). This spec handles all of them; which one the second phone hit can't be known without the phone.

## Scope

1. **Build for Safari 15** (`astro.config.mjs`, `vite.build.target`, e.g. `["es2020", "safari15"]`): the bundler lowers class static blocks and anything else newer, so iOS 15+ (every iPhone with WebGL 2) can parse the 3D code. Check `npm run build` and that E11's JavaScript budget still holds (lowering adds a little).
2. **The hand-off never waits on one event** (`scene.ts`): `ready` (which hides the poster) comes on `transitionend` *or* `transitioncancel` on the canvas, *or* a backstop timer once the fade has started (the fade plus a margin, e.g. 1 s), whichever is first, once.
3. **GPU trouble while loading:** the first-frame shader wait is capped (e.g. 3 s from the `shaders` step; three compiles what's left when it draws; a `garden: shaders capped` mark records it). If the WebGL context is lost before `ready`, wait for `webglcontextrestored` (up to e.g. 5 s) and build again once with a fresh context; if it doesn't come back, fall back with the reason `WebGL context lost`. After `ready`, a restored context wakes the loop.
4. **The `?timing` panel shows when the garden is stuck:** still `loading` 10 s after the page started, it shows anyway, headed `garden stuck: loading`, naming the step it's waiting for (`waiting for: download`, from the `garden: …` marks it already reads). It becomes the normal panel if the garden goes live later. Two more facts in the meta line: `motion: reduced|full` and `loop: running|stopped` (the scene hands its `running` state to the panel).
5. **Reduce Motion, option A** (the default from lead, 2026-12-07; Tim can still change it): the island keeps its slow turn (`TURN_SECONDS`) and the clouds keep drifting; everything else stays off as in spec 002 (no sway, ripples, twinkle, bees, fireflies, birds; the plane still, no tricks; no cloud wobble, plant bounce or fades). Hover still stops the turn.
6. **`?eval&still`** (only with `?eval`): freezes all motion, as Reduce Motion does today. The evals and the poster script that used Reduce Motion only for still frames switch to it.
7. **WebKit for evals:** `playwright-core` 1.65.2 (pinned, so the browser revision matches its cache), `npm run setup:webkit` (`scripts/setup-webkit.sh`: installs WebKit into Playwright's cache and, without sudo, fetches missing host libraries with `apt-get download` into `~/.cache/portfolio-site/webkit-libs`), `evals/lib/webkit.mjs`, `evals/safari.mjs`, `evals/fixtures/safari15/`. Written with this spec.

## Out of scope

- iOS 14 and older (no WebGL 2; iPhone 6 and older, or never updated): they keep the poster and the notes list, as spec 002 decided for no-WebGL. A WebGL 1 path would mean an older three.
- Making the fade visible (it runs under the poster today); the hand-off stays a cut to a matching first frame (E17).
- Safari's back-forward cache (Playwright turns it off): if it's ever a cause, the panel's `loop:` line will show it.
- E34 and load timing (#28, #60): nothing here measures speed.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E68 | Specs 001-013 still hold | the eval runner, all of `evals/evals.toml` | As before, after phase 4 moves the still-frame evals to `?eval&still` (E13's Reduce Motion half becomes "it turns"). Not run for this spec: nothing is built yet, and a full run would load the laptop while E34's timing work runs | no (guard), not run |
| E69 | WebKit garden is live and moves: laptop, phone, Low Power, older GPUs | `npm run eval:safari -- live` | Each of laptop; phone; phone with frames at 30 fps and ~8 fps; phone with the GPU named `Apple A9 GPU`, `PowerVR SGX 554`, or unnamed: `ready`, and `angle`, a cloud's position and the canvas all change within 8 s; no page errors | no (guard): passes today |
| E70 | With Reduce Motion the island still turns | `npm run eval:safari -- turn` | With Reduce Motion, `angle` changes within 8 s. Control: it changes with normal motion | yes: "Reduce Motion: the island never turns (angle unchanged for 8 s)"; control passed |
| E71 | With Reduce Motion the clouds still drift | `npm run eval:safari -- clouds` | With Reduce Motion, a cloud's on-screen position changes within 8 s. Control: normal motion | yes: "Reduce Motion: no cloud moved in 8 s"; control passed |
| E72 | The panel names the motion setting | `npm run eval:safari -- motion` | `motion: full` normally, `motion: reduced` with Reduce Motion. Control: the panel says `garden live` | yes: both "panel doesn't say ..."; control passed |
| E73 | The panel says the loop is running | `npm run eval:safari -- loop` | `loop: running`, with and without Reduce Motion. Control: as E72 | yes: both "panel doesn't say \"loop: running\""; control passed |
| E74 | `?eval&still` freezes the garden | `npm run eval:safari -- still` | With `?eval&still`, angle, clouds and canvas unchanged after 1.5 s. Control: plain `?eval` changes | yes: "?eval&still: the garden still moves"; control passed |
| E75 | Hand-off survives a fade that doesn't run | `npm run eval:safari -- skipfade` | Phone, `transition: none` on the canvas: `ready` within 20 s, poster hidden, `#garden` on screen changes within 8 s. Control: no fault | yes: "stuck at loading", "the poster still covers the garden", "nothing on screen moved in 8 s"; control passed |
| E116 | Hand-off survives a cancelled fade | `npm run eval:safari -- cancelfade` | Phone, fade cancelled: as E75. Control: no fault | yes: same three; control passed |
| E117 | GPU trouble while loading doesn't leave the poster up | `npm run eval:safari -- gpu` | Phone, (1) shaders never reported compiled, (2) context lost as the scene starts and restored 0.5 s later: each as E75. Control: no fault | yes: (1) "ended at loading", (2) "ended at fallback", and for both "the poster still covers the garden" and "nothing on screen moved"; controls passed |
| E118 | A stuck garden still shows the panel, naming the step | `npm run eval:safari -- stuck` | Phone, `?timing`, the `scene.*.js` request never answered: within 25 s the panel shows, says "stuck" and names `download`. Controls: the request was held; a live garden shows its panel | yes: "stuck at loading for 25 s and no ?timing panel came up"; controls passed |
| E119 | An older Safari's runtime still runs the garden | `npm run eval:safari -- oldsafari` | Phone, `requestIdleCallback` and 14 APIs newer than Safari 15 deleted: `ready`, `#garden` on screen changes within 8 s, no page errors | no (guard): passes today |
| E120 | Every built script parses in Safari 15 | `npm run eval:safari -- syntax` | For every `dist/_astro/*.js`, lowering to `safari15` gives the same code as lowering to `esnext` (oxc, via rolldown). Controls: a class-static-block fixture is caught; a plain fixture isn't | yes: "scene.FmeiWUQX.js uses syntax Safari 15 can't parse (it has class static blocks, Safari 16.4+)"; controls passed. A `safari15`-lowered copy of today's chunk passes, so a build target fixes it |
| Tim (no ID) | Optional: his own iPhone, and the second iPhone if it's to hand | The preview in Safari with `?timing` | The island turns; the panel says `garden live`, `motion:` and `loop: running`, or names what's wrong | not counted: Tim can't test more devices |

Baseline, 2026-12-07, the eval runner with `--baseline --only` E69-E75 and E116-E120: E69 and E119 PASS (guards, not counted), the other 10 FAIL as above. All run in WebKit except E120 (reads `dist/`), need `npm run setup:webkit` once, keep temp files and WebKit's profile under `~/.cache/portfolio-site/tmp` (run the runner with `TMPDIR` there too, #57), and only ask "does it change at all within 8 s", "is it ready within 20 s" or "same for 1.5 s": no speeds or frame rates.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Build target `safari15` | E120 |
| 2 | Hand-off on `transitionend`/`transitioncancel`/backstop; capped shader wait; context loss during load waits for restore and builds again | E75, E116, E117 |
| 3 | Panel: shows when stuck, names the step; `motion:` and `loop:` lines | E118, E72, E73 (normal motion) |
| 4 | `?eval&still`; move the evals that use Reduce Motion only for still frames to it, and `scripts/garden-poster.mjs` (check each: `bird-hold`, `card-back`, `clouds` E19, `header-contrast`, `motion` E13, `plant-card`, `poster` E17, `sky-life`, `sky-switch` E18, `soft-edges`, `tap-pause`, `title-contrast`; one that checks Reduce Motion behaviour that stays keeps Reduce Motion and adds `still`) | E74; E1-E68 still pass |
| 5 | Reduce Motion option A | E70, E71, E73 (Reduce Motion) |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| What to fix | Every cause in the table that leaves a WebGL-2 iPhone still, not one guessed cause | Tim, 2026-12-07 (via lead): "[the second phone's] safari was static, but mine worked fine. i cant tell at this point. sort it out tho" |
| Oldest Safari served the 3D garden | Safari 15 / iOS 15 (the first with WebGL 2) | Older has no WebGL 2, which three r187 needs; build target `safari15` costs little |
| How older Safari is checked | Syntax: the built files read with oxc (a new WebKit can't forget syntax). Runtime: APIs deleted in WebKit | Each is the closest a Linux machine gets to an old iPhone |
| How stalls are checked | One fault per eval, injected with a Playwright init script (CSS, a WebGL method, a held request, a lost context) | Headless WebKit won't skip a transition or run short of GPU memory by itself; each fault is something a real iPhone does |
| Reduce Motion | Option A: keep the slow turn and cloud drift | Lead, 2026-12-07: A as the default ("gentle"); Tim can still pick B (still, with a hint) or C (half speed) |
| Backstop rather than dropping the fade | Keep the 0.3 s fade and `transitionend`; add `transitioncancel` and a timer | Smallest change; E17 and E34 rely on the fade |
| Guards | E69 and E119 pass today and aren't counted | They pin what already works (Low Power, older GPU names, an older runtime) so the fix can't break it |
| WebKit and temp files | Playwright `webkit`, host libraries via `scripts/setup-webkit.sh`; `TMPDIR` set to `~/.cache/portfolio-site/tmp` | Brief: WebKit, no sudo, never `/tmp` |
| Eval IDs | E69-E75 and E116-E120 only; Tim's check has no ID | Lead, 2026-12-07 (#55) |
| Spec number | 014 | `origin/main` has 013 |
| How the Safari 15 target is set (build) | A small Vite plugin in `astro.config.mjs` sets the client environment's `build.target` to `safari15` | Astro pins the client build to `esnext`, so `vite.build.target` alone never reaches the 3D chunk |
| Timers (build) | Backstop 1 s, shader cap 3 s, context-restore wait 5 s, stuck panel 10 s after page start | Open question 3's lean |
| Lost context while loading (build) | The page asks for the context back (`preventDefault` on `webglcontextlost`) from the moment it makes it, and builds once more after `webglcontextrestored` | A browser only restores a lost context whose loss was `preventDefault`ed; the loss can come before three's renderer exists |
| Which evals keep Reduce Motion (build) | E18 keeps it and adds `still` (its instant sky switch is Reduce Motion behaviour that stays); E36 keeps Reduce Motion alone (`still` would also stop the birds, so the check would no longer test Reduce Motion); E44 shows the poster (no `?eval`), unchanged | Phase 4's rule, checked one by one |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| 1. Reduce Motion policy A, B or C? | No: A is the default; Tim can change it at approval | A | medium | Medium: only Reduce Motion visitors; B would turn E70/E71 into checks for a hint |
| 2. iOS 14 and older keep the poster? | No | Yes | high: three r187 needs WebGL 2 | Low: a sliver of visitors on phones from 2015 or never updated; they get the poster and the list |
| 3. Backstop 1 s, shader cap 3 s, context-restore wait 5 s, stuck panel at 10 s? | No | As stated | medium | Low: too short shows a frame early on a slow phone (the poster matches it); too long only delays a stalled case |
| 4. Which cause hit the second phone? | No: all are handled | An iOS older than 16.4 (the syntax), or Reduce Motion | low | Low now: each is handled; if that phone is still still after this ships, the panel names what's left |
