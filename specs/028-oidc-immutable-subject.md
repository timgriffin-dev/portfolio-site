# 028: Azure trusts the new repo's immutable-ID OIDC subject

**Status:** draft
**Progress:** 1 of 3 phases done (phase 2 waits on Tim's targeted apply)
**Risk** (proposed by the spec step; Tim sets them on approval):
- How bad if it's wrong? **medium** (proposed): the change is to who Azure lets deploy the site. A wrong subject keeps every deploy broken (as today; the live site keeps serving its last deploy), and a careless apply of the whole root would destroy the custom domains (see Decisions). A subject that trusts too much is the real harm, and the exact-string check makes that unlikely.
- How likely are the evals to miss a mistake? **low** (proposed): E265 pins both subjects to the exact strings, E266 checks the pin against GitHub's own API, E267 reads the result back from Azure, and G2 is a real sign-in on PR #6's preview deploy.

## Goal

Deploys from timgriffin-dev/portfolio-site fail at `azure/login` with AADSTS700213 (portfolio-site #7). The repo was republished as a new public repo on 2026-12-20 (spec 026), and the new repo has `use_immutable_subject: true`, so GitHub's OIDC token names the owner and repo by name **and ID**: `repo:<owner>@<owner-id>/<repo>@<repo-id>:environment:<env>`. Azure's two federated credentials in `infra/main.tf` trust only the name form `repo:timgriffin-dev/portfolio-site:environment:<env>`, so no token matches. (Spec 026's G4 said "Azure needs no change"; that was wrong for exactly this reason.)

Tim chose on 2026-12-29 ("go with option 1") to fix the Azure side: trust the immutable-ID subject, and keep the repo's immutable subject on. It is the safer form: a repo deleted and recreated under the same name gets a new ID, so it can't take over this trust.

## Scope

1. **`infra/main.tf`**: the `subject` of `azurerm_federated_identity_credential.production` and `.preview` becomes the literal string GitHub mints, `repo:timgriffin-dev@<owner-id>/portfolio-site@<repo-id>:environment:production` (and `:preview`), with the two numbers from `gh api repos/timgriffin-dev/portfolio-site/actions/oidc/customization/sub --jq .sub_claim_prefix` (the same prefix pinned in `evals/azure-oidc.mjs`). The comment above the two credentials says they trust GitHub's immutable-ID subject (owner and repo IDs), so a recreated repo with the same name can't inherit the trust. Nothing else in `infra/` changes: same names, issuer, audience, identity, role.
2. **The Azure change (Tim's, G1)**: a targeted `terraform plan`/`apply` of just those two resources, from the build PR's head, on Tim's laptop. Update in place; nothing added or destroyed.
3. **The evals** (written with this spec, already on this branch):
   - `evals/azure-oidc.mjs` (new): `subjects` (E265), `github` (E266), `azure` (E267, live).
   - `evals/azure.mjs`: `SUBJECTS` becomes the two immutable-ID strings as literals (so E223 agrees with E265), and `infra` (E223) gets a tenth planted mistake, a name-form subject; `evals/fixtures/azure/infra-good/main.tf` uses the immutable form.
   - `evals/azure.mjs` `untouched` (E236) gets a `DELIBERATE` list (the same mechanism spec 027 adds on PR #6's branch, extended to one-line consts): this spec may change E223, the infra-good fixture, `evals/live.toml` (E267 appended), and only `const SUBJECTS`, the `infra` mode and `untouched` in `evals/azure.mjs`, and only until this spec's file is on `main`.
   - `evals/evals.toml`: E223's checks text, E265 and E266 at the end; `evals/live.toml`: E267; `api/src/public-names.json` rewritten by `npm run checks -- --write-names`.

## Out of scope

- **Turning off the repo's immutable subject** (`use_immutable_subject: false`), or trusting both forms. Tim chose against it: the name form is what a recreated repo could take over. E266 guards it.
- **Any other Azure change**: no DNS, no role or role-assignment change, no new credential, no full-root apply. The plan already shows unrelated drift (the static web app's `repository_url`/`repository_branch` set outside Terraform, and the domain flags; see Decisions); that's a follow-up.
- **The deploy workflow and the sign-in IDs as secrets**: that is spec 027 (PR #6). This spec doesn't touch `.github/`.
- **Cloud spend**: none. Federated credentials and plans are free.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E265 | Subjects in Terraform, and `evals/azure.mjs` agrees | `node evals/azure-oidc.mjs subjects` | Exit 0: exactly two federated credentials, `production` and `preview`, each `subject` one literal string equal to the pinned prefix + `:environment:<its name>`; no `repo:timgriffin-dev/portfolio-site:` left in `infra/main.tf`'s code; the comment above them says "immutable"; `evals/azure.mjs`'s one-line `const SUBJECTS` holds the same two literal strings. Controls: a good sample passes; 10 planted mistakes caught (name form, owner and repo IDs swapped, wrong repo ID, `Preview` case, a wildcard, an interpolated subject, preview missing, a third name-form credential, no comment, `azure.mjs` still in the name form) | yes: 4 problems: production and preview use the name form, the name form is still in `infra/main.tf`, no "immutable" comment (controls all pass; `azure.mjs` already agrees, changed in this step) |
| E223 | Infra pins, rewritten | `npm ci --no-audit --no-fund --silent && node evals/azure.mjs infra` | Exit 0: every earlier rule, with the federated subjects now the two immutable-ID strings. Controls: the good fixture (now immutable form) passes; 10 planted mistakes caught, the new one a name-form subject | yes: "federated subjects are [name form], want [immutable form]" (controls all pass) |
| E267 (live) | Azure trusts the immutable subjects | `node evals/azure-oidc.mjs azure`, from `evals/live.toml`, with `az` signed in to the `portfolio` subscription | Exit 0: the deploy identity's credentials are exactly `github-production` and `github-preview`, each with its immutable-ID subject, GitHub's issuer and the `api://AzureADTokenExchange` audience. Prints subject forms, never an Azure ID. Controls: a good list passes; name-form subjects and a third credential fail | yes: "2 found; github-preview: name form, github-production: name form" (controls pass) |
| E266 | Guard: GitHub mints the pinned subject | `node evals/azure-oidc.mjs github` | Exit 0: `use_immutable_subject` is true, `use_default` is true, `sub_claim_prefix` equals the pinned prefix, and the repo's owner and repo IDs build the same prefix. Control: the prefix builder on a known sample | no (guard): passes today; it fails if someone turns the immutable subject off, customises the claim, or recreates the repo |
| E236 | Guard: earlier evals unchanged on hosting branches | `npm ci --no-audit --no-fund --silent && node evals/azure.mjs untouched` | Exit 0 on the build branch: every earlier eval and eval file is unchanged except what `DELIBERATE` lists for this spec. New controls: a change inside `infra` or to `const SUBJECTS` passes; one to the next const, to `checkInfra` or to another mode is caught; an entry whose spec is on main, or not on the branch, allows nothing | no (guard): passes on this branch (no hosting file changed), and with `AZURE_UNTOUCHED_ALWAYS=1` it passes only because this spec's file is here |
| E220-E222, E224-E229, CI | Guards: fmt, validate, tflint, the rest of hosting, every other check | the PR's checks | All green | no (guard): pass on `main`; not counted |
| G1 (Tim, machine gate) | The targeted apply | On the laptop, at the build PR's head: `az login`; `export ARM_SUBSCRIPTION_ID="$(az account list --query "[?name=='portfolio'].id \| [0]" -o tsv)"`; `terraform -chdir=infra plan -target=azurerm_federated_identity_credential.production -target=azurerm_federated_identity_credential.preview -out=oidc.tfplan`; read it; `terraform -chdir=infra apply oidc.tfplan`; then send `done portfolio-site #7` | The plan reads `Plan: 0 to add, 2 to change, 0 to destroy.` and the only changes are the two `subject` lines; the apply succeeds; E267 passes | not counted: Tim's apply |
| G2 (lead) | A real sign-in from the new repo | After G1: re-run PR #6's failed Azure Static Web Apps run (`gh run rerun <run> --failed -R timgriffin-dev/portfolio-site`) | `azure/login` succeeds (no AADSTS700213) and the preview deploy posts its URL; then PR #6's own G1 (the IDs masked in its log) | not counted: needs the live run |

**Baseline run:** https://github.com/timgriffin-dev/portfolio-site/actions/runs/52817184927 (E223 and E265 failing first on GitHub's machines at 7779c84, the last commit of the approved spec: the Checks workflow run by hand with `baseline`, which succeeds only if every check fails; run 2026-12-30 during the build). Before that, the harness runner on the laptop at 1dede4e on `spec/7-oidc-immutable-subject`, 2026-12-29: `--baseline --only E223 E265` gave "0 of 2 passed, every eval fails before the work", and `--baseline --file evals/live.toml --only E267` gave "0 of 1 passed", each failing as recorded above. Run normally at the same commit: E236, E266, E220 and E228 pass (4 of 4).

Every counted offline eval was also shown passing against a throwaway prototype of scope 1 (the two subjects and the comment changed in `infra/main.tf`, then reverted): E265, E223, E236 (now guarding, since a hosting file changed), E220 fmt, E221 validate and E222 tflint all passed. A read-only targeted `terraform plan` of the same change (subscription `portfolio`, output filtered) showed `0 to add, 2 to change, 0 to destroy`, both subjects updated in place.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | `infra/main.tf`: the two subjects and their comment (scope 1). One commit. E236, E266 and the other hosting guards still pass. Open the PR (it closes portfolio-site #7). Its own preview deploy skips (main's workflow still waits on `vars.AZURE_CLIENT_ID`, which is unset), so the PR's proof is G1 and G2 | E265, E223 |
| 2 | **Machine gate G1 (Tim):** the targeted plan and apply above, then `done portfolio-site #7`. The build waits here; nothing in this session applies | E267 |
| 3 | G2 (lead): re-run PR #6's preview deploy. Then the merge order below | G2 |

### How this lands with PR #6 (spec 027)

PR #6 can't pass its G1 until Azure trusts the immutable subject, and this spec's PR can't prove anything on its own preview (its jobs skip). So:

1. This spec's build PR is reviewed; Tim applies from its head (G1). From then on Azure matches the PR, not `main`; nobody applies from `main` until it merges.
2. Lead re-runs PR #6's deploy (G2), and PR #6 runs its own G1 on that run.
3. Lead merges **this PR first**, so `infra/main.tf` on `main` matches Azure again as soon as possible.
4. PR #6 then rebases on `main`. Two files conflict, both expected: `evals/azure.mjs`'s `untouched` (both add the `DELIBERATE` list: keep this spec's code, which also handles one-line consts, and put spec 027's entry in the list; spec 028's entry is inert once its file is on `main`), and `api/src/public-names.json` (re-run `npm run checks -- --write-names`). `infra/main.tf` merges cleanly (PR #6 changes only its header comment). After the rebase, PR #6's E236 must still pass; then its G2 and merge as spec 027 says.

If lead prefers PR #6 first, the same holds the other way round: this branch rebases, keeps spec 027's `DELIBERATE` code with the const support added, and appends its entry.

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Which side to fix | Azure trusts the immutable-ID subject; the repo keeps `use_immutable_subject: true` | Tim, 2026-12-29 ("go with option 1"). The ID form can't be taken over by a recreated repo of the same name; the name form can |
| Replace or add | Replace both subjects; no name-form credential stays | No token from this repo carries the name form any more, so a name-form credential would only be the takeover path Tim rejected |
| Literal strings, IDs in the file | The full subject as a literal in `infra/main.tf`, and the prefix pinned in `evals/azure-oidc.mjs` | The IDs are public GitHub numbers, not Azure IDs (E264 on PR #6 looks for GUIDs; these aren't). A literal can't hide a typo behind an interpolation, and the exact string is what Azure compares, case and all. A `github` provider data source would add a provider and a token for two constants |
| Environment names | Lowercase `production` and `preview` | The token's subject uses the name the workflow gives (`environment: preview`), as the failed run's error shows, though the GitHub environments are named `Preview` and `Production`. Azure compares case-sensitively; E265 plants `Preview` |
| Targeted apply | `-target` the two credentials only | A full plan of the root today also changes the budget and the static web app (drift), and with the default `custom_domains_enabled = false` it **destroys both custom domains**, which would take timgriffin.dev down. Checked with a read-only plan on 2026-12-29 (subscription `portfolio`, output filtered): targeted, it is `0 to add, 2 to change, 0 to destroy`, both in place |
| Apply from the PR, not `main` | Tim applies at the build PR's head, before merge | Every deploy is broken until Azure changes, and the PR's own preview can't run, so the only proof is a real sign-in after the apply (G2). Merging this PR first closes the gap between `main` and Azure |
| E223: rewrite in place | Same ID and run line; `SUBJECTS` and the fixture change, one planted mistake added | It is the same check with the subject rule changed; E236's `DELIBERATE` entry allows exactly this until merge |
| E236's `DELIBERATE` | Same shape as spec 027's, plus regions that are one-line consts | `SUBJECTS` is a top-level const; allowing the whole file would let a hosting branch loosen any check |
| Spec number 028, evals E265-E267 | 027 is on PR #6's branch, not yet on `origin/main`, so 028 avoids a clash; E263-E264 are spec 027's | Numbering strictly from `origin/main` would give 027 twice |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Merge this PR before PR #6? | No | Yes: `main` matches Azure sooner, and the rebase conflict is small and predictable | high | Low: either order works; the second PR rebases |
| Should the runbook warn that a full `apply` without the domain flags destroys the custom domains? | No | Yes, as its own item (follow-up): it's a hazard for every apply, not just this one | high | Medium if never done: a future full apply could take the site down |
