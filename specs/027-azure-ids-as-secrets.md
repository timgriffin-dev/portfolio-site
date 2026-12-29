# 027: Deploy reads the Azure sign-in IDs from secrets, so public logs hide them

**Status:** approved by Tim on 2026-12-28 ("approve portfolio-site #1 impact medium miss low")
**Progress:** 1 of 2 phases done
**Risk** (set by Tim on approval, 2026-12-28):
- How bad if it's wrong? **medium**: a broken workflow stops every deploy from the new public repo until it's fixed (the live site keeps serving its last deploy), and a leak would put the three IDs in public logs. The IDs aren't credentials (OIDC trusts only this repo's two environments), so a leak exposes account details, not access.
- How likely are the evals to miss a mistake? **low**: E224 reads the workflow itself and catches 17 planted mistakes, and the real proof is cheap and certain: this item's own PR runs a preview deploy with the secrets, and lead checks that run's log for the three values (G1) before the merge deploys production (G2).

## Goal

timgriffin-dev/portfolio-site went public on 2026-12-20 as a fresh one-commit repo (spec 026), and its Actions logs are public. The deploy's `azure/login` step reads the client, tenant and subscription IDs from repo **variables**, and GitHub prints variables in plain text: the old deploy logs showed all three. Tim decided on 2026-12-20 to store the three IDs as **secrets** instead, so GitHub masks them as `***` in every log. Lead has already stored the three secrets in this repo (`AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`) and copied `SWA_NAME`, `SWA_RESOURCE_GROUP` and `SWA_HOSTNAME` as repo variables. The `AZURE_*` variables are deliberately not set, so today the deploy jobs skip.

This is the new repo's first item, and its merged PR is what proves deploys work from the new repo (spec 026's G4).

## Scope

1. **`.github/workflows/azure-static-web-apps.yml`**
   - Both `azure/login` steps (in `deploy` and `close`) read `client-id: ${{ secrets.AZURE_CLIENT_ID }}`, `tenant-id: ${{ secrets.AZURE_TENANT_ID }}` and `subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}`. Nothing else in the workflow names those three secrets (no `env`, `run` or comment), and nothing reads `vars.AZURE_*`.
   - Both jobs' `if` starts with `vars.SWA_NAME != ''` in place of `vars.AZURE_CLIENT_ID != ''`. A job-level `if` can't read secrets, so the jobs skip on a repo variable they use themselves. The fork guard and the rest of each `if` stay as they are.
   - The header comment says the three sign-in IDs are stored as secrets only so GitHub masks them in the public logs (none of them grants access alone; OIDC is still the only sign-in), and that the jobs skip until `SWA_NAME` is set. It no longer says "No Azure secret is stored anywhere".
   - Nothing else changes: same actions and pins, same steps, same permissions and environments.
2. **`infra/README.md`**
   - The intro no longer says GitHub Actions deploys "with no stored secrets"; it says no stored *credentials* (or equivalent), and that the three IDs are secrets only for masking.
   - Step 5 ("Point GitHub at them") sets the three IDs as secrets, piped so the value never appears in the command line or shell history: `terraform -chdir=infra output -raw client_id | gh secret set AZURE_CLIENT_ID -R $R` (and `tenant_id`, `subscription_id`). The three `SWA_*` lines stay `gh variable set`. The sentence "These are **variables**, not secrets" goes; in its place, one or two sentences: the IDs are secrets so GitHub masks them in the public logs, though none of them grants access alone; the `SWA_*` values are variables because the jobs' `if` needs one and none of them is private.
   - "Forks and runs before step 5" stays true as written.
3. **`infra/outputs.tf`**: the descriptions of `client_id`, `tenant_id` and `subscription_id` start `Repo secret AZURE_CLIENT_ID` (and so on), with a few words on why, such as `Repo secret AZURE_CLIENT_ID: the deploy identity, stored as a secret so logs mask it (it grants no access alone).` Values and the other outputs are unchanged.
4. **`infra/main.tf`**: its header comment's "(no stored secrets)" becomes "(no stored credentials)" or equivalent. Comment only.
5. **The evals** (written with this spec, already on this branch):
   - `evals/azure.mjs`: `checkWorkflow` and the `workflow` mode (E224) rewritten for the new rules, with 17 planted mistakes; `evals/fixtures/azure/workflow-good.yml` reads the IDs from secrets and skips on `vars.SWA_NAME`.
   - `evals/azure.mjs` `untouched` (E236) gets a `DELIBERATE` list: this spec may change E224, the fixture, and only the `checkWorkflow`, `workflow` and `untouched` regions of `evals/azure.mjs`, and only until this spec's file is on `main`.
   - `evals/azure-ids.mjs` (new): `docs` (E263) and `no-ids` (E264).
   - `evals/evals.toml`: E224's checks text and public name, E263 and E264 at the end; `api/src/public-names.json` rewritten by `npm run checks -- --write-names`.

