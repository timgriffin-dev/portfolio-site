// Evals for spec 023: hosting on Azure Static Web Apps, with infrastructure in Terraform.
// Offline parts (evals/evals.toml, E220-E229 and the E236 guard):
//   fmt, validate, tflint, infra, budget, providers, workflow, parity, swa-config, api, runbook, untouched
// Live parts (evals/live.toml, E230-E235; only after Tim's gates, see the spec):
//   live-main, live-preview, live-headers, live-domain, live-rollback, live-lighthouse
// Every part checks its own checker on a control first, so an empty or broken search can't pass.
// Tools: Terraform and TFLint from scripts/setup-infra-tools.sh (~/.cache/infra-tools).
// Scratch files go under ~/.cache/portfolio-azure, never /tmp.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { promises as dns } from "node:dns";
import tls from "node:tls";
import YAML from "yaml";

const MODE = process.argv[2];
const ROOT = process.cwd();
const REPO = process.env.HARNESS_PROJECT_DIR || ROOT; // the git checkout (eval copies have no .git)
const CACHE = join(homedir(), ".cache", "portfolio-azure");
const TOOLS = join(homedir(), ".cache", "infra-tools");
const FIX = join(ROOT, "evals", "fixtures", "azure");
const SLUG = "timgriffin-dev/portfolio-site";
const DOMAIN = "timgriffin.dev";
// Jobs that declare a GitHub environment get a token whose subject names it, so trust is per environment;
// GitHub never issues one to fork PRs, and the production environment only accepts main.
const SUBJECTS = [`repo:${SLUG}:environment:production`, `repo:${SLUG}:environment:preview`];
const ROOTS = ["infra/bootstrap", "infra"]; // the two Terraform roots
mkdirSync(CACHE, { recursive: true });

const problems = [];
const fail = (m) => problems.push(m);
const finish = () => {
  if (problems.length) {
    for (const p of problems) console.error(`FAIL ${MODE}: ${p}`);
    process.exit(1);
  }
  console.log(`PASS ${MODE}`);
};
const scratch = (name) => mkdtempSync(join(CACHE, `${name}-`));
const run = (cmd, args, opts = {}) =>
  spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 << 20, ...opts });
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

// ---------- tools ----------
function tool(name) {
  const script = join(ROOT, "scripts", "setup-infra-tools.sh");
  if (!existsSync(script)) throw new Error("scripts/setup-infra-tools.sh is missing");
  const out = run("bash", [script]);
  if (out.status !== 0) throw new Error(`setup-infra-tools.sh failed: ${out.stderr}`);
  const path = out.stdout.trim().split("\n").find((l) => l.endsWith(`/${name}`));
  if (!path || !existsSync(path)) throw new Error(`${name} not installed`);
  return path;
}
const tfEnv = (key) => ({
  ...process.env,
  TF_IN_AUTOMATION: "1",
  TF_INPUT: "0",
  TF_DATA_DIR: join(CACHE, "tfdata", key.replace(/[^\w]/g, "_")),
  TF_PLUGIN_CACHE_DIR: (mkdirSync(join(CACHE, "tf-plugins"), { recursive: true }), join(CACHE, "tf-plugins")),
});
const tfFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".tf")) : []);
function needRoots() {
  const missing = ROOTS.filter((r) => !tfFiles(join(ROOT, r)).length);
  for (const r of missing) fail(`${r}/ has no .tf files`);
  return missing.length === 0;
}

// ---------- HCL (text-level; enough for the attributes the spec pins) ----------
function blocks(text, kind, type) {
  // Returns [{name, body}] for `<kind> "<type>" "<name>" {` ... matching brace.
  const out = [];
  const re = new RegExp(`(^|\\n)\\s*${kind}\\s+"${type}"\\s+"([^"]+)"\\s*\\{`, "g");
  let m;
  while ((m = re.exec(text))) {
    let depth = 1, i = re.lastIndex;
    for (; i < text.length && depth; i++) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
    out.push({ name: m[2], body: text.slice(re.lastIndex, i - 1) });
  }
  return out;
}
const attr = (body, key) => {
  const m = body.match(new RegExp(`(^|\\n)\\s*${key}\\s*=\\s*(.+)`));
  return m ? m[2].trim().replace(/^"(.*)"$/, "$1") : undefined;
};
const readTf = (dir, recurse) =>
  existsSync(dir)
    ? (recurse ? files(dir) : readdirSync(dir).map((f) => join(dir, f)))
        .filter((f) => f.endsWith(".tf") && !f.includes(`${"/"}.terraform/`))
        .map((f) => readFileSync(f, "utf8"))
        .join("\n")
    : "";
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"])(#|\/\/).*$/gm, "$1");

