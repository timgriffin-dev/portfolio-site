# CLAUDE.md

How work is done in this repo. It's an Astro site on Vercel: notes are plain pages, and a 3D garden island shows them as plants.

## Spec first, evals always

1. Every piece of work starts with a numbered spec in `specs/NNN-name.md`: goal, scope, phases and decisions.
2. Every spec says when it's **done** with a table of evals that can be run, not opinions.
3. Evals live in `evals/evals.toml`. Each new eval is shown failing before the work starts, and each `run` line works by hand from the repo root.
4. Build one phase at a time and commit it once its evals pass.

## Branches

- Work on a branch, never on `main`, and never push to `main`. Changes land through pull requests; Vercel gives each push a preview deploy.

## Secrets

- Never commit tokens or `.env` files.
- A gitleaks pre-commit hook scans every commit. After cloning, run `git config core.hooksPath .githooks`. Never bypass it with `--no-verify`.

## Speed

- Note pages are plain, fast HTML.
- The 3D garden loads after the page and has a list-view fallback for phones, search engines and screen readers.
