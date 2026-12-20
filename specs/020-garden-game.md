# 020: Have a wander, Curly's garden game

**Status:** approved (Tim, 2026-12-07: "approve the spec")
**Progress:** 7 of 7 phases built; E146–E182, E184–E189 and E196–E198 pass (after the review of 611cc16); E183 (Tim on the preview) to come
**Risk** (Tim approved the proposed ratings with the spec, 2026-12-07): medium / medium
- How bad if it's wrong? **medium:** Curly sits on the bench in the homepage's first 3D frame for every visitor, so a slip costs the fast start everyone sees. The game itself is hidden and can't break a note page, and `main` stays live until Tim has played the preview.
- How likely are the evals to miss a mistake? **medium:** every rule the prototype solved is locked by a replay with exact numbers, and the speed budgets are measured. But "does it still feel like the prototype Tim signed off" is taste, which only Tim can grade on the preview (E183).

## Goal

Build timgriffin-dev/portfolio-site#51 for real: a hidden mini-game in the homepage garden. Tap **"have a wander"** and Curly, a curly-haired toddler, hops off the bench to explore the island. You click or tap to move him, Diablo-style. He hops from bush to tree to the plane, flies it through the clouds or stars, swims with a frog, and birds carry him home when he falls. Tap **"done wandering"** and he walks back to the bench.

Tim prototyped and tuned all of it on 2026-12-07 (`proto/51-click-move` at 804a90f, "looks good to me"). This spec doesn't merge the prototype. It's a **clean rewrite that ports the prototype's solved pieces**, each locked by its replay test. Tim's words: "im okay with a rewrite if the code will be easier to clean and maintain and add features to in the future". The aim: adding the #67 cat, the #77 animals or the cloud rides means **adding a module**, not editing a 1,700-line function.

## Design doc

This is the design doc from #51 (lead, 2026-12-07, built from Tim's decisions). It's the test for every later idea.

### Pillars: what the game always is

1. **Cozy.** It's calm, there's no hurry, and nothing punishes you. Falling ends with birds carrying him home.
2. **Discoverable.** Nothing is explained. No instructions, no banners and no catch ring. Tim: "game instructions are too obvious".
3. **Seamless.** The game is the garden. Nothing teleports or pops, and you enter and leave through the tagline. Tim: "go seamless".

Every new idea is checked against these three. If it breaks one, it's out.

### Core loop

Tap **have a wander**. Curly hops off the bench towards the path, and you click to walk and hop round the island, swim, and time a jump onto the plane. He climbs into the cockpit and flies a joyride through the clouds (by day) or the stars (by night), and the plane drops him on a path stone. Tap **done wandering** and he walks back and sits on the bench.

### Secrets (the reasons to come back)