function checkInfra(main, boot) {
  const out = [];
  const m = stripComments(main), b = stripComments(boot);
  const swa = blocks(m, "resource", "azurerm_static_web_app");
  if (swa.length !== 1) out.push(`expected one azurerm_static_web_app, found ${swa.length}`);
  for (const s of swa) {
    if (attr(s.body, "sku_tier") !== "Free") out.push("static web app sku_tier is not Free");
    if (attr(s.body, "sku_size") !== "Free") out.push("static web app sku_size is not Free");
  }
  const backend = m.match(/backend\s+"azurerm"\s*\{([^}]*)\}/);
  if (!backend) out.push('infra/ has no backend "azurerm"');
  else if (attr(backend[1], "use_azuread_auth") !== "true") out.push("backend does not set use_azuread_auth = true");
  if (/backend\s+"/.test(b)) out.push("bootstrap must keep local state until it migrates (no backend block)");
  for (const [where, t] of [["infra", m], ["bootstrap", b]])
    for (const k of ["access_key", "sas_token", "client_secret", "client_certificate_password", "api_key"])
      if (new RegExp(`\\b${k}\\b`).test(t)) out.push(`${where} mentions ${k}`);
  // OIDC: a user-assigned identity trusted for exactly main and pull_request.
  if (!blocks(m, "resource", "azurerm_user_assigned_identity").length) out.push("no azurerm_user_assigned_identity");
  const creds = blocks(m, "resource", "azurerm_federated_identity_credential");
  const subjects = creds.map((c) => attr(c.body, "subject")).sort();
  if (JSON.stringify(subjects) !== JSON.stringify([...SUBJECTS].sort()))
    out.push(`federated subjects are ${JSON.stringify(subjects)}, want ${JSON.stringify(SUBJECTS)}`);
  for (const c of creds) {
    if (attr(c.body, "issuer") !== "https://token.actions.githubusercontent.com") out.push(`${c.name}: wrong issuer`);
    if (!/api:\/\/AzureADTokenExchange/.test(attr(c.body, "audience") ?? "")) out.push(`${c.name}: wrong audience`);
  }
  // Least privilege: a custom role on the static web app only.
  const roles = blocks(m, "resource", "azurerm_role_definition");
  const assigns = blocks(m, "resource", "azurerm_role_assignment");
  if (!assigns.length) out.push("no azurerm_role_assignment for the deploy identity");
  for (const a of assigns) {
    if (!/^azurerm_static_web_app\.\w+\.id$/.test(attr(a.body, "scope") ?? ""))
      out.push(`role assignment ${a.name} is not scoped to the static web app`);
    if (attr(a.body, "role_definition_name")) out.push(`role assignment ${a.name} uses a built-in role`);
  }
  const want = ["Microsoft.Web/staticSites/listSecrets/action", "Microsoft.Web/staticSites/read"];
  if (roles.length !== 1) out.push(`expected one custom azurerm_role_definition, found ${roles.length}`);
  for (const r of roles) {
    const acts = [...(r.body.match(/actions\s*=\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort();
    if (JSON.stringify(acts) !== JSON.stringify(want)) out.push(`custom role allows ${JSON.stringify(acts)}, want ${JSON.stringify(want)}`);
  }
  // Custom domains: apex by TXT token (it can't be CNAME-validated), www by CNAME.
  const doms = Object.fromEntries(
    blocks(m, "resource", "azurerm_static_web_app_custom_domain").map((d) => [attr(d.body, "domain_name"), attr(d.body, "validation_type")]),
  );
  if (doms[DOMAIN] !== "dns-txt-token") out.push(`${DOMAIN} custom domain missing or not dns-txt-token`);
  if (doms[`www.${DOMAIN}`] !== "cname-delegation") out.push(`www.${DOMAIN} custom domain missing or not cname-delegation`);
  // State storage: private, Entra-only, versioned.
  const sa = blocks(b, "resource", "azurerm_storage_account");
  if (sa.length !== 1) out.push(`bootstrap: expected one azurerm_storage_account, found ${sa.length}`);
  for (const s of sa) {
    const want2 = {
      shared_access_key_enabled: "false", min_tls_version: "TLS1_2", https_traffic_only_enabled: "true",
      allow_nested_items_to_be_public: "false",
    };
    for (const [k, v] of Object.entries(want2)) if (attr(s.body, k) !== v) out.push(`bootstrap storage: ${k} should be ${v}`);
    if (!/versioning_enabled\s*=\s*true/.test(s.body)) out.push("bootstrap storage: blob versioning is off");
  }
  const cont = blocks(b, "resource", "azurerm_storage_container");
  if (!cont.some((c) => attr(c.body, "container_access_type") === "private")) out.push("bootstrap: no private state container");
  for (const r of [...sa, ...cont]) if (!/prevent_destroy\s*=\s*true/.test(r.body)) out.push(`bootstrap: ${r.name} lacks prevent_destroy`);
  return out;
}

// ---------- budget ----------
// Azure budgets only alert; they never stop spending. The alerts are the early warning on a free account.
const BUDGET_MAX = 10; // USD a month: anything higher isn't "low"
const WANT_ALERTS = ["50/Actual", "100/Actual", "100/Forecasted"];
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
function variable(text, name) {
  // `variable "<name>" {` has one label, unlike resources.
  const m = new RegExp(`(^|\\n)\\s*variable\\s+"${name}"\\s*\\{`).exec(text);
  if (!m) return undefined;
  let depth = 1, i = m.index + m[0].length;
  const start = i;
  for (; i < text.length && depth; i++) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
  return text.slice(start, i - 1);
}
function checkBudget(main, boot) {
  const out = [];
  const m = stripComments(main);
  const budgets = [
    ...blocks(m, "resource", "azurerm_consumption_budget_subscription"),
    ...blocks(m, "resource", "azurerm_consumption_budget_resource_group"),
  ];
  if (budgets.length !== 1) return [`expected one consumption budget, found ${budgets.length}`];
  const b = budgets[0];
  if (attr(b.body, "time_grain") !== "Monthly") out.push("budget time_grain should be Monthly");
  const amt = attr(b.body, "amount") ?? "";
  const v = amt.match(/^var\.(\w+)$/);
  const amount = v ? Number(attr(variable(m, v[1]) ?? "", "default")) : Number(amt);
  if (!(amount > 0 && amount <= BUDGET_MAX)) out.push(`budget amount ${amt} (${amount}) should be a low figure, 1-${BUDGET_MAX} a month`);
  const notes = [...b.body.matchAll(/notification\s*\{([^}]*)\}/g)].map((n) => n[1]);
  const got = notes.map((n) => `${attr(n, "threshold")}/${attr(n, "threshold_type") ?? "Actual"}`).sort();
  if (JSON.stringify(got) !== JSON.stringify([...WANT_ALERTS].sort())) out.push(`budget alerts are ${JSON.stringify(got)}, want ${JSON.stringify(WANT_ALERTS)}`);
  for (const n of notes) {
    if (attr(n, "enabled") === "false") out.push("a budget alert is disabled");
    const to = n.match(/contact_emails\s*=\s*\[([^\]]*)\]/)?.[1]?.trim() ?? "";
    const tv = to.match(/^var\.(\w+)$/);
    if (!tv) { out.push(`budget alert emails go to ${to || "nobody"}, want one variable`); continue; }
    const decl = variable(m, tv[1]);
    if (decl === undefined) out.push(`variable ${tv[1]} isn't declared`);
    else if (attr(decl, "default") !== undefined) out.push(`variable ${tv[1]} has a default: the email must be passed in`);
  }
  for (const [where, text] of [["infra", main], ["bootstrap", boot]])
    if (EMAIL.test(text.replace(/api:\/\/AzureADTokenExchange/g, ""))) out.push(`${where} has an email address in it`);
  return out;
}

// ---------- workflows ----------
// The hosting files: Terraform and the deploy workflow. Other workflows (checks.yml, which runs the
// evals in CI, spec 022) aren't hosting, so a branch that adds one isn't held to "no byte changes".
const HOSTING = ["infra/", ".github/workflows/azure-static-web-apps.yml"];
const SHA_PIN = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/;
function checkWorkflow(text, name) {
  // The three Azure sign-in IDs are stored secrets (spec 027), so GitHub masks them in the public
  // Actions logs. They are the only stored secrets besides GITHUB_TOKEN, and only azure/login reads them.
  const SIGN_IN = { "client-id": "AZURE_CLIENT_ID", "tenant-id": "AZURE_TENANT_ID", "subscription-id": "AZURE_SUBSCRIPTION_ID" };
  const out = [];
  let wf;
  try { wf = YAML.parse(text); } catch (e) { return [`${name}: not YAML (${e.message})`]; }
  const allowed = new Set(["GITHUB_TOKEN", ...Object.values(SIGN_IN)]);
  for (const m of text.matchAll(/secrets(?:\.([A-Za-z_]\w*)|\[)/g))
    if (!allowed.has(m[1])) out.push(`${name}: uses stored secret ${m[0]}`);
  for (const k of ["creds", "client-secret", "client_secret", "AZURE_CREDENTIALS", "ARM_CLIENT_SECRET", "ARM_ACCESS_KEY", "password"])
    if (new RegExp(`(^|[^\\w-])${k}\\s*:`, "im").test(text)) out.push(`${name}: has a ${k} key`);
  if (/vars\.AZURE_/.test(text)) out.push(`${name}: reads an Azure sign-in ID from a repo variable (logs print variables in plain text)`);
  const on = wf?.on ?? wf?.true ?? {};
  if (on.pull_request_target !== undefined) out.push(`${name}: pull_request_target runs fork code with this repo's identity`);
  if (/permissions:\s*write-all/.test(text)) out.push(`${name}: permissions write-all`);
  if (!wf?.permissions) out.push(`${name}: no top-level permissions`);
  let loginUses = 0;
  for (const [jid, job] of Object.entries(wf?.jobs ?? {})) {
    const steps = job.steps ?? [];
    for (const s of steps)
      if (s.uses && !s.uses.startsWith("./") && !s.uses.startsWith("docker://") && !SHA_PIN.test(s.uses))
        out.push(`${name}/${jid}: action not pinned to a commit: ${s.uses}`);
    const logins = steps.filter((s) => /^azure\/login@/i.test(s.uses ?? ""));
    if (logins.length) {
      if (job.permissions?.["id-token"] !== "write") out.push(`${name}/${jid}: azure/login without id-token: write`);
      if (!job.environment) out.push(`${name}/${jid}: signs in to Azure outside a GitHub environment (the identity trusts environments only)`);
      for (const l of logins)
        for (const [k, s] of Object.entries(SIGN_IN)) {
          if (new RegExp(`^\\$\\{\\{\\s*secrets\\.${s}\\s*\\}\\}$`).test(String(l.with?.[k] ?? ""))) loginUses++;
          else out.push(`${name}/${jid}: azure/login ${k} is not the secret ${s}`);
        }
      const cond = String(job.if ?? "");
      // A job-level if can't read secrets, so the job skips on a repo variable it uses itself.
      if (!/vars\.SWA_NAME\s*!=\s*''/.test(cond)) out.push(`${name}/${jid}: doesn't skip while vars.SWA_NAME is unset`);
      if (/secrets\./.test(cond)) out.push(`${name}/${jid}: the job's if reads a secret (GitHub can't, at job level)`);
      if (on.pull_request !== undefined && !/head\.repo\.full_name\s*==\s*github\.repository/.test(cond))
        out.push(`${name}/${jid}: no fork guard on a job that signs in to Azure`);
    }
    for (const d of steps.filter((s) => /^azure\/static-web-apps-deploy@/i.test(s.uses ?? ""))) {
      const tok = String(d.with?.azure_static_web_apps_api_token ?? "");
      const m = tok.match(/^\$\{\{\s*steps\.(\w+)\.outputs\.\w+\s*\}\}$/);
      const src = m && steps.find((s) => s.id === m[1]);
      if (!src) out.push(`${name}/${jid}: deploy token is not fetched by an earlier step`);
      else if (!/az staticwebapp secrets list/.test(src.run ?? "") || !/::add-mask::/.test(src.run ?? ""))
        out.push(`${name}/${jid}: deploy token step must fetch with az and mask it`);
      if (!logins.length) out.push(`${name}/${jid}: deploys without azure/login`);
    }
  }
  // Every use of a sign-in secret is one of azure/login's own inputs: none in env, run, if or comments.
  const uses = [...text.matchAll(/secrets\.(AZURE_CLIENT_ID|AZURE_TENANT_ID|AZURE_SUBSCRIPTION_ID)\b/g)].length;
  if (uses !== loginUses) out.push(`${name}: a sign-in secret is used outside azure/login's inputs (${uses} uses, ${loginUses} in azure/login)`);
  return out;
}
function deployInfo(wf) {
  // The upload step and the run steps before it in the same job.
  for (const job of Object.values(wf?.jobs ?? {})) {
    const steps = job.steps ?? [];
    const i = steps.findIndex((s) => /^azure\/static-web-apps-deploy@/i.test(s.uses ?? "") && (s.with?.action ?? "upload") === "upload");
    if (i >= 0) return { job, step: steps[i], before: steps.slice(0, i) };
  }
  return null;
}
function workflowStructure(wf, name) {
  const out = [];
  const on = wf?.on ?? wf?.true ?? {};
  if (!(on.push?.branches ?? []).includes("main")) out.push(`${name}: not triggered by pushes to main`);
  const types = on.pull_request?.types ?? [];
  for (const t of ["opened", "synchronize", "reopened", "closed"]) if (!types.includes(t)) out.push(`${name}: pull_request lacks ${t}`);
  if (!wf?.concurrency) out.push(`${name}: no concurrency group`);
  const d = deployInfo(wf);
  if (!d) return [...out, `${name}: no Azure/static-web-apps-deploy upload step`];
  const w = d.step.with ?? {};
  if (w.skip_app_build !== true) out.push(`${name}: deploy must use skip_app_build: true (upload the build the evals checked)`);
  if (w.app_location !== "dist") out.push(`${name}: app_location should be dist`);
  if (w.api_location !== "api") out.push(`${name}: api_location should be api`);
  if (!w.config_file_location) out.push(`${name}: no config_file_location`);
  if (!d.step.id || !String(d.job.environment?.url ?? "").includes(`steps.${d.step.id}.outputs.static_web_app_url`))
    out.push(`${name}: the deploy job's environment url is not the deploy step's static_web_app_url`);
  const closing = Object.values(wf.jobs).some((j) =>
    (j.steps ?? []).some((s) => /^azure\/static-web-apps-deploy@/i.test(s.uses ?? "") && s.with?.action === "close"));
  if (!closing) out.push(`${name}: no close step to delete a PR's preview`);
  return out;
}
function realWorkflows() {
  const dir = join(ROOT, ".github", "workflows");
  return existsSync(dir) ? readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, readFileSync(join(dir, f), "utf8")]) : [];
}
function deployWorkflow() {
  const hits = realWorkflows().filter(([, t]) => /static-web-apps-deploy@/i.test(t));
  if (hits.length !== 1) { fail(`expected one workflow that deploys to Static Web Apps, found ${hits.length}`); return null; }
  const wf = YAML.parse(hits[0][1]);
  return { name: hits[0][0], wf, ...(deployInfo(wf) ?? {}) };
}

