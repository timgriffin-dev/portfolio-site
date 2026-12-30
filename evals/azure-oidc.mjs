// Evals for spec 028: Azure trusts GitHub's immutable-ID OIDC subject for this repo.
// Modes (evals/evals.toml): subjects (E265, offline), github (E266, guard; reads GitHub's public API: gh, else unauthenticated).
// Live (evals/live.toml): azure (E267; az signed in to the portfolio subscription, after Tim's apply).
// The new public repo (spec 026) mints tokens whose subject names the owner and repo by name *and* ID:
// a repo deleted and recreated under the same name gets a new ID, so it can't inherit this trust.
// The IDs are public GitHub numbers (gh api repos/timgriffin-dev/portfolio-site); no Azure ID is printed.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const MODE = process.argv[2];
const ROOT = process.cwd();
const SLUG = "timgriffin-dev/portfolio-site";
const PREFIX = "repo:timgriffin-dev@67236942/portfolio-site@1504335931";
const ENVS = ["production", "preview"];
const WANT = ENVS.map((e) => `${PREFIX}:environment:${e}`);

const problems = [];
const fail = (m) => problems.push(m);
const finish = () => {
  for (const p of problems) console.error(`FAIL ${MODE}: ${p}`);
  if (problems.length) process.exit(1);
  console.log(`PASS ${MODE}`);
};
const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 16 << 20 });
const read = (rel) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"])(#|\/\/).*$/gm, "$1");
function blocks(text, type) {
  const out = [];
  const re = new RegExp(`(^|\\n)\\s*resource\\s+"${type}"\\s+"([^"]+)"\\s*\\{`, "g");
  let m;
  while ((m = re.exec(text))) {
    let depth = 1, i = re.lastIndex;
    for (; i < text.length && depth; i++) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
    out.push({ name: m[2], body: text.slice(re.lastIndex, i - 1) });
  }
  return out;
}
const subjectOf = (body) => body.match(/(^|\n)\s*subject\s*=\s*(.+)/)?.[2].trim();