- Swim in the pond, and a **frog** hops out.
- Fall off the edge, and **birds** burst from a cloud and carry him back.
- Catch the **plane** for a ride he flies himself, with a loop, a barrel roll and a wing wave.
- Tap the **sun or moon** to turn day into night.
- Later: the night-only wizard **cat** (#67), moving animals (#77), cloud shapes and cloud rides (see Out of scope).

### Not doing

No score, no timer, no lives, no failing, no on-screen instructions, no HUD, no sound (for now). Anything always on screen (Curly on the bench) has to fit the fast-start budgets.

## Decisions on #51, with Tim's words

All are on timgriffin-dev/portfolio-site#51.

| Date | Tim said | What it means here |
|------|----------|--------------------|
| 2026-12-06 | "platformer controlled by user - character is curly headed boy. and if he jumps in the right spot he can hop on the plane" | The game. |
| 2026-12-06 | Play is an easter egg, not a visible button. | No play button; the tagline is the way in. |
| 2026-12-06 | "kind of like diablo"; then "ok sweet. well i think this is in a good spot. make sure this is recorded." | Click or tap to move, A\* round obstacles, click a target to hop, hold to follow, a ring where you clicked. Keyboard: Tab between targets, Enter to go. In play a click means move or hop, never open a plant. |
| 2026-12-06 | "how bout if you click on have a wander, you enter play mode"; "have a wonder is better. make the words animated"; confirmed "wander". | "have a wander" is a button that reads as plain tagline text, with strolling letters. |
| 2026-12-06 | "how bout the birds fly the toddler back?"; "from the clouds" | A fall ends with birds bursting from a cloud and carrying him back. |
| 2026-12-07 | "ok not bad … i cant jump on the bench … too zoomed in … hard to jump on the plane … i dont like the leave button … lighter skin, and curly hair should be brown not black" | Bench is a hop target; camera pulled back (12.5); catch window 1.2 s, reach +1.0. |
| 2026-12-07 | "can we have a cutscene where the plane turns and flys over island and the boy jumps off" | After a catch, a cutscene brings him back. |
| 2026-12-07 | "also make it so he can swim in the pond"; "and a frog hops out" | Swimming and the frog. |
| 2026-12-07 | "when the toddler is done walking, he does a quick stutter step each time" | The stutter fix (forward-only walk phase, blended weight, eased arrival). |
| 2026-12-07 | "the plane cutscene is too short, and the light up ring on the plane is too obvious, remove the light up ring … maybe a cutscene through the stars or clouds?" | No catch cue; a 6–8 s joyride through clouds or stars. |
| 2026-12-07 | "game instructions are too obvious … across the top looks like an error message and hides the plane" | No instructions, no banner, nothing across the top. |
| 2026-12-07 | "toddler looks good but has no arms, make him just a shane more tan, and his hair a shade browner"; then "darker" | Arms; skin `#f1cba6`; hair `#74472a`. |
| 2026-12-07 | "the tree he hops from isnt on the island when its rotating?" | Everything he touches lives in island space; the island's turn eases to a stop in play. |
| 2026-12-07 | "yes perfect, done wondering is great" | No back button: the tagline toggles to "done wandering"; Esc also leaves. |
| 2026-12-07 | "how hard would it to be to have a real seemless transition … so the plane stays in the same spots, etc?"; "go seamless" | Nothing teleports in or out. |
| 2026-12-07 | "can the the toddler always be sitting on the bench? and when the game starts he hops off the bench? and when the game ends, he goes to sit back on the bench" | Curly is in the homepage's first frame, so the speed budgets below. |
| 2026-12-07 | "can the plane drop the toddler off on the stone path way?" | The drop-off is centred on a path stone. |
| 2026-12-07 | "Add sun toggle" | In play, the sun or moon switches day and night for the visit. |
| 2026-12-07 | "yes hes curly" | He's Curly (Some Lights On). |
| 2026-12-07 | "should we make the toddler fly the plane? or that too much performance cost?"; "sure, lets try option A" | Curly flies the plane in the cutscene (loop, barrel roll, wing wave); the player never steers. #25 folds in. |
| 2026-12-07 | "im okay with a rewrite if the code will be easier to clean and maintain and add features to in the future" | This spec: a rewrite with the module split below. |
| 2026-12-07 | "curly got really short and stumpy? … the sun and moon dont change cursor type … his face looks like hes jammed up against the stearing wheel"; "there's a bald spot on curlys hair" | Proportions check; pointer cursor over the sun and moon; cockpit pose; hair cap. |
| 2026-12-07 | "i feel like they need to understand each other" | #16's island is the one source of truth. The game reads every position from `island.ts` and the layout. |
| 2026-12-07 | "when curly walks past the light posts, he doesnt get lit up"; "he lights up a little too much tho … curly gets off on the wrong side of the bench. he should get off towards the walking path"; "he goes orange-y" | Faked lamplight, pale and soft; the hop-off is towards the path. |
| 2026-12-07 | "i like the tune thing but there are too many controls" | `?tune`: six key sliders on top, the rest in groups. |
| 2026-12-07 | "when curly jumps onto the bench. he should sit and watch … same with the tree. he should stand and watch the plane go by"; "take off is a little wild"; "you cant see - its headon and behind a cloud" | Sit on the bench in play, watch the plane from a tree, a smooth take-off, the first loop side-on in clear sky. |
| 2026-12-07 | "looks good to me" (804a90f) | The feel is signed off. These numbers are the spec's. |
| 2026-12-07 | "ok, i like this plan. far clouds turn into animals, close clouds get a calm ride" | Queued after this spec (Out of scope), with hooks left for them. |
| 2026-12-07 | Asked whether Curly should parachute in from the plane instead (cheaper?); then "keep the bench, parachute later as a secret" | Curly stays on the bench in the first frame (about 7 draw calls and 1.1 KB, measured). A parachute drop is a later secret (Out of scope). |
| 2026-12-07 | Open questions 1 and 2: "1. yes 2. no" | With Reduce Motion the joyride keeps its ride but drops the loop, roll and wave. A tap never skips the joyride. |
| 2026-12-07 | Asked if leaving `?tune` open does any harm; then "Keep it" | `?tune` stays on the live site, in its own chunk. Future secrets get no slider in it. |
| 2026-12-07 | "keep it, and it fun? like one or two whacky presets (maybe floaty for example) and make it clear what each thing does. if someone finds it great, they can have some fun with a preset" | `?tune` gets two presets, **Floaty** and **Zoomies**, and every control gets a plain-English line saying what it does. |

## How it works today

- `main` has #16's island (spec 016): `island.ts` exports `HOPS`, `BENCH`, `BENCH_SEAT`, `PATH`, `POND`, `LAMPS`, `BUSHES`, `SHEEP`, `CHICKENS` and more, and `?eval` gives `__garden.layout()`, `groundAt()`, `project()`, `seen()` and `stats()`.
- "have a wander" is plain text in the tagline (`src/pages/index.astro:31`). There's no game, no Curly and no game code on `main`.
- The 3D chunk (`scene.*.js`) is 605,796 bytes raw and 154,481 gzipped (measured 2026-12-07). E95 allows 609,957 / 154,674, so there's 193 gzipped bytes left: Curly can't fit without rebasing E95 (below).
- A frame is within E97's 31 draw calls and 20,400 / 17,400 triangles (laptop / phone), and E15's 60 and 100k / 50k.
- The prototype (`proto/51-click-move`, 804a90f, never merged) is one 1,705-line `proto-game.ts`, `toddler.ts`, about 150 lines of `scene.ts` and the tagline in `index.astro`. Its game chunk was 44,699 bytes raw / 17,746 gzipped, including the tune panel, and it grew the 3D chunk by 8,790 / 3,201. Its replay tests R1–R10 (`prototype/replay.mjs`) all pass there.

## Scope

### The module split

The game is a pure simulation stepped at a fixed 60 Hz, with drawing, input, cutscenes and island data kept apart. Files and what each may import:

```
src/garden/curly.ts           scene chunk. Curly's model (merged, vertex-coloured parts on the garden's material),
                              his bench seat, sitPose(time) (a pure function of time), the lamp glow. Always loaded.
src/garden/plane-path.ts      the garden plane's loop as a pure function of time (gardenPlaneAt, moved from
                              play.ts), shared by the garden and the game, so they agree to the frame.
src/garden/game/              the game chunk(s), loaded only on "have a wander" or an idle prefetch.
  index.ts                    the entry: start/leave, the 60 Hz accumulator loop, wiring, the ?eval hooks.
  island-data.ts              pure: fromLayout(layout) -> IslandData (platforms and tops, walk grid, plane line,
                              bench hop spot, drop-off stone, lamps, pond and lily pad). Reads only the layout
                              object scene.ts builds (the same data as __garden.layout()). Nothing placed here.
  sim/                        pure state + step(input). No DOM, no three.js renderer or scene graph, no clocks,
                              no Math.random (a seeded rng), no imports from render/ or input/.
    index.ts                  createSim(island, { features }) -> { state, step(commands) }
    tuning.ts                 TUNING: every feel number, the signed-off values (below)
    features.ts               the registry: the list of feature modules, in order (one line per feature)
    sequence.ts               the cutscene player: runs a Sequence (data) against the state
    grid.ts walk.ts hop.ts camera.ts bench.ts plane.ts swim.ts frog.ts rescue.ts sun.ts
  cutscenes/                  data only: joyride.ts (the birds' and the bench's few timings stay as named constants in sim/rescue.ts and sim/bench.ts: see Decisions)
  render/                     reads state, writes three.js objects: view.ts and one file per thing drawn
                              (plane, frog, birds, ripples, ring, joyride sky). Never changes state.
  input/                      pointer.ts (tap, hold, cursor), keys.ts (Tab, Enter, Esc). Turns events into
                              commands (move, hop, plane, hold, release, sun, leave). Never changes state.
  tune.ts                     the ?tune panel, its own chunk, loaded only with ?tune.
```

- **The step.** `step(commands)` advances exactly 1/60 s. The page's loop feeds real frame time through an accumulator, with each frame capped at 0.1 s, and draws once per frame from the latest state (no interpolation, as in the prototype). It stops while the tab is hidden.
- **Features.** Each part of the game (walk, hop, bench, plane, joyride, swim, frog, rescue, sun) is a `Feature`: `{ id, init?(island, state), command?(state, cmd) → claimed, step(state), targets?(state), blockers?(state) }`, listed in `sim/features.ts`. A feature can add hop platforms (moving ones too), moving blockers the walk avoids, tap targets (in the sky too) and actors shown only at night, and can play a `Sequence`. A drawing for a feature goes in `render/`, keyed by its id. Adding the #67 cat is a new `sim/cat.ts`, a new `render/cat.ts` and one line in each registry.
- **Cutscenes are data.** A `Sequence` is a list of timed tracks (a curve to fly, trick windows, the camera's path, events like "jump to stone" or "hand back control") that `sequence.ts` plays. `cutscenes/joyride.ts` holds the joyride's numbers and no step logic.
- **One source for the island.** Every position the game uses comes from `island.ts` exports and the layout `scene.ts` builds. `island-data.ts` turns that into what the game needs. Platform tops come from the same numbers the meshes are built with, and an eval checks them against `__garden.groundAt()` (the drawn meshes).

### Ported pieces (each with its replay test)

Every piece below is solved in the prototype and is ported, not redesigned. The replay it's locked by is named.

| Piece | Port | Prototype test | Eval here |
|-------|------|----------------|-----------|
| Tuning table | `TUNING`, the values below | (in the code) | E165 |
| Stutter fix | the walk phase only moves forwards; a separate weight fades the gait over `gaitFade`; arrival slows as √(2·decel·distance left), and the last step is clamped | R3 | E160 |
| Landing math | hops are a straight line plus a parabola of height `hopArc` + half the climb or drop (the prototype's: bush to tree peaks 0.54 above the tree's top); shorter hops take down to 60% of `hopTime`; launch from the best cell in reach; a target out of reach is refused | R4, R10 | E162 |
| Seamless in and out | the camera eases in over `introTime` and out over `leaveTime`; the plane crossfades between the garden loop and the play line over `planeBlend` (smoothstep), with both loops unwrapped across their wraps; the island's turn eases to a stop and back up; the garden plane's clock is handed back | R5 | E156 |
| Bench sit and hop-off towards the path | hop off to the open cell nearest the path's last stone, within a hop, on the path's side of the bench's middle, never behind its back; stroll on to the stone three back; on leaving, walk back at 1.6× and hop up from the same spot; landing on the bench in play sits him | R9 | E157, E158 |
| Path-stone drop-off | the joyride lands him centred on the main path stone nearest the open grass by the island's middle | R1, R10 | E169 |
| Lamplight | a pale `#fff0dc` emissive at `lampGain` 0.10, falloff (1 − d/`lampReach`)² over 1.8, from every lamp in the layout, times the night blend; the same shader program | R8 | E174 |
| Swimming and the frog | water cells cost `swimCost` 3 in A\*; "in the water" means the ground is below the pond's surface; chest depth, paddling, ripples, a hop out at the bank; the frog hops out to the far bank in 2–3 hops and back after `frogBack` | R2 | E171, E172 |
| Birds rescue | after a missed jump: fall `rescueDrop`, the nearest cloud wobbles, three garden birds (one `InstancedMesh`) swoop, carry and set him down at his last standing spot | (prototype GIFs; no R test) | E173 |
| Sun and moon toggle | in play a tap within 44 px of the sun or moon flips the garden's day/night override and `data-theme`; a pointer cursor over them; it lasts the visit, not saved | R6 | E175 |
| Curly flies the plane | scramble into the cockpit (0.45 s); tricks in fixed windows: loop 1.2–2.8 s (`loopTime` 1.6; was 1.2–2.5, Decisions), barrel roll 2.9–3.8 s, wing wave 4.1–5.0 s; he's built from the plane's whole pose every step; the face clear of the wheel | R1 | E168, E177 |
| Proportions and height | the squash eases back every step, whatever he's doing; his standing size matches his rest size | R7 | E164 |
| Island space | Curly, his targets and everything the game adds are children of the island group, in island coordinates | R4 | E163 |
| Plane line on #16's island | square to the line from the island's middle out through the hop tree, `planeGap` beyond it, at least 0.25 past the rim, `planeDrop` below the tree's top; never over the island | R10 | E166 |
| Joyride shape | carries on along its line 4.5 units and loops side-on in clear sky, then the big climb; skips turn points behind it (take-off ≤ 6 rad/s); puffs between tricks; sharpest bend ≤ 15 rad/s | R1 | E168 |

### The signed-off tuning (804a90f)

`sim/tuning.ts` starts with exactly these. The reasons for each are in `PROTOTYPE.md`'s "Every number, and why" on `proto/51-click-move`, and each carries a one-line comment in the code.

| | | | | | |
|---|---|---|---|---|---|
| `walkSpeed` 1.7 | `turnRate` 14 | `hopTime` 0.5 | `hopArc` 0.45 | `hopMaxDist` 2.2 | `hopMaxUp` 1.3 |
| `catchWindow` 1.8 | `catchReach` 1.5 | `planePeriod` 24 | `planeGap` 1.6 | `planeDrop` 0.35 | `planeScale` 1.5 |
| `gravity` 14 | `rescueDrop` 0.9 | `birdSwoop` 0.75 | `birdTime` 2.0 | `birdFlap` 20 | `arriveDist` 0.3 |
| `gaitFade` 0.25 | `holdDelay` 0.22 | `repathEvery` 0.12 | `camDist` 12.5 | `camPitch` 34 | `camEase` 2.5 |
| `turnStop` 1 | `introTime` 1.4 | `planeBlend` 2.5 | `leaveTime` 2.5 | `lampGain` 0.1 | `lampReach` 1.8 |
| `viewTurn` 40 | `ringTime` 0.5 | `swimCost` 3 | `swimSpeed` 0.45 | `chestDepth` 0.2 | `paddleRate` 9 |
| `rippleEvery` 0.35 | `frogHop` 0.3 | `frogBack` 1.2 | `cutFly` 5.8 | `cutJump` 0.55 | `cutLow` 0.85 |
| `cutExit` 1.6 | `squashTime` 0.25 | `wanderAmp` 4 | `wanderHoverAmp` 6 | `wanderPeriod` 2.8 | `wanderStagger` 0.12 |
| `shiftMax` 1.5 | `shiftEase` 8 | `treeZoom` 0.3 | `treeEase` 1.2 | `rideIn` 0.4 | `loopTime` 1.6 |
| `treeShift` 0.24 | `rideSpring` 8 | | | | |

`shiftMax` and `shiftEase` (the phone's tagline dodge) `treeZoom`, `treeEase` and `treeShift` (the camera up the hop tree), `rideIn` and `rideSpring` (the joyride's first moments and its steadiness) and `loopTime` (the loop's length) were added in the build (Decisions), making 56. Dropped: `cloudTime` and `recovery` (Tim picked birds; the cloud and fade recoveries were only there to compare). Phones use `camDist` × 1.2.

### Curly on the homepage (scene chunk)

- Built in `curly.ts`, drawn by the garden: sitting on the bench facing the pond, legs swinging slowly, now and then looking round. He turns with the island. With reduce motion he sits still.
- His look: hair `#74472a` (with a faint `#3a2010` night glow, faded by the scene's day/night blend), skin `#f1cba6`, a yellow top under denim dungarees, red shoes, arms with short sleeves, rosy cheeks, a hair cap under the curls (no bald spot). 0.642 tall from shoes to curls (measured on 804a90f's model), head 0.135.
- The idle runs only while the garden's own loop runs (on screen). The pose is `sitPose(time)`, the same function and clock in the garden and the game, so the hand-over matches to the frame.
- The garden posters are regenerated (`npm run garden:poster`), since he's in the first frame (E17).

### Speed budgets (critical)

Curly is on the homepage for every visitor, so:

- **First 3D frame:** Curly adds **at most 7 draw calls and 1,200 triangles** (laptop and phone), and **no new shader programs**: each of his meshes uses a program some other garden mesh already uses. E97's limits rebase to 38 draw calls and 21,600 / 18,600 triangles (its 31 and 20,400 / 17,400, plus Curly's budget). E15 (60 draws, 100k / 50k) is unchanged.
- **3D chunk:** grows by at most **8 KB raw and 3 KB gzipped** over today's 605,796 / 154,481 (Curly's model and idle, the lamp glow, `plane-path.ts`, the loader and the sun's hit ring). E95's start rebases to these numbers. Everything else is in the game chunk.
- **Game chunk:** its own chunk(s) (`game.*.js` plus any it imports), **at most 60 KB raw and 20 KB gzipped** in all (the prototype's was 44.7 / 17.7 with the tune panel). The tune panel is its own chunk, fetched only with `?tune`. three.js isn't copied: the game imports it from the 3D chunk.
- **When it loads:** never in the page before 3D, which stays under 80 KB (E96). Fetched on "have a wander", or prefetched once the garden is `ready` and the browser is idle (`requestIdleCallback`, 2 s timeout), never with `Save-Data` on or a `2g` connection.
- **E34's fast-start limits are unchanged** (live ≤ 800 ms, ready ≤ 1,400 ms, ≤ 7 first-frame shaders, the 3D code fetched before idle), and so are E33, E52–E54 and E68.

### The way in and out

- "have a wander" in the tagline becomes a `<button>` that reads as plain tagline text (same font and colour, no box), keyboard-focusable, named "have a wander: play a little garden game". Each letter strolls (`wanderAmp` 4 px, `wanderPeriod` 2.8 s, `wanderStagger` 0.12 s; 6 px on hover or focus). With reduce motion the letters stay still with a dotted underline. Without WebGL (the list fallback) it stays plain text.
- While playing, it reads **"done wandering"** in the same spot with the same stroll, morphing letter by letter (40 ms apart; at once with reduce motion), named "done wandering: stop playing, back to the garden". Click it or press Esc to leave. The page and game talk through `garden:play`, `garden:playing`, `garden:leave` and `garden:stopped`. `?play` starts it for testing.
- On "done wandering", whatever he's in the middle of (a hop, a ride, a rescue) finishes, he walks back at 1.6× and sits. If there's no way back on foot, the birds carry him. Play ends once he's sat and the camera and plane are home.

### In play

- **Input:** a tap means move or hop, never open a plant (the garden's handlers stand down); `touch-action: none` on the canvas while playing only. A ring marks the tap (white for ground, yellow for a hop target, coral for the plane). The pointer is a hand over hop targets, the plane, and the sun and moon (checked at most every 50 ms).
- **Keyboard:** Tab and Shift+Tab move between hop targets and the plane (in a fixed order, nearest first from where he stands), Enter sends him, Esc leaves. The ring shows on the target in focus. Focus returns to the tagline button when play ends.
- **Hold to follow:** a press longer than `holdDelay` follows the pointer, repathing every `repathEvery`.
- **No HUD:** no instructions, banners, toasts, back button, score or catch ring. The prototype's readouts ("Caught it! (+0.05 s)") show only in the `?tune` panel.
- **Camera:** eases after him from `camDist` at `camPitch`, with the view orbited `viewTurn` so the plane passes beside the tree. On the bench it swings in front of him (0.7 rad to the side he faces). On a tree with nothing to do, he turns to watch the plane.
- **The joyride by day** bursts through four cloud puffs, each fading as the camera comes close. **By night** 46 twinkling stars and four shooting stars. The garden's own clouds fade too while the camera is near, on a temporary material handed back afterwards.
- **After the joyride** the plane rejoins its line without a pop: a crossfade like the blend into play (the prototype jumped it to the line's far end; that breaks the Seamless pillar).
- **Phones:** tap and hold work by touch; the camera stands 1.2× further back on tall screens; the tagline never covers the plane (closest 45 px phone, 78 px laptop in the prototype).

### `?tune`

Kept on the live site, in its own chunk, shown only with `?tune`. Six key sliders on top with plain-English labels (walk speed, catch time, camera distance, lamplight, hop height, ride length), the rest in closed groups (Movement, Hops, Plane, Camera, Look). Changed values turn green, **Copy settings** copies only what's changed, **Reset** and **Hide** work, and only changed values are saved (`localStorage`, under a key of its own).

It's also a small secret for anyone who finds it, so it should be fun and need no explaining:

- **Every control says what it does** in a short visible line under it (`[data-tune-help]`), in plain English, e.g. *Hop height: how high Curly jumps*. Visible text, not a tooltip, so it works on phones.
- **Two whacky presets** sit at the top as buttons (`[data-tune-preset]`), each with a one-line description:
  - **Floaty**: moon hops. Low gravity, long high hops, slow drifting birds (about: `gravity` 4, `hopTime` 1.2, `hopArc` 1.4, `birdTime` 3.5, `squashTime` 0.5).
  - **Zoomies**: everything in a hurry. Double walk speed, snappy hops, a quick plane (about: `walkSpeed` 3.6, `turnRate` 30, `hopTime` 0.3, `planePeriod` 14, `camEase` 5).
  - The numbers are starting points for Tim to taste on the preview; what's fixed is that each changes 3+ values and the game stays playable (hops still land, he still gets home to the bench). Presets live in `tune.ts` as data, so adding a third is one entry.
  - A preset's values show as changed (green) like any other, so **Copy settings** and the save work the same, and **Reset** goes back to the signed-off feel.

### Eval hooks (only with `?eval`, like the others)

The evals (`evals/garden-game.mjs`) use exactly these. Island space throughout (x, z before the island's turn; y up); a `yaw` faces (sin yaw, cos yaw).

On `window.__garden` (the scene chunk, always there with `?eval`):
- `curly(t?)` → `{ meshes: [{ name, triangles, program }], pose, updates, seatOff, colours, parts, hairEmissive }`: his meshes as drawn (two named `…arm…`), each one's program key, his pose (or `sitPose(t)` when given a time), how often his idle has updated, how far he is off the seat, his vertex colours as hex, the parts he wears (`top`, `denim`, `shoes`), and the hair's emissive `[r, g, b]`.
- `programs()` → `[{ key, users: [mesh names] }]`: every shader program in use and which meshes use it (the rescue birds are `rescue-birds`).
- `world()` → `{ camera, plane, curly, curlyLocal, night }`: world positions as `[x, y, z]` (Curly's also in island space) and the day/night blend (0 day, 1 night).
- `setPlaneClock(s)`, `planeWrapAt()`: set the garden plane's clock; the next clock value where its loop wraps.
- `lightTypes()`: the scene's light types (e.g. `["HemisphereLight", "DirectionalLight"]`).
- `crownCheck()` → `[{ from, skin }]`: Curly rendered alone from above at 4 angles and low behind, counting skin-coloured pixels on his crown.

On `window.__game` (the game chunk, once play starts; `window.__gameFrozen = true` before `garden:play` starts it frozen):
- `freeze(on)`, `ticks(n)` (n fixed steps, then one draw), `frame(ms)` (one display frame through the accumulator; returns the steps taken), `reset()` (the sim back to `createSim(island)`'s first state: on the bench, about to hop off).
- `state()`: the sim's state as plain JSON: `{ step, mode, locked, focus, curly: { x, y, z, yaw, speed, on, sitK, gait: { phase, weight }, scale, swimming }, plane: { x, y, z, q }, camera: { x, y, z }, follow: { on, repaths }, frog: { place, x, z, hops }, birds, ripples, rescue: { phase, cloud }, cutscene: { name, t, seated, pathYaw }, islandAngle, islandTurn, night, actors, features, readout }`. `mode` is one of `intro`, `idle`, `walk`, `hop`, `sit`, `swim`, `ride`, `cutscene`, `fall`, `rescue`, `leaving`, `done`. `on` is a platform name, `ground`, `water` or `plane`. `q` is the plane's quaternion `[x, y, z, w]`.
- `command(c)`: the same commands input makes: `{ kind: "move", x, z }`, `{ kind: "hop", target }`, `{ kind: "plane" }`, `{ kind: "hold", x, z }`, `{ kind: "release" }`, `{ kind: "tap", target }`, `{ kind: "sun" }`, `{ kind: "leave" }`.
- `island()`: the `IslandData` in use: `{ platforms: [{ name, kind, x, z, top, r }], grid: { cell, n, x0, z0, rows }, bench: { x, z, top, facing }, planeLine, benchHop, dropSpot, lamps, pond: { x, z, r, surface }, pad }`. Platforms are named `hop bush`, `hop tree`, `bench`, `bush 1`… and each note tree by its slug, with `kind` `bush`, `tree` or `bench`. `rows` are strings of `.` (land), `~` (water) and `#` (blocked).
- `catchIn()`: steps until a plane hop made now would catch (0: now), or −1 if not this pass.
- `curly()`: measured from the drawn meshes: `{ height, width, depth, rest: { height, width, depth }, head: { r, c }, feet, worldFeet, worldGround, wheel, cockpit, cockpitFromMesh, emissive, lampWeight }`. `worldGround` is a ray straight down onto whatever is under him as drawn; `cockpitFromMesh` comes from the plane mesh's own matrix; `wheel` is null while it's hidden.
- `world()`, `started`: as `__garden.world()`, now and at the garden's last frame before play.
- `set(opts)`: `{ islandTurn }` (rad/s, forced), `{ night }`.
- `pick(clientX, clientY)` → the island-space point a tap there means. `drawn()` → `[{ name, visible }]` for everything the game adds. `sky()` → `{ puffs: [{ x, y, z, r }], stars }` for the joyride. `tuning()` → the live `TUNING`. `features()` → the registry's ids.

### The sim in Node

The sim and `island-data.ts` import as plain TypeScript in Node (Node strips the types; imports end in `.ts`; only erasable syntax), so evals run it headless:

```ts
import { createSim } from "./src/garden/game/sim/index.ts";   // createSim(island, { features?, night?, state? })
import { fromLayout } from "./src/garden/game/island-data.ts"; // fromLayout(__garden.layout()-shaped object)
import { startSequence } from "./src/garden/game/sim/sequence.ts"; // startSequence(seq).step() -> { t, values, events }
```

A `Feature`:

```ts
interface Feature {
  id: string;
  init?(ctx: { island: IslandData; state: State; rng: () => number }): void; // its own state in state.features[id]
  command?(state: State, cmd: Command): boolean;                             // true: claimed
  step(state: State, ctx: { island: IslandData; play(seq: Sequence): void }): void;
  event?(state: State, name: string): void;                                  // a sequence it played fired an event
  platforms?(state: State): Platform[];                                      // extra hop platforms this step (may move)
  blockers?(state: State): { x: number; z: number; r: number }[];            // moving blockers the walk goes round
  targets?(state: State): { name: string; x: number; y: number; z: number; r: number }[]; // tap targets, the sky too
  actors?(state: State): { name: string; x: number; y: number; z: number }[]; // things to draw, collected into state.actors
}
```

A `Sequence` is `{ name, duration, tracks: [{ key, keys: [[time, value], …], ease? }], events: [{ at, name }], tricks? }`, with linear keys unless `ease` says otherwise. `evals/fixtures/game-feature.ts` is a feature written against this, and `evals/fixtures/island-layout.json` is today's `__garden.layout()` (2026-12-07) for it to run on.

## Out of scope

Hooks are left for each (see "Features" above), and E181 checks them with a fixture feature.

- **#67, the night wizard cat:** a night-only actor and tap target.
- **#77, moving animals:** moving blockers in the walk grid.
- **Cloud shapes and cloud rides** (Tim, 2026-12-07: "far clouds turn into animals, close clouds get a calm ride"): sky tap targets, a moving platform and a sequence.
- **#75, Ask the garden.**
- **A parachute drop** (Tim, 2026-12-07: "parachute later as a secret"): now and then the plane drops Curly in by parachute. It's a later secret: a new cutscene module (data) and a parachute model in the game chunk.
- The devlog note on tuning the feel (a follow-up).
- Sound.
- The "coming soon" cloche not sitting centred (`plants.ts`, not the game; passed on from the prototype).

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1–E145 | Earlier specs still hold | `/harness:evals` | All pass. Guards that matter here: E15 (GPU), E16 (no long task), E17 (posters current: regenerate them with Curly), E33, E34, E52–E54 and E68 (fast start, unchanged), E86–E98 and E126–E131 (#16's island; E95 and E97 rebased as in Speed budgets), E96 (page before 3D under 80 KB), E8 (draws day and night) | no: guards |
| E146 | The module split | `node evals/garden-game.mjs modules` | `game/index.ts`, `island-data.ts`, `sim/{index,tuning,features,sequence}.ts`, `cutscenes/joyride.ts`, `render/view.ts`, `input/pointer.ts`, `input/keys.ts`, `tune.ts` and `src/garden/curly.ts` exist; no file under `src/garden/game/` is over 400 lines; files in `sim/` import only other `sim/` files, `cutscenes/`, `island-data.ts`'s types and `src/garden/plane-path.ts`, and use no `document`, `window`, `performance`, `Date`, `requestAnimationFrame` or `Math.random`; `render/` and `input/` never assign to the state; no `proto-game`, `__play` or `PROTOTYPE` in `src/`. Controls: a planted `Math.random()` in a copy of a sim file is caught; `PATH` is found imported in `island-data.ts` or `scene.ts` | yes |
| E147 | The sim runs headless and is deterministic | `node evals/garden-game.mjs headless` (after build) | Node imports the sim and `island-data.ts` as TypeScript, builds the island from the live `__garden.layout()`, and runs a 30 s script (walk, hop to the bush and tree, a plane hop, swim, leave) twice: identical states at every step; a clone of the state stepped with the same commands matches (no hidden state); the browser's `__game` run of the same script ends in the same state (to 1e-9). Control: one command a step later changes the end state | yes |
| E148 | A fixed 60 Hz step | `node evals/garden-game.mjs fixed-step` | The same script fed as 30, 60 and 144 Hz frames ends in identical states; a 1 s frame takes 6 steps (0.1 s cap); while `document.hidden`, no steps. Control: 10 frames of 16.67 ms take 10 steps | yes |
| E149 | Chunks and sizes | `node evals/garden-game.mjs chunks` (after build) | `dist/_astro/game.*.js` exists, and with the chunks only it imports ≤ 60 KB raw / 21 KB gzipped (20 KB until Tim's 2026-12-08 decision); three.js isn't in it (no `WebGLRenderer`); the tune panel is in a chunk of its own; `scene.*.js` ≤ 613,988 raw / 157,709 gzipped; `index.html`, its CSS and the Garden entry script name no game chunk, and the scene chunk reaches it only by `import()`. Control: the scene chunk is found | yes |
| E150 | The game loads late | `node evals/garden-game.mjs loading` (after build) | Laptop and phone: no game chunk is requested before `#garden` is `ready`; with `Save-Data` on, none until "have a wander" is clicked, and then it is, and play starts; without `?tune` the tune chunk is never requested. Control: with `?tune` it is | yes |
| E151 | Curly's cost in the first frame | `node evals/garden-game.mjs frame` (after build) | Laptop and phone: `__garden.curly()` finds his meshes, ≤ 7 of them and ≤ 1,200 triangles; each mesh's program is also used by a non-Curly mesh (`__garden.programs()`); the frame is ≤ 38 draw calls and ≤ 21,600 / 18,600 triangles. Control: he has at least 5 meshes | yes |
| E152 | Curly's idle is cheap and still when it should be | `node evals/garden-game.mjs idle` (after build) | His idle updates while the garden is on screen and not at all over 2 s scrolled out of view; with reduce motion his pose doesn't change over 2 s; `sitPose(t)` gives the same pose for the same time twice. Control: on screen his pose changes over 2 s | yes |
| E153 | "have a wander" | `node evals/garden-game.mjs tagline` (after build) | It's a `<button>` named "have a wander: play a little garden game", in the tagline's font, size and colour with no border or background; 14 letter slots (`.wander .l`, room for "done wandering") each with a running animation, and `--wander-amp` 4px, `--wander-period` 2.8s, `--wander-stagger` 0.12s with `--amp` 6px on hover and focus; reduce motion: no animation, a dotted underline; no WebGL: plain text, no button. Control: "Software engineer" isn't a button | yes |
| E154 | "done wandering" | `node evals/garden-game.mjs toggle` (after build) | While playing the button reads "done wandering" (named "done wandering: stop playing, back to the garden"), morphing letter by letter; clicking it or pressing Esc ends play with `garden:stopped`, and it reads "have a wander" again; start, leave and start again within 0.3 s ends right; focus is back on the button. Control: `garden:playing` fires on start | yes |
| E155 | No HUD | `node evals/garden-game.mjs no-hud` (after build) | In play, laptop and phone: no new visible element outside `#garden`'s canvas besides the tagline's own text; nothing new across the top 25% of the garden; no ring or glow mesh on the plane at any step of a pass; no readout text. Control: with `?tune` the panel shows and its readout names the catch | yes |
| E156 | Seamless in and out (R5) | `node evals/garden-game.mjs seamless` (after build) | From the garden's real view, frozen, into play and back out: the plane's and the camera's movement per frame never above 3× their median, including the frames either side of each hand-over, also with the garden plane's loop wrapping 1 s into the blend; Curly's first play frame within 0.02 of where the garden had him; after leaving he's 0 (< 0.01) off the seat; the island's turn only falls when play starts and is back to full speed when play ends | yes |
| E157 | Off the bench towards the path, and back (R9) | `node evals/garden-game.mjs bench` (after build) | The hop-off lands on the path's side of the bench's middle, nearer the path's last stone than the bench's middle is, then he strolls on ≥ 1.2 units to end on a path stone; after a plane ride, "leave" walks him back (at 1.6× pace), he hops up from the path side and sits (`sitK` 1) | yes |
| E158 | Sitting and watching | `node evals/garden-game.mjs watch` (after build) | Hopped onto the bench in play he sits facing its way (within 0.05 rad), the camera swings to the side he faces, and a tap away stands him up (sitK 0) within 0.12 s; idle on the hop tree he faces the plane within 0.15 rad as it passes | yes |
| E159 | Walking round things (R10) | `node evals/garden-game.mjs walk` (after build) | The grid is 0.2 cells with every sheep, chicken, lamp, plant, sign, bush (with lobes), the tree's crown and the bench blocked, and every path stone open; 20 walks between random open cells (seeded) never enter a blocked cell and never cost more than the A\* route; a tap on a blocked spot sends him to the nearest open cell. Control: blocked cells found | yes |
| E160 | No stutter at the stop (R3) | `node evals/garden-game.mjs stops` (after build) | Four walks: over the last 20 steps the facing never flips, the speed never rises, and he never moves back along the path; after the stop the gait phase never runs backwards and its weight only falls, reaching 0 within 0.5 s. Control: a recorded trace with the prototype's old decay is failed by the same checker | yes |
| E161 | Hold to follow | `node evals/garden-game.mjs follow` (after build) | A press held 0.3 s while the pointer moves makes him follow, repathing at most every 0.12 s; a 0.15 s tap doesn't follow | yes |
| E162 | Hops (R4, R10) | `node evals/garden-game.mjs hops` (after build) | Every platform's top in `island()` is within 0.06 of `__garden.groundAt()` at its centre; each hop's peak above its higher end is the prototype's arc, a parabola of height `hopArc` + |dy|/2 over the straight line (±0.01; control: at least one hop differs from a flat `hopArc` peak), its airtime 60–100% of `hopTime`, and he lands with his feet within 0.01 of the top; a tap on a tree from the grass does nothing; the hop bush then the hop tree gets him to its top, as does a bush then a note tree; the bench, every bush and the hop tree are platforms | yes |
| E163 | Island space (R4) | `node evals/garden-game.mjs island-space` (after build) | With the island forced to turn at 0.6 rad/s (≥ 1 rad over the test), at every step of a walk and a climb his feet are on what he stands on in world space (0.01), clicks on ground spots pick those spots, and the hop lands on the tree's top | yes |
| E164 | Curly's proportions (R7) | `node evals/garden-game.mjs proportions` (after build) | He's 0.63–0.655 tall (the signed-off model; see Decisions) with a 0.135 head; a second after the hop off the bench, after a walk, after a hop and after the joyride's landing, his height, width and depth are each within 2% of his rest size, and his scale within 2% of 1 | yes |
| E165 | The tuning table | `node evals/garden-game.mjs tuning` | `sim/tuning.ts` exports `TUNING` with exactly the 56 values in Scope (no `cloudTime`, no `recovery`), and each key is used somewhere outside `tuning.ts` and `tune.ts`. Control: a copy with `catchWindow` 0.8 is caught | yes |
| E166 | The plane's line (R10) | `node evals/garden-game.mjs plane-line` (after build) | Sampled over a crossing, its closest pass is `planeGap` (±0.05) beyond the hop tree's centre, `planeDrop` (±0.08) below its top, within `hopMaxDist + catchReach` of the top, and never nearer the island's centre than the rim + 0.25 | yes |
| E167 | The catch | `node evals/garden-game.mjs catch` (after build) | From the hop tree's top, a plane hop at `catchIn()` catches (`on` is the plane); one 0.7 s later misses and he falls; the catchable span across one pass is 1.8 s (±2 steps); up the hop tree through a whole pass with no plane hop he stays put; from 6 spots on the island's far side nothing in a whole pass is catchable and a plane hop misses (control: with `catchReach` and `hopMaxUp` 10 it is); no catch cue is drawn | yes |
| E168 | The joyride (R1) | `node evals/garden-game.mjs joyride` (after build) | Day and night: commands during it change nothing; control is back 6–8 s after the catch; from the end of his scramble to the jump he's within 1e-6 of the cockpit point from the plane mesh's own transform; the loop and the barrel roll each turn ≥ 6.2 rad; the take-off turns ≤ 6 rad/s and the sharpest bend ≤ 15 rad/s; by day ≥ 3 puffs on the path and none inside a trick window; by night ≥ 40 stars; two runs match; with Reduce Motion (day) the ride still hands back control after 6–8 s and the plane turns under 3.1 rad in the loop's and the roll's windows | yes |
| E169 | The drop-off, and no pop after (R1) | `node evals/garden-game.mjs dropoff` (after build) | He lands within 0.15 of the drop-off spot (by the sheep and chickens since the playtest; a main path stone before), on a land cell; through the plane's rejoin of its line, its movement per frame never above 3× its median | yes |
| E170 | Cutscenes are data | `node evals/garden-game.mjs sequences` | `cutscenes/joyride.ts` exports a `Sequence` whose tricks are loop 1.2–2.8, roll 2.9–3.8 and wave 4.1–5.0 s and contains no `function`, `=>` or `class`; in Node, `sequence.ts` plays a two-track fixture sequence the same way twice and fires its events at their steps. Control: a fixture with an event at 0.5 s fires it at step 30 | yes |
| E171 | Swimming (R2) | `node evals/garden-game.mjs swim` (after build) | A bank-to-bank walk goes round the pond; a tap in the pond leaves him `swimming`, feet `chestDepth` below the surface once deep, at `swimSpeed`×`walkSpeed`, with ripples, in the swimming pose (`deep`) out of his depth and never while wading at the edge; a tap on the grass brings him out onto land; a walk on the dry rim isn't swimming | yes |
| E172 | The frog (R2) | `node evals/garden-game.mjs frog` (after build) | It starts on its pad, hops out in 2–3 hops onto a land cell on the far bank (not a path stone) when he gets in, and hops back `frogBack` (±0.1 s) after he's out | yes |
| E173 | Birds fly him home | `node evals/garden-game.mjs rescue` (after build) | A missed plane hop: he falls `rescueDrop` (±0.05), a cloud (`rescue.cloud`) lets out 3 birds (one `InstancedMesh`, on a program already in use), which reach him in `birdSwoop`, carry him for `birdTime` and set him down within 0.02 of his last standing spot, then fly off; walks to the rim never fall; no `fade` or `cloud` recovery in `src/` | yes |
| E174 | Lamplight (R8) | `node evals/garden-game.mjs lamplight` (after build) | At night 0.4 from a lamp his lamp weight is (1 − 0.4/1.8)² (±0.01) and his emissive is `#fff0dc` × 0.10 × that (±0.005 per channel); over 1.8 from every lamp, and by day, it's 0; the scene has no `PointLight`; a lamp at a plant also lights him | yes |
| E175 | Sun and moon (R6) | `node evals/garden-game.mjs sun` (after build) | In play a tap on the sun brings the garden to night and `data-theme="dark"` within 2.5 s, a tap on the moon back to day; the cursor is `pointer` within 44 px of them; the choice stays after leaving and nothing is written to storage; outside play the garden's own sun egg is unchanged | yes |
| E176 | Curly's look | `node evals/garden-game.mjs look` (after build) | His vertex colours include hair `#74472a`, skin `#f1cba6`, the yellow top, denim and red shoes; two arms; the hair's night glow is `#3a2010` × the night blend (0 by day); rendered from above at 4 angles and low behind, no skin-coloured pixel shows on the crown | yes |
| E177 | The cockpit pose | `node evals/garden-game.mjs cockpit` (after build) | Through the whole joyride his head (a 0.07 sphere) stays ≥ 0.03 clear of the wheel; the wheel shows only while he flies | yes |
| E178 | Keyboard | `node evals/garden-game.mjs keyboard` (after build) | Tab reaches "have a wander", Enter starts play; Tab moves between hop targets (the ring follows), Enter sends him there; up a note tree Tab offers the plane (the keyboard's code in Node; control: not from a bush); Esc leaves and focus returns to the button | yes |
| E179 | Taps in play aren't plant clicks | `node evals/garden-game.mjs taps` (after build) | In play a tap on the front-most plant with a page on screen moves him and opens no card or page; the canvas has `touch-action: none` only while playing; after leaving, the same kind of tap opens its card again (control) | yes |
| E180 | Phones | `node evals/garden-game.mjs phone` (after build) | At 375 × 812 with touch: a tap walks him, a tap on the hop bush hops him; the camera stands 1.2× (±0.05) as far back as on a laptop; the tagline never comes within 40 px of the plane's centre over a whole pass from 7 spots | yes |
| E181 | Room for new features | `node evals/garden-game.mjs features` | `sim/features.ts` lists walk, hop, bench, plane, joyride, swim, frog, rescue and sun; in Node, a fixture feature (`evals/fixtures/game-feature.ts`) added to that list adds a moving platform he can hop onto, a moving blocker the walk goes round, a sky tap target that claims its command, a night-only actor (absent by day), and plays a fixture sequence, all without touching any other file | yes |
| E182 | `?tune` | `node evals/garden-game.mjs tune` (after build) | With `?play&tune`: six sliders on top, the rest in closed groups, labels in plain English; a changed slider turns green and changes `TUNING` live; Copy settings gives only changed values; a reload keeps only changed values; Hide folds it to a "Tune" button; every one of the 56 values has a slider with a visible plain-English help line (15+ characters, not just its label); presets Floaty and Zoomies each have a help line, change 3+ values (all marked changed), and with each a hop to the hop bush and back to the bench still lands; Reset then restores the signed-off values and clears the save | yes |
| E183 | It plays like the prototype Tim signed off | Tim, on the preview, phone and laptop | Graded by Tim against 804a90f: the walk, hops, catch, joyride, swim, frog, birds, bench and tagline feel the same or better; Curly looks the same; the homepage feels as fast | yes, by #51 |
| E184 | The joyride starts smoothly on a phone | `node evals/garden-game.mjs ridesmooth` (after build) | Phone, CPU slowed 4×, day and night, the first ride after a fresh load: from the catch to the loop's end no frame is over 80 ms, and while the cutscene plays no shader is compiled or linked and no geometry buffer is uploaded. Controls, in a second ride: a shader compiled on the garden's context mid-ride is counted and a 150 ms block is caught | yes |
| E185 | A tap on the bench from any side | `node evals/garden-game.mjs benchTaps` (after build) | Phone and laptop, play started from the tagline: standing at the bench's front (the path side), behind it and beside it, a click on its seat, its backrest and one end, projected to the screen, ends with him on the bench. Control: a click on the grass beside the bench leaves him on the ground | yes |
| E186 | Even motion at 30 Hz | `node evals/garden-game.mjs even` (after build) | The joyride fed through the game's own frame clock at 33.0–34.0 ms frames (either side of 33.3, as an iPhone in Low Power Mode) moves the plane and Curly, frame by frame from 0.6 to 5.6 s into the ride, as the same ride at an exact 30 Hz does, within 10% of its median per-frame move, day and night; and by day 16.8–17.1 ms frames (his iPhone at full speed, ~59 Hz) as an exact 60 Hz does. Control: frames of 30.0 and 36.7 ms (1.8 and 2.2 steps) are caught | yes |
| E187 | The camera up the hop tree | `node evals/garden-game.mjs treecam` (after build) | Phone and laptop, play started from the tagline: up the hop tree the camera stands more than 1.1× as far back as beside the hop bush; through the plane's approach (3 s before it's catchable, and the catchable span) the plane's centre and his head and feet stay at least 0.3 of the frame from every edge; back on the bush it stands where it did (±2%). Control: with `treeZoom` 0 the phone misses the margin | yes |
| E188 | The plane comes in and goes home round the island | `node evals/garden-game.mjs rejoin` (after build) | In the browser, leaving after 30, 45, … 135 s of play (the play line and the garden's loop drift apart, so the way home starts all round the island, some of it low beside the hop tree): every step until play is over, wherever the plane is over the island it's at least 0.5 above `__garden.groundAt` (ground, plants, trees). In Node on the live layout, over 12 island angles × 10 garden plane clocks as play starts: the way in (the first `planeBlend` s) and the way home after 40 and 70 s stay at least 0.5 above the ground and the top of any bush, tree or bench under the plane. Control: straight lines between the same ends cross the island, both ways | yes |
| E189 | The joyride moves smoothly all the way through | `node evals/garden-game.mjs flip` (Node, live layout from the page) | The sim stepped at 60 Hz from just before the catch to 2.5 s after control comes back (the plane rejoining its line): the plane's rotation per step (from its orientation) changes by at most 3° from one step to the next all the way; it turns at most 6.5° a step except in the barrel roll and its settling (2.9–4.1 s); from 1.5 s before control comes back to the end its roll never turns back by more than 1°; up to the loop's end the camera's and its look-at point's velocities change by at most 1.5 units/s a step, and before the loop the plane's speed by at most 0.5. Controls: a 15° snap, a 0.2 unit camera jump, a 0.03 unit jump in the plane's position and a 3° roll wobble added to the recorded steps are caught | yes |
| E196 | On a phone up the hop tree, he and the plane are low enough to see | `node evals/garden-game.mjs treesafe` (after build) | 375 × 812, play from the tagline, up the hop tree; at 0, 9 and 17 s up there, through the last 1.5 s before the plane's catchable and the catchable span: the plane and his head and feet stay at least 24 px inside the safe area (the canvas from a 47 px notch down, and not within 48 px of the tagline's box), and his feet sit 55–65% down that canvas. Control: with `treeShift` 0 his feet sit higher than 55% | yes |
| E197 | The drop-off is by the sheep and chickens, day and night | `node evals/garden-game.mjs dropoffHerd` (after build) | Day and night, a full ride from the hop tree: he lands on the drop-off spot (within 0.05) on the ground, on open walkable grass within 1.5 of an animal but at least 0.35 past each one's own room, 1.2 from every plant's sign, 0.8 past every plant's bed and 0.6 from every lamp. Control: the spot before (the path stone nearest the island's middle, at the seedling's sign) fails the same check | yes |
| E198 | The game draws the island's turn itself | `node evals/garden-game.mjs onedraw` (after build) | From play's start, the intro (the island's turn easing to a stop), the climb, the catch and the ride run in one go with no browser frame between: whenever he's seated he's within 1e-6 of the cockpit point from the plane mesh's own transform. Control: the island turned 0.03 rad by hand after a step puts him visibly off it | yes |

E184–E189 and E196–E198 were added after Tim's playtests and the reviews. Every "Run" for a browser eval goes after `npm run build`; `evals/evals.toml` has the full commands. Keep builds and temp files under `~/.cache` (`TMPDIR=~/.cache/portfolio-site/tmp`).

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | The skeleton: `game/` folders, the sim with `step()` and the accumulator, `island-data.ts`, `TUNING`, the feature registry and `Sequence` player, `plane-path.ts`, the hooks, `?play`, the chunk split and late loading. Retire nothing yet. | E146, E147, E148, E149, E150, E165, E170, E181 |
| 2 | Curly on the bench (scene chunk): model, look, sit idle, lamplight; rebase E95 and E97; regenerate posters. | E151, E152, E164 (rest size), E174, E176 |
| 3 | Walking and hopping: grid, A\*, the stutter fix, hold to follow, hops, island space, the bench hop-off, stroll, sit and return. | E157, E158, E159, E160, E161, E162, E163 |
| 4 | In and out: the tagline button and toggle, seamless camera, plane and turn, no HUD, taps, the sun toggle. | E153, E154, E155, E156, E175, E179 |
| 5 | The plane: line, catch, joyride sequence, cockpit, drop-off and rejoin. | E164, E166, E167, E168, E169, E177 |
| 6 | Water and rescue: swimming, ripples, the frog, the birds. | E171, E172, E173 |
| 7 | Keyboard, phones, `?tune`; then Tim plays the preview. | E178, E180, E182, E183 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Rewrite or merge the prototype | Rewrite, porting each solved piece with its replay | Tim, 2026-12-07 (above). The prototype is one 1,705-line file. |
| Where the sim runs in tests | In the browser through `__game` and headless in Node (E147), and both must agree | The browser runs prove it on the real island and drawing; Node proves the sim is pure and fast to test. Node strips TypeScript types itself, so no bundler is added. |
| Island data | `island-data.ts` turns the layout object (the same as `__garden.layout()`) into the game's data; nothing placed in the game | Tim: the two previews "need to understand each other". |
| Interpolation between steps | None: draw the latest step, as in the prototype | The prototype's feel is signed off with it; it keeps the drawing simple. Revisit only if Tim sees judder on a 120 Hz phone. |
| Curly's file | `src/garden/curly.ts` in the scene chunk | He's in the first frame; the game borrows him, as the prototype did. |
| Draw-call budget | ≤ 7 for Curly | The prototype's 7 merged parts (body, head, hair, two arms, two legs). A skinned mesh would add a shader program to the first frame. |
| E95 and E97 | Rebased to today's start plus Curly's budget | Today's E95 leaves 193 bytes gzipped, less than Curly. |
| Fall recovery | Birds only; the cloud and fade code isn't ported | Tim picked birds. |
| Plane after the joyride | Crossfade back onto its line, no jump | The prototype jumped it to the far end ("usually off-screen"), which breaks the Seamless pillar. |
| Idle prefetch | Once ready and idle; never with Save-Data or 2g | About 20 KB that makes the first tap instant, and E34 is untouched since it's after ready. |
| `?tune` | Kept on the live site, own chunk, with help lines and two presets (Floaty, Zoomies); no sliders for secrets | Tim, 2026-12-07: "Keep it", and make it fun and clear. It costs nothing unless asked for and only changes that browser's feel. |
| Keyboard focus marker | The tap ring on the focused target | It's already the game's marker, so nothing new is on screen. |
| Hold to follow at the rim | Kept as the prototype (he follows until the rim stops him) | Signed off as is; the alternative (aim only while the finger moves) is noted for later. |
| Reduce motion | The game plays (the visitor starts it); the bench idle and the tagline stay still; the joyride flies the same path without its loop, roll and wave (E168) | Tim, 2026-12-07: "yes". The visitor chose to play, so the ride stays; the spins are what Reduce Motion is for. |
| Tap to skip the joyride | Never: taps during it do nothing (E168) | Tim, 2026-12-07: "no". It's 6.6 s and a treat. |
| Gzip measure for the 3D chunk (build) | Level 9, as E95 measures: main's chunk is 154,637 at level 9 (154,481 was gzip's default level), so E149 allows 157,709 and E95's start rebases to 605,796 / 154,637 | The budget is "+3 KB over today"; the start has to be measured the way the eval measures. No threshold moved. |
| The sim's ground (build) | `ground.ts` holds the height, outline and pond as plain numbers for island.ts and the game; `surface.ts` triangulates the land mesh's own top rings, so his feet meet the grass as drawn (E163) | One source for the island; `heightAt` alone is off the drawn mesh by up to a few hundredths between its vertices. |
| Platform tops (build) | `__garden.layout()` carries each platform's top as drawn (`tops`, measured once by `groundAt`), and `groundAt` includes the plants, so a note tree's crown is a surface | The bushes' wobble moves their tops off `s·1.4`; E162 and E163 compare against the drawn meshes. |
| `?play` (build) | Starts from a fixed garden (the layout's angle, the plane's clock at 0, still), frozen with `?eval` | It's for testing: two runs of the same script must match (E168). "have a wander" stays seamless. |
| Landing on the bench (build) | He's sat (`sitK` 1, facing the bench's way) the moment he lands; he turns and sits down during the hop, and the camera starts its swing as he heads for the bench | E158 reads him the moment play is idle again; the prototype eased both after landing. |
| Curly's height (build) | E164 checks 0.63–0.655 (0.642, the signed-off model, ±2%), not 0.53–0.57 | The prototype's notes said "about 0.55"; its model, unchanged here, measures 0.642 from shoes to curls. Shrinking him to 0.55 would change the look Tim signed off (and his 0.135 head). |
| Lamplight's night blend in play (build) | The sim fades its own night blend over 1.6 s (sun.ts), and the lamplight E174 reads follows it | The garden fades on the page's clock; frozen ticks never advance it. |
| "have a wander" without 3D (build) | Plain text in the HTML; the script builds the button, its 14 letter slots and its stroll numbers (set inline: the CSS minifier rewrote 0.09s as 90ms) | E153's no-WebGL text is the words as written, and its stroll reads the numbers as written. |
| E179's control (build) | After leaving, it taps the front-most plant with a page (in play it still taps the first plant) | A mouse click on the covered seedling opens nothing even out of play, and the plane's loop can pass in front of a plant at the back. |
| The barrel roll (build) | It rolls the way the plane's bank is swinging over its window; with Reduce Motion the plane doesn't bank either | E168 measures the whole turn from the plane's orientation: rolling against a bank that swings from one side to the other cancelled 1.1 rad of it. Banking is a tilt Reduce Motion is for too. |
| The tagline and the plane on phones (build) | A lens shift: as the plane nears the tagline on screen, the picture slides up or down a little (the camera doesn't move), keeping to one side while the plane's near and keeping Curly in view; the sim works it out from the tagline's box, so it's the same every run. Phones held upright only; the box is measured again when the screen turns or resizes; the slide is capped at `shiftMax` 1.5 half screen-heights and eases at `shiftEase` 8/s, both in `TUNING` and `?tune` (review of 611cc16). The cap is only a guard: at the worst of E180's spots the dodge needs 1.2–1.5 half-heights (the picture slides most of the screen), and any cap that bites lets the plane cross the words (0.35: 0 px, 0.6: 29, 1.0: 39, 1.2: 43, 1.5: 52; E180 wants 40). Tim to judge it on a phone (E183) | Seen from seven spots round #16's island, the plane's height on a phone screen swings by ~300 px with where he stands, so no one framing keeps it off the words (it came within 0 px). The prototype's 45 px was from its older island. Tim judges the feel on the preview (E183). |
| `__game`'s hooks (build) | A chunk of their own (`game/eval.ts`), loaded only with `?eval`, like `__garden`'s | They cost the game chunk ~400 bytes gzipped that no visitor needs. |
| E178, E180 (build) | E178 waits two sim steps after each key before reading the focus (a key is a command, applied at the next step); E180 walks him beside the hop bush before tapping it (from the path a phone's camera has the bush off screen), and looks for its standing spots towards the island's middle (two of its seven were off #16's island) | Waits and spot-finding, not thresholds. |
| The stroll under `?eval&still` (build) | Paused, like everything else that moves (E13, E74 grab the canvas with the tagline over it) | `?eval&still` is the evals' and the poster's frozen garden. |
| Curly in the first-frame compile (build) | Left out of the shader step's list: his meshes are on the garden's own programs, compiled with the rest | Compiling his 7 meshes one by one added ~70 ms before the island showed (E34). |
| E147's control (build) | Shifts the last command ("leave") by a step, not the hop at 300 | Every earlier command lands while he's idle, so shifting one washes out by the end: the control could never fail the way it was written. |
| The joyride's first frames (E183 playtest fix) | The ride's sky is built once when play starts and drawn once at nothing (see-through, shrunk to a point, never culled), with the cockpit wheel shown on play's first frame, so the ride compiles no shader and uploads no geometry; the stars share one geometry and the path's curve is cached by the path itself, not a JSON key made every step | Tim's iPhone stuttered into the first flip. Measured first (phone, CPU 4×, first ride after a load, frame times from the catch): before, the catch compiled the puffs' see-through shader and built 3 puffs by day or 46 stars and 4 streaks by night (17 / 162 buffer uploads), giving frames of 83–150 ms in Chromium in the ride's first 0.2 s and a 114 ms frame in WebKit. The loop itself measured smooth both times, as did a second ride, and GC pauses were ≤ 4 ms. After: 0 compiles and 0 uploads mid-ride; the longest frame is 17–67 ms in Chromium and 42–49 ms in WebKit. Play's start is unchanged (its longest frame is 133–300 ms after, 233–300 before: already there, from starting the game). The game chunk is 20,475 of 20,480 bytes gzipped. E184 checks it. |
| The letters' bob (E183 playtest) | `wanderAmp` 1.5 → 4 px, `wanderHoverAmp` 3.5 → 6 px, `wanderStagger` 0.09 → 0.12 s (a slow wave along the words); `wanderPeriod` stays 2.8 s. Still CSS only, paused under `?still`, off with Reduce Motion | Tim, 2026-12-08 (relayed by lead): the bob is "almost impossible to notice". About 2.7× the rise, and calm at the same speed. |
| The catch's leeway (E183 playtest) | `catchWindow` 1.2 → 1.8 s (land within 0.9 s of the closest pass) and `catchReach` 1.0 → 1.5 units (a hop of up to 3.7). A caught hop already homes onto the moving seat over its whole arc, so a near miss lands squarely in it; no extra snap was added | Tim, 2026-12-08 (relayed by lead): "the threshold is too tight". It still takes a plane hop (nothing catches him by being near), and the far side of the island is out of reach. The bush nearest the line and the meadow within ~3 units of it could already catch it before this change. E167 checks all three, and a hop 0.7 s after the window still misses. |
| The birds' and the bench's cutscene data (review of 611cc16) | Their few timings stay as named constants in `sim/rescue.ts` and `sim/bench.ts`; `cutscenes/` holds the joyride only | Moving them into `cutscenes/rescue.ts` and `cutscenes/bench.ts` was tried and cost 97 bytes gzipped in the game chunk, over its 20 KB budget. The joyride, the one long sequence, is data as planned. |
| His swimming pose (review of 611cc16) | Only out of his depth (over 90% wet, the prototype's rule, `curly.deep`); wading at the edge he walks. `curly.swimming` (in the water) still drives the ripples and the frog | The port paddled at any depth. E171 now checks both. |
| Tab to the plane from a note tree (review of 611cc16) | The keyboard offers the plane from any tree (`kind` "tree"), not only names with "tree" in them | Note trees are named by their note. No note tree can be climbed on today's island, so E178 checks the keyboard's own code in Node with him set on one (control: from a bush, no plane). |
| E179's in-play tap (review of 611cc16) | It taps the front-most plant with a page that's on screen, as the control does | It tapped the covered seedling, which opens nothing on a mouse click even out of play, so the laptop half couldn't fail. On a phone in play the front-most plant can be off screen. |
| Small changes from the prototype (review of 611cc16) | Leaving eases the camera from the view he's in; the bench view starts during the hop onto it; the cockpit wheel shows only while he's seated (the prototype showed it for the whole flight); his hair takes half the lamplight on top of its night glow, as the prototype | The first three read as smoother on the preview and are Tim's to judge in E183; the hair was a slip in the port. |
| Size trims (review of 611cc16) | `?tune`'s readout is short codes worded in `tune.ts`; the dead "swim" and "ride" modes, `plane.bob`, the second `hopDur` and the joyride's unused events are gone; the evals-only fields of `__garden.layout()` (palette, night, stars, fireflies, sheep and chicken meshes) are added by `garden-eval.ts` | The game chunk had 68 bytes left and the 3D chunk 74. After these and the fixes above: the game chunk is 20,461 of 20,480 and the 3D chunk about 157,500 of 157,709. |
| The joyride's length and line (review of 611cc16) | `startJoyride` sets the sequence's duration from `cutFly + cutExit`, so `?tune` moves it; the rejoin uses the line's own ends (`FROM`, `TO` in `plane.ts`), not a written-in 10 and 20 | They're the line's geometry, not feel numbers, so they aren't in `TUNING`. |
| The tagline's last slot (review of 611cc16) | A slot past the end of the phrase is empty, not a no-break space | "have a wander" (13 letters) ended in a blank 14th slot that widened the button and its focus ring. |
| Hop height (review of 611cc16) | The prototype's arc: a parabola of height `hopArc` + half the climb or drop over the straight line (bush to tree peaks 0.54 above the tree's top again, not 0.45); E162 checks it, with a control that the flat 0.45 peak is told apart | Tim, 2026-12-08: "restore the hops to prototype feel". The port had made every hop peak exactly `hopArc` above its higher end, lower on a climb than the arcs he signed off. |
| Tapping the bench (E183 playtest, 9c4960a) | The bench's invisible tap target takes in the whole bench: radius 0.65 (was 0.5) and up past the backrest (0.5 above the seat, was 0.05). E185 checks clicks from its front, back and side | Tim, 2026-12-08 (relayed by lead): "hop on bench is broken. the bench is clickable, but he wont hop on it if hes behidn it". The sim's walk round to the hop spot already worked from every side (with the restored hop arcs too); the tap was the fault: the bench is 1.1 long with a backrest, and clicks on its seat or back hit the bench's drawn mesh outside the old cylinder, which reads as the ground: a walk. |
| Even motion at 30 Hz (E183 playtest, ?fps on Tim's iPhone) | The frame clock counts a frame within 0.15 of a whole number of 60 Hz steps as exactly that many (a frame under 2.5 ms, over 400 Hz, counts as none); no interpolation between steps | Tim, 2026-12-08 (relayed by lead): "better, but the cutscene is still choppy on iphone". His ?fps card (Brave on iOS 18.7, Low Power Mode): 222 frames in the ride, p50 33.0 ms, p95 34.0, none over 50 ms (the first-frame fix held), but 48 frames took 1 step and 174 took 2, so the motion ran unevenly. Snapping makes every such frame 2 steps (E186); drawing between steps would also cover 120 Hz but needs the last pose of Curly, the plane, camera and birds kept and blended, far over the game chunk's last 25 bytes. Left: at 30 fps the loop's turn is fast by nature (40% change of motion a frame even at an exact 30 Hz). Full-speed baseline, Tim's ?fps card with Low Power Mode off (on e3be463, before this fix): 443 frames over 7.39 s, screen ~59 Hz, dpr 3, longest frame 19 ms (t=3.57), none over 33 ms, p50/p95/p99 17 ms, sim steps per frame 0 on 48, 1 on 347, 2+ on 48: the GPU is fine; about 22% of frames were uneven, the beat between ~59 Hz frames and the 60 Hz sim. 17 ms is 1.02 steps, so snapping makes every such frame 1 step; E186 checks 16.8–17.1 ms frames against an exact 60 Hz (before the fix: 1- and 2-step frames, 111% of a move off). It covers everything drawn (Curly, the plane, the joyride's camera): they all move by whole sim steps. |
| ?fps (E183 playtest) | A debug card, its own chunk fetched only with `?fps` (not counted by E149): the joyride's frame times, the sim steps per frame, the screen's Hz (with a Low Power Mode hint), pixel ratio, canvas size and browser, for a phone screenshot; it stops when play ends, leaving the card up | Laptop measurements with a slowed CPU couldn't show what an iPhone does; Tim is on Linux, so Safari's inspector isn't an option. |
| The camera up the hop tree (E183 playtest) | While he's on the hop tree (and through his hop for the plane) the camera eases out to `treeZoom` 0.3 farther (30%) over `treeEase` 1.2 s, both in `TUNING` and `?tune`, and back in as he leaves it, onto the plane too | Tim, 2026-12-08 (relayed by lead): "the camera angle gets weird. i think it has to zoom out a little when curly is on the plane hop tree". The old camera kept both in view (the plane's closest to an edge: 0.279 of the frame on a phone, 0.313 on a laptop) but tight; now 0.327 and 0.347 (E187). Tim, 2026-12-08, on the before and after phone shots: "zoom okay". |
| The tagline dodge's box (found with the tree zoom) | Measured again 1.2 s into play, once "have a wander" has morphed into "done wandering" | Since the blank 14th slot went, the button measured at play's start was one letter narrower than the "done wandering" it becomes, so the dodge cleared a box too small: E180's worst spot came within 39 px (40 wanted); measured again, 52. |
| The plane's way in and home (E183 playtest) | Leaving, and on the way in, the plane blends from where it is to the garden's loop round the island: the angle about its middle, its distance out and its height each eased on their own, instead of a straight line | Tim, 2026-12-08 (relayed by lead): "on the done wondering screen... the plane returns its normal path, but it flies right through the island". The play line (24 s a pass) and the garden's loop (50 s) drift apart, so after a minute or two of play the two ends of the blend can be on opposite sides, and a straight line between them crossed the island (up to 2.7 below its top). Both ends are outside the rim, so round it stays outside (E188). The camera's leave ease and the tagline dodge (off while leaving) are unchanged: E156 and E180 pass. The way in shares the blend: Tim, the same day, "same with the start wandering"; in Node over 120 garden starts the straight blend went up to 2.01 below the island's top on the way in, round it never crosses it. |
| The joyride's first moments (E183 playtest, 27280b7) | At the catch the plane's bank and climb ease in over `rideIn` 0.4 s (`TUNING`, `?tune`) and the ride starts one step in (it stood still for a step); the camera's ride track (closer and lower) eases from rest (sin², was sin); the bank is measured over 0.08 of the path either side of where it is and leans off its 0.6 rad limit softly (tanh, was a hard limit); the loop and the barrel roll ease with smoothstep (was a quadratic ease-in-out) | Tim, 2026-12-08 (relayed by lead), with frame pacing now even (442 of 444 frames 1 step): "Better, but first flip is choppy". Measured per step from the catch: the plane's pitch snapped 15.5° in one step and it stood still for a step, and the camera's speed went 3.3 → 8.2 units/s; at t≈0.5 the bank swung 0 → 34° in three steps (10°/step) and stopped dead at its limit, which reads as a flip. After: the rotation per step changes by at most 2.6° step to step (was 15.5) and the camera's velocity by at most 0.74 units/s (was 7.54) (E189). Then, on Tim's call (next two rows): the plane's own speed eases from its line's onto the ride's (it jumped 0.83 → 2.5 units/s in a step), and the loop is longer. |
| The game chunk's budget (E149) | 21 KB gzipped (21,504 bytes), was 20 KB; the raw limit stays 60 KB | Tim, 2026-12-08 (relayed by lead): "raise to 21 KB". Smoothing the plane's speed at the catch is worth the 16 bytes it needed over 20 KB, under Tim's rule "quality over a number"; #85 replaces the round number with a measured limit. |
| The plane's speed at the catch (E183 playtest) | Over `rideIn` it carries on along its line at its own speed (0.83 units/s), easing onto the ride's path: 0.83 → 0.84 → 0.89 units/s, was 0.83 → 2.5 in a step. E189 checks it up to the loop (a step's change ≤ 0.5 units/s; before: 1.70) | Tim, 2026-12-08: "raise to 21 KB" (for this). Starting the ride's `u` track slower instead made its later bends too sharp for E168. |
| The loop's length (E183 playtest) | 1.2–2.8 s (`loopTime` 1.6 s in `TUNING` and `?tune`), was 1.2–2.5; the cloud puff between it and the barrel roll moves from 2.7 to 2.85 s; the roll and wave keep their windows | Tim, 2026-12-08: "lengthen the loop". Its fastest turn drops from ~10° to ~8.9° a step at 60 Hz. Not under 8: without any loop the path alone turns ~7.8° a step there, as its big rising turn begins (1.2–3.2 s would give 8.35°, but runs into the roll). Getting under 8 means reshaping that turn. |
| Framing up the hop tree on a phone (E183 playtest) | While he's up the hop tree, a phone's picture slides down by `treeShift` 0.24 (of half the canvas's height; in `TUNING` and `?tune`), through the same lens shift as the tagline dodge, so his feet sit about 60% down the canvas; the tagline dodge stands down up there (the plane's approach is then well below the words) | Tim, 2026-12-08 (relayed by lead): "on mobile, sometimes its really hard to see the plane even after zooming out. the camera should reset so curly and the plane arent at the top of the screen. it makes hitting the plane really hard". On a 375 × 812 phone his feet sat 47% down the canvas, with the plane coming in above him towards the tagline; now 60%, and the plane's approach stays 140 px inside the safe area (E196). The tree zoom (E187) and the dodge on the ground (E180) still pass. |
| The joyride's steadiness (E183 playtest, a12f3a5) | The plane turns towards the ride's pose through a critically damped spring (`rideSpring` 8/s, in `TUNING` and `?tune`), each angle the short way round, from how it was flying at the catch, and he's built from the plane as drawn; after the drop-off its wings settle level; the ride hands the rejoin its true heading, its velocity over the exit's last step, and its roll and pitch less whole turns; the rejoin is a curve matching where it is and how fast it's going at both ends (Hermite), not a blend from its climb into the line | Tim, 2026-12-08 (relayed by lead): "first flip is still a little choppy. also, this is minor but at the end of the flight, curly's plane tilts quicly a coupe times to auto adjust. it would be nicer if it was smooth al the way thruogh". Measured per step over the whole ride: the ride's two curves met with a 19.7° turn in one step (t = 5.8 s); at the hand-back the rejoin got no velocity (the ride ends a step after its exit curve, so its last two poses were the same) and a heading from before the catch, so the plane stood still and swung 97–113° in a step, then turned a full somersault and roll easing its pitch and roll to level, and as the rejoin ended it slowed to a stop and spun to its line. After: the fastest turn is 5.6° a step through the first flip (8.9° before), at most 6.2° outside the barrel roll, the largest step-to-step change 0.68°, and no roll wobble round the hand-back (E189). The barrel roll still peaks at ~10.7° a step: a whole turn in its signed-off 0.9 s; a longer roll would bring it down. Through the spring each trick finishes a moment after its window, by its lag behind a steady turn, 2 / `rideSpring` (0.25 s at 8): E168 counts the loop's whole turn to its end plus that lag but never into the barrel roll (from 2.9 s), and the roll as the plane's roll alone to its end plus the lag (review of 742c093: a fixed 0.3 s let the roll count towards the loop). The puffs and Reduce Motion keep the exact windows. The drop-off point is `dropSpot` in the island data (was `dropStone`). |
| The drop-off spot (E183 playtest, a12f3a5; supersedes "on the stone path") | By the sheep and chickens, day and night: the open grass nearest the middle of the flock that's clear of every animal (0.35 past its own room), 1.2 from every plant's sign, 0.8 past every plant's bed and 0.6 from every lamp, off the pond (now (0.1, 3.7), between the sheep and the chickens). He lands on the grass, not a stone | Tim, 2026-12-08 (relayed by lead): "at night, his drop off position is kinda lame. hes right in front of the sign", then "no the night and day dont currently differ. its just hard to see curly at night. he should get dropped of by the sheep and chickens". The spot was the same by day and night, a path stone 0.74 from the covered seedling's sign. By the flock he's on plain moonlit grass among the white sheep (no lamp reaches there: the moon lights him as it does them) (E197). |
| Duplicate eval parts (review of 742c093) | E185's part is `benchTaps` and E197's `dropoffHerd`; `evals/garden-game.mjs` refuses to run if two parts share a name, with a planted duplicate as its control on every run | Two parts with one name: the second silently replaced the first, so E157's run line ran E185's checks (since b3d425f) and E169's ran E197's (since f483083), and E157's and E169's own checks (the bench and the walk back; the landing and the rejoin without a pop) never ran. Both run again and pass; E169's landing now expects the drop-off spot by the flock, its no-pop check unchanged. |
| The island's turn in the game's drawing (E168 now and then, review of 1d58ba8) | The game's own drawing sets the island's turn from the sim each step, before placing the plane | E168 failed about one run in four, by day: Curly 0.17–0.26 off the cockpit. Not a second writer on the plane: it was drawn from the sim's turn each step, while the island (and Curly on it) took its turn only from the garden's own frame. In play that frame runs right after the game's step, so a player never saw it; but steps drawn with no frame between (the evals' frozen steps) had him on an island turned a little the other way after the intro's turn eased. Now one writer, the game, during play (E198). |
## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| None: all three are settled (see Decisions). | | | | |

## Baseline (2026-12-07)

Run on this branch before any of the work (`/harness:evals --baseline`, through the eval queue). Every new eval fails:

`--baseline` on d5d24a7: **0 of 37 passed**, "every eval fails before the work, as it should". A second run without `--baseline` recorded why. E150, E153 and E154 had loaded pages without `?eval`, where the test browser's software GPU shows only the poster. They were fixed to load with `?eval` (24ef71a) and rerun.

| Eval | How it fails today |
|------|--------------------|
| E146 | `src/garden/game/index.ts`, `island-data.ts`, `sim/index.ts` … are missing. Controls pass: the planted `Math.random()` is caught, and `PATH` is found in `scene.ts`. |
| E147 | `sim/index.ts` and `island-data.ts` don't exist; `window.__game` isn't there with `?play&eval`. |
| E148, E157–E164, E166–E169, E171–E174, E177, E180 | `window.__game` isn't available with `?play&eval` (no game, no hooks). |
| E149 | No game chunk (`dist/_astro/game.*.js`). The control passes: the scene chunk is found. |
| E150 | No "have a wander" button in the tagline (24ef71a). |
| E151 | `__garden.curly()` and `programs()` aren't available (no Curly), laptop and phone. |
| E152, E176 | `__garden.curly()` isn't available. |
| E153 | "have a wander" isn't a button (24ef71a). The control passes: "Software engineer" isn't a button. |
| E154 | No "have a wander" button (24ef71a). |
| E155 | No `__game` after "have a wander", laptop and phone; no `[data-tune]` panel. |
| E156 | `__garden.world()` isn't available. |
| E165 | `sim/tuning.ts` doesn't exist. Self-tested on a copy holding the 56 values: it passes. |
| E170 | `cutscenes/joyride.ts` and `sim/sequence.ts` don't exist. |
| E175 | No `__game` after "have a wander". |
| E178 | Tab never reaches "have a wander" (there's no button). |
| E179 | Play doesn't start, laptop and phone. |
| E181 | `sim/features.ts`, `sim/index.ts` and `island-data.ts` don't exist. |
| E182 | No `[data-tune]` panel with `?play&tune`. |
| E184 | (2026-12-08, on 611cc16, added after Tim's playtest) Day: 3 shader compiles/links and 17 buffer uploads mid-ride, a 100 ms frame; night: 162 uploads, an 83 ms frame. |
| E185 | (2026-12-08, on 9c4960a's code) From all three sides, clicks on the seat and the backrest left him on the ground (only the ends worked), on phone and laptop. |
| E186 | (2026-12-08, on b3d425f) Frames took 1, 2 and 3 steps, and the plane moved up to 52% of a move off the even 30 Hz ride. |
| E187 | (2026-12-08, the camera before, as `treeZoom` 0) Up the hop tree the camera didn't stand back; on a phone the plane came 0.279 of the frame from an edge (laptop 0.313). |
| E188 | (2026-12-08, on c8d0666) Leaving after 45, 90 and 135 s the plane went 1.7–2.7 below the island's top (through it), after 60 s 0.44 above it; in Node the way in went 2.01 below it (island at 1.57 rad, plane clock 45 s) and the way home 2.63 below. |
| E189 | (2026-12-08, on 27280b7) At the catch the plane's rotation jumped 15.5° in a step and the camera's velocity 7.54 units/s. |
| E196 | (2026-12-08, on af585a9) Up the hop tree on a phone his feet sat 47% down the canvas. |
| E197 | (2026-12-08, on a12f3a5) The drop-off stone was 0.74 from the covered seedling's sign, by day and night (at night its lamp lights the sign up). E189 on a12f3a5's ride: a 113° turn in one step as the plane was handed back to its line. |
| E198 | (2026-12-08, on 1d58ba8) In one run from play's start he sat up to 0.50 off the cockpit. |

Most evals fail at "the hooks don't exist", so their deeper checks haven't run against real code yet. The build should expect to fix eval bugs found along the way (hook shapes, waits), without loosening any threshold. Guards: none counted. E1–E145 are the earlier specs' evals, and E95 and E97 are rebased in phase 2.