## Out of scope

- **Any change in Azure or Terraform state.** No apply: only output descriptions and a comment change. The OIDC trust, the identity and its role are untouched.
- **Marking the three outputs `sensitive`.** `terraform output` would hide them on the laptop's screen, but that screen isn't public, and it adds an apply for no gain in the logs.
- **Environment secrets instead of repo secrets.** Lead stored repo secrets; environment-scoped ones would add nothing here, since the IDs aren't credentials and both jobs that read them are in an environment anyway.
- **The archive's variables and old logs.** `portfolio-site-archive` is private; its logs aren't public.
- **Setting or deleting any secret or variable.** Lead did that before this item; G2 only checks there's no `AZURE_*` variable left.
- **Printing the IDs anywhere.** No eval, gate or doc shows a value; G1 prints counts only.

## Done when

| ID | Checks | Run | Passes when | Fails today? |
|----|--------|-----|-------------|--------------|
| E224 | Workflow lint, rewritten | `npm ci --no-audit --no-fund --silent && node evals/azure.mjs workflow` | Exit 0: no stored secret but `GITHUB_TOKEN` and the three IDs; each `azure/login` reads `client-id`, `tenant-id`, `subscription-id` from exactly `secrets.AZURE_CLIENT_ID`, `secrets.AZURE_TENANT_ID`, `secrets.AZURE_SUBSCRIPTION_ID`, and the workflow uses those secrets nowhere else; no `vars.AZURE_*`; no `creds`, client secret or `password`; each Azure job's `if` has `vars.SWA_NAME != ''`, reads no secret and keeps the fork guard; plus every earlier rule (OIDC with `id-token: write`, environments, the deploy token fetched by `az` and masked, SHA pins, no `pull_request_target`, deploys main, previews and closes PRs). Controls: the good fixture passes; 17 planted mistakes are each caught, among them an ID from a variable, swapped IDs, another stored secret, an indexed `secrets[...]`, a sign-in secret in a step's `env`, a skip on the old variable, a skip on a secret, no skip, creds JSON and a client secret | yes: 9 problems on today's workflow: reads an ID from a repo variable; in `deploy` and `close`, each of the three inputs "is not the secret" and "doesn't skip while vars.SWA_NAME is unset" (controls all pass) |
| E263 | The hosting notes say the IDs are secrets | `node evals/azure-ids.mjs docs` | Exit 0: `infra/README.md` pipes each of the three outputs into `gh secret set` for its ID, sets no ID with `gh variable set`, still sets the three `SWA_*` variables, has a sentence tying the secrets to masking, and no longer says "These are **variables**, not secrets"; each ID's description in `infra/outputs.tf` starts `Repo secret AZURE_…` and none says `Repo variable AZURE_`; the workflow's header comment ties the secrets to masking and no longer says "No Azure secret is stored anywhere"; none of `infra/README.md`, `infra/main.tf`, `infra/outputs.tf` and the workflow says "no stored secrets". Controls: a good sample passes; the old wording fails on all 9 kinds of rule; one wrong secret name is caught on its own; the four real files were read | yes: 17 problems on today's files: the three pipes missing, the three IDs still set as variables, the three descriptions, "Repo variable AZURE_" in outputs.tf, no masking sentence in the README or the workflow header, "variables, not secrets", "No Azure secret is stored anywhere", and "no stored secrets" in the README and main.tf (controls all pass) |
| E236 | Guard: earlier evals unchanged on hosting branches | `npm ci --no-audit --no-fund --silent && node evals/azure.mjs untouched` | Exit 0 on the build branch, which changes hosting files: every earlier eval and eval file is unchanged except what `DELIBERATE` lists for this spec (E224 still present, the fixture, and `evals/azure.mjs` only inside `checkWorkflow`, `workflow` and `untouched`). Controls (new): a change inside an allowed region passes, one outside it or in another mode is caught, an entry whose spec is on main or not on the branch allows nothing | no (guard): passes on this branch (no hosting file changed yet), and with `AZURE_UNTOUCHED_ALWAYS=1` it passes only because this spec's file is here (without it, it fails on `evals/azure.mjs` and the fixture, shown in the spec step) |
| E264 | Guard: no ID value in the repo | `node evals/azure-ids.mjs no-ids` | Exit 0: no tracked text file holds a GUID (every Azure ID is one); a hit prints as `path:line`, never the value. Controls: a planted GUID, built from parts, is found at its line; a line without one isn't; at least 100 tracked text files read | no (guard): passes today; it stops a build from pasting a value into the runbook |
| E228, E225, CI | Guards: runbook, build parity, every other check | `node evals/azure.mjs runbook`, `node evals/azure.mjs parity`, the PR's checks (1/6)-(6/6) | All green | no (guard): pass on `main`; not counted |
| G1 (lead) | The preview deploy signs in with secrets and its log hides the IDs | On the build PR: the Azure Static Web Apps run's `deploy` job succeeded and posted a preview URL (E231 in `evals/live.toml`); then, reading each value from the archive's variable into a shell variable without echoing it, `gh run view <run> -R timgriffin-dev/portfolio-site --log \| grep -cF "$v"` for each of the three | All three counts are 0, and the `azure/login` step's log shows `***` where the IDs were. Only counts are printed | not counted: needs the PR's live run |
| G2 (lead) | Production deploys from the new repo | After the merge (lead's merge gate): the push run on `main`; `gh variable list -R timgriffin-dev/portfolio-site` | E230 passes (main's push deployed and the hostname serves the local build); the push run's log passes G1's count check; closing the PR removed its preview (E231); no `AZURE_*` variable is listed | not counted: after the merge |

