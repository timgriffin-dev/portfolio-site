# api

Server routes for the site, run as Azure Static Web Apps **managed Functions**
(Free plan, Node, programming model v4). The deploy workflow uploads this folder
with `api_location: api`, Azure builds it (`npm install`, `npm run build`) and
serves each function under `/api/…` on the same host as the site. The pages
themselves stay plain static files.

## `/api/growing`

What the homepage's Growing tab shows: this repo's check results, read from
GitHub (spec 022).

- `src/growing.ts` is the logic: one `GET()` that takes no input and returns a
  web `Response`. Nothing a visitor sends can reach it.
- `src/functions/growing.ts` only registers it with Azure Functions.
- `src/contract.ts` is the line format, its parser and the sanitiser. The public
  runner (`npm run checks`) uses the same file.
- `src/public-names.json` is the allowlist of check names the route may show,
  written by `npm run checks -- --write-names`.

Plain erasable TypeScript: Node imports the `.ts` files as they are (the evals
do), and `npm run build` compiles them to `dist/` for Azure.

Application settings (set on the Static Web App, never in this repo):

- `GITHUB_TOKEN`: a fine-grained, read-only token for the repo shown. Optional;
  without it GitHub allows far fewer requests.
- `GROWING_REPO`: `owner/name` of the repo to show. Optional; this repo when unset.
