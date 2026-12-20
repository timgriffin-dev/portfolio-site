# 001: Move the site to Astro, ready for the garden

**Status:** done (approved by Tim 2026-12-04; E7 confirmed by Tim 2026-12-04)
**Progress:** 4 of 4 phases done
**Risk** (confirmed by Tim):
- How bad if it's wrong? low: the live site stays on `main` until this is merged.
- How likely are the evals to miss a mistake? medium: new framework, but a small site.

## Goal

Replace the Next.js site with an Astro site whose notes carry a garden stage, shown as a plain list. This is the fast, content-first base the 3D garden (spec 002) grows on.

## Scope

- New Astro project in this repo, replacing Next.js (remove `next`, React, Tailwind config and `src/app`, unless something is reused on purpose).
- Notes as an Astro content collection in `src/content/notes/`, with typed frontmatter:
  - `title` (string), `description` (string), `date` (planted), `updated` (optional)
  - `stage`: `seed | sprout | budding | evergreen` (required; anything else fails the build)
  - `tags` (optional list), `repo` (optional, for spec 002's repo trees)
- Note pages at `/notes/<slug>/`: plain static HTML, no client JavaScript.
- Homepage: name, one-line intro, and a plain list of notes labelled by stage. This list stays as the fallback once the garden arrives.
- Keep what the current site already has: page titles and descriptions, Open Graph tags, `sitemap.xml`, `robots.txt`, light and dark mode, code highlighting (Astro's built-in Shiki).
- Remove `posts/access-tokens-id-tokens-and-rbac-dotnet.md`, and `public/images/blog-homepage.png` if only that post used it.
- First note: Battleship Lite, the first project built with `harness` (spec, evals, .NET 10 move, victory screen). Stage `sprout` (a few paragraphs), with `repo: timgriffin-dev/BattleshipLiteApp` so spec 002 can grow its tree.
- Stay on Vercel as a static build. No adapter yet; adding `@astrojs/vercel` later is how server routes and a database come in.
- npm scripts for each eval below, listed in `evals/evals.toml` so the `harness` eval runner runs them (`/harness:evals`).

## Out of scope

- The 3D garden island, day/night scenes, plants (spec 002).
- GitHub-connected repo trees (later spec).
- Search, tag pages, backlinks between notes.
- Mermaid diagrams (add back when a note needs one).
- Visual design beyond clean and readable; the outdoors look arrives with the garden.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E1 | The Astro site builds | `npm run build` | Exit code 0 and `dist/index.html` exists | yes: confirmed 2026-12-04 (Next.js writes no `dist/`) |
| E2 | Frontmatter is enforced | `npm run eval:schema` (builds with a fixture note whose `stage` is invalid) | That build fails, naming `stage` | yes: confirmed 2026-12-04 |
| E3 | Every note page renders | `npm run eval:pages` (after a build) | Every note has `dist/notes/<slug>/index.html` with its title in `<h1>` and `<title>`, a description, canonical URL and Open Graph tags; the homepage and sitemap link to each one; `robots.txt` names the sitemap; a 404 page exists. Control: at least one note is found | yes: confirmed 2026-12-04 (no 404 page). Also checked it catches a page with its `<h1>`, `og:title` or homepage link removed |
| E4 | Old post is gone | `npm run eval:old-post` (after a build) | No file under `posts/`; `/posts/access-tokens-id-tokens-and-rbac-dotnet` is not in `dist/` or the sitemap. Control: the sitemap search finds the first note's URL | yes: confirmed 2026-12-04 |
| E5 | Performance budget | `npm run eval:lighthouse` (after a build; Lighthouse against `dist/` on localhost, Chrome from `npm run setup:chrome`) | Performance, accessibility, best practices and SEO each ≥ 95 on the homepage and one note page, mobile settings | passed on first run (100 in every category). Shown it can fail: a homepage with a heavy blocking script, no description, an image without alt text and low-contrast text scored 55 / 88 / 85 |
| E6 | Pages don't wait on JavaScript | `npm run eval:js` | Note pages ship no `<script>` except JSON-LD; any homepage script is deferred or an Astro island with `client:idle` / `client:visible`. Control: a fixture page with a blocking script must fail it. This is the rule the garden must keep in spec 002 | passed on first run (the site ships no JavaScript). Shown it can fail: injected scripts on the homepage and a note page were caught, and the control fixture is checked on every run |
| E7 | Preview deploy works | Push the branch, open the Vercel preview URL | Homepage and a note page load (Tim checks by eye) | n/a: manual. First preview failed (Vercel preset was Next.js); fixed with `vercel.json`. Tim confirmed 2026-12-04. Claude checked first: homepage, note page and the old post's 404 load on that preview |

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Astro project, content collection and schema, first note; remove Next.js and the old post | E1, E2, E4 |
| 2 | Homepage list and note pages, with titles, Open Graph, sitemap, robots | E3 |
| 3 | Eval scripts for speed and JavaScript; fix whatever they find | E5, E6 |
| 4 | Vercel preview deploy (switch the framework preset to Astro if needed) | E7 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Old post URL | 404 page ("Nothing growing here"), no redirect | Tim wants the post gone |
| Lighthouse browser | Chrome headless shell 158.0.8127.107, pinned in `evals/chrome-version.txt`, in `~/.cache/chrome-for-testing` | Pinned so scores are comparable between runs; no sudo |
| E5 server | A tiny Node static server in the eval, not `astro preview` | Astro 7 turns `astro preview` into a background daemon when an AI agent runs it, and the daemons outlived the eval |
| Vercel framework | `vercel.json` sets `framework: astro` | Overrides the project's Next.js preset for this branch only, so `main` keeps deploying until the merge. After the merge, switch the dashboard preset to Astro and keep or drop the file |
| Framework | Astro | Static by default, typed content, interactive islands only where needed, server routes later via an adapter |
| Node | Node 26 LTS via nvm (`.nvmrc`), `engines` >= 22.23.4 | apt's Node 22.22 is older than current Astro 7.4 allows; nvm keeps local and Vercel on a known version |
| Hosting | Stay on Vercel | Already set up, preview deploys per push, hosts Astro as easily as Next.js |
| First note | Battleship Lite, stage `sprout`, linked to its repo | Tim's pick: it's the first real project through the harness. A note's stage is how mature the writing is; the repo's own tree grows from GitHub activity later (spec 002+) |
| Name and URL | "Notes" at `/notes/<slug>/`; a note can be a full article | Tim's pick over "blog" or "articles": unfinished notes (`seed`, `sprout`) look normal, and it matches the garden wording. Old `/posts/` URLs are gone with the only post |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Keep Tailwind or plain CSS? | no | plain CSS: few pages, and the garden brings its own look | medium | low |