// ---------- build comparison ----------
function manifest(dir) {
  return Object.fromEntries(
    files(dir).map((f) => [relative(dir, f), createHash("sha256").update(readFileSync(f)).digest("hex")]).sort(),
  );
}
function compareDirs(a, b) {
  const ma = manifest(a), mb = manifest(b), diffs = [];
  for (const k of new Set([...Object.keys(ma), ...Object.keys(mb)]))
    if (ma[k] !== mb[k]) diffs.push(!ma[k] ? `only in second: ${k}` : !mb[k] ? `only in first: ${k}` : `differs: ${k}`);
  return diffs;
}
const git = (...a) => execFileSync("git", ["-C", REPO, ...a], { encoding: "utf8" }).trim();
const mergeBase = () => git("merge-base", "HEAD", "origin/main");

// ---------- live helpers ----------
const ghVar = (n) => {
  const r = run("gh", ["variable", "get", n, "-R", SLUG]);
  if (r.status !== 0 || !r.stdout.trim()) throw new Error(`repo variable ${n} is not set (Tim's gate G3)`);
  return r.stdout.trim();
};
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
async function get(url, opts = {}) {
  const r = await fetch(url, { redirect: "manual", ...opts });
  return { status: r.status, headers: r.headers, body: Buffer.from(await r.arrayBuffer()) };
}
const urlPath = (rel) => "/" + rel.replace(/(^|\/)index\.html$/, "$1");
async function serves(host, dist) {
  const out = [];
  for (const [rel, h] of Object.entries(manifest(dist))) {
    if (rel === "404.html") continue;
    const r = await get(`https://${host}${urlPath(rel)}`);
    if (r.status !== 200) out.push(`${urlPath(rel)}: ${r.status}`);
    else if (sha(r.body) !== h) out.push(`${urlPath(rel)}: bytes differ from the local build`);
  }
  return out;
}
// GitHub's environment filter ignores case, so `preview` also returns Vercel's `Preview` deployments
// (and `Production` Azure's `production`). Keep only the exact name, newest first.
const deployments = (env, ref) =>
  JSON.parse(run("gh", ["api", `repos/${SLUG}/deployments?environment=${encodeURIComponent(env)}${ref ? `&sha=${ref}` : ""}&per_page=30`]).stdout || "[]")
    .filter((d) => d.environment === env);
const latestStatus = (id) => JSON.parse(run("gh", ["api", `repos/${SLUG}/deployments/${id}/statuses?per_page=1`]).stdout || "[]")[0];
// The URL a deployment was served at: GitHub marks older deployments in an environment inactive,
// and those newer statuses carry no URL, so take the newest status that has one.
const deployedUrl = (id) =>
  (JSON.parse(run("gh", ["api", `repos/${SLUG}/deployments/${id}/statuses?per_page=30`]).stdout || "[]").find((s) => s.environment_url) ?? {})
    .environment_url;
const isAzure = (url) => { try { return new URL(url).hostname.endsWith(".azurestaticapps.net"); } catch { return false; } };
const VERCEL_BOT = "vercel[bot]";

