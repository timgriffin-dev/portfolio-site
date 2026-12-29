// Evals for spec 027: the three Azure sign-in IDs are stored as secrets, so the public Actions logs
// mask them. The workflow itself is checked by E224 (evals/azure.mjs workflow); this file checks
// what people read and copy (E263, `docs`) and that no ID value is in the repo (E264, `no-ids`).
// Neither part ever prints an ID-shaped value: hits print as path:line.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MODE = process.argv[2];
const ROOT = process.cwd();
const REPO = process.env.HARNESS_PROJECT_DIR || ROOT; // the git checkout (eval copies have no .git)
const problems = [];
const fail = (m) => problems.push(m);
const finish = () => {
  if (problems.length) {
    for (const p of problems) console.error(`FAIL ${MODE}: ${p}`);
    process.exit(1);
  }
  console.log(`PASS ${MODE}`);
};
const read = (f) => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : "");

const IDS = [["client_id", "AZURE_CLIENT_ID"], ["tenant_id", "AZURE_TENANT_ID"], ["subscription_id", "AZURE_SUBSCRIPTION_ID"]];
const VARS = [["static_web_app_name", "SWA_NAME"], ["resource_group_name", "SWA_RESOURCE_GROUP"], ["default_hostname", "SWA_HOSTNAME"]];

// A sentence that says secrets are what makes GitHub mask the IDs (not the deploy token's ::add-mask::).
const SAYS_MASK = /\bsecrets?\b[^.\n]{0,80}\bmask(s|ed)?\b|\bmask(s|ed)?\b[^.\n]{0,80}\bsecrets?\b/i;

