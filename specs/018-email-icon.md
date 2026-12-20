# 018: An email icon beside GitHub and LinkedIn

**Status:** approved: Tim, 2026-12-07, in chat, "Approve low / low"
**Progress:** 3 of 3 phases done
**Risk:** low / low (Tim's ratings, same approval)
- How bad if it's wrong? low: one more icon link in a shared component; the worst cases are a mistyped address (mail goes nowhere) or a wrapped icon row on phones, both visible and quick to fix. The address is a forwarding alias Tim can switch off.
- How likely are the evals to miss a mistake? low: the evals read the exact href in the built HTML and the live page, compare the icon's computed style with GitHub's, tap it on a phone and measure its contrast. What they can't see is whether the drawn envelope looks right next to the other two, which Tim sees on the preview.

## Goal

Visitors can email Tim in one tap from every page (timgriffin-dev/portfolio-site#66). Tim, 2026-12-06: "how hard would it be to have a mail icon so someone could email me?". The link goes to a forwarding alias, not his main address (Tim, 2026-12-06: "alias"; set up in Proton Mail, Tim 2026-12-07: "got the alias working").

## Scope

1. **A third link in `src/components/SocialLinks.astro`**, after LinkedIn: `<a href="mailto:hello@timgriffin.dev" rel="me" aria-label="Email Tim Griffin">` wrapping an inline envelope `<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" focusable="false">` drawn with `fill="currentColor"` (or `stroke="currentColor"`), like the other two. Order: GitHub, LinkedIn, Email.
2. **No new CSS.** The link takes `.social a` as it is: 36x36 box (2.25rem), 0.5rem radius, `var(--link)` colour, 12% tint on hover, 2px outline on `:focus-visible`, the same colour transition and reduced-motion rule. The component is shared, so the homepage (right end of the Notes line) and every note page (top right) both get it.
3. **The component's top comment** says email joined the links (spec 018, #66) and why it's a plain mailto (one line; see Decisions). No names or dates in the comment (public-repo rule).
4. **Existing guards learn about the third icon** (they'd otherwise check a row that has changed):
   - E42 (`evals/social-links.mjs`): the "right edge within 8 px" checks measure the rightmost link in the `<nav>` (now the email icon), not the rightmost of GitHub and LinkedIn. Its other checks stay GitHub/LinkedIn-only; E121 covers the email link.
   - E45 (`evals/header-shift.mjs`): add `a[href="mailto:hello@timgriffin.dev"]` to the links that must not shift.
   - E44 needs no change; E125 is its rule for the new icon.
   Put the alias in one place for the evals: export `EMAIL` from `evals/lib/header.mjs` and have `evals/email-link.mjs` import it (today `email-link.mjs` defines it itself).
5. **Evals E121-E125** (`evals/email-link.mjs`, one part per eval, block at the end of `evals/evals.toml`), written with this spec.
6. **Copy on click, homepage (added 2026-12-07 after Tim tried the preview; see Decisions).** The mailto stays as it is. A small script in `src/pages/index.astro` also copies `hello@timgriffin.dev` with `navigator.clipboard.writeText` on click or tap (silent if there's no clipboard API) and never calls `preventDefault`, so a mail app still opens where there is one. An empty `<span class="social-note" aria-live="polite">` sits in the component's `<nav>` (same markup on every page, so E42 still holds); the script fills it with "Email copied" in Jost, muted colour, and fades it after about 2 s. It's absolutely positioned under the icons, so nothing moves (E45). This adds the only new CSS in the component. Note pages, /notes/ and plant pages stay script-free (E6, E84), so there's no copy on them. Instead the link has `title="hello@timgriffin.dev"`, so hovering shows the address with no script. Eval E136 (`copy` part).

## Out of scope

- A contact form, an X link (Tim: later, once he's posting), or any server route.
- Obfuscating the address (see Decisions).
- The resume link timgriffin-dev/portfolio-site#14 adds near these icons. This spec touches only `SocialLinks.astro`'s link list and the evals named above, so the two changes merge cleanly; if #14 lands first, E122's "row ends at the column edge" still measures the email icon only if it stays last in the `<nav>`. If the resume link goes inside the same `<nav>` after Email, the build moves Email's "last" check (E121) to "after LinkedIn".
- Changing the mail provider, the alias, or the spam filtering (Tim's, in Proton Mail).

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1-E68 | Earlier specs still hold, chiefly E42 (social links), E44 (icon contrast), E45 (no layout shift) as updated in scope 4 | `/harness:evals --only E42 E44 E45` | Pass | no (guard); not run for this spec (E42's edge check is changed by the build, so its baseline would mislead) |
| E121 | The link is there, named, plain | `node evals/email-link.mjs present` (after `npm run build`) | Homepage and every note page, laptop and phone: exactly one `mailto:` link, href exactly `mailto:hello@timgriffin.dev`, accessible name "Email Tim Griffin" (Chrome's accessibility tree), in the same labelled `<nav>` as the GitHub link and last in it, an inline `<svg aria-hidden="true">` child and no `<img>`/`<object>`/external `<use>` (so no new request), no `target`, at least 24x24, tabbable. Control: an unnamed icon link reads as unnamed | yes: "/ (laptop): 0 mailto links (want 1)", same on every page and size (baseline 2026-12-07) |
| E122 | It matches its siblings | `node evals/email-link.mjs match` | Every page, laptop and phone: against the GitHub link, same box (within 0.5 px), colour, border radius, resting background, SVG size, hover background and `:focus-visible` outline/box-shadow; centres within 1 px (same row); the email icon's right edge within 8 px of the note list (home) or content column (notes), and on the homepage it stays on the Notes line (doesn't wrap). Control: a wider, blue sibling differs in at least 2 ways | yes: "/ (laptop): no email link", every page and size (baseline 2026-12-07) |
| E123 | It's a plain mailto, and only the alias | `node evals/email-link.mjs static` (after `npm run build`) | Every built page that has the GitHub link has the literal `href="mailto:hello@timgriffin.dev"` exactly once (so it works with no JavaScript); the `<nav class="social">` has no `<script>`, `<noscript>` or inline `on…=` handler; no file in `dist/` has any other `mailto:`, any other `@timgriffin.dev` address, or an address at a personal-mail domain (Proton, Gmail, Outlook, iCloud). Controls: a planted `mailto:` to a proton.me address and another `@timgriffin.dev` address are found; the alias alone isn't flagged | yes: "dist/index.html: 0 literal href=\"mailto:hello@timgriffin.dev\" (want exactly 1…)", every page (baseline 2026-12-07) |
| E124 | One tap on a phone sends it | `node evals/email-link.mjs tap` | Phone (375 px, touch), homepage (garden running) and every note page: the element at the icon's centre is inside the link; a tap clicks the mailto link and no page script cancels the click (`defaultPrevented` false, read in a window listener that runs after the page's own); the page URL doesn't change. Control: a link whose handler cancels the click reads as cancelled | yes: "/ (phone): no email link", every page (baseline 2026-12-07) |
| E125 | It stands out like its siblings | `node evals/email-link.mjs contrast` | At least 10% of the icon's pixels reach 3:1 against the page background (E44's rule, WCAG 1.4.11), homepage by day, by night, and after the sun/moon switch both ways, and a note page by day and night. Control: an empty patch fails | yes: "/ light: no email link", every case (baseline 2026-12-07) |
| E136 | One click also copies the address (homepage) | `node evals/email-link.mjs copy` (after `npm run build`) | Homepage, laptop and phone: a click passes exactly `hello@timgriffin.dev` to `navigator.clipboard.writeText` (recorded); the click isn't cancelled; an `aria-live="polite"` region shows "Email copied", visible, then fades within 3 s; no link moves; the href is unchanged; with no clipboard API the click throws nothing and shows no note. Control: a script that copies the wrong address and shows no note fails at least twice | yes: "/ (laptop): copied [] (want [\"hello@timgriffin.dev\"])" and "no \"Email copied\" note", laptop and phone (baseline 2026-12-07, before the script) |
| — | It looks right beside GitHub and LinkedIn | Tim on the Vercel preview, phone and laptop | Envelope reads as mail at a glance, weight and size feel like the other two; tapping it on his iPhone opens a new mail to the alias | person (Tim); not counted |

All five fail today because nothing exists yet; none is a guard. Baseline run with `python3 …/run_evals.py --baseline --only E121 E122 E123 E124 E125`.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Add the email link and envelope SVG to `SocialLinks.astro`; update the component comment | E121-E125 |
| 2 | Teach the guards: `EMAIL` in `evals/lib/header.mjs`, E42's edge check uses the rightmost link in the nav, E45 adds the email selector; re-run E42, E44, E45 | E42, E44, E45 (guards) |
| 3 | Copy on click (scope 6): homepage script, `.social-note`, `title` on the link; re-run E6, E42, E45, E84, E121-E125 | E136 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Address | `hello@timgriffin.dev` | Tim's alias (issue comment, 2026-12-07). His main address is never written anywhere; E123 fails if any other address appears in the built site. |
| Spam protection | **None in the page: a plain `mailto:` in static HTML** | The issue floated assembling the address in a small inline script. On a static site that buys little: scrapers that matter run JavaScript or read the rendered DOM, and the assembled address ends up in the page anyway. It costs a script in a `<nav>` the site keeps script-free, breaks the link for no-JS readers and some privacy tools, and risks the one-tap flow on phones. Entity-encoding or splitting the text only stops the crudest regex scrapers. The real protection is already in place: it's a forwarding alias Tim can switch off, behind Proton's spam filter. |
| Icon | Inline SVG envelope, 16x16 viewBox at 20 px, `currentColor` | Same as GitHub and LinkedIn: no extra request, inherits colour for day, night and the sun/moon switch. A simple outlined or filled envelope (no @ sign) reads as "mail" at 20 px. |
| Accessible name | "Email Tim Griffin" (build, 2026-12-07; was "Email Tim") | Says where the mail goes, where "Email" alone could read as "share by email". The build changed it because guard E63 (public-repo rule) allows "Tim" in `src/` only as "Tim Griffin"; the full name also matches the site's title and the island link's name. |
| Order | GitHub, LinkedIn, Email (email last) | Contact links conventionally end a row; the two profile links stay where they are. |
| `rel="me"` | Yes | Same as the other two, and IndieWeb sign-in (IndieAuth/RelMeAuth) reads `rel="me"` mailto links as the owner's address. Harmless otherwise. |
| `target` | None (same tab) | Matches the site's rule; a mailto opens the mail app anyway. |
| Copy on click | **Keep the mailto, and on the homepage also copy the address and say "Email copied"** | Tim on the preview, 2026-12-07 (recorded on #66): it "worked on phone fine - it opened with protonmail", but on Linux, with no default mail app, nothing happened. He took lead's pick: "yeah, go with your pick". Copying without `preventDefault` covers both kinds of machine. |
| Copy on note pages | **None; the link's `title` shows the address on hover** | E6 and E84 keep note pages, /notes/ and plant pages free of scripts other than JSON-LD (they're the fast, plain pages). A copy needs a script, so it's homepage-only. On note pages a desktop visitor with no mail app can still hover to read the address. Trade-off: no one-click copy there. |
| Styling | Reuse `.social a` unchanged | E122 compares with GitHub's computed style, so the icon can't drift from its siblings. |
| Spec number | 018 | `origin/main` ends at 013; 014-016 are on sibling spec branches and the resume spec (#14), written at the same time, is expected to take 017. |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Plain mailto instead of the script-assembled address the issue floated? | no | plain | high | low: if spam arrives, Tim switches the alias off or swaps it; the page change is one href. |
| Three 36 px icons fit on the homepage Notes line on a 375 px phone? | no | yes: ~120 px of icons beside "Notes / N notes growing" | high | low: E122 fails if the row wraps, and the build would tighten the gap. |