// main: infra/main.tf text; mjs: evals/azure.mjs text. Returns problems; prints no Azure value.
function check(main, mjs) {
  const out = [];
  const code = stripComments(main);
  const creds = blocks(code, "azurerm_federated_identity_credential");
  const names = creds.map((c) => c.name).sort();
  if (JSON.stringify(names) !== JSON.stringify([...ENVS].sort()))
    out.push(`federated credentials are ${JSON.stringify(names)}, want exactly production and preview`);
  for (const c of creds) {
    const raw = subjectOf(c.body) ?? "";
    if (!/^"[^"$]*"$/.test(raw)) { out.push(`${c.name}: subject isn't one literal string`); continue; }
    const s = raw.slice(1, -1);
    const want = `${PREFIX}:environment:${c.name}`;
    if (s === want) continue;
    if (s.startsWith(`repo:${SLUG}:`)) out.push(`${c.name}: subject uses the name form, want the immutable-ID form`);
    else if (/[*?]/.test(s)) out.push(`${c.name}: subject has a wildcard`);
    else out.push(`${c.name}: subject isn't ${want.replace(/@\d+/g, "@<id>")}`);
  }
  if (code.includes(`repo:${SLUG}:`)) out.push("infra/main.tf still trusts the name-form subject somewhere");
  const cmt = main.slice(0, main.search(/resource\s+"azurerm_federated_identity_credential"/));
  if (!/immutable/i.test(cmt.split("\n").slice(-12).join("\n")))
    out.push("the comment above the federated credentials doesn't say they trust the immutable-ID subject");
  // evals/azure.mjs (E223) must agree: its SUBJECTS are the same two literal strings.
  const line = mjs.match(/^const SUBJECTS = (.*)$/m)?.[1] ?? "";
  if (!line) out.push("evals/azure.mjs has no one-line const SUBJECTS");
  else if (/\$\{|`/.test(line)) out.push("evals/azure.mjs SUBJECTS isn't literal strings");
  else {
    const got = [...line.matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort();
    if (JSON.stringify(got) !== JSON.stringify([...WANT].sort())) out.push("evals/azure.mjs SUBJECTS don't match the immutable-ID subjects");
  }
  return out;
}

function sample() {
  const cred = (env, s) => `resource "azurerm_federated_identity_credential" "${env}" {\n  name    = "github-${env}"\n  subject = "${s}"\n}\n`;
  const main = "# Trust GitHub's immutable-ID subject (owner and repo IDs), never the name form.\n" +
    cred("production", WANT[0]) + "\n" + cred("preview", WANT[1]);
  const mjs = `const SUBJECTS = ["${WANT[0]}", "${WANT[1]}"];\n`;
  return { main, mjs };
}

const parts = {
  subjects() {
    const { main, mjs } = sample();
    const g = check(main, mjs);
    if (g.length) fail(`control: the good sample fails: ${g.join("; ")}`);
    const [o, r] = PREFIX.match(/@(\d+)/g).map((x) => x.slice(1));
    const muts = [
      ["name form", main.replace(WANT[1], `repo:${SLUG}:environment:preview`), mjs],
      ["IDs swapped", main.replace(WANT[0], WANT[0].replace(`@${o}/`, `@${r}/`).replace(`@${r}:`, `@${o}:`)), mjs],
      ["wrong repo ID", main.replace(WANT[1], WANT[1].replace(`@${r}:`, `@${Number(r) + 1}:`)), mjs],
      ["environment case", main.replace(WANT[1], WANT[1].replace(":preview", ":Preview")), mjs],
      ["wildcard", main.replace(WANT[1], `${PREFIX}:*`), mjs],
      ["interpolated", main.replace(`"${WANT[0]}"`, '"${local.p}:environment:production"'), mjs],
      ["preview missing", main.slice(0, main.indexOf('resource "azurerm_federated_identity_credential" "preview"')), mjs],
      ["both forms", main + cred2(), mjs],
      ["no comment", main.replace(/^#.*\n/, ""), mjs],
      ["azure.mjs name form", main, `const SUBJECTS = [\`repo:\${SLUG}:environment:production\`, \`repo:\${SLUG}:environment:preview\`];\n`],
    ];
    function cred2() { return `\nresource "azurerm_federated_identity_credential" "old" {\n  subject = "repo:${SLUG}:environment:preview"\n}\n`; }
    for (const [label, m, j] of muts) {
      if (m === main && j === mjs) { fail(`control: mutation '${label}' changed nothing`); continue; }
      if (!check(m, j).length) fail(`control: missed a planted mistake (${label})`);
    }
    const real = read("infra/main.tf"), mjsReal = read("evals/azure.mjs");
    if (!real || !mjsReal) return fail("infra/main.tf or evals/azure.mjs is missing");
    for (const p of check(real, mjsReal)) fail(p);
  },

  async github() {
    // Guard: GitHub still mints the immutable subject for this repo, and the pinned IDs are this repo's.
    // Both endpoints are public. gh is tried first (signed in on a laptop); the checks runner strips every
    // token from evals, so in CI it falls back to an unauthenticated read instead of passing a token in.
    const get = async (path) => {
      const g = run("gh", ["api", path]);
      if (!g.status) return { body: g.stdout };
      try {
        const r = await fetch(`https://api.github.com/${path}`, { headers: { accept: "application/vnd.github+json", "user-agent": "portfolio-site-evals" } });
        return r.ok ? { body: await r.text() } : { err: `HTTP ${r.status} from api.github.com/${path}` };
      } catch (e) { return { err: `${e.message} (gh: ${g.stderr.trim().split("\n")[0]})` }; }
    };
    const sub = await get(`repos/${SLUG}/actions/oidc/customization/sub`);
    const repo = await get(`repos/${SLUG}`);
    if (sub.err || repo.err) return fail(`GitHub's API couldn't be read (not a finding about the repo): ${sub.err || repo.err}`);
    const s = JSON.parse(sub.body), r = JSON.parse(repo.body);
    const built = (x) => `repo:${x.owner.login}@${x.owner.id}/${x.name}@${x.id}`;
    const ctl = { owner: { login: "a", id: 1 }, name: "b", id: 2 };
    if (built(ctl) !== "repo:a@1/b@2") fail("control: the prefix builder is wrong");
    if (s.use_immutable_subject !== true) fail("the repo's OIDC subject no longer uses immutable IDs (use_immutable_subject isn't true)");
    if (s.sub_claim_prefix !== PREFIX) fail("GitHub's sub_claim_prefix differs from the pinned PREFIX");
    if (built(r) !== PREFIX) fail("the repo's owner or repo ID differs from the pinned PREFIX");
    if (s.use_default !== true) fail("the repo's sub claim is customised (use_default isn't true), so ':environment:<env>' may not follow the prefix");
  },

  azure() {
    // Live: the deploy identity's federated credentials in Azure trust exactly the two immutable subjects.
    const q = ["identity", "federated-credential", "list", "--subscription", "portfolio", "-g", "rg-portfolio-site",
      "--identity-name", "id-portfolio-deploy", "--query", "[].{n:name,s:subject,i:issuer,a:audiences}", "-o", "json"];
    const out = run("az", q);
    if (out.status) return fail(`az failed (not a finding about Azure; is az signed in?): ${out.stderr.split("\n")[0].replace(/[0-9a-f-]{36}/gi, "<id>")}`);
    const creds = JSON.parse(out.stdout || "[]");
    const want = { "github-production": WANT[0], "github-preview": WANT[1] };
    const ok = (list) => list.length === 2 && list.every((c) => want[c.n] === c.s &&
      c.i === "https://token.actions.githubusercontent.com" && JSON.stringify(c.a) === '["api://AzureADTokenExchange"]');
    const good = Object.entries(want).map(([n, s]) => ({ n, s, i: "https://token.actions.githubusercontent.com", a: ["api://AzureADTokenExchange"] }));
    if (!ok(good)) fail("control: a good list fails");
    if (ok(good.map((c) => ({ ...c, s: c.s.replace(PREFIX, `repo:${SLUG}`) })))) fail("control: name-form subjects pass");
    if (ok([...good, { ...good[0], n: "extra" }])) fail("control: a third credential passes");
    if (!ok(creds)) {
      const form = creds.map((c) => `${c.n}: ${c.s?.startsWith(PREFIX) ? "immutable" : c.s?.startsWith(`repo:${SLUG}:`) ? "name form" : "other"}`);
      fail(`Azure's federated credentials aren't exactly the two immutable subjects (${creds.length} found; ${form.join(", ")})`);
    }
  },
};

if (!parts[MODE]) { console.error(`usage: node evals/azure-oidc.mjs <${Object.keys(parts).join("|")}>`); process.exit(2); }
await parts[MODE]();
finish();
