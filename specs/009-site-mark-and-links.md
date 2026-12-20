# 009: The island mark, GitHub and LinkedIn links, and a better way home from a note

**Status:** approved by Tim (2026-12-05); look and placement picked by Tim from mock-ups on the real page
**Progress:** 4 of 5 phases done (1 evals; 2 the island mark, icons and link card; 3 the links and note-page header; 3b #31 and #32). Full run 2026-12-05: 43 of 43 pass (E1-E48). Left: 4, Tim on the preview (E46)
**Risk** (set by Tim, 2026-12-05): low / low
- How bad if it's wrong? low: small changes at the edges of every page (an icon, two links, a home link) and a few static files, on a branch with a Vercel preview. No data or scripts are involved, and `main` stays live.
- How likely are the evals to miss a mistake? low (Tim; Claude had proposed medium): the evals check that everything is there, named, in place, readable and stable. They can't tell whether the island still reads as an island at 16 px, or whether the link card looks good. Tim judges those on the preview (E46).

## Goal

Three issues that all touch the edges of the site, done together:

- timgriffin-dev/portfolio-site#29: a site logo for the browser tab, link previews and note pages.
- timgriffin-dev/portfolio-site#12: GitHub and LinkedIn links.
- timgriffin-dev/portfolio-site#30: the "Tim Griffin" link back home on note pages looks off.

Folded in at the build, on Tim's OK (2026-12-05), two small phone fixes on the homepage:

- timgriffin-dev/portfolio-site#31: tap a plant, Read →, then Back, and the plant's card is still open. The browser's back-forward cache (bfcache) restores the page as it was left.
- timgriffin-dev/portfolio-site#32: on an iPhone, pull-to-refresh leaves the whole page scrolled about 70 pt up, with the name under the clock. A normal load is fine. The browser restores a scroll offset on reload.

The logo is **a tiny floating island**, the homepage garden in miniature.

## How it is today

- **Note pages** (`src/layouts/Base.astro`): a plain `<header class="site-header">` with a bold system-font "Tim Griffin" text link to `/`. It's the old style (#10) and looks off next to the garden's Jost type (#30).
- **Homepage:** no header. The name is in the sky (spec 003). Leave it as it is.
- **No favicon, no link-preview image:** `twitter:card` is `summary` with no image, so shared links show a bare text card.
- **No links to GitHub or LinkedIn** anywhere, except each note's own repo pills (spec 005).

## What Tim picked (2026-12-05, from mock-ups on the real page)

Mock-ups showed three marks (a sprout from the plant icons, a "TG" monogram in Jost Light, a tiny island). Each was shown as a header mark, a tab icon at 16 and 32 px, and a link-preview card, by day and by night. Tim then tried three places for the links on the homepage: top right of the sky, under the tagline, and the footer.

- **Logo: the island.** A low-poly floating island: green grass top, brown rock underneath, one small tree. It has its own night colours.
- **Note pages:** **the island alone, top left, links home**, with no "Tim Griffin" text beside it. Screen readers hear "Tim Griffin, home". **GitHub and LinkedIn icons sit top right** on the same row.
- **Homepage:** **the name in the sky stays exactly as it is, with no island beside it** (the 3D garden already is the island). **GitHub and LinkedIn icons sit at the right end of the "Notes · N notes growing" line**, lined up with the right edge of the notes list. Not in the sky: the top right is where the sun or moon and the clouds are, and you can click or pull those. Icons there would crowd the scene.
- **Links: GitHub and LinkedIn only** (Tim, 2026-12-05). No Twitter/X. GitHub is https://github.com/timgriffin-dev; LinkedIn is https://www.linkedin.com/in/timgriffin-dev/ (Tim set this custom URL on 2026-12-05, replacing the numbered one).

## Scope

- **`IslandMark.astro`**: the island as an inline SVG, drawn once and used by the note-page header. It is decorative inside its link (`aria-hidden`), and the link carries the name. Night colours come from the same CSS as the rest of the site: `prefers-color-scheme: dark`, plus `data-theme` for the sun/moon switch. Note pages stay script-free (E6).
- **Tab icons** (in `public/`): `favicon.svg` (the island, with a `prefers-color-scheme: dark` rule inside so a dark browser tab gets the night colours), `favicon.ico` (16 and 32 px, day colours, for browsers that don't take SVG icons) and `apple-touch-icon.png` (180 px, on a sky-coloured square). `Base.astro` links all three on every page. The 16 px version may drop details (the little bush) so the island still reads at that size.
- **Link-preview card**: `public/og.png`, 1200×630. It shows the daytime sky, the island, "TIM GRIFFIN" in spaced Jost Light capitals and "Software engineer · have a wander" (the tagline, changed 2026-12-05; see Decisions). Every page sets `og:image` (absolute URL), its width, height and alt text, and `twitter:card` becomes `summary_large_image`. A script makes the PNG from an HTML page with the pinned headless Chrome, like the garden posters (`scripts/garden-poster.mjs`), so it can be remade when the look changes. It stays under 300 KB.
- **`SocialLinks.astro`**: one component used in both places, so the markup is the same everywhere.
  - It's a `<nav aria-label="Elsewhere">` with two icon links (the GitHub and LinkedIn marks, about 20 px), named "GitHub" and "LinkedIn".
  - Each link has `rel="me"` and opens in the same tab, like every other link on the site.
  - Each link's target is at least 24×24 px (WCAG 2.5.8), and it shows a visible focus ring.
  - The icons use the leaf green (`--link`), day and night.
- **Note-page header**: the island link (top left, about 28 px, in line with the content column) and `SocialLinks` (top right) on one row. Sizes are fixed in CSS, so nothing moves while fonts load. The old `.site-name` text link and its CSS go.
- **Homepage "Notes" line**: the heading and the count on the left, `SocialLinks` on the right, centred on the two lines. Same on phones.
- **404 page**: uses `Base`, so it gets the note-page header too (the island takes you home).

- **Card after Back (#31):** the garden closes the plant card (and lets the island turn again) on `pagehide` and on `pageshow` when the page comes back from the bfcache.
- **Top after a reload (#32):** on the homepage only, a reload starts at the top: `history.scrollRestoration` is `manual` for a reload, and the page scrolls to 0. Back and Forward keep the browser's own scroll restoring (so the notes list is where you left it), and note pages are untouched (they stay script-free, E6).

## Out of scope

- The rest of the note pages' look (timgriffin-dev/portfolio-site#10): typography, sky band, and so on. Only the header changes here.
- Twitter/X, RSS, email or any other link.
- A separate link-preview card for each note. All pages share the one site card.
- Any change to the name in the sky, the garden or the footer.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E39 | Specs 001-008 still hold | `/harness:evals` | All pass. Guards that matter here: E3 (note pages' SEO tags), E5 (Lighthouse ≥ 95, which includes contrast and tap-target audits), E6 (note pages have no scripts but JSON-LD, so the header and night colours are pure HTML/CSS), E22-E23 (name in the sky: position and contrast), E27 (notes list contrast), E28 (soft edges) | no (guards): unchanged by this spec's evals; they pass on `main` (5fca906) |
| E40 | The island is the tab icon | `npm run eval:favicon` | `dist/favicon.ico` holds 16 and 32 px images; `dist/favicon.svg` has a viewBox and a `prefers-color-scheme: dark` rule; `dist/apple-touch-icon.png` is 180×180; every built page links all three. Controls: an .ico with only 48 px and a 64×64 PNG are rejected; a 16+32 .ico is accepted | yes: confirmed 2026-12-05 (no icon files, no links on any page) |
| E41 | Link previews show the island card | `npm run eval:link-preview` | `dist/og.png` is a 1200×630 PNG ≤ 300 KB; every page (not the 404) has `og:image` = `https://timgriffin.dev/og.png`, `og:image:width` 1200, `og:image:height` 630, a non-empty `og:image:alt`, `twitter:card` = `summary_large_image`. Controls: a page with no `og:image` and a 600×315 PNG are rejected | yes: confirmed 2026-12-05 (no og.png; no `og:image` tags; card is `summary`) |
| E42 | GitHub and LinkedIn links: right place, named, working | `npm run eval:social-links` | Homepage and every note page, laptop and phone: exactly one link each to the exact URLs above, in one labelled `<nav>`; accessible names "GitHub" and "LinkedIn" (from Chrome's accessibility tree); `rel="me"`; no `target`; each ≥ 24×24 px; reachable with Tab and showing a focus ring; clicking each starts a navigation to its exact URL. Homepage: vertically within the "Notes" heading and count, right edge within 8 px of the list's. Note pages: top < 120 px, right edge within 8 px of the content column, in a row with the island link (centres within 12 px). The `<nav>` markup is the same on every page. No Twitter/X link. Controls: an icon link with no label reads as unnamed; a planted x.com link is found | yes: confirmed 2026-12-05 (no GitHub or LinkedIn links on any page) |
| E43 | The island takes you home; the homepage name stays as it is | `npm run eval:home-link` | Note pages, laptop and phone: the first link in tab order goes to `/`, shows no visible text, contains an `<svg>`, has an accessible name containing "Tim Griffin", is 24-48 px tall, sits top left (top < 120 px, left edge within 8 px of the content column), and clicking it opens `/`. Homepage: the h1 reads "Tim Griffin", with no svg or img in `.intro`, and no home link above the garden. Controls: the svg search finds the note list's plant icons; a text link reads as showing text | yes: confirmed 2026-12-05 (home link shows the text "Tim Griffin", has no svg mark, is 22 px tall) |
| E44 | Island and icons are readable, day and night | `npm run eval:header-contrast` | For the GitHub and LinkedIn links (homepage and a note page) and the island link (note page), by day, by night, and on the homepage after the sun/moon switch both ways: at least 10% of each link's rendered pixels reach 3:1 against the page background (WCAG 1.4.11). Controls: a pale green square on cream and an empty patch both fail | yes: confirmed 2026-12-05 (no links to measure) |
| E45 | No layout shift | `npm run eval:header-shift` | Laptop and phone. The social links (every page) and the island link (note pages) stay within 1 px of where they were at DOMContentLoaded, measured 3 s after load. Note pages' total layout shift (PerformanceObserver, buffered) ≤ 0.01. Control: a fixture that adds a 120 px banner 500 ms after load scores > 0.01 | yes: confirmed 2026-12-05 (links not found; note pages' shift is 0.0000 today, so the guard part holds) |
| E47 | Card is closed after Back (#31) | `npm run eval:card-back` | Phone (390 px, touch, normal motion): open a card, tap Read, go Back: no card shows and the island turns (≥ 0.05 rad/s). Then, with a card open, fire a bfcache restore's events (`pagehide`, `pageshow`, both persisted): no card shows and the island turns. The pinned headless Chrome has the bfcache off (`BackForwardCacheDisabledForDelegate`), so there Back is a fresh load and the replay is the part that tests the fix; the run says which. Control: a card forced open reads as open | yes: confirmed 2026-12-05 (after the replayed restore the card is open and the island still) |
| E48 | The homepage starts at the top after a reload (#32) | `npm run eval:reload-top` | Phone (390 × 800): on a fresh load, and on a reload from 70 px scrolled, at load and 1.5 s after: `scrollY` is 0 and the name is ≥ 48 px from the top (E22's line). Control: a note page scrolled 70 px and reloaded comes back scrolled, so this browser does restore scroll on reload | yes: confirmed 2026-12-05 (reload comes back at 70 px, name at -16 px) |
| E46 | It looks right | Tim, on the preview | Graded by Tim, on laptop and phone, by day and by night: the island reads as the island in a browser tab; a shared link (e.g. pasted in a chat) shows the card; the icons by "Notes" and at the top of a note feel calm, not busy | yes: there's no logo today (#29) |

**Proven passable before the build (2026-12-05):** with a throwaway prototype of the note-page header and the Notes-line links (not committed), E42, E43, E44 and E45 all passed. While doing that, a bug in E44 was found and fixed: the screenshot clip was off on scrolled pages. E40 and E41 read files only; their controls show they reject wrong sizes and accept right ones.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Evals E40-E45 written, proven passable on a prototype, and shown failing on this branch (done 2026-12-05) | (none) |
| 2 | The island mark: `IslandMark.astro`; `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`; the link-preview card and its script; head tags in `Base.astro` | E40, E41 |
| 3 | `SocialLinks.astro`; note-page header (island left, links right; the old text link and `.site-name` CSS go); links on the homepage's Notes line | E42-E45 |
| 3b | #31 and #32: close the card on a bfcache restore; start the homepage at the top on a reload (evals E47-E48 written and shown failing first) | E47, E48; E1-E48 all pass |
| 4 | Preview; Tim looks on laptop and phone, by day and by night, and shares a link to see the card | E46 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Logo | The tiny island (Tim, 2026-12-05) | Picked from three mock-ups (sprout, TG monogram, island) on the real page |
| Note-page header | Island alone top left (links home), GitHub and LinkedIn top right (Tim, 2026-12-05) | Fixes #30: no odd text link; the mark says "home" the way most sites do |
| Homepage | Name in the sky unchanged, no island beside it; links at the right of the Notes line (Tim, 2026-12-05) | The sky's top right belongs to the sun or moon and the clouds; under the tagline and the footer were tried too |
| Which links | GitHub and LinkedIn; no Twitter/X (Tim, 2026-12-05) | An idle social account makes the site look idle too; GitHub is the evidence for the work, LinkedIn is how people get in touch |
| Same tab, `rel="me"` | Yes | Matches every other link on the site (no surprise new tabs); `rel="me"` tells services the profiles are Tim's |
| Accessible names | "GitHub", "LinkedIn", and "Tim Griffin, home" for the island | Icon-only links need a name; the island's name keeps "Tim Griffin" for screen readers now that the text is gone |
| Night colours | CSS only (`prefers-color-scheme`, `data-theme`); inside `favicon.svg` too | Note pages carry no scripts (E6); the SVG favicon can follow a dark tab by itself |
| One link card for every page | Yes, daytime | Link previews can't follow the reader's dark mode, and the site is daytime by default; a card per note can come later |
| Link-preview image made by a script | The pinned headless Chrome renders an HTML card to PNG | Same way as the garden posters, so the card can be remade, not hand-drawn |
| Issues #31 and #32 in this build | Yes (Tim's OK, 2026-12-05) | Both are small homepage fixes; one PR, one preview for Tim to check on his phone |
| #31: close on `pagehide` too, not only `pageshow` | Yes | Closing as the page leaves means the snapshot a browser keeps (and shows during a swipe back) has no card in it; `pageshow` is the backstop |
| #32: reset only on a reload, only on the homepage | Yes | Back and Forward should keep the notes list where you left it; note pages must stay script-free (E6) and their own reload restoring is what readers expect in a long note |
| E47 replays the bfcache restore | Yes | The pinned headless Chrome has the bfcache off, so a real Back is a fresh load there; the replay fires the same events a restore does. Tim's phone check (E46) covers the real thing |
| E22's "note pages keep the link home" | Now also accepts a link home whose accessible name says "Tim Griffin" | The island link has no visible text by design (Tim's pick); E43 checks the rest of it. The check still fails if no link home is named for Tim |
| One source for the island | `src/components/island-mark.mjs` (shape and colours); `IslandMark.astro` and `scripts/site-icons.mjs` (`npm run site:icons`) both draw from it | The header, the tab icons and the link card can't drift apart |
| Island detail | Keep the plain island (Tim, 2026-12-05) | Shown three richer variants on the preview build (faceted rock with berries, a pond, a pine with flowers); the plain one reads best at 16-28 px, where the mark mostly lives |
| LinkedIn's sign-in wall | Keep the link (2026-12-05) | Logged-out visitors can get LinkedIn's "Join LinkedIn" wall even with a public profile; that's LinkedIn's choice, not the site's. Signed-in visitors (most who'd click) land on the profile. Tim saw the wall and kept it |
| Tagline | "Software engineer · have a wander", in the sky, on the link card and in its alt text (Tim, 2026-12-05; replaces spec 003's "notes in progress") | Tim found "notes in progress" corny. "Projects" would read as a section that doesn't exist; "take a walk" also means "get lost". "Have a wander" invites people onto the island, in his outdoors voice |
| Evals measure what's drawn | E44 reads screenshots, not CSS colours | The island's SVG uses its own fills, so a CSS-colour check would miss a faint mark |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Risk? | Answered: low / low (Tim, 2026-12-05) | | | |
| Should the 16 px icon drop the little bush and make the tree a bit larger? | No | Yes, if the island doesn't read at 16 px on the preview | medium | A muddy tab icon; one SVG to tweak |
| A night version of the link card? | No | No: one daytime card | high | None; a link card can't follow the reader's setting anyway |