// ---------- runbook ----------
function section(md, title) {
  const m = md.match(new RegExp(`^## ${title}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m"));
  return m ? m[1] : null;
}
const tableRows = (s) =>
  (s ?? "").split("\n").filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l)).slice(1)
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
function checkRunbook(md) {
  const out = [];
  const boot = section(md, "One-time bootstrap"), cut = section(md, "Cutover"), back = section(md, "Rollback to Vercel");
  if (!boot) out.push("no '## One-time bootstrap' section");
  else for (const s of ["az login", "terraform -chdir=infra/bootstrap apply", "-migrate-state", "terraform -chdir=infra apply"])
    if (!boot.includes(s)) out.push(`bootstrap section lacks \`${s}\``);
  if (!section(md, "Deploys")) out.push("no '## Deploys' section");
  if (!cut) out.push("no '## Cutover' section");
  else {
    const rows = tableRows(cut);
    const has = (t, n) => rows.some((r) => r[0] === t && r[1] === n && /dns only/i.test(r[3] ?? ""));
    for (const [t, n] of [["TXT", "@"], ["CNAME", "@"], ["CNAME", "www"]]) if (!has(t, n)) out.push(`cutover table lacks a DNS-only ${t} ${n} row`);
    if (!/TTL/.test(cut)) out.push("cutover doesn't say to lower the TTL first");
  }
  if (!back) out.push("no '## Rollback to Vercel' section");
  else {
    const rows = tableRows(back);
    if (!rows.length) out.push("rollback has no record table");
    for (const r of rows) if (!r[2] || /[<>]|TODO|TBD/i.test(r[2])) out.push(`rollback row ${r.join(" | ")} has no real value`);
    if (!rows.some((r) => r[1] === "@") || !rows.some((r) => r[1] === "www")) out.push("rollback must list both @ and www");
  }
  return out;
}

// ---------- resource provider registration ----------
// A fresh subscription has most namespaces unregistered, and azurerm 5.x registers none by default,
// so a create fails with MissingSubscriptionRegistration (seen at the bootstrap apply, 2026-12-09).
// Each root must register every namespace its resources need: in the provider block
// (resource_providers_to_register) or with azurerm_resource_provider_registration resources.
const NAMESPACES = [
  [/^azurerm_storage_/, "Microsoft.Storage"],
  [/^azurerm_static_web_app/, "Microsoft.Web"],
  [/^azurerm_(user_assigned_identity|federated_identity_credential)$/, "Microsoft.ManagedIdentity"],
  [/^azurerm_consumption_budget_/, "Microsoft.Consumption"],
];
function providerBlock(text) {
  const m = /(^|\n)\s*provider\s+"azurerm"\s*\{/.exec(text);
  if (!m) return undefined;
  let depth = 1, i = m.index + m[0].length;
  const start = i;
  for (; i < text.length && depth; i++) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
  return text.slice(start, i - 1);
}
function checkProviders(text, where) {
  const out = [];
  const t = stripComments(text);
  const types = [...t.matchAll(/(^|\n)\s*resource\s+"(\w+)"/g)].map((x) => x[2]);
  const need = [...new Set(types.flatMap((ty) => NAMESPACES.filter(([re]) => re.test(ty)).map(([, ns]) => ns)))];
  const prov = providerBlock(t);
  if (prov === undefined) return [`${where}: no provider "azurerm" block`];
  const listed = [...(prov.match(/resource_providers_to_register\s*=\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  const explicit = blocks(t, "resource", "azurerm_resource_provider_registration").map((r) => attr(r.body, "name"));
  if (listed.length && !attr(prov, "resource_provider_registrations"))
    out.push(`${where}: set resource_provider_registrations explicitly, so the provider's default list doesn't decide`);
  for (const ns of need)
    if (!listed.includes(ns) && !explicit.includes(ns)) out.push(`${where}: nothing registers ${ns}, which its resources need`);
  if (!need.length) out.push(`${where}: found no resources that need a namespace (is the map out of date?)`);
  return out;
}

// ---------- parts ----------
const parts = {
  fmt() {
    const tf = tool("terraform");
    const ctl = scratch("fmt");
    writeFileSync(join(ctl, "bad.tf"), 'variable "x" {\ndefault="y"\n}\n');
    if (run(tf, ["fmt", "-check", ctl]).status === 0) fail("control: fmt -check passed a misformatted file");
    writeFileSync(join(ctl, "bad.tf"), 'variable "x" {\n  default = "y"\n}\n');
    if (run(tf, ["fmt", "-check", ctl]).status !== 0) fail("control: fmt -check failed a formatted file");
    rmSync(ctl, { recursive: true, force: true });
    if (!needRoots()) return;
    const r = run(tf, ["fmt", "-check", "-recursive", "-diff", "infra"]);
    if (r.status !== 0) fail(`terraform fmt -check:\n${r.stdout}${r.stderr}`);
  },

  validate() {
    const tf = tool("terraform");
    const ctl = scratch("validate");
    const env = tfEnv("control");
    writeFileSync(join(ctl, "main.tf"), 'resource "terraform_data" "x" {\n  input = 1\n}\n');
    if (run(tf, [`-chdir=${ctl}`, "init", "-backend=false"], { env }).status !== 0) fail("control: init failed on a valid config");
    else if (run(tf, [`-chdir=${ctl}`, "validate"], { env }).status !== 0) fail("control: validate failed a valid config");
    writeFileSync(join(ctl, "main.tf"), 'resource "terraform_data" "x" {\n  not_an_argument = 1\n}\n');
    if (run(tf, [`-chdir=${ctl}`, "validate"], { env }).status === 0) fail("control: validate passed an unknown argument");
    rmSync(ctl, { recursive: true, force: true });
    if (!needRoots()) return;
    for (const r of ROOTS) {
      const dir = join(ROOT, r);
      const text = readTf(dir, false);
      if (!/required_version\s*=/.test(text)) fail(`${r}: no required_version`);
      if (!/source\s*=\s*"hashicorp\/azurerm"[\s\S]{0,200}?version\s*=\s*"~>\s*5\.\d+"/.test(text))
        fail(`${r}: azurerm not pinned to a ~> 5.x version`);
      if (!existsSync(join(dir, ".terraform.lock.hcl"))) { fail(`${r}: .terraform.lock.hcl not committed`); continue; }
      const env2 = tfEnv(r);
      const init = run(tf, [`-chdir=${dir}`, "init", "-backend=false", "-lockfile=readonly"], { env: env2 });
      if (init.status !== 0) { fail(`${r}: init failed:\n${init.stderr}`); continue; }
      const v = run(tf, [`-chdir=${dir}`, "validate", "-json"], { env: env2 });
      const res = JSON.parse(v.stdout || "{}");
      if (!res.valid) fail(`${r}: invalid:\n${(res.diagnostics ?? []).map((d) => d.summary).join("\n")}`);
    }
  },

  tflint() {
    const tl = tool("tflint");
    const env = { ...process.env, TFLINT_PLUGIN_DIR: join(CACHE, "tflint-plugins") };
    const gh = run("gh", ["auth", "token"]);
    if (gh.status === 0) env.GITHUB_TOKEN = gh.stdout.trim(); // plugin download only; avoids API rate limits
    const ctl = scratch("tflint");
    writeFileSync(join(ctl, "main.tf"), 'terraform {\n  required_version = ">= 1.9"\n}\nvariable "x" {\n  type = string\n}\noutput "y" {\n  value = "${var.x}"\n}\n');
    if (run(tl, [`--chdir=${ctl}`], { env }).status === 0) fail("control: tflint passed a deprecated interpolation");
    writeFileSync(join(ctl, "main.tf"), 'terraform {\n  required_version = ">= 1.9"\n}\nvariable "x" {\n  type = string\n}\noutput "y" {\n  value = var.x\n}\n');
    if (run(tl, [`--chdir=${ctl}`], { env }).status !== 0) fail("control: tflint failed a clean config");
    rmSync(ctl, { recursive: true, force: true });
    if (!needRoots()) return;
    const cfg = join(ROOT, "infra", ".tflint.hcl");
    if (!existsSync(cfg)) return fail("infra/.tflint.hcl is missing");
    const c = readFileSync(cfg, "utf8");
    if (!/plugin\s+"azurerm"\s*\{[^}]*enabled\s*=\s*true[^}]*source\s*=\s*"github.com\/terraform-linters\/tflint-ruleset-azurerm"/s.test(c))
      fail("infra/.tflint.hcl doesn't enable the azurerm ruleset");
    if (!/preset\s*=\s*"recommended"/.test(c)) fail('infra/.tflint.hcl doesn\'t use preset = "recommended"');
    const init = run(tl, ["--init", `--config=${cfg}`], { env });
    if (init.status !== 0) return fail(`tflint --init failed:\n${init.stdout}${init.stderr}`);
    for (const r of ROOTS) {
      const res = run(tl, [`--chdir=${join(ROOT, r)}`, `--config=${cfg}`, "--format=compact"], { env });
      if (res.status !== 0) fail(`${r}: tflint:\n${res.stdout}${res.stderr}`);
    }
  },

  providers() {
    const good = 'provider "azurerm" {\n  features {}\n  resource_provider_registrations = "none"\n  resource_providers_to_register  = ["Microsoft.Web", "Microsoft.ManagedIdentity"]\n}\nresource "azurerm_static_web_app" "s" {\n}\nresource "azurerm_user_assigned_identity" "i" {\n}\n';
    if (checkProviders(good, "control").length) fail(`control: the good config fails: ${checkProviders(good, "control").join("; ")}`);
    const viaResource = good.replace(/  resource_provider_registrations[^\n]*\n  resource_providers_to_register[^\n]*\n/, "") +
      'resource "azurerm_resource_provider_registration" "w" {\n  name = "Microsoft.Web"\n}\nresource "azurerm_resource_provider_registration" "m" {\n  name = "Microsoft.ManagedIdentity"\n}\n';
    if (checkProviders(viaResource, "control").length) fail("control: explicit registration resources weren't accepted");
    const muts = [
      ["no registration at all", good.replace(/  resource_provider_registrations[^\n]*\n  resource_providers_to_register[^\n]*\n/, "")],
      ["Microsoft.Web missing", good.replace('"Microsoft.Web", ', "")],
      ["default list left to decide", good.replace(/  resource_provider_registrations[^\n]*\n/, "")],
      ["storage needs Microsoft.Storage", good + 'resource "azurerm_storage_account" "a" {\n}\n'],
    ];
    for (const [label, m] of muts) {
      if (m === good) { fail(`control: mutation '${label}' changed nothing`); continue; }
      if (!checkProviders(m, "m").length) fail(`control: missed a planted mistake (${label})`);
    }
    if (!needRoots()) return;
    for (const r of ROOTS) for (const p of checkProviders(readTf(join(ROOT, r), false), r)) fail(p);
  },

  infra() {
    const gm = readTf(join(FIX, "infra-good"), false), gb = readTf(join(FIX, "infra-good", "bootstrap"), false);
    const good = checkInfra(gm, gb);
    if (good.length) fail(`control: the good fixture fails: ${good.join("; ")}`);
    const muts = [
      ["Free → Standard", gm.replace('sku_tier            = "Free"', 'sku_tier            = "Standard"'), gb],
      ["subscription scope", gm.replace("scope              = azurerm_static_web_app.site.id", "scope              = data.azurerm_subscription.this.id"), gb],
      ["branch subject", gm.replace(":environment:preview\"", ":pull_request\""), gb],
      ["Contributor role", gm.replace("role_definition_id = azurerm_role_definition.swa_deployer.role_definition_resource_id", 'role_definition_name = "Contributor"'), gb],
      ["api_key output", gm + '\noutput "k" {\n  value = azurerm_static_web_app.site.api_key\n}\n', gb],
      ["shared keys on", gm, gb.replace("shared_access_key_enabled       = false", "shared_access_key_enabled       = true")],
      ["key in backend", gm.replace("use_azuread_auth     = true", 'access_key = "x"'), gb],
      ["no prevent_destroy", gm, gb.replace(/  lifecycle \{\n    prevent_destroy = true\n  \}\n/g, "")],
      ["apex by cname", gm.replace('validation_type   = "dns-txt-token"', 'validation_type   = "cname-delegation"'), gb],
    ];
    for (const [label, m, b] of muts) if (!checkInfra(m, b).length) fail(`control: missed a planted mistake (${label})`);
    if (!needRoots()) return;
    for (const p of checkInfra(readTf(join(ROOT, "infra"), false), readTf(join(ROOT, "infra", "bootstrap"), false))) fail(p);
    const gi = existsSync(join(ROOT, ".gitignore")) ? readFileSync(join(ROOT, ".gitignore"), "utf8") : "";
    for (const g of ["*.tfstate", ".terraform/"]) if (!gi.split("\n").some((l) => l.trim().endsWith(g))) fail(`.gitignore lacks ${g}`);
  },

  budget() {
    const gm = readTf(join(FIX, "infra-good"), false), gb = readTf(join(FIX, "infra-good", "bootstrap"), false);
    const good = checkBudget(gm, gb);
    if (good.length) fail(`control: the good fixture fails: ${good.join("; ")}`);
    const muts = [
      ["hardcoded email", gm.replace(/contact_emails = \[var\.budget_email\]/, 'contact_emails = ["someone@example.com"]')],
      ["no forecast alert", gm.replace('threshold_type = "Forecasted"', 'threshold_type = "Actual"')],
      ["80% not 50%", gm.replace("threshold      = 50", "threshold      = 80")],
      ["big amount", gm.replace("default = 5\n", "default = 500\n")],
      ["email default", gm.replace('  sensitive   = true\n', '  sensitive   = true\n  default     = "x"\n')],
      ["no budget", gm.replace(/resource "azurerm_consumption_budget_subscription"/, 'resource "azurerm_resource_group" "nope"')],
    ];
    for (const [label, t] of muts) {
      if (t === gm) { fail(`control: mutation '${label}' changed nothing`); continue; }
      if (!checkBudget(t, gb).length) fail(`control: missed a planted mistake (${label})`);
    }
    if (!needRoots()) return;
    for (const p of checkBudget(readTf(join(ROOT, "infra"), false), readTf(join(ROOT, "infra", "bootstrap"), false))) fail(p);
    const gi = existsSync(join(ROOT, ".gitignore")) ? readFileSync(join(ROOT, ".gitignore"), "utf8") : "";
    if (!gi.split("\n").some((l) => l.trim() === "*.tfvars")) fail(".gitignore lacks *.tfvars (where the alert email may live)");
  },

  workflow() {
    const good = readFileSync(join(FIX, "workflow-good.yml"), "utf8");
    const g = [...checkWorkflow(good, "fixture"), ...workflowStructure(YAML.parse(good), "fixture")];
    if (g.length) fail(`control: the good fixture fails: ${g.join("; ")}`);
    const muts = [
      ["stored deploy token", good.replace("${{ steps.token.outputs.token }}", "${{ secrets.AZURE_STATIC_WEB_APPS_API_TOKEN }}")],
      ["creds JSON", good.replace("client-id: ${{ secrets.AZURE_CLIENT_ID }}", "creds: ${{ secrets.AZURE_CREDENTIALS }}")],
      ["client secret", good.replace("tenant-id: ${{ secrets.AZURE_TENANT_ID }}", "tenant-id: ${{ secrets.AZURE_TENANT_ID }}\n          client-secret: ${{ secrets.AZURE_CLIENT_SECRET }}")],
      ["unpinned action", good.replace("actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1", "actions/checkout@v7")],
      ["pull_request_target", good.replace("  pull_request:\n", "  pull_request_target:\n")],
      ["no id-token", good.replace("      id-token: write\n      pull-requests: write", "      pull-requests: write")],
      ["unmasked token", good.replace('          echo "::add-mask::${token}"\n', "")],
      ["no environment", good.replace("    environment: preview\n", "")],
      ["no fork guard", good.replace(" && github.event.pull_request.head.repo.full_name == github.repository)", ")")],
      ["repo variable in client-id", good.replace("${{ secrets.AZURE_CLIENT_ID }}", "${{ vars.AZURE_CLIENT_ID }}")],
      ["swapped sign-in secrets", good.replace("client-id: ${{ secrets.AZURE_CLIENT_ID }}", "client-id: ${{ secrets.AZURE_TENANT_ID }}")],
      ["another stored secret as an ID", good.replace("${{ secrets.AZURE_SUBSCRIPTION_ID }}", "${{ secrets.AZURE_SUB }}")],
      ["indexed secret", good.replace("${{ secrets.AZURE_CLIENT_ID }}", "${{ secrets['AZURE_CLIENT_ID'] }}")],
      ["sign-in secret in a step's env", good.replace("      - id: token\n", "      - id: token\n        env:\n          ID: ${{ secrets.AZURE_CLIENT_ID }}\n")],
      ["skip on the old variable", good.replace("if: vars.SWA_NAME != ''", "if: vars.AZURE_CLIENT_ID != ''")],
      ["skip on a secret", good.replace("if: vars.SWA_NAME != ''", "if: secrets.AZURE_CLIENT_ID != ''")],
      ["no skip", good.replace("if: vars.SWA_NAME != '' && ", "if: ")],
    ];
    for (const [label, t] of muts) {
      if (t === good) { fail(`control: mutation '${label}' changed nothing`); continue; }
      if (!checkWorkflow(t, "m").length) fail(`control: missed a planted mistake (${label})`);
    }
    const wfs = realWorkflows();
    if (!wfs.length) return fail(".github/workflows/ has no workflows");
    for (const [f, t] of wfs) for (const p of checkWorkflow(t, f)) fail(p);
    const d = deployWorkflow();
    if (d) for (const p of workflowStructure(d.wf, d.name)) fail(p);
  },

  parity() {
    // Control: the comparison catches one changed byte and passes a true copy.
    const c1 = scratch("parity-ctl");
    mkdirSync(join(c1, "a", "x"), { recursive: true });
    writeFileSync(join(c1, "a", "index.html"), "<p>hi</p>");
    writeFileSync(join(c1, "a", "x", "y.js"), "1");
    cpSync(join(c1, "a"), join(c1, "b"), { recursive: true });
    if (compareDirs(join(c1, "a"), join(c1, "b")).length) fail("control: identical dirs reported different");
    writeFileSync(join(c1, "b", "index.html"), "<p>hI</p>");
    if (!compareDirs(join(c1, "a"), join(c1, "b")).length) fail("control: a changed byte was missed");
    rmSync(c1, { recursive: true, force: true });

    if (!existsSync(join(ROOT, "dist", "index.html"))) return fail("run `npm run build` first: dist/ is missing");
    const d = deployWorkflow();
    if (!d) return;
    if (!d.step) return fail(`${d.name}: no upload step`);
    const out = d.step.with?.app_location;
    if (d.step.with?.skip_app_build !== true || !out) return fail("deploy step must upload a prebuilt app_location with skip_app_build: true");
    // 1. The workflow's own build steps, run as written in a clean copy, make exactly what `npm run build` makes.
    // Only the steps before Azure sign-in: the build must not run with credentials in reach.
    const login = d.before.findIndex((s) => /^azure\/login@/i.test(s.uses ?? ""));
    const runs = (login < 0 ? d.before : d.before.slice(0, login)).filter((s) => s.run).map((s) => s.run);
    if (!runs.some((r) => /npm run build/.test(r))) fail("the deploy job doesn't run npm run build before signing in to Azure");
    const copy = scratch("parity-wf");
    cpSync(ROOT, copy, { recursive: true, filter: (s) => !/[/\\](node_modules|dist|\.astro|\.git)([/\\]|$)/.test(relative(ROOT, s) ? `/${relative(ROOT, s)}` : "") });
    for (const r of runs) {
      const res = run("bash", ["-euo", "pipefail", "-c", r], { cwd: copy, env: { ...process.env, CI: "true" } });
      if (res.status !== 0) { fail(`workflow step failed: ${r}\n${res.stderr.slice(-2000)}`); return; }
    }
    const wfOut = join(copy, out);
    if (!existsSync(wfOut)) fail(`the workflow's build left no ${out}/`);
    else for (const x of compareDirs(join(ROOT, "dist"), wfOut).slice(0, 10)) fail(`workflow build vs npm run build: ${x}`);
    for (const f of ["staticwebapp.config.json", "api"]) if (existsSync(join(ROOT, "dist", f))) fail(`dist/ contains ${f}: the build output changed`);
    rmSync(copy, { recursive: true, force: true });
    // 2. Moving hosts changes no byte: this branch builds what main built, unless it edits the site's sources.
    let base;
    try { base = mergeBase(); } catch { return fail("can't find the merge-base with origin/main (run from the git checkout, or set HARNESS_PROJECT_DIR)"); }
    // A hosting branch (one that changes infra/ or the deploy workflow, as E236 scopes itself) is never
    // skipped: moving hosts must not change a byte, whatever else it edits.
    const changed = git("diff", "--name-only", base, "HEAD").split("\n").filter(Boolean);
    const hostingBranch = changed.some((f) => HOSTING.some((h) => f.startsWith(h)));
    const touched = changed.filter((f) => /^(src|public)\/|^astro\.config\./.test(f));
    if (touched.length && !hostingBranch) { console.log(`note: base comparison skipped, the branch edits site sources (${touched.slice(0, 3).join(", ")})`); return; }
    const baseDir = join(CACHE, `base-${base}`);
    if (!existsSync(join(baseDir, "dist", "index.html"))) {
      rmSync(baseDir, { recursive: true, force: true });
      mkdirSync(baseDir, { recursive: true });
      execFileSync("bash", ["-c", `git -C "${REPO}" archive ${base} | tar -x -C "${baseDir}"`]);
      const b = run("bash", ["-c", "npm ci --no-audit --no-fund --silent && npm run build"], { cwd: baseDir });
      if (b.status !== 0) return fail(`base build at ${base.slice(0, 7)} failed:\n${b.stderr.slice(-2000)}`);
    }
    for (const x of compareDirs(join(baseDir, "dist"), join(ROOT, "dist")).slice(0, 10)) fail(`main (${base.slice(0, 7)}) vs this branch: ${x}`);
  },

  "swa-config"() {
    const check = (cfg) => {
      const out = [];
      if (cfg.navigationFallback) out.push("navigationFallback would turn missing pages into 200s");
      if (cfg.responseOverrides?.["404"]?.rewrite !== "/404.html") out.push("404 doesn't rewrite to /404.html");
      if (cfg.trailingSlash !== "auto") out.push('trailingSlash should be "auto" (Astro builds directory pages)');
      const astro = (cfg.routes ?? []).find((r) => r.route === "/_astro/*");
      if (astro?.headers?.["cache-control"] !== "public, max-age=31536000, immutable") out.push("/_astro/* isn't cached as immutable");
      if ((cfg.routes ?? []).some((r) => r.allowedRoles)) out.push("routes must stay public (no allowedRoles)");
      return out;
    };
    const good = JSON.parse(readFileSync(join(FIX, "staticwebapp-good.json"), "utf8"));
    if (check(good).length) fail(`control: good fixture fails: ${check(good).join("; ")}`);
    if (!check({ ...good, navigationFallback: { rewrite: "/index.html" } }).length) fail("control: missed a navigationFallback");
    if (!check({ ...good, responseOverrides: {} }).length) fail("control: missed a missing 404 override");
    const d = deployWorkflow();
    if (!d) return;
    if (!d.step) return fail(`${d.name}: no upload step`);
    const loc = d.step.with?.config_file_location;
    if (!loc) return fail("deploy step has no config_file_location");
    if (/^(dist|public)(\/|$)/.test(loc)) fail(`${loc}: the config must live outside the build output`);
    const file = join(ROOT, loc, "staticwebapp.config.json");
    if (!existsSync(file)) return fail(`${relative(ROOT, file)} is missing`);
    let cfg;
    try { cfg = JSON.parse(readFileSync(file, "utf8")); } catch (e) { return fail(`${relative(ROOT, file)}: ${e.message}`); }
    for (const p of check(cfg)) fail(p);
    if (existsSync(join(ROOT, "public", "staticwebapp.config.json"))) fail("public/staticwebapp.config.json would change the build output");
  },

  api() {
    // Spec 022 (portfolio-site #99) added the first function, /api/growing, so the "still empty"
    // checks (no dependencies, no function, nothing named growing) are retired, as spec 023 said
    // they would be. What stays: the folder is a managed-function app and the site has no SSR adapter.
    const api = join(ROOT, "api");
    if (!existsSync(api)) return fail("api/ is missing");
    let host = {}, pkg = {};
    try { host = JSON.parse(readFileSync(join(api, "host.json"), "utf8")); } catch { fail("api/host.json missing or not JSON"); }
    try { pkg = JSON.parse(readFileSync(join(api, "package.json"), "utf8")); } catch { fail("api/package.json missing or not JSON"); }
    if (host.version !== "2.0") fail('api/host.json version should be "2.0"');
    if (!host.extensionBundle?.id) fail("api/host.json has no extensionBundle");
    if (pkg.private !== true) fail("api/package.json should be private");
    if (!existsSync(join(api, "README.md"))) fail("api/README.md is missing (say what goes here)");
    if (existsSync(join(ROOT, "src", "pages", "api"))) fail("src/pages/api/ exists: server routes live in api/, and the site stays static");
    if (/@astrojs\/vercel|@astrojs\/node/.test(readFileSync(join(ROOT, "package.json"), "utf8"))) fail("an SSR adapter was added: the site must stay static here");
  },

  runbook() {
    const good = readFileSync(join(FIX, "runbook-good.md"), "utf8");
    const g = checkRunbook(good);
    if (g.length) fail(`control: good fixture fails: ${g.join("; ")}`);
    const muts = [
      ["no rollback", good.replace(/## Rollback to Vercel[\s\S]*/, "")],
      ["placeholder value", good.replace("216.198.79.1", "<vercel ip>")],
      ["proxied record", good.replace("| CNAME | www | the default hostname from `terraform -chdir=infra output` | DNS only |", "| CNAME | www | the default hostname | Proxied |")],
      ["no migrate", good.replace("-migrate-state", "")],
    ];
    for (const [label, t] of muts) if (!checkRunbook(t).length) fail(`control: missed a planted mistake (${label})`);
    const file = join(ROOT, "infra", "README.md");
    if (!existsSync(file)) return fail("infra/README.md is missing");
    for (const p of checkRunbook(readFileSync(file, "utf8"))) fail(p);
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    if (!/Azure Static Web Apps/.test(readme)) fail("README.md doesn't say the site is on Azure Static Web Apps");
    if (/hosted on Vercel/i.test(readme)) fail("README.md still says it's hosted on Vercel");
    if (!/infra\/README\.md/.test(readme)) fail("README.md doesn't link infra/README.md");
    if (!existsSync(join(ROOT, "vercel.json"))) fail("vercel.json is gone: Vercel stays connected until cutover is proven");
  },

  untouched() {
    // Guard: the existing evals stay exactly as they were, so they judge the Azure build unchanged.
    // Comment lines between blocks are notes, not evals, so they don't count as changes.
    const blocksOf = (t) => t.split(/^(?=\[\[eval\]\])/m).filter((b) => b.startsWith("[[eval]]"))
      .map((b) => b.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n").trimEnd());
    const missing = (base, head) => blocksOf(base).filter((b) => !blocksOf(head).includes(b));
    const ctlBase = '[[eval]]\nid = "E1"\nrun = "a"\n\n[[eval]]\nid = "E2"\nrun = "b"\n';
    if (missing(ctlBase, ctlBase + '\n[[eval]]\nid = "E3"\nrun = "c"\n').length) fail("control: an added eval counted as a change");
    if (missing(ctlBase, ctlBase.replace('run = "b"', 'run = "b2"')).length !== 1) fail("control: a changed run line was missed");
    // Deliberate changes: a spec may change the evals and eval files it lists here on purpose. An entry
    // counts only while its spec is on this branch and not yet in the merge-base, so once the spec merges
    // it allows nothing. In a file with regions, only those top-level functions or modes may differ.
    const DELIBERATE = [{
      spec: "specs/027-azure-ids-as-secrets.md",
      evals: ["E224"],
      files: ["evals/fixtures/azure/workflow-good.yml"],
      regions: { "evals/azure.mjs": ["function checkWorkflow(", "  workflow() {", "  untouched() {"] },
    }];
    const cut = (text, starts) => {
      for (const s of starts) {
        const i = text.indexOf(`\n${s}`);
        const end = s.startsWith("function") ? "\n}\n" : "\n  },\n";
        const j = i < 0 ? -1 : text.indexOf(end, i + 1);
        if (j >= 0) text = text.slice(0, i) + `\n<${s.trim()}>` + text.slice(j + end.length - 1);
      }
      return text;
    };
    const has = (ref) => run("git", ["-C", REPO, "cat-file", "-e", ref]).status === 0;
    const activeAt = (base, onBase, onHead) => DELIBERATE.filter((d) => onHead(d.spec) && !onBase(`${base}:${d.spec}`));
    const me = readFileSync(join(ROOT, "evals", "azure.mjs"), "utf8");
    const R = DELIBERATE[0].regions["evals/azure.mjs"];
    if (cut(me, R) !== cut(me.replace("function checkWorkflow(text, name) {\n", "function checkWorkflow(text, name) {\n  // x\n"), R))
      fail("control: a change inside an allowed region was caught");
    if (cut(me, R) === cut(me.replace("const SHA_PIN =", "const SHA_PIN2 ="), R)) fail("control: a change outside the allowed regions was missed");
    if (cut(me, R) === cut(me.replace("  fmt() {", "  fmt() {\n    // x"), R)) fail("control: a change in another mode was missed");
    if (activeAt("B", () => true, () => true).length) fail("control: an entry whose spec is already on main still counts");
    if (activeAt("B", () => false, () => false).length) fail("control: an entry whose spec isn't on this branch counts");
    let base;
    try { base = mergeBase(); } catch { return fail("can't find the merge-base with origin/main"); }
    const active = activeAt(base, has, (f) => existsSync(join(ROOT, f)));
    // Scoped to hosting changes: later specs may change an eval on purpose (portfolio-site #99 retires E227's "empty").
    const hosting = git("diff", "--name-only", base, "--", ...HOSTING).split("\n").filter(Boolean);
    const untracked = git("ls-files", "--others", "--exclude-standard", "--", ...HOSTING).split("\n").filter(Boolean);
    if (!hosting.length && !untracked.length && !process.env.AZURE_UNTOUCHED_ALWAYS) {
      console.log("note: this branch changes no hosting files (infra/, the deploy workflow), so the guard has nothing to guard");
      return;
    }
    const baseToml = git("show", `${base}:evals/evals.toml`);
    const headToml = readFileSync(join(ROOT, "evals", "evals.toml"), "utf8");
    if (blocksOf(baseToml).length < 100) fail(`control: only ${blocksOf(baseToml).length} evals read from main`);
    const ids = (t) => blocksOf(t).map((b) => b.match(/id = "(E\d+)"/)?.[1]);
    for (const b of missing(baseToml, headToml)) {
      const id = b.match(/id = "(E\d+)"/)?.[1];
      const d = active.find((x) => x.evals.includes(id));
      if (d && ids(headToml).includes(id)) console.log(`note: ${id} changed on purpose by ${d.spec}`);
      else fail(`existing eval changed or removed: ${id}`);
    }
    const changed = git("diff", "--name-only", "--diff-filter=MDR", base, "--", "evals/", "evals/lib/")
      .split("\n").filter((f) => f && f !== "evals/evals.toml");
    for (const f of changed) {
      const d = active.find((x) => x.files.includes(f) || x.regions[f]);
      const exists = existsSync(join(ROOT, f));
      if (d && exists && d.files.includes(f)) console.log(`note: ${f} changed on purpose by ${d.spec}`);
      else if (d && exists && cut(git("show", `${base}:${f}`), d.regions[f]).trimEnd() === cut(readFileSync(join(ROOT, f), "utf8"), d.regions[f]).trimEnd())
        console.log(`note: ${f} changed on purpose by ${d.spec}, only inside ${d.regions[f].map((r) => r.trim()).join(", ")}`);
      else fail(`existing eval file changed: ${f}`);
    }
  },

  // ---------- live (evals/live.toml) ----------
  async "live-main"() {
    const host = ghVar("SWA_HOSTNAME");
    const head = git("rev-parse", "origin/main");
    const runs = JSON.parse(run("gh", ["run", "list", "-R", SLUG, "--branch", "main", "--event", "push", "--json", "headSha,conclusion,workflowName", "-L", "20"]).stdout || "[]")
      .filter((r) => /static web apps/i.test(r.workflowName));
    const last = runs.find((r) => r.headSha === head);
    if (last?.conclusion !== "success") fail(`no successful deploy run for main ${head.slice(0, 7)} (${last?.conclusion ?? "none"})`);
    for (const p of (await serves(host, join(ROOT, "dist"))).slice(0, 10)) fail(`${host}${p}`);
    // The identity trusts the production environment, so only main may deploy to it.
    const env = JSON.parse(run("gh", ["api", `repos/${SLUG}/environments/production`]).stdout || "{}");
    const pol = JSON.parse(run("gh", ["api", `repos/${SLUG}/environments/production/deployment-branch-policies`]).stdout || "{}");
    const names = (pol.branch_policies ?? []).map((b) => b.name);
    if (!env.deployment_branch_policy?.custom_branch_policies || JSON.stringify(names) !== '["main"]')
      fail(`the production environment must accept main only (policies: ${JSON.stringify(names)})`);
  },
  async "live-preview"() {
    const list = run("gh", ["pr", "list", "-R", SLUG, "--state", "all", "--json", "number,state,headRefOid", "-L", "30"]);
    if (list.status !== 0) return fail(`gh pr list failed (not a finding about previews): ${list.stderr.trim()}`);
    const prs = JSON.parse(list.stdout || "[]");
    const withUrl = [];
    for (const pr of prs) {
      // Azure's own preview deployments only: exactly `preview`, served from an azurestaticapps.net host.
      for (const dep of deployments("preview", pr.headRefOid)) {
        const url = deployedUrl(dep.id);
        if (isAzure(url)) { withUrl.push({ ...pr, url }); break; }
      }
    }
    const open = withUrl.find((p) => p.state === "OPEN"), closed = withUrl.find((p) => p.state !== "OPEN");
    if (!open) fail("no open PR has an Azure preview URL");
    else {
      const r = await get(open.url);
      if (r.status !== 200 || !/<title>/.test(r.body.toString())) fail(`PR ${open.number} preview ${open.url}: ${r.status}`);
      const asset = r.body.toString().match(/\/_astro\/[\w.-]+\.(?:js|css)/)?.[0];
      if (!asset || (await get(new URL(asset, open.url))).status !== 200) fail(`PR ${open.number} preview: its assets don't load`);
    }
    if (!closed) fail("no closed PR ever had an Azure preview, so nothing shows previews are removed");
    else {
      const r = await get(closed.url).catch(() => ({ status: 0 }));
      if (r.status === 200) fail(`PR ${closed.number} closed but its preview ${closed.url} still serves`);
    }
  },
  async "live-headers"() {
    const host = ghVar("SWA_HOSTNAME");
    const nf = await get(`https://${host}/no-such-page-${Date.now()}/`);
    if (nf.status !== 404) fail(`missing page returns ${nf.status}, want 404`);
    if (sha(nf.body) !== sha(readFileSync(join(ROOT, "dist", "404.html")))) fail("missing page doesn't serve dist/404.html");
    const home = await get(`https://${host}/`, { headers: { "accept-encoding": "br, gzip" } });
    if (!/^(br|gzip)$/.test(home.headers.get("content-encoding") ?? "")) fail("homepage isn't compressed");
    const asset = readdirSync(join(ROOT, "dist", "_astro")).find((f) => f.endsWith(".js"));
    const a = await get(`https://${host}/_astro/${asset}`);
    if (!/immutable/.test(a.headers.get("cache-control") ?? "")) fail(`/_astro/${asset} cache-control: ${a.headers.get("cache-control")}`);
    const http = await get(`http://${host}/`);
    if (![301, 302, 307, 308].includes(http.status) || !/^https:/.test(http.headers.get("location") ?? "")) fail("http:// doesn't redirect to https://");
  },
  async "live-domain"() {
    const host = ghVar("SWA_HOSTNAME");
    const www = await dns.resolveCname(`www.${DOMAIN}`).catch(() => []);
    if (!www.includes(host)) fail(`www.${DOMAIN} CNAME is ${JSON.stringify(www)}, want ${host}`);
    const [apex, swa] = await Promise.all([dns.resolve4(DOMAIN).catch(() => []), dns.resolve4(host).catch(() => [])]);
    if (!apex.some((ip) => swa.includes(ip))) fail(`${DOMAIN} resolves to ${apex}, none of Azure's ${swa} (is the record proxied?)`);
    for (const name of [DOMAIN, `www.${DOMAIN}`]) {
      const cert = await new Promise((res) => {
        const s = tls.connect({ host: name, port: 443, servername: name }, () => { res({ ok: s.authorized, c: s.getPeerCertificate(), err: s.authorizationError }); s.end(); });
        s.on("error", (e) => res({ ok: false, err: e.message }));
      });
      if (!cert.ok) { fail(`${name}: TLS not trusted (${cert.err})`); continue; }
      const days = (new Date(cert.c.valid_to) - Date.now()) / 864e5;
      if (days < 14) fail(`${name}: certificate expires in ${days.toFixed(0)} days`);
      const r = await get(`https://${name}/`);
      if (name === DOMAIN && r.status !== 200) fail(`${name}: ${r.status}`);
      if (name !== DOMAIN && r.status !== 200 && !(r.status >= 301 && r.status <= 308 && (r.headers.get("location") ?? "").startsWith(`https://${DOMAIN}`)))
        fail(`${name}: ${r.status}, want 200 or a redirect to https://${DOMAIN}`);
    }
    const [a, b] = await Promise.all([get(`https://${DOMAIN}/`), get(`https://${host}/`)]);
    if (sha(a.body) !== sha(b.body)) fail(`${DOMAIN} doesn't serve what Azure serves`);
  },
  async "live-rollback"() {
    const rows = tableRows(section(readFileSync(join(ROOT, "infra", "README.md"), "utf8"), "Rollback to Vercel"));
    if (!rows.length) fail("runbook has no rollback records");
    const head = git("rev-parse", "origin/main");
    // Judge Vercel by its own commit status. Once Azure's jobs run, Vercel no longer makes a deployment
    // of its own: it posts onto the Actions one (environment names ignore case, so both hosts share them).
    const res = run("gh", ["api", `repos/${SLUG}/commits/${head}/statuses?per_page=100`]);
    if (res.status !== 0) return fail(`gh api statuses failed (not a finding about Vercel): ${res.stderr.trim()}`);
    const st = JSON.parse(res.stdout || "[]").find((s) => s.context === "Vercel" && s.creator?.login === VERCEL_BOT); // newest first
    if (st?.state !== "success") fail(`Vercel's commit status for main ${head.slice(0, 7)} is ${st?.state ?? "missing"}: rollback would serve a stale site`);
  },
  async "live-lighthouse"() {
    const r = run("node", [join(ROOT, "evals", "lighthouse-live.mjs"), `https://${DOMAIN}/`, `https://${DOMAIN}/notes/battleship-lite/`], { stdio: "inherit" });
    if (r.status !== 0) fail("Lighthouse on the live site is below 95 (see above)");
  },
};

if (!parts[MODE]) {
  console.error(`usage: node evals/azure.mjs <${Object.keys(parts).join("|")}>`);
  process.exit(2);
}
try {
  await parts[MODE]();
} catch (e) {
  fail(e.message);
}
finish();