**Baseline run:** https://github.com/timgriffin-dev/portfolio-site/actions/runs/52619038602 (E224 and E263 failing first on GitHub's machines at 085a066, the commit that added them: the Checks workflow run by hand with `baseline` and `only: E224 E263`, which succeeds only if every check fails; run on 2026-12-29 during the build, since the spec step recorded only a laptop run). Before that, the laptop: harness runner, `--baseline --only E224 E263` at 085a066 on `spec/1-azure-ids-as-secrets`, 2026-12-20: "0 of 2 passed, every eval fails before the work", each failing as recorded above. The same commit, run normally: E236, E264, E228 and E200 pass.

Every counted eval was also shown passing against a throwaway prototype of the work (the workflow, README, outputs and main.tf changed as in Scope, in a scratch worktree), with E236 run there on a branch that changes hosting files, so the evals are satisfiable as written. The prototype was then removed.

## Phases

| # | What | Evals it moves to passing |
|---|------|---------------------------|
| 1 | The workflow (scope 1), `infra/README.md` (2), `infra/outputs.tf` (3), the `infra/main.tf` comment (4). One commit. E236, E264, E228 and E225 still pass | E224, E263 |
| 2 | Open the PR (it closes portfolio-site #1). Its first push runs a preview deploy with the secrets: lead runs G1 on it. Lead merges through its own gate; then G2 | G1, G2 |

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Where the IDs live | Repo secrets `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | Tim, 2026-12-20: hide the three IDs from the now-public logs by storing them as secrets. GitHub masks a secret's value in every log line; it never masks a variable. Lead has already stored them under these names |
| What the jobs skip on | `vars.SWA_NAME != ''` | A job-level `if` can't read the `secrets` context (GitHub rejects the workflow). `SWA_NAME` is set (lead copied it), private-free, and the token step needs it anyway, so a job with no `SWA_NAME` couldn't deploy. With it set, the build PR's first push deploys a preview: the proof this item exists for |
| Only stored secrets allowed | `GITHUB_TOKEN` and exactly the three IDs, the IDs only as `azure/login` inputs | Keeps spec 023's rule (no credential is ever stored) while allowing the masking; a secret used in `env` or `run` could leak into other tools' output, and the lint counts uses so none slips in |
| Runbook command form | `terraform … output -raw X \| gh secret set NAME -R $R` | `gh secret set` reads the value from stdin, so it never sits in the command line, the shell history or a screenshot of the terminal |
| E224: rewrite or retire | Rewrite in place, same ID and run line | It is the same check (the workflow lint) with one rule changed; a new ID would leave E224 failing or removed, which E236 flags anyway |
| How E236 lets this through | A `DELIBERATE` list in `untouched`, naming this spec, E224, the fixture, and three regions of `evals/azure.mjs`; it counts only while the spec is on the branch and not on `main` | The guard keeps its point (no hosting branch quietly loosens an earlier check) while this spec changes one check on purpose. Regions mean the rest of `evals/azure.mjs` must stay byte-for-byte; the entry dies on merge, so no later branch inherits it. Retiring E236 instead was the other option: its job (judging the move off Vercel) is done, but it still guards every hosting branch, so it stays |
| A guard on ID values | E264: no GUID in any tracked text file | The IDs are GUIDs; the runbook is where someone would paste one by hand. No file has one today |
| Spec number 027, evals E263-E264 | Next after 026 on `origin/main`; E263 is the first free ID above E262 | E260 is unused but sits inside spec 026's block, so it's left alone |

## Open questions

| Question | Blocking? | Lean | Confidence | Impact if wrong |
|----------|-----------|------|------------|-----------------|
| Should the build PR's preview deploy run at all, now that the jobs skip on `SWA_NAME` (already set)? | No | Yes: it's the first proof deploys work from the new repo, and it runs only for this repo's own branches | high | Low: if lead wants it later, unsetting `SWA_NAME` skips both jobs again |
| Mark the three Terraform outputs `sensitive`? | No | No (out of scope): the laptop screen isn't public, and it needs an apply | medium | Low: a later item can add it |
