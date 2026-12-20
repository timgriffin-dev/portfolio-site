# 003: Your name in the sky

**Status:** approved (Tim chose this direction, 2026-12-04)
**Progress:** 2 of 3 phases done
**Risk:**
- How bad if it's wrong? low: it's the homepage header only, on a branch with a Vercel preview; `main` stays live.
- How likely are the evals to miss a mistake? medium: scripts can prove the name is there, readable and fast, but not that it looks good. Tim's look check covers that.

## Goal

Tim isn't keen on the homepage header: his name appears twice (a small site bar, then a big heading), it's plain next to the garden, and it pushes the garden down the screen. Make the garden the welcome: his name and tagline sit in the garden's sky like a title card, so the first thing a visitor sees is the island with his name over it.

## Scope

- **Name and tagline in the sky:** the homepage's `h1` ("Tim Griffin") and tagline sit over the top left of the garden's sky. They stay real HTML text (search engines, screen readers, copy and paste), laid over the garden box, not drawn into the 3D scene. The garden box stays hidden from screen readers; the title isn't inside it.
- **No duplicate name:** the small "Tim Griffin" site bar stays on note pages (it's the way home) and goes on the homepage.
- **Room for the title:** the sun moves to the top right, and the top-left cloud moves out of the way. The moon gets its own place: high over the middle on a laptop, low on the left on a phone.
- **The look (Tim, 2026-12-04):** quiet spaced capitals in Jost Light, about half the first size, picked from three mock-ups (hand-lettered, serif italic, spaced capitals). The line under the name now reads "Software engineer · notes in progress".
- **Readable by day and night:** dark text by day, light text at night, following the garden (including the sun/moon easter egg). A soft shadow keeps it readable when a cloud drifts behind it.
- **Clicks pass through:** the title doesn't block dragging the island or tugging a cloud behind it.
- **The poster leaves the title out**, since the real text sits on top of it (otherwise it would show twice).
- **Added along the way (Tim, 2026-12-04):**
  - **A pause on phones:** tapping a plant makes it bounce and show its label, then opens the note after 0.8 s. A mouse click still opens at once, since hovering already showed the label.
  - **Fewer wildflowers again:** halved to 28 (14 on phones), still round the edge.
  - **iPhone speckles fixed:** the glow round the sun and moon showed coloured specks on iPhone (see Decisions; E24).

## Out of scope

- Links in the header (GitHub, LinkedIn): later, see NOTES.md.
- Note pages' header: unchanged.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1–E21 | Specs 001 and 002 still hold | `/harness:evals` | All pass (E5 Lighthouse ≥ 95 and E16 main thread included) | no: they pass today |
| E22 | The name is in the sky, once | `npm run eval:title` | On the homepage (laptop and phone): exactly one `h1`, saying "Tim Griffin", with the tagline; both sit inside the garden box's top half; neither is inside the screen-reader-hidden garden; no other visible "Tim Griffin" text above the garden. A note page still has its "Tim Griffin" link home. Control: the note page's `h1` is found and is the note's title, so the `h1` search works | yes: confirmed 2026-12-04 (name outside the sky, twice) |
| E23 | The name is readable, day and night | `npm run eval:title-contrast` | For the `h1` and the tagline, at laptop and phone size, by day and night: contrast against the pixels behind the text (taken with the text hidden; the worst 5% of the background ignored, for antialiased edges) is at least 4.5:1, the WCAG AA level. Control: a fixture with pale text on a pale sky must fail | yes: confirmed 2026-12-04 (no tagline in the sky; the pale-text control is caught). First build failed it too: on a laptop the tagline ran over the island (3.1:1) |
| E25 | A phone tap shows the plant first | `npm run eval:tap-pause` | At phone size with touch, 300 ms after tapping a plant the page hasn't moved and the label shows its title; within 2.5 s its note opens. A mouse click on a laptop opens the note within 500 ms. Control: tapping empty sky shows no label and goes nowhere | yes: failed before the change (the tap opened at once), and again until the label stayed up after the finger lifted |
| E24 | No canvas-painted glows | `npm run eval:no-canvas-gradients` | No file in `src/garden` paints on a 2D canvas or uses a `CanvasTexture`. Control: the search finds a sample 2D gradient | yes: failed on the old `glowTexture` (a canvas radial gradient) before the fix |

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 ✅ | E22 and E23 with their controls; shown failing on today's header | none yet (done 2026-12-04) |
| 2 ✅ | Title in the sky, the duplicate gone, sun and cloud moved, poster without the title | E22, E23; E1–E21 still pass (done 2026-12-04) |
| 3 | Preview; Claude's screenshot check, then Tim's look | Tim's look check |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Direction | Name in the sky (Tim picked it from three: a tighter header, name in the sky, a garden-flavoured header) | Makes the garden the welcome instead of something below a plain header |
| Real text, not 3D | HTML laid over the garden box | Search engines, screen readers, text selection and Lighthouse all keep working; the 3D stays decoration |
| Where the title sits | Lined up with the garden box's own left edge, not the text column; on phones the island sits lower so the title has clear sky | Lined up with the column, the tagline ran over the island on a laptop (E23 caught it: 3.1:1) |
| Sun and daylight | The sun moved to the upper right, with the moon, and the daylight now comes from there too; the top-left cloud moved low | Keeps the title's corner clear; light from the side the sun is on |
| Glow texture | Built from numbers (white, fading transparency), not painted on a canvas | Tim saw coloured speckles round the sun on his iPhone (2026-12-04): iPhone browsers dither canvas gradients, and the glow's faint edge blew that noise up. Found while checking this spec, on the live site. E24 keeps it out |
| Brave's night mode | Not handled | Brave on iPhone can darken pages without telling them dark mode is on, so the garden stays in day while the page is dark. That's the browser's own feature |
| Phone tap pause | 0.8 s, label and bounce first; mouse clicks unchanged | Tim, 2026-12-04: on a phone the note opened too fast to see what was tapped |
| Typeface | Jost (Light for the name, Regular for the line under it), self-hosted from Fontsource, Latin only: about 10 KB per weight | Tim's pick from three on-page mock-ups; also the lightest file. Self-hosted, so no outside font requests |
| Wording | "Software engineer · notes in progress" | Tim didn't like "sharing what I've built and learned"; this is half the length and hints at the garden (every plant is a note in progress) without over-explaining |
| Sun and moon apart | Sun top right; moon high over the middle (laptop) or low on the left, rising beneath the island (phone) | Tim, 2026-12-04: sharing one spot made night look like a swap, not night falling |
| Top space on phones | The homepage's garden box starts 1.75rem lower on phones, plus the iPhone's safe-area inset; E22 checks the name starts at least 48 px down | Tim, 2026-12-04, on the live site: with no site bar above it, the box started at the very top and the iPhone's clock overlapped his name |
| Spec numbering | This is 003; repo activity (NOTES.md) becomes 004 | Tim asked for this first |

## Open questions

None yet.
