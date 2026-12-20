# 024: The garden scene split into lighting, input, loop and eval-hook modules

**Status:** approved by Tim, 2026-12-10, in lead: "approve portfolio-site #43 impact medium miss low"
**Progress:** 3 of 3 phases done
**Risk** (set by Tim on approval):
- How bad if it's wrong? **medium**: this rewires the code behind the homepage's 3D garden. A slip (a handler that no longer fires, a loop that never wakes, a hover that sticks) breaks the garden for every visitor, though the note list and every page still work, and a revert puts it back.
- How likely are the evals to miss a mistake? **low**: about 150 existing evals drive the real garden in a browser (turning, hover, cards, clouds, birds, the plane, the sun and moon switch, the game, Safari, speed and size budgets), and none of them changes here. What they don't drive (the WebGL context coming back, the theme changing mid-visit with the card open) is covered only by keeping that code as it is.

## Goal

Go public, step 3 of 3-5 (portfolio-site #43). A cold review of the code before the repo goes public found `mount()` in `src/garden/scene.ts` is one 905-line function (lines 54-958). It reads `flyer`, `tNight`, `raycaster` and 11 other names above the lines that declare them, writes the same "point to CSS pixels" maths 5 times, and builds the sun with a colour, strength and place that `applyNight` overwrites before anything is drawn. `play.ts` keeps a `busy` getter nothing reads, and `PlantIcon.astro` writes the plant `Stage` type out again instead of importing it.

Split `mount()` into small modules a reader can follow, and remove that dead and duplicate code, **with no change in what the garden does**. Tim, 2026-12-10: "lets make the repo public" / "lets do all of them".

## Scope

1. **Four modules in a new folder `src/garden/scene/`**, each imported by `scene.ts`, which keeps `mount()` as the one entry point (`Garden.astro` still does `import("../garden/scene")`):
   - `lighting.ts`: the hemisphere, sun and rim lights (with the sun's shadow setup), and the day/night mix that `applyNight` does today (lights, fog, glows, lanterns, cloche glass, sky, bees and fireflies), taking the objects it mixes as arguments.
   - `input.ts`: the pointer handlers on the canvas (down, move, up, cancel, leave), the page-level `pointerdown`, `pagehide` and `pageshow` handlers, the raycaster and `aim`, `pickPlant`, `setHover`, `cursor`, `showCard`, `placeCard`, `setNight` and `toggleTime`.
   - `loop.ts`: `frame`, `wake`, `moving` and the watchers that wake it (`IntersectionObserver`, `visibilitychange`, Reduce Motion, the colour scheme, `ResizeObserver`).
   - `eval-hooks.ts`: the `window.__garden` object for `?eval` and the lazy `garden-eval.ts` import, installed at the same point as today.
   - More small files under `src/garden/scene/` are fine (for example a shared state type or the projection helper). Each file stays at most 400 lines, the game's own limit.
2. **`mount()` at most 450 lines** (905 today). What stays in it: the renderer, building the island's meshes, compiling the shaders, the first frame and fade, `layoutData`, and starting the game.
3. **Nothing read above its declaration.** Mutable state the modules share (`angle`, `spin`, `dragging`, `hovered`, `carded`, `pointer`, `game`, `tNight` and the like) moves into one state object declared before anything that reads it. Where two modules call each other (the loop calls `pickPlant`, the handlers call `wake`), the later one is wired in after both exist, or through a hoisted function declaration. No `let` or `const` is read, even inside a closure, above the line that declares it.
4. **One projection helper.** The five copies of `((v.x + 1) / 2) * width` (in `onScreen2D`, and `__garden`'s `clouds`, `state`, `sky` and `project`) become one function that every caller uses.
5. **Dead and duplicate code out:**
   - the sun is built as `new DirectionalLight()` with no colour or strength, and without `sun.position.set(...)`. `applyNight` already sets all three from `DAY_NIGHT` before the first frame. Its shadow settings stay. The comment "from the upper left" becomes "upper right", where `DAY_NIGHT.sunAt` puts it;
   - `play.ts` loses `get busy()`;
   - `PlantIcon.astro` imports `type Stage` from `src/garden/plants.ts` instead of writing the union again. (`content.config.ts`'s `STAGES` array stays: the content schema needs a runtime value, and pulling the client's `plants.ts` into the content config, or the reverse, isn't worth it.)
6. **No change in behaviour**, which means all of the following stay exactly as they are:
   - the order of everything `mount()` does at load: the `garden: <step>` performance measures and marks, by name and order (the timing evals read them);
   - the order handlers are added;
   - when `__garden` exists;
   - every `__garden` method's name and result;
   - what `layoutData()` returns.
   All the new modules are imported by `scene.ts` alone. All but `scene/eval-hooks.ts` are static imports, so they land in the same `scene.*.js` chunk. The eval hooks are a chunk of their own, fetched only with `?eval`, so visitors get no new chunk (Tim, 2026-12-11, in lead: "Accept, fix one thing"). `layoutData` stays in `scene.ts`, where E168's control looks for `PATH`.
7. **Evals E240-E243** (`evals/scene-split.mjs` with fixtures in `evals/fixtures/scene-split/`, a block at the end of `evals/evals.toml`), written with this spec. `@babel/parser` 7.29.17 (exact) becomes a devDependency for E241's parse. It's already in the lock file through Astro's dependencies, so the build doesn't change. The four new public names are in `api/src/public-names.json` (written by `npm run checks -- --write-names`, so E215's allowlist stays in step).

## Out of scope

- Any change to what the garden looks like or does, its speed, or its size budgets. If the split turns up a real bug, the build writes it down as a follow-up and leaves it.
- The rest of `scene.ts` beyond `mount()`'s split (the mesh building can move later if it helps).
- `game/`, `garden-eval.ts`, `island.ts`, `sky.ts` and the other garden files, except `play.ts`'s getter.
- Steps 4 and 5 of going public (portfolio-site #44 and #45).
- Editing any existing eval.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E240 | The split: the four modules exist and are used | `npm ci … && node evals/scene-split.mjs modules` | Exit 0. `src/garden/scene/` has `lighting.ts`, `input.ts`, `loop.ts` and `eval-hooks.ts`, each imported by `scene.ts`. `mount()` is at most 450 lines, and no file in `src/garden/scene/` is over 400. The lights (`new HemisphereLight`/`DirectionalLight`) live in `lighting.ts`, the canvas pointer handlers in `input.ts`, `requestAnimationFrame(frame)` in `loop.ts`, and `__garden` in `eval-hooks.ts`, and none of them is left in `scene.ts`. Controls: the line counter measures a 4-line snippet right, and each search finds its piece in a saved copy of today's `scene.ts`. | yes (baseline 2026-12-10): "mount() is 905 lines (at most 450)", none of the four files exists, and all four pieces are still in `scene.ts` |
| E241 | Nothing is read above its declaration | `npm ci … && node evals/scene-split.mjs declare-order` | Exit 0. In `scene.ts` and `src/garden/scene/*.ts`, no `let`, `const` or `class` is read (closures included) above the line that declares it, unless an inner scope declares the same name. Reading a function declaration early is allowed (ESLint's `no-use-before-define` with `functions: false`). Controls: `early.ts`'s three early reads (`flyer` and `tNight` in a function, `late` in an arrow) are caught and nothing else is; a shadowed name, an object key and a type aren't flagged; `ordered.ts` gives no findings. | yes (baseline 2026-12-10): 35 early reads of 14 names: `pointer`, `carded`, `onOrb`, `hovered`, `tNight`, `onPlane`, `raycaster`, `toggleTime`, `mouse`, `loadGame`, `kid`, `flyer`, `cardOf` and `card` |
| E242 | The projection maths is written once | `npm ci … && node evals/scene-split.mjs projection` | Exit 0. `((v.x + 1) / 2)` appears at most once in `scene.ts` and `src/garden/scene/`. Control: the search counts all 5 copies in the saved `scene.ts`. | yes (baseline 2026-12-10): "written 5 times" |
| E243 | Dead and duplicate code is gone | `npm ci … && node evals/scene-split.mjs cleanups` | Exit 0. The sun is built with no colour or strength and isn't given a position before `applyNight`. `play.ts` has no `busy`. The `"seed" \| "sprout" \| "budding" \| "evergreen"` union is written only in `src/garden/plants.ts`. Controls: each piece is found in its saved copy (`scene-before.ts`, `play-before.ts`, `plant-icon-before.astro`), and the scan finds `plants.ts`'s own union. | yes (baseline 2026-12-10): the sun's constructor arguments, `sun.position.set()`, the `busy` getter, and the union in `PlantIcon.astro` |
| (all) | Guard: the garden does exactly what it did | the full suite, `/harness:evals` | Every eval in `evals/evals.toml` (E1 to E237, and E240-E243) passes on the build branch, as on main. The garden ones are the real guard, about 150 of them, for example: E16 (on a slow CPU the garden never freezes the page), E20 (letting go of a cloud sometimes lets birds out), E47 (phone plant cards close after going back), the bird, plane, sky-switch, Safari, sheep-island and game evals, and the speed and chunk-size budgets. | no (guard): they pass on main; run at review |
| (guard) | Guard: no existing eval is touched | `AZURE_UNTOUCHED_ALWAYS=1 node evals/azure.mjs untouched` | Exit 0: every `[[eval]]` in main's `evals.toml` is byte-identical here and no existing file under `evals/` changed (new ones may be added) | no (guard): passed at the spec commit (2026-12-10). The build remade `evals/fixtures/lost-cuts/shaders.patch`, as that fixture asks (see Decisions), and, on Tim's answer, let E219 ignore `poster.json`'s fingerprint (see Decisions), and, on Tim's "adjustcap", raised E95/E149's gzip cap by 256 bytes, so this guard now reports `shaders.patch`, `growing.mjs`, `sheep-island.mjs`, `garden-game.mjs` and the E95, E149 and E219 blocks, and nothing else |

Every `npm ci …` above is `npm ci --no-audit --no-fund --silent`. The Run lines in `evals/evals.toml` are exact. Only E240-E243 count as failing first; the two guards don't.

**Baseline, 2026-12-10** (eval runner, `--baseline --only E240 E241 E242 E243 E200`): E240-E243 fail, each for the reason above, with every control passing. E200 (every eval has a public name) passes with the four new names.

**Baseline run:** https://github.com/timgriffin-dev/portfolio-site/actions/runs/48629595039 (E240-E243 failing first on GitHub's machines at 2b68bdd, the commit that added them: the Checks workflow run by hand with `baseline`, which succeeds only if every check fails)

**Can they pass?** The controls show each check finds what it looks for. E241's walker passes on `ordered.ts`, a small mount-shaped file that declares everything first. E242 and E243 pass once the five copies become one and the three dead pieces go, which is a few lines each. E240 is about where code lives and needs the real split, which is the build's job.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | The cleanups: the sun without its overwritten setup, `busy` out of `play.ts`, `PlantIcon.astro` importing `Stage`, and one projection helper (in `src/garden/scene/`) that all five callers use. Run the garden evals. | E242, E243 |
| 2 | The shared state object, then `lighting.ts` and `eval-hooks.ts`, the two with the fewest links to the rest. Run the sky-switch, night and eval-hook evals. | (E240 partly) |
| 3 | `input.ts` and `loop.ts`, with the late wiring between them, and the declarations put in order. Run the full suite, then open the PR. | E240, E241 (and every existing eval still passes) |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Where the modules go | `src/garden/scene/`, beside `scene.ts` | The issue's four names, grouped. `import("../garden/scene")` still resolves to `scene.ts`: Vite tries `scene.ts` before a folder's index, and the folder has no `index.ts`. The chunk is still named after `scene.ts`, so E168's `scene.*.js` lookup and size cap still find it. |
| Shared state | One state object declared first, passed to the modules | It's the simplest way to make E241 pass without changing what runs when. Getters and setters for each value would be more code for the same thing. |
| Calls in both directions (loop and input) | Wired in after both exist, or through a hoisted function declaration | Keeps E241's strict rule (closures included) without a module importing the other. |
| `layoutData` | Stays in `scene.ts` | The game uses it as well as the evals, and E168's control looks for `PATH` in `scene.ts` or `island-data.ts`. Moving it would mean editing an existing eval. |
| `cardOf` (a sign's faces, for `layoutData`) | Declared above `layoutData` in `scene.ts`, or in its own small module | It's read by `layoutData` (line 823) above where it's declared today (line 868). |
| The sun's dead setup | Remove the constructor arguments and `position.set`; keep the shadow settings; fix the "upper left" comment | `applyNight(tNight)` sets the sun's colour, intensity and position from `DAY_NIGHT` before `built` is true, so nothing is drawn with the old values. Today's comment says upper left, but the code puts the sun upper right (`sunAt[0] = [7, 11, 6]`). |
| The duplicate Stage type | `PlantIcon.astro` imports `type Stage` from `plants.ts`. `STAGES` in `content.config.ts` stays | A type-only import costs nothing at run time. The content config's array is a runtime value the schema needs. |
| How E241 reads the code | `@babel/parser` with the TypeScript plugin, and a small scope walker in the eval | No ESLint or TypeScript in the repo. Babel's parser is already installed through Astro, so it's pinned as a devDependency at that version, and nothing new is downloaded. |
| Fixtures | Saved copies of today's `scene.ts`, `play.ts` and `PlantIcon.astro` under `evals/fixtures/scene-split/` | The controls must keep finding what they look for after the build changes the real files. |
| How strict "no behaviour change" is | The existing suite, run in full at review, plus keeping the load-time order (measure names, handler order, when `__garden` appears) | A refactor has nothing new to measure. The existing evals already drive the garden, and their run lines can't change (the untouched guard). |
| Numbering | Spec 024, evals E240-E243 | `origin/main`'s highest spec is 023. Its evals run to E237, and it keeps E238-E239 spare. |
| Phases 2 and 3 (build) | Built and committed together | Every module reads the one state object, so lighting and the eval hooks on their own would have needed throwaway wiring for input and the loop. All of phase 2 and phase 3's work is in one commit, run against the full suite. |
| Two more modules (build) | `scene/shaders.ts` (compiling the shaders in steps, and `pause`) and `scene/game-start.ts` (loading and starting the game) | With only the four named modules, `mount()` came to 489 lines, then 464. The open question below allowed one more small piece; it took two to reach 450. Also `scene/sign.ts` (`cardOf`) and `scene/screen.ts` (the projection), as scope 1 allows. `mount()` is now 433 lines. |
| One context, not a parts list per module (build) | `scene.ts` builds one `Garden` object (the state, the meshes, and `draw`, `wake`, `resize`, `life`, `applyNight`) and each module takes it, plus a small object of what only it needs | The 3D chunk has size caps in existing evals: E149 at 613,988 bytes and E95/E149 at 157,709 gzipped. Main is 611,855 / 157,507, so only 202 bytes of gzip headroom. Shared-state fields can't be minified the way locals were. A separate parts object per module made the chunk 614,397 / 158,371. One context, made once, cut that. So did keeping `pointer`, `mouse`, `onOrb`, `onPlane` and the bird counts local to `input.ts`, and spreading the context into the game's and the eval hooks' arguments where the names match. The game and spec 020's hooks only read the fields their own types name. |
| The eval hooks and the sign search leave the 3D chunk (build) | `scene/eval-hooks.ts` is a chunk of its own, fetched at the start of `mount()` only with `?eval` and awaited after the shaders step, so `window.__garden` is installed at the same point as before. `cardOf` (`scene/sign.ts`) moves with it. (Since reversed for the sign: see the review row.) | Even with one context, the chunk was over the gzip cap. Visitors never use either piece: the game doesn't read a plant's `sign`, and spec 020 already keeps eval-only layout fields out of the 3D chunk. Without `?eval`, `mount()` runs exactly as before, with no extra await. The chunk is now 611,658 / 157,672, which is under main raw and 165 bytes over main gzipped, within both caps. The new chunk is `eval-hooks.*.js`, loaded only with `?eval`. Scope 6's "no new chunk" holds for visitors. |
| Review of PR 115 (build) | Tim, 2026-12-11, in lead: "Accept, fix one thing". Kept: the `?eval`-only eval-hooks chunk, with scope 6 amended to allow it. Fixed: `layoutData()` again returns each plant's sign as drawn (`cardOf`, back in the 3D chunk), as scope 6 requires, and the eval hooks' fill-in is gone. | `layoutData()` is what the game reads too, so its result must not depend on `?eval`. With `cardOf` back, the 3D chunk is 157,924 bytes gzipped, 215 over E95/E149's 157,709 cap (a smaller `cardOf` saved only 16 and wasn't kept): see the cap row. |
| E95/E149's gzip cap (build) | Raised by 256 bytes, to 157,965 (154,637 + 3 KB + 256 B); the raw cap is unchanged. Tim, 2026-12-11, in lead: "adjustcap" | With the plant signs back in `layoutData()` (the review row), the chunk is 157,924 gzipped, 215 over. Shared state across modules keeps its full property names where single-file locals were minified. Winning the bytes back would mean renaming shared state or similar squeezing; Tim chose readable code over that. |
| E240's import check (build) | It accepts a dynamic `import("./scene/eval-hooks")` as well as a static `from` | The eval hooks now load lazily (above). The check is about where the code lives, and that still holds. |
| E53's shaders patch (build) | Remade against `src/garden/scene/shaders.ts`, with the same change: every shader compiled before the first frame | The fixture says "if it stops applying, remake it against the current code; don't drop it". Its `[[eval]]` block is unchanged. This is the one existing file under `evals/` the build changed, so the untouched guard's "no existing file under evals/ changed" half is waived for it. |
| The poster (build) | `npm run garden:poster` rerun. Only `poster.json`'s fingerprint changed; all four images came out byte-identical | E17 fingerprints the garden's source. Byte-identical posters show the first frame draws exactly as before. |
| E219 and the poster's fingerprint (build) | E219 ignores `garden/poster.json`'s `"inputs"` key and still compares every other key of it byte for byte; every other file is unchanged. Tim, 2026-12-10, in lead: "Yes" to "Let E219 ignore poster.json's fingerprint, since the poster images are unchanged?" | E17 requires the fingerprint to change with any garden code, and E219 required the file to stay byte-identical, so no garden change could pass both. The poster images are still compared byte for byte. This is the one `[[eval]]` block the build changed (its `checks` text), so the untouched guard reports E219 too. |
| The hemisphere and rim lights' constructor values (build) | Removed too, like the sun's | `applyNight` sets their colours and strengths from `DAY_NIGHT` before the first frame, exactly as for the sun. It's the same dead setup, and it saved bytes under E168's cap. The rim keeps its position, which `applyNight` doesn't set. |
| `follow()` (build) | The loop's "a plant turned under a still pointer" check is `input.ts`'s `follow()` | `pointer` stays local to the input module. The loop calls `follow()` where it used to check the pointer and call `pickPlant`, with the same conditions in the same order. |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Is 450 lines the right cap for `mount()`? | No | Yes. The four modules take out about 450 lines. Mesh building stays (moving it is out of scope). | medium | Low: if it lands at 460, the build moves one more small piece (for example the game start) into a module rather than raise the cap. **Answered (build): the cap stays; the shaders and the game start moved out too.** |
| Should the mesh building (land, grass, flowers, plants, night, clouds) move out too? | No | No, not in this spec. The issue names four modules, and the brief asks for a small spec. | high | Low: `mount()` stays longer than it could be, and a later spec can split it. |
| Might the split slow the first frame or grow the chunk? | No | No. It's the same code in the same chunk. A few more function calls a frame are noise. E16, the main-thread and the chunk-size evals would catch it. | high | Low: those guards fail at review, and the build inlines the hot spot. |
