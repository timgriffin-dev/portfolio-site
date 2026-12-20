# 006: Quick fixes (garden pause, phone plant cards, name height, E16)

**Status:** draft
**Progress:** 3 of 4 phases done (fixes built, E1-E32 pass; waiting on Tim's iPhone check of the preview)
**Risk** (set by Tim, 2026-12-05):
- How bad if it's wrong? low: homepage garden behaviour and CSS, on a branch with a Vercel preview; `main` stays live.
- How likely are the evals to miss a mistake? medium: the evals prove the card fits, waits and pauses, but not that it feels right on a real phone. Tim's look at the mock-up covers that.

## Goal

Small, visible fixes Tim asked for (2026-12-04/05): playing with the sky shouldn't pause the garden (timgriffin-dev/portfolio-site#17); phones get their own version of "hover shows the label, then click" instead of a label that's cut off (timgriffin-dev/portfolio-site#19 and #20); the name sits a little higher on phones (#20); E16's per-task limit goes back to 100 ms (timgriffin-dev/portfolio-site#15).

## Scope

- **#17, the garden doesn't pause while you play.** Today any press on the garden stops the island's slow turn until the press ends (`dragging` in `frame()`, `src/garden/scene.ts`), so holding or pulling a cloud freezes the island, and so does pressing the plane. Measured: 1-4% of its normal turn while a cloud is held or the plane pressed, laptop and phone. After the fix only a drag on the island itself stops it; the clouds, plane, birds and bees already keep moving.
- **#19 and #20, a card for plants on phones** (Tim's design in #19, like map pins). Today a tap shows the hover label for 0.8 s, then opens the note. The label is centred on the plant on one line, so a long title (Battleship Lite's label is 546 px wide) runs off both sides of any phone. On phones instead:
  - **First tap on a plant** opens a small card: stage icon, the note's title (wrapping, never cut off), its one-line description, and one action, **Read →**, which opens the note. No timed opening.
  - **Closing:** tap anywhere outside the card, or the same plant again. No close button.
  - **Coming soon:** the covered seedling gets the same card saying "Coming soon", with no Read button.
  - **Pausing:** the island holds still while a card is open and turns again when it closes.
  - **Placement:** Claude's proposal is a slim sheet along the bottom of the garden (fits every width, never covers the plant you tapped, the familiar maps pattern); the other option in #19 is a small card anchored by the plant. Mocked up on the real page for Tim before it ships.
  - **Laptops unchanged:** hover shows the label, click opens the note.
- **#20, the name higher on phones.** Tim: it fits, but is "a little too low". It starts 70 px down today (`top: 4.4rem` on phones); it moves up to at most 56 px. E22 keeps it at least 48 px down, clear of an iPhone's clock.
- **#15, E16 back to 100 ms per task** (Tim decided). Done in this spec's eval change; total blocking stays at 150 ms.

## Out of scope

- **The slow start on iPhone** (the still poster shows for a few seconds before the live island turns): its own spec, timgriffin-dev/portfolio-site#22 (Tim, 2026-12-05). E16 measures freezes, not how soon the island starts.
- The sun/moon press shares #17's cause, so the fix will likely cover it; not asked for, not checked.
- The laptop hover label for very long titles (fits on a laptop today); bird timing (#18); path and bench (#16).

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E29 | Specs 001-005 still hold | `/harness:evals` | All pass, Lighthouse ≥ 95 included. E25 now checks laptops only (mouse click opens at once; phone empty-sky control); its phone tap-then-open part moved to E31 | no: they pass today |
| E30 | Playing with the sky doesn't pause the garden | `npm run eval:keeps-turning` | Normal motion, laptop (mouse) and phone (touch): the island's idle turn is measured for 1 s; while a cloud is held and pulled for about 1 s, and while the plane is pressed for 0.8 s, it turns at least 50% of that. The plane press must start a trick, so a miss can't count. Control: holding still on the island's own ground turns it under 20% of idle, so the check can see a pause | yes: confirmed 2026-12-05 (cloud 1-4%, plane 2-4% of idle; control caught) |
| E31 | Phones get a plant card | `npm run eval:plant-card` | Contract: `#garden-card` with the title, stage and a "Read" link to `/notes/<slug>/`. At 360, 390 and 430 px with touch, the island turned in steps: every note plant's card lies fully on screen, 8 px clear of each edge. A tap doesn't open the note by itself (still home 2.5 s later, card open); "Read" opens it; a tap outside, or on the same plant, closes the card; the covered seedling's card says "Coming soon" with no link; with normal motion the island holds still while the card is open and turns once it closes. Controls: tapping empty sky opens nothing and goes nowhere; a plant within 100 px of a screen edge was tried | yes: confirmed 2026-12-05 (a tap opens the note by itself; no card). The edge control can only be exercised once cards exist |
| E32 | The name sits higher on phones | `npm run eval:name-height` | At 360, 375, 390 and 430 px, the `h1` starts at most 56 px from the top (E22: at least 48). Control: the name is found inside the garden box | yes: confirmed 2026-12-05 (70 px at every width) |
| E16 (guard) | Main thread at 100 ms per task | `npm run eval:main-thread` | With a 4x slower CPU, no task over 100 ms and total blocking ≤ 150 ms. Control: a 200 ms block is caught | no, a guard: passes at 100 ms (longest task 59-71 ms over 3 runs). Tim's decision, so it's tightened, not fixed |

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 ✅ | E30-E32 with their controls, E16 at 100 ms, E25 narrowed to laptops; shown failing | none yet (done 2026-12-05) |
| 2 ✅ | Only a drag on the island stops its turn; the name higher on phones | E30, E32 |
| 3 ✅ | The phone card: mock-up on the real page (bottom sheet, maybe the anchored card too), Tim picks, then build | E31 |
| 4 | Preview; Tim checks on his iPhone | Tim's look check; E1-E32 and E16 all pass |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| What "pauses the world" means | The island's slow turn (and its glide) stopping while a press is held | Measured: during a cloud pull or plane press everything else keeps moving; only the island stops. Every press sets `dragging`, which is meant for turning the island by hand |
| What's cut off on phones | The plant's hover label, not the name (Tim, 2026-12-05) | The label is one line centred on the plant; the Battleship Lite label is 546 px wide, more than any phone |
| Phone card replaces the tap pause | #19's design, superseding spec 003's 0.8 s tap-then-open | Tim, 2026-12-05: phones need the touch version of hover-then-click. E25's phone part goes; E31 covers phones |
| Slow start on iPhone | Its own spec (#22) | Tim, 2026-12-05. It's load time (the poster shows until the 3D island is ready), not what E16 measures |
| Name height on phones | At most 56 px down (from 70) | "A little" higher; E22's 48 px minimum keeps it clear of the clock |
| E30's measure | Turn rate relative to the same page's idle rate | The evals' software GPU draws slower than a phone; a ratio is stable across machines |
| Card placement | A slim sheet along the bottom of the garden | Tim picked it from two mock-ups on the real page (bottom sheet vs anchored by the plant), 2026-12-05 |
| E31 taps plants at several turns of the island | Swipe to turn, then tap every visible note plant | A plant near the edge is the hard case for a card; one position might miss it |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| (none open) | | | | |
