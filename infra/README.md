# Hosting runbook: Azure Static Web Apps

The site is served by **Azure Static Web Apps** on the Free plan. Everything in
Azure is described in Terraform here, and GitHub Actions deploys it with no
stored credentials (the three sign-in IDs are secrets only so the logs mask them). Spec: [`specs/023-azure-hosting.md`](../specs/023-azure-hosting.md).
Cloudflare stays the registrar and DNS host; its records are edited by hand.

| Folder | What it holds | State |
|--------|---------------|-------|
| [`bootstrap/`](bootstrap/) | The storage account that holds Terraform state (`rg-portfolio-tfstate`) | `bootstrap.tfstate`, in that same storage, after the first apply |
| this folder | The static web app, the deploy identity, its role, the custom domains, the cost budget (`rg-portfolio-site`) | `site.tfstate` |
| [`swa/`](swa/) | `staticwebapp.config.json`: 404 page, trailing slashes, caching | not Terraform; the workflow uploads it |

## Ideas in one paragraph each

- **Terraform state** is Terraform's record of what it created. It lives in an Azure storage
  container, so any laptop sees the same record, and it's reached with your Entra (Azure AD)
  sign-in. Storage keys are switched off, so there is no key to leak.
- **OIDC sign-in.** The workflow never holds an Azure password. Each job asks GitHub for a
  short-lived token that says "repo timgriffin-dev/portfolio-site, environment production" (or
  `preview`). Azure has a *federated credential* on the managed identity `id-portfolio-deploy`
  that trusts exactly those two subjects, and swaps the token for a short Azure one.
- **Least privilege.** That identity has one custom role, on the static web app alone: read it,
  and list its deployment token. The workflow fetches the token at run time, masks it in the
  logs, and hands it to the deploy action. Even a stolen token can't touch anything else.
- **Cost.** Every resource is on a free tier. `budget.tf` emails at 50% and 100% of a 5-a-month
  budget and at 100% of the forecast. Budgets only warn: they never stop spending.

- **Resource providers.** A subscription has to *register* an Azure service's namespace (such as
  `Microsoft.Storage`) before it can create that kind of resource. Each root's provider block
  lists the namespaces it needs (`resource_providers_to_register`). Terraform registers them when
  it starts, so the first `plan` against a new subscription already does it. Registering is free,
  and a `destroy` never unregisters anything.

## Tools

```bash
scripts/setup-infra-tools.sh   # pinned Terraform 1.17.3 and TFLint 0.66.0, checksum-checked
export PATH="$HOME/.cache/infra-tools/terraform-1.17.3:$PATH"
```

## One-time bootstrap

Run from the repo root on a laptop. Read every `plan` before you type `yes`.

1. Sign in and pick the subscription. azurerm reads the subscription from `ARM_SUBSCRIPTION_ID`,
   so no account id is written into the repo.

   ```bash
   az login
   az account set --subscription "<subscription name or id>"
   export ARM_SUBSCRIPTION_ID="$(az account show --query id -o tsv)"
   export TF_VAR_budget_email="you@example.com"   # where cost alerts go; never committed
   ```

2. Create the state storage with local state:

   ```bash
   terraform -chdir=infra/bootstrap init
   terraform -chdir=infra/bootstrap plan -out=bootstrap.tfplan
   terraform -chdir=infra/bootstrap apply bootstrap.tfplan
   ```

   It grants you *Storage Blob Data Contributor* on the account. Role grants can take a few
   minutes to reach storage, so if the next step says 403, wait and retry.

