# 023: Hosting on Azure Static Web Apps, with Terraform

**Status:** approved by Tim, 2026-12-09: "everything sounds good, but im not practicing switching back to vercel"
**Progress:** 3 of 5 phases done; phase 4 under way (G2 done 2026-12-09: both applies, state migrated, repo variables and the production branch rule set; this PR's preview deployed, E231 and E234 pass; E230 and E232 wait for the merge)
**Risk** (set by Tim on approval):
- How bad if it's wrong? **high**: this moves the live site and its DNS. A mistake means downtime, broken HTTPS, or a GitHub identity with more Azure access than it needs. Vercel stays connected and its records stay written down, which limits the damage but doesn't remove it.
- How likely are the evals to miss a mistake? **medium**: the offline evals check Terraform, the workflow and the build closely, but they read config, not Azure itself. Whether Azure behaves as configured only shows in the live evals (E230 to E235), which can run only after Tim's gates.

## Goal

Move the static Astro site from Vercel to **Azure Static Web Apps** (Free tier), on Tim's new Azure free account (pay-as-you-go later), with every piece of infrastructure in **Terraform** and every deploy done by GitHub Actions **through OIDC, with no stored secrets**. Tim's reasons (portfolio-site #102, 2026-12-09): "resume, learning, showcasing". He also said: "yes, azure, lets file it. and lets move today." This lands before the portfolio-site #99 build, whose `/api/growing` route becomes a managed Function in the `api/` folder this spec prepares.

## Scope

1. **Terraform under `infra/`**, azurerm provider `~> 5.16`, Terraform `>= 1.9` (1.17.3 pinned for the evals), each lock file committed for linux_amd64 and darwin_arm64.
   - **`infra/bootstrap/`** (one-time, local state at first): resource group `rg-portfolio-tfstate`, a storage account (Standard LRS, TLS 1.2, HTTPS only, **shared keys disabled**, no public blobs, blob versioning, `prevent_destroy`), a private `tfstate` container (`prevent_destroy`), and a *Storage Blob Data Contributor* role for whoever runs it (`data.azurerm_client_config.current`). After the first apply, its own state moves into that container (`init -migrate-state`, key `bootstrap.tfstate`), and the local state file is deleted.
   - **`infra/`** (backend `azurerm`, key `site.tfstate`, `use_azuread_auth = true`): resource group `rg-portfolio-site`, the static web app `swa-portfolio-site` (sku Free/Free), the user-assigned identity `id-portfolio-deploy`, two federated credentials (issuer `https://token.actions.githubusercontent.com`, audience `api://AzureADTokenExchange`, subjects `repo:timgriffin-dev/portfolio-site:environment:production` and `…:environment:preview`), a **custom role** with only `Microsoft.Web/staticSites/read` and `Microsoft.Web/staticSites/listSecrets/action`, assigned to the identity on the static web app alone, and the two custom domains (below) behind `var.custom_domains_enabled` (default `false`).
   - Outputs: `default_hostname`, `static_web_app_name`, `resource_group_name`, `client_id`, `tenant_id`, `subscription_id`, `apex_validation_token`. The app's `api_key` is never an output and never appears in any `.tf` file.
   - `infra/.tflint.hcl`: the `terraform` plugin with `preset = "recommended"` and the `azurerm` ruleset 0.33.0.
   - **Cost budget** (`infra/budget.tf`, requested by lead 2026-12-09): one `azurerm_consumption_budget_subscription` named `budget-portfolio-monthly`, Monthly, amount `var.monthly_budget` (default **5**, in the billing currency), with emailed alerts at **50% and 100% of actual** spend and **100% of forecast**. They go to `var.budget_email`, which has no default and is `sensitive`, and is passed in as `TF_VAR_budget_email` or through a git-ignored `*.tfvars`. No email address appears in any tracked file. **Azure budgets only alert: they never stop or cap spending.** The real protection is that everything is on a free tier (scope 9). The alerts are an early warning if that stops being true.
   - `.gitignore` gains `*.tfstate`, `*.tfstate.*`, `*.tfvars` and `.terraform/`.
   - `scripts/setup-infra-tools.sh` (written with this spec) installs pinned Terraform 1.17.3 and TFLint 0.66.0 into `~/.cache/infra-tools`, checked against the releases' SHA-256 sums.
2. **GitHub Actions**: a single workflow, `.github/workflows/azure-static-web-apps.yml`, the repo's first.
   - Triggers: pushes to `main`, and `pull_request` (opened, synchronize, reopened, closed). Never `pull_request_target`.
   - **Deploy job**: checkout, setup-node from `.nvmrc`, `npm ci`, `npm run build`, and only then `azure/login` with `client-id`, `tenant-id` and `subscription-id` from **repo variables**. A step then fetches the deployment token with `az staticwebapp secrets list`, masks it with `::add-mask::`, and passes it to `Azure/static-web-apps-deploy` (`skip_app_build: true`, `app_location: dist`, `api_location: api`, `output_location: ""`, `config_file_location: infra/swa`).
   - The deploy job runs in the GitHub environment `production` for pushes and `preview` for PRs, and that environment's URL is the deploy step's `static_web_app_url`.
   - **Close job**: when a PR closes, it signs in the same way (environment `preview`) and runs the deploy action with `action: close`, so the PR's preview is deleted.
   - Job permissions are `contents: read` and `id-token: write`, plus `pull-requests: write` on the deploy job for the preview comment. Top-level permissions are `contents: read`.
   - Every action is pinned to a full commit SHA with its tag in a comment. There's a concurrency group per PR or ref.
   - Every Azure job skips when `vars.AZURE_CLIENT_ID` is empty (so PRs opened before the gates stay green) and when the PR comes from a fork.
   - The only secret any workflow may name is `GITHUB_TOKEN`.
3. **Static Web Apps config** at `infra/swa/staticwebapp.config.json`, kept outside the build so `dist/` stays byte-identical:
   - `responseOverrides.404.rewrite = "/404.html"`;
   - `trailingSlash: "auto"`;
   - `/_astro/*` served with `cache-control: public, max-age=31536000, immutable`;
   - no `navigationFallback`, which would turn missing pages into 200s;
   - no roles.
4. **`api/`, ready for portfolio-site #99 and still empty**:
   - `host.json` (version 2.0, Functions extension bundle `[4.*, 5.0.0)`);
   - `package.json` (`private`, `type: module`, `main: "src/functions/*.js"`, no dependencies);
   - a `README.md` saying portfolio-site #99 adds the first function here.
   - No function, nothing named `growing`, and no SSR adapter: the site stays static.
5. **Custom domains, with Cloudflare kept as registrar and DNS.** Every record is DNS only (grey cloud). Cutover order, written in the runbook:
   1. lower the TTL to 300;
   2. apply with `custom_domains_enabled = true` for the apex `timgriffin.dev` (`dns-txt-token`), then add the TXT `@` record with `apex_validation_token`;
   3. once it validates, point `CNAME @` (Cloudflare flattens it) and `CNAME www` at `default_hostname`;
   4. apply again with `www_domain_enabled = true`, which adds `www.timgriffin.dev` (`cname-delegation`, which needs that CNAME already in place). Azure then issues both certificates.
6. **Runbook `infra/README.md`**, with sections `## One-time bootstrap`, `## Deploys`, `## Cutover` (a record table of Type | Name | Value | Proxy) and `## Rollback to Vercel` (the same table with today's Vercel records). The root `README.md` says the site runs on Azure Static Web Apps and links the runbook. `vercel.json` stays.
   - Today's records, read with `dig` on 2026-12-09: `A @ 216.198.79.1` and `CNAME www timgriffin.dev`. Vercel redirects www to the apex with a 307. Tim confirms them in Cloudflare at gate G3 before anything changes.
7. **Same build, same evals.** The workflow's build makes exactly what `npm run build` makes, byte for byte, and the same as main's build before this spec (E225). No existing eval or eval file changes (E236), so every page, speed and performance eval judges the Azure build exactly as it judged Vercel's.
8. **Live checks** in `evals/live.toml` (E230 to E235), run after the gates. Phase 4 adds `evals/lighthouse-live.mjs`, a copy of `evals/lighthouse.mjs` that takes full URLs instead of serving `dist/`, with the same categories and thresholds.
9. **Free tier everywhere.** The static web app runs on the **Free** plan, with Free managed Functions for #99. The state lives in one Standard LRS storage account holding two small state files, which costs cents a month at most and falls within the free account's 12-month storage allowance. The identity, federated credentials, custom role, role assignments and budget cost nothing. No paid SKU (Standard SWA, Front Door, Key Vault, Log Analytics) is used. E223 pins the Free SKU, and E229 alerts if spend appears anyway.
10. `yaml` 2.9.1 (exact) as a devDependency, so the evals can read workflows. It's already in the lock file through Astro, so the build output doesn't change.

## Out of scope

- `/api/growing`, and any function at all: portfolio-site #99.
- Disconnecting Vercel and deleting `vercel.json`. That's a follow-up once Azure has run cleanly for a while.
- Running `terraform plan` or `apply` in CI. Tim's laptop applies, after he sees the plan (decision below).
- Cloudflare in Terraform, and proxying through Cloudflare (orange cloud). DNS stays hand-edited and DNS only.
- Standard tier, Front Door, private endpoints and monitoring.

## Tim's gates

Each gate is Tim's, on his laptop. The build stops at each one until he answers.

| Gate | What Tim does | Unblocks |
|------|---------------|----------|
| G1 [laptop] | Creates or chooses the Azure subscription and runs `az login` (then `az account set --subscription …`). | The applies |
| G2 [laptop] | Gives the email for budget alerts (kept in `TF_VAR_budget_email`, never committed) and approves the bootstrap apply (he's shown `terraform plan` for `infra/bootstrap`). The build session then applies it and migrates its state. Tim then approves the `infra/` plan the same way. After both, he OKs setting six repo variables from the outputs (`AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `SWA_NAME`, `SWA_RESOURCE_GROUP`, `SWA_HOSTNAME`) and the `production` environment's branch rule (main only), which the build sets with `gh`. | The first deploys: E230 to E232, E234 |
| G3 [laptop] | At cutover, in Cloudflare: confirms today's Vercel records match the runbook, lowers the TTL, adds the TXT record, then flips `@` and `www` to CNAMEs to the static web app (DNS only). If a check fails, he flips back from the rollback table. There is no rollback drill (Tim, 2026-12-09). | E233, E235 |

## Done when

Offline evals run in the normal suite (`evals/evals.toml`). Live evals run with `--file evals/live.toml` after the gates. The live evals aren't counted as failing-first, because they can't pass before Tim's gates.

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E220 | `terraform fmt -check` on `infra/` and `infra/bootstrap/` | `npm ci … && node evals/azure.mjs fmt` | Exit 0 (controls: a misformatted file fails, a formatted one passes) | yes: neither root has `.tf` files |
| E221 | `terraform validate` on both roots; `required_version`; azurerm `~> 5.x`; lock files committed | `npm ci … && node evals/azure.mjs validate` | Exit 0 (controls: a valid config passes, an unknown argument fails) | yes: neither root has `.tf` files |
| E222 | TFLint, recommended preset + azurerm ruleset 0.33.0, from `infra/.tflint.hcl` | `npm ci … && node evals/azure.mjs tflint` | Exit 0, no issues in either root (controls: a deprecated interpolation is caught, a clean config passes) | yes: neither root has `.tf` files |
| E223 | The infra pins in scope 1 and 5 | `npm ci … && node evals/azure.mjs infra` | Exit 0: one Free static web app; azurerm backend with Entra auth and no keys; federated subjects exactly `environment:production` and `environment:preview`; one custom role (read + listSecrets) assigned on the static web app only; apex by `dns-txt-token`, www by `cname-delegation`; state storage key-less, private, TLS 1.2, HTTPS only, versioned, `prevent_destroy`; no `access_key`, `sas_token`, `client_secret` or `api_key` anywhere; `.gitignore` has `*.tfstate` and `.terraform/` (controls: a good fixture passes; 9 planted mistakes are each caught, including Standard sku, subscription scope, a branch subject, Contributor, an `api_key` output, shared keys and no `prevent_destroy`) | yes: neither root has `.tf` files |
| E229 | Cost alerts (lead's request) | `npm ci … && node evals/azure.mjs budget` | Exit 0: exactly one consumption budget (subscription or resource group), Monthly, amount 1 to 10 (a literal or a variable's default); alerts exactly 50/Actual, 100/Actual and 100/Forecasted, all enabled, each emailed to one declared variable with no default; no email address in any `.tf` in either root; `*.tfvars` git-ignored (controls: the good fixture passes; 6 planted mistakes are each caught: a hardcoded email, no forecast alert, 80% instead of 50%, an amount of 500, an email with a default, and no budget) | yes: neither root has `.tf` files |
| E237 | Each root registers the Azure namespaces its resources need (added after the bootstrap apply failed with MissingSubscriptionRegistration, 2026-12-09) | `npm ci … && node evals/azure.mjs providers` | Exit 0: `Microsoft.Storage` in bootstrap; `Microsoft.Web`, `Microsoft.ManagedIdentity` and `Microsoft.Consumption` in infra, through `resource_providers_to_register` with `resource_provider_registrations` set explicitly, or through registration resources (controls: a good config and the resource form pass; 4 planted mistakes are each caught) | yes (runner `--baseline`, 2026-12-09): nothing registers them |
| E224 | Workflow lint: no long-lived Azure secrets, OIDC only | `npm ci … && node evals/azure.mjs workflow` | Exit 0: no secret but `GITHUB_TOKEN` in any workflow; no `creds`, `client-secret`, `AZURE_CREDENTIALS`, `ARM_*` secret or `password`; `azure/login` from repo variables, in an environment, with `id-token: write`; deploy token fetched by `az` and masked; actions SHA-pinned; fork guard; no `pull_request_target`; deploys pushes to main, previews and closes PRs, `skip_app_build`, `app_location: dist`, `api_location: api`, environment URL from the deploy step (controls: a good fixture passes; 10 planted mistakes are each caught, including a stored deploy token, creds JSON, a client secret, an unpinned action and `pull_request_target`) | yes: `.github/workflows/` has no workflows |
| E225 | The Azure build output is today's | `npm ci … && npm run build && node evals/azure.mjs parity` | Exit 0: the deploy job's `run` steps before Azure sign-in, run as written in a clean copy, make a `dist/` byte-identical to `npm run build`, and to main's build at the merge-base (skipped with a note only if a later branch edits `src/`, `public/` or `astro.config.*`). Neither `staticwebapp.config.json` nor `api/` is in `dist/` (controls: identical dirs match; one changed byte is caught. In a sample run, an HTML comment added to `dist/index.html` failed both comparisons) | yes: no workflow deploys to Static Web Apps |
| E226 | The Static Web Apps config, outside the build | `npm ci … && node evals/azure.mjs swa-config` | Exit 0: as in scope 3, at the workflow's `config_file_location`, not under `dist/` or `public/` (controls: a good fixture passes; a `navigationFallback` and a missing 404 override are caught) | yes: no workflow, no config |
| E227 | `api/` is ready but empty | `npm ci … && node evals/azure.mjs api` | Exit 0: as in scope 4 (control: a planted `src/functions/growing.js` is found) | yes: `api/` doesn't exist |
| E228 | Runbook and README | `npm ci … && node evals/azure.mjs runbook` | Exit 0: the bootstrap section has `az login`, the bootstrap apply, `-migrate-state` and the `infra` apply; a Deploys section; a cutover table with DNS-only TXT `@`, CNAME `@` and CNAME `www`, and the TTL lowered first; a rollback table with real values for `@` and `www`; `README.md` names Azure Static Web Apps, links `infra/README.md` and no longer says Vercel; `vercel.json` stays (controls: a good fixture passes; 4 planted mistakes are each caught) | yes: `infra/README.md` doesn't exist |
| E236 | Guard: the existing evals are untouched | `npm ci … && node evals/azure.mjs untouched` | Exit 0. On a branch that changes `infra/` or `.github/workflows/`: every `[[eval]]` in main's `evals.toml` (comments aside) is byte-identical here, and no existing file under `evals/` changed (controls: an added eval isn't counted as a change; a changed run line is caught; >= 100 evals read) | no (guard): nothing has changed yet. It guards the build. It's scoped to hosting branches so later specs can change an eval on purpose (portfolio-site #99 must retire E227's "no function yet" checks). Set `AZURE_UNTOUCHED_ALWAYS=1` to force it. |
| E230 | Live: main deploys, and Azure serves the build | `--file evals/live.toml --only E230` | main's last push deploy run succeeded; the static web app's hostname serves every file of the local build byte for byte; the `production` environment accepts `main` only | live, after G2; not counted |
| E231 | Live: PR previews come and go | `--file evals/live.toml --only E231` | An open PR's preview URL serves the site and its assets; a closed PR's preview no longer serves | live, after G2; not counted |
| E232 | Live: headers | `--file evals/live.toml --only E232` | A missing page is a 404 with `dist/404.html`; the homepage is br or gzip; `/_astro/` files are immutable; http redirects to https | live, after G2; not counted |
| E233 | Live: HTTPS on the custom domain | `--file evals/live.toml --only E233` | `www` CNAMEs to the static web app; the apex resolves to its addresses (so the records aren't proxied); both certificates are trusted with >= 14 days left; www serves the site or redirects to the apex; the apex serves Azure's bytes | live, after G3; not counted |
| E234 | Live: rollback stays ready | `--file evals/live.toml --only E234` | The runbook lists Vercel's records, and Vercel's own commit status on main's head (the newest `Vercel` status from `vercel[bot]`) is `success` | live, after G2; not counted |
| E235 | Live: Lighthouse on the custom domain | `--file evals/live.toml --only E235` | Performance, accessibility, best practices and SEO each >= 95 (mobile) on `/` and `/notes/battleship-lite/` | live, after G3; not counted |
| (all) | Every existing eval, E1 to E198, on the build branch | the full suite | Each passes as it does on main | runs at review |

Every `npm ci …` above is `npm ci --no-audit --no-fund --silent`. The Run lines in `evals/evals.toml` are exact.

**Baseline, 2026-12-09** (eval runner, `--baseline --only E220 … E229 E236`): E220 to E229 fail as recorded above, each for the reason given (the work doesn't exist), with every control passing. E236 passes, as a guard should.

**Baseline run:** https://github.com/timgriffin-dev/portfolio-site/actions/runs/48412636847 (E220 to E229 failing first on GitHub's machines, at 056b251, the commit that added them. Run on 2026-12-09 during spec 022's build, once CI could run it; spec 022's E214 asks every spec from 022 on for this link.)

**Sample run.** A scratch copy with a sample implementation passed all eleven parts, so the evals can pass and don't only fail. That copy held the good fixtures as the real files, plus `versions.tf`, lock files and resource groups. It also proved two things that shaped this spec:
- azurerm 5.x renamed the federated credential's arguments (`user_assigned_identity_id`, no `resource_group_name` or `parent_id`);
- TFLint's azurerm ruleset requires `prevent_destroy` on the state storage.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | Terraform: `infra/bootstrap/`, `infra/` (custom domains behind the flag), `budget.tf`, `versions.tf` (with resource provider registration), lock files for both platforms, `.tflint.hcl`, `.gitignore` | E220, E221, E222, E223, E229, E237 |
| 2 | Workflow, `infra/swa/staticwebapp.config.json`, `api/` | E224, E225, E226, E227 |
| 3 | Runbook `infra/README.md` (today's records already in it), `README.md`, the `astro.config.mjs` comment (it names the Vercel adapter; it should say server routes come as managed Functions in `api/`). Open the PR here: every offline eval passes and the deploy jobs skip, because the repo variables don't exist yet. | E228 (and E236 still passes) |
| 4 | Gates G1 and G2. Plan and apply the bootstrap, migrate its state, plan and apply `infra/`, set the variables and the environment rule, add `evals/lighthouse-live.mjs`. Rerun the PR's workflow: the PR gets its own preview (E231's open half). Merging the PR deploys production on the static web app's hostname. | E230, E232, E234, E231 (its closed half once the PR closes) |
| 5 | Gate G3, the cutover, after the merge. Apply the apex domain, Tim adds the TXT record, then he flips both CNAMEs, then apply the www domain. Run E233 and E235. No flip-back drill follows (Tim declined it). If either fails and can't be fixed within the hour, Tim flips back from the rollback table. | E233, E235 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Infra as code | Terraform, azurerm `~> 5.16`, Terraform 1.17.3 for the evals | Tim's choice (2026-12-09): multi-cloud and in far more job listings than Bicep. |
| How Actions signs in | A user-assigned managed identity with federated credentials, not an Entra app registration | Everything stays in azurerm and one resource group. It needs no directory permissions or `azuread` provider, and there's no client secret to rotate. |
| Federated subjects | `environment:production` and `environment:preview` | A job that declares a GitHub environment gets a token whose subject names the environment, not the branch. The deploy job needs one for its URL. GitHub issues no token to fork PRs, and the `production` environment accepts `main` only. |
| What the identity may do | A custom role: read the static web app and list its secrets, on that resource only | Least privilege. Contributor on the group would let a leaked token rebuild the infra. |
| The deployment token | Fetched at run time by the signed-in identity, masked, never stored | The deploy action needs an API token. Fetching it each run keeps "no stored secrets" true. Azure's own GitHub hookup would store it as a repo secret. |
| Where Terraform runs | Tim's laptop, after he sees the plan; not CI | Infra changes are rare. CI would need a second identity with state access and wider rights. A CI `plan` can follow (follow-up). |
| State | Bootstrap creates key-less, versioned, locked storage; both states live there with Entra auth | No storage keys anywhere. Versioning undoes a bad write, and `prevent_destroy` stops a stray `destroy` (TFLint flags its absence). |
| Who builds | GitHub Actions with `npm ci && npm run build`, uploaded with `skip_app_build` | It's the exact build the evals check (E225). Oryx's own build could pick a different Node version or command. |
| Build before sign-in | Azure login comes after the build steps | Build scripts never run with Azure credentials in reach, and E225 can run those steps as written. |
| SWA config location | `infra/swa/` via `config_file_location` | `dist/` stays byte-identical to today's (E225). |
| Trailing slash, 404, caching | `auto`, rewrite to `/404.html`, `/_astro/*` immutable | Matches what Vercel serves today for Astro's directory pages, its 404 page, and its hashed assets. |
| `api/` | `host.json` + `package.json` + README, `api_location: api` | portfolio-site #99 adds a function file and nothing else. |
| Domains | Apex by TXT token, www by CNAME delegation, both DNS only, behind `custom_domains_enabled` | Azure can't CNAME-validate an apex, and www validation needs the CNAME in place. The flag lets phase 4 apply everything else before DNS moves. |
| Free tier limits | Accepted: 2 custom domains, 3 preview environments at once, 250 MB per app | The site is 1.1 MB with 34 files. More than 3 open PRs means the 4th gets no preview until one closes. |
| Region | `eastus2` (`var.location`) | Free-tier Static Web Apps run in only a few regions. Pages are served from Azure's global edge anyway, so the region only places #99's Function (open question). |
| Rollback | Vercel stays connected and keeps deploying main; the runbook keeps its two records | Flipping back takes one DNS edit and up to 300 s of TTL, with nothing to rebuild. |
| Tool downloads | Pinned, checksum-checked, into `~/.cache/infra-tools`; plugins and provider caches in `~/.cache/portfolio-azure` | Repeatable, and no scratch files in the repo or under `/tmp`. |
| Cost guard | Free tiers only, plus a subscription budget of 5 a month with alerts at 50% and 100% actual and 100% forecast, emailed to a variable | Lead's request (2026-12-09) for a free account. Budgets only alert and never stop spend, so the free SKUs are the real limit. A subscription budget (not one per resource group) also covers the state storage and anything created by hand. |
| E227 vs portfolio-site #99 | #99's spec retires E227's "no function, no SSR adapter" checks when it adds `/api/growing` | Spec 022 as drafted adds `@astrojs/vercel` and `src/pages/api/growing.ts`. After this spec, it should target a managed Function in `api/` and keep the site static. |
| Live evals | A separate `evals/live.toml` | They need real resources and the network, and must not turn the everyday suite red. |
| Rollback drill | None. The runbook keeps today's Vercel records and Vercel stays connected (E234), but nobody practises the flip | Tim, 2026-12-09: "im not practicing switching back to vercel". No eval ever ran the drill, so no eval changes. |
| www | Served from Azure as well as the apex; every page's canonical tag points to the apex | Tim, 2026-12-09. |
| Region | `eastus2` | Tim, 2026-12-09. |
| State storage name | `sttgportfoliotfstate` (a bootstrap variable; `infra/versions.tf`'s backend repeats it) | Storage names are global. `stportfoliotfstate`, the name in the eval fixtures, already resolves at `blob.core.windows.net`, so it's taken. |
| Two domain flags | `custom_domains_enabled` adds the apex; `www_domain_enabled` (also needs the first) adds www | The cutover applies twice: www's CNAME validation fails unless its CNAME already points at the app, so one flag can't add both. |
| Subscription for Terraform | `ARM_SUBSCRIPTION_ID` from `az account show`, not written in any file | azurerm 4+ needs it set; keeping it out of the repo keeps the config free of account ids. |
| Bootstrap's migrated backend | A git-ignored `infra/bootstrap/backend_override.tf`, written by the runbook's migration step | E223 wants the committed bootstrap without a backend block. Terraform honours a backend that only an override file declares (checked with Terraform 1.17.3), so the migration works and the committed config stays backend-free. On another laptop the runbook says to write it again first. |
| Resource provider registration | Each root's provider block sets `resource_provider_registrations = "none"` and lists its namespaces in `resource_providers_to_register` | The first bootstrap apply (2026-12-09) failed with MissingSubscriptionRegistration: azurerm 5.16's default registered nothing, and lead registered Microsoft.Storage by hand with Tim's OK. Provider-level registration is idempotent, so it needs no import for a namespace that's already registered, and a `destroy` never unregisters one. The cost is that `plan` registers too, which is free and harmless. E237 checks it. |
| Live evals in a fresh copy | Every `evals/live.toml` run line starts with `npm ci` | E231, E233 and E234 imported `yaml` without installing it, so they failed in the runner's fresh copy (found running E231 on 2026-12-09). |
| Preview SEO score | Expected below 95 on previews | Azure sends `x-robots-tag: none` on preview environments (as Vercel does), so Lighthouse scores SEO 66 there; performance, accessibility and best practices scored 100 on this PR's preview. E235 runs on the custom domain, which gets no such header. |
| Telling Azure's deployments from Vercel's | E231 keeps only deployments whose environment is exactly `preview`, with an `azurestaticapps.net` URL. E234 judges Vercel by its own commit status instead: the newest `Vercel` status from `vercel[bot]` on main's head must be `success` | GitHub's environment filter ignores case, so both hosts' deployments came back and the checks could pass on the wrong one (review of portfolio-site #103). Once Azure's jobs run, Vercel stops making a deployment of its own and posts its result onto the Actions one (seen on 877dd1a and 06b40b8), so only its commit status reliably shows Vercel built main (recheck of #103). |
| E225 on hosting branches | Never skips the comparison with main's build when the branch changes `infra/` or `.github/workflows/` | This branch edits a comment in `astro.config.mjs`, which used to skip it, so "byte-identical to main" went unchecked (review of portfolio-site #103). |
| Numbering | Spec 023, evals E220 to E237 (E238 and E239 spare) | Spec 022 (portfolio-site #99) holds that number on its branch and owns E200 to E219. No reservation on portfolio-site #55 covers E220 and up. |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Drill the flip back to Vercel once after cutover (issue: "write down the DNS flip back to Vercel and test it")? | No; it's phase 5's last step if yes | Yes. Flip both records to Vercel for about 10 minutes and check Vercel serves (`curl -sI`, Let's Encrypt certificate), then flip back and rerun E233. Both hosts serve the same bytes, so visitors see no change. | medium | Without it, the rollback is written down but never proven, which is what the issue asked for. **Answered (Tim, 2026-12-09): no drill.** |
| www: serve it from Azure, or redirect it to the apex as Vercel does today (307)? | No | Serve both. Every page's canonical tag already points to the apex. The build sets SWA's "default domain" redirect only if Terraform or `az` can do it without a paid tier, and records which it was. | medium | Low: a search engine sees two hosts for a while, with canonical tags pointing to one. **Answered (Tim, 2026-12-09): serve www from Azure.** |
| Region `eastus2`? | No | Yes | medium | **Answered (Tim, 2026-12-09): `eastus2`.** |
| Does the free account's subscription offer support Cost Management budgets? | Phase 4 | Yes. If the apply refuses, the build puts the budget behind `var.budget_enabled` and reports it to lead. E229 still checks the config. | medium | Low: no alert until pay-as-you-go, while every resource is on a free tier anyway. |
| Does a deploy with `api_location: api` and no function in it succeed? | Phase 4 | Yes. If it fails, the build stops and reports to lead. It doesn't add a function (that belongs to #99) and doesn't drop `api_location` without Tim's OK. | medium | Phase 4 pauses for a decision. |
