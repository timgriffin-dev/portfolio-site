# Hosting (control fixture for evals/azure.mjs runbook, spec 023)

## One-time bootstrap

1. `az login`, then `az account set --subscription <id>`.
2. `terraform -chdir=infra/bootstrap init` and `terraform -chdir=infra/bootstrap apply`.
3. `terraform -chdir=infra/bootstrap init -migrate-state` to move the bootstrap's own state into the backend.
4. `terraform -chdir=infra init` and `terraform -chdir=infra apply`.

## Deploys

Every push to main deploys production; every PR gets a preview, removed when it closes.

## Cutover

Set TTL to 300 first. Every record is DNS only (grey cloud).

| Type | Name | Value | Proxy |
|------|------|-------|-------|
| TXT | @ | the apex validation token from `terraform -chdir=infra output` | DNS only |
| CNAME | @ | the default hostname from `terraform -chdir=infra output` | DNS only |
| CNAME | www | the default hostname from `terraform -chdir=infra output` | DNS only |

## Rollback to Vercel

Put these records back in Cloudflare (as they were on 2026-12-09):

| Type | Name | Value | Proxy |
|------|------|-------|-------|
| A | @ | 216.198.79.1 | DNS only |
| CNAME | www | timgriffin.dev | DNS only |