3. Move the bootstrap's own state into the container it just made. A git-ignored override file
   holds the backend block, so the committed config stays backend-free:

   ```bash
   cat > infra/bootstrap/backend_override.tf <<'HCL'
   terraform {
     backend "azurerm" {
       resource_group_name  = "rg-portfolio-tfstate"
       storage_account_name = "sttgportfoliotfstate"
       container_name       = "tfstate"
       key                  = "bootstrap.tfstate"
       use_azuread_auth     = true
     }
   }
   HCL
   terraform -chdir=infra/bootstrap init -migrate-state
   rm infra/bootstrap/terraform.tfstate infra/bootstrap/terraform.tfstate.backup
   ```

   Keep `backend_override.tf` on the laptop (it's git-ignored). On another machine, write it again
   before touching the bootstrap.

4. Create the site's resources (static web app, identity, role, budget):

   ```bash
   terraform -chdir=infra init
   terraform -chdir=infra plan -out=site.tfplan
   terraform -chdir=infra apply site.tfplan
   terraform -chdir=infra output
   ```

5. Point GitHub at them. The three IDs are secrets so GitHub masks them in the public logs,
   though none of them grants access alone. The `SWA_*` values are variables: the jobs' `if`
   needs one, and none of them is private. Each ID is piped in, so it never sits in the command
   line or the shell history.

   ```bash
   R=timgriffin-dev/portfolio-site
   terraform -chdir=infra output -raw client_id       | gh secret set AZURE_CLIENT_ID       -R $R
   terraform -chdir=infra output -raw tenant_id       | gh secret set AZURE_TENANT_ID       -R $R
   terraform -chdir=infra output -raw subscription_id | gh secret set AZURE_SUBSCRIPTION_ID -R $R
   gh variable set SWA_NAME              -R $R --body "$(terraform -chdir=infra output -raw static_web_app_name)"
   gh variable set SWA_RESOURCE_GROUP    -R $R --body "$(terraform -chdir=infra output -raw resource_group_name)"
   gh variable set SWA_HOSTNAME          -R $R --body "$(terraform -chdir=infra output -raw default_hostname)"
   ```

   Then let only `main` deploy to `production` (the `preview` environment appears on the first PR run):

   ```bash
   gh api -X PUT repos/$R/environments/production --input - <<'JSON'
   {"deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}
   JSON
   gh api -X POST repos/$R/environments/production/deployment-branch-policies -f name=main -f type=branch
   ```

## Deploys

[`.github/workflows/azure-static-web-apps.yml`](../.github/workflows/azure-static-web-apps.yml) does it all:

- **Push to `main`** builds with `npm ci && npm run build`, signs in as `production`, and uploads
  `dist/` (plus `api/` and `swa/staticwebapp.config.json`). Azure doesn't rebuild it
  (`skip_app_build`), so what's served is exactly what the evals checked.
- **A pull request** from this repo gets its own preview URL, posted on the PR. Closing the PR
  deletes it. The Free plan keeps 3 previews at once.
- **Forks** and runs before step 5 above skip the Azure jobs and stay green.

Infra changes don't run in CI: edit the `.tf` files, open a PR, and after it merges run
`terraform -chdir=infra plan` and `apply` from a laptop.

## Cutover

Moves `timgriffin.dev` and `www.timgriffin.dev` from Vercel to Azure. Every record is
**DNS only** (grey cloud in Cloudflare). Proxying would hide the app from Azure's certificate checks.

1. Check today's records match the rollback table below, then lower the TTL of both to **300**
   (5 minutes) and wait out the old TTL.
2. Add the apex domain: `terraform -chdir=infra apply -var custom_domains_enabled=true`.
   Then add the TXT record with `terraform -chdir=infra output -raw apex_validation_token`.
3. Once Azure shows the apex as validated, replace `A @` and `CNAME www` with the CNAMEs below
   (Cloudflare flattens a CNAME at `@`).
4. Add www, which validates through its CNAME:
   `terraform -chdir=infra apply -var custom_domains_enabled=true -var www_domain_enabled=true`.
   Azure then issues both certificates (it can take up to an hour).
5. Run the live evals: `--file evals/live.toml --only E233 E235`.

| Type | Name | Value | Proxy |
|------|------|-------|-------|
| TXT | @ | the apex validation token from `terraform -chdir=infra output -raw apex_validation_token` | DNS only |
| CNAME | @ | the default hostname from `terraform -chdir=infra output -raw default_hostname` | DNS only |
| CNAME | www | the default hostname from `terraform -chdir=infra output -raw default_hostname` | DNS only |

After cutover, set `custom_domains_enabled = true` and `www_domain_enabled = true` in a
git-ignored `terraform.tfvars`, so later applies keep the domains.

## Rollback to Vercel

Vercel stays connected and keeps deploying `main`, so going back is one DNS edit: put these
records back in Cloudflare (as they were on 2026-12-09, read with `dig`), each DNS only. With the
TTL at 300, visitors move back within about 5 minutes. Vercel redirects www to the apex (307).

| Type | Name | Value | Proxy |
|------|------|-------|-------|
| A | @ | 216.198.79.1 | DNS only |
| CNAME | www | timgriffin.dev | DNS only |