// The runbook, the Terraform output descriptions and the workflow's header comment; `claims` are
// [path, text] pairs that may no longer say nothing is stored as a secret.
function checkDocs(readme, outputs, wf, claims = []) {
  const out = [];
  for (const [f, t] of claims) if (/no\s+stored\s+secrets/i.test(t)) out.push(`${f} still says there are no stored secrets`);
  for (const [o, n] of IDS) {
    // Piped, so the value never sits in the command line or shell history.
    if (!new RegExp(`terraform -chdir=infra output -raw ${o}\\s*\\|\\s*gh secret set ${n}\\b`).test(readme))
      out.push(`infra/README.md doesn't pipe \`terraform -chdir=infra output -raw ${o}\` into \`gh secret set ${n}\``);
    if (new RegExp(`gh variable set ${n}\\b`).test(readme)) out.push(`infra/README.md still sets ${n} as a repo variable`);
    const block = outputs.match(new RegExp(`output\\s+"${o}"\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    const desc = block.match(/description\s*=\s*"([^"]*)"/)?.[1];
    if (desc === undefined) out.push(`infra/outputs.tf has no description for ${o}`);
    else if (!new RegExp(`^Repo secret ${n}\\b`).test(desc)) out.push(`infra/outputs.tf: ${o}'s description doesn't start "Repo secret ${n}"`);
  }
  for (const [o, n] of VARS)
    if (!new RegExp(`gh variable set ${n}\\s.*output -raw ${o}`).test(readme)) out.push(`infra/README.md doesn't set ${n} as a repo variable`);
  if (/Repo variable AZURE_/.test(outputs)) out.push("infra/outputs.tf still calls an Azure sign-in ID a repo variable");
  if (!SAYS_MASK.test(readme)) out.push("infra/README.md doesn't say the secrets are there so GitHub masks the IDs in logs");
  if (/these are \*\*variables\*\*, not secrets/i.test(readme)) out.push("infra/README.md still says the sign-in IDs are variables, not secrets");
  const header = wf.split("\n").filter((l) => /^#/.test(l)).join("\n");
  if (/No Azure secret is stored anywhere/i.test(header)) out.push("the deploy workflow's header still says no Azure secret is stored");
  if (!SAYS_MASK.test(header)) out.push("the deploy workflow's header doesn't say the sign-in IDs are secrets so logs mask them");
  return out;
}

// An Azure ID is a GUID. Built from parts, so this file doesn't hold one.
const HEX = (n) => `[0-9a-fA-F]{${n}}`;
const GUID = new RegExp(`\\b${[8, 4, 4, 4, 12].map(HEX).join("-")}\\b`);
function guidLines(text) {
  return text.split("\n").flatMap((l, i) => (GUID.test(l) ? [i + 1] : []));
}

const modes = {
  docs() {
    // Controls: a sample written as the spec asks passes; today's wording fails on every rule.
    const goodReadme = [
      "Secrets, so GitHub masks the IDs in the public logs:",
      ...IDS.map(([o, n]) => `terraform -chdir=infra output -raw ${o} | gh secret set ${n} -R $R`),
      ...VARS.map(([o, n]) => `gh variable set ${n} -R $R --body "$(terraform -chdir=infra output -raw ${o})"`),
    ].join("\n");
    const goodOutputs = IDS.map(([o, n]) => `output "${o}" {\n  description = "Repo secret ${n}: masked in logs."\n  value = x\n}`).join("\n\n");
    const goodWf = "# The sign-in IDs are secrets, so GitHub masks them in logs.\nname: x\n";
    const g = checkDocs(goodReadme, goodOutputs, goodWf);
    if (g.length) fail(`control: the good sample fails: ${g.join("; ")}`);
    const oldReadme = "These are **variables**, not secrets: none of them grants access alone.\n" +
      [...IDS, ...VARS].map(([o, n]) => `gh variable set ${n} -R $R --body "$(terraform -chdir=infra output -raw ${o})"`).join("\n");
    const oldOutputs = IDS.map(([o, n]) => `output "${o}" {\n  description = "Repo variable ${n}."\n  value = x\n}`).join("\n\n");
    const oldWf = "# No Azure secret is stored anywhere.\nname: x\n";
    const b = checkDocs(oldReadme, oldOutputs, oldWf, [["x.tf", "# through OIDC (no stored secrets)"]]);
    for (const want of ["no stored secrets", "doesn't pipe", "still sets", "doesn't start", "still calls", "masks the IDs", "variables, not secrets", "still says no Azure secret", "logs mask them"])
      if (!b.some((p) => p.includes(want))) fail(`control: the old wording wasn't caught for "${want}"`);
    if (checkDocs(goodReadme.replace(/\| gh secret set AZURE_TENANT_ID/, "| gh secret set AZURE_TENANT"), goodOutputs, goodWf).length !== 1)
      fail("control: one wrong secret name wasn't caught on its own");

    const readme = read("infra/README.md"), outputs = read("infra/outputs.tf");
    const wf = read(".github/workflows/azure-static-web-apps.yml");
    if (readme.length < 500 || !outputs.includes('output "client_id"') || !wf.includes("azure/login@"))
      return fail("control: infra/README.md, infra/outputs.tf or the deploy workflow wasn't read");
    const claims = ["infra/README.md", "infra/main.tf", "infra/outputs.tf", ".github/workflows/azure-static-web-apps.yml"].map((f) => [f, read(f)]);
    if (!claims[1][1].includes("azurerm")) return fail("control: infra/main.tf wasn't read");
    for (const p of checkDocs(readme, outputs, wf, claims)) fail(p);
  },

  "no-ids"() {
    // Controls: a planted GUID (built from parts) is found by line, and the value is never printed.
    const planted = ["1a2b3c4d", "5e6f", "7a8b", "9c0d", "1e2f3a4b5c6d"].join("-");
    const sample = `line one\nclient-id: ${planted}\nline three`;
    const hits = guidLines(sample);
    if (hits.length !== 1 || hits[0] !== 2) fail(`control: the planted ID was found at ${JSON.stringify(hits)}, not line 2`);
    if (guidLines("integrity sha512-abc\nuuid: not-a-guid\n").length) fail("control: a line with no ID was flagged");
    const tracked = execFileSync("git", ["-C", REPO, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 })
      .split("\0").filter(Boolean);
    if (tracked.length < 100 || !tracked.includes("infra/outputs.tf")) return fail(`control: only ${tracked.length} tracked files read`);
    let read_ = 0;
    for (const f of tracked) {
      const p = join(ROOT, f);
      if (!existsSync(p)) continue;
      const buf = readFileSync(p);
      if (buf.includes(0)) continue; // binary
      read_++;
      for (const n of guidLines(buf.toString("utf8"))) fail(`an ID-shaped value is at ${f}:${n}`);
    }
    if (read_ < 100) fail(`control: only ${read_} text files read`);
  },
};

if (!modes[MODE]) {
  console.error(`usage: node evals/azure-ids.mjs ${Object.keys(modes).join("|")}`);
  process.exit(2);
}
await modes[MODE]();
finish();
