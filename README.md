# timgriffin.dev

My personal site, grown as a garden: plants on a small low-poly island are projects that hold notes.

<img src="public/garden/poster-wide-light.webp" alt="A floating low-poly island with trees and small plants, one for each project, under a daytime sky">

## What this is

A digital garden at https://timgriffin.dev. Plants on a floating low-poly island are projects that hold notes. Each plant's stage (`seed | sprout | budding | evergreen`) comes from its frontmatter, so a project visibly grows as I tend it (and can go back a stage when there's more to do); each note has its own stage for the writing. The island is the table of contents: a plant opens its page, which lists its notes, and `/notes/` lists them all by date and tag. The island is in daylight in light mode and at night in dark mode.

It's built with [Astro](https://astro.build): every page is static HTML, and Three.js is used only for the garden. It runs on **Azure Static Web Apps** (Free plan), with the Azure side written in Terraform and deployed by GitHub Actions through OIDC, so no cloud secret is stored anywhere. The runbook is [`infra/README.md`](infra/README.md).

## How it loads

The garden must never slow the page down, so it arrives in layers (see [`src/components/Garden.astro`](src/components/Garden.astro)):

1. **Poster first.** The page's HTML holds a still picture of the island (made by `npm run garden:poster`), so everyone sees the garden at once, with no JavaScript.
2. **Check for WebGL 2 on a real GPU.** A small script (a few KB, bundled by Astro) makes a WebGL 2 context. With no WebGL 2, or only a software GPU, the poster simply stays.
3. **Fetch the scene.** Otherwise the scene module, with Three.js inside it, starts downloading as soon as that script runs, with a dynamic `import()`.
4. **Build when it's free.** The island is built only once the browser is idle (`requestIdleCallback`, or right after the first paint on Safari) and the garden is on screen (`IntersectionObserver`). The live scene then fades in over the poster from the same angle.

Under the island is a plain list of the plants (each plant's page lists its notes), for search engines, screen readers and any browser that keeps the poster. Note pages, plant pages and `/notes/` are plain HTML and ship no JavaScript at all.

## Run it

You need Node 22.23.4 or later (see `engines` in [`package.json`](package.json)); [`.nvmrc`](.nvmrc) pins 26, so `nvm use` picks it.

```bash
npm ci
npm run dev       # local dev server
npm run build     # static site into dist/
npm run preview   # serve the built site
```

The browser evals use a pinned headless Chrome; fetch it once with `npm run setup:chrome`.

## Evals

Every check the site must pass is listed in [`evals/evals.toml`](evals/evals.toml), each tied to the spec that asked for it: the build, every note page, the performance budget, the garden loading after the page, and so on. Each one's `run` line is a plain shell command, mostly `npm ci && npm run build && npm run eval:<name>`, so you can run any of them by hand.

`npm run checks` runs them all with a small runner that lives here, [`scripts/checks.mjs`](scripts/checks.mjs); see [Check it yourself](#check-it-yourself). The runner I use day to day, which queues runs and gives each eval a fresh copy of the repo, is part of my personal AI harness and is not in this repo. Both run the same `run` lines.

## Check it yourself

The site's Growing tab shows these checks passing and failing. You don't have to take its word for it: every line it shows comes from one command, and you can run that command yourself. From a fresh clone:

```bash
git clone https://github.com/timgriffin-dev/portfolio-site
cd portfolio-site
npm ci
npm run setup:chrome
npm run checks
```

`npm run setup:chrome` fetches the pinned headless Chrome the browser checks use (into `~/.cache`). `npm run checks` then runs every check in [`evals/evals.toml`](evals/evals.toml), one at a time, and prints one line as each finishes: its ID, `pass` or `fail`, and its plain name. The runner is [`scripts/checks.mjs`](scripts/checks.mjs): plain Node, no dependencies, short enough to read.

To list the checks without running them, or to run a few:

```bash
npm run checks -- --list
npm run checks -- --only E200 E201
npm run checks -- --ci
```

- **CI runs the same command.** [`.github/workflows/checks.yml`](.github/workflows/checks.yml) runs `npm run checks -- --ci` on every pull request and on `main`, on GitHub's machines, and posts each line on the commit it checked. The Growing tab reads them from there.
- **Timing checks** are marked `local` in the list: page-speed scores, load timing, the WebKit checks, and checks that time a hold, a frame or a fade. They need a quiet machine on AC power, and the WebKit ones need `npm run setup:webkit` first. `--ci` skips them, because a shared CI machine's clock is too noisy to judge them either way.
- **A check's own output** is never part of a line. A line holds only the check's result, its public name and a measure, which is what makes it safe to show on the site.

## How I work

This site is built with an AI coding agent, in the open. The AI-assisted workflow goes like this:

- **Spec first.** Every change starts as a numbered spec in [`specs/`](specs/) whose "done when" is a table of evals that can be run, not opinions.
- **Evals fail first.** Before any work, the new evals are run and shown to fail, and that's recorded in the spec, so a check can't pass by checking nothing.
- **Built by an agent.** An AI coding agent (Claude Code) builds the spec phase by phase until its evals pass.
- **Reviewed separately.** A separate agent session reviews the pull request against its spec; I read it before I merge.
- **I decide.** I approve each spec, and I merge.

A good example is [`specs/007-fast-start.md`](specs/007-fast-start.md), which made the live island appear sooner: in the evals' Chrome at phone size with the CPU slowed 4×, it starts showing at about 600 ms instead of 749 ms and is ready at about 900 ms instead of 1,650 ms.

## History

This repo starts at its first public commit, which holds the site exactly as it stood then. The work before it, hundreds of commits planned and checked the same way, stays in a private archive, along with its issues and pull requests. So the issue and PR numbers in the older specs (and their **Baseline run** links) refer to that archive: here they lead to other items or nowhere. How the site was published is itself a spec: [`specs/026-public-repo.md`](specs/026-public-repo.md).

## License

The code is MIT licensed: see [`LICENSE`](LICENSE). The notes' and plants' text and pictures in `src/content/notes` and `src/content/plants` are © Tim Griffin, all rights reserved.
