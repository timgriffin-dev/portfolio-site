// E247-E256 (spec 026): the repo can be published as a fresh public repo whose one commit
// holds exactly main's tree, and a scan that fails closed stands between that commit and GitHub.
// Run from the repo root:
//   node evals/publish.mjs stage         (E247) one commit, main's exact tree, the noreply identity
//   node evals/publish.mjs scan-catches  (E248) every planted problem stops the scan, terms never printed
//   node evals/publish.mjs scan-closed   (E249) missing lists, missing or broken scanners, dirty trees: no CLEAN
//   node evals/publish.mjs main-tree     (E250) today's tree passes, every media file has a stated source
//   node evals/publish.mjs ruleset       (E251) protect-main as a file, matching checks.yml's shards
//   node evals/publish.mjs readme        (E252) the README says where the history before it went
//   node evals/publish.mjs issues        (E253) issues are triaged before any move: held text, decisions, no network
//   node evals/publish.mjs checks-matter (E254) each check alone catches its plant; the three secret detectors overlap
//   node evals/publish.mjs push          (E255) push re-scans, pushes only the expected tree, then verifies the remote
//   node evals/publish.mjs secrets       (E256) eight real-format secrets, each caught by two of three detectors
//   node evals/publish.mjs person        (E258) the scan refuses a candidate that says whose relation someone is
//   node evals/publish.mjs masks         (E261) main-tree never prints a path that holds a term from the machine's own lists
// The scanner under test is scripts/publish.mjs. Every "nothing found" result has a control:
// a clean fixture must print CLEAN, and each planted problem must stop it. Planted secrets,
// addresses and terms are built from parts at run time, so neither the secret-scan hook nor
// the real scan (E250) finds them in this file. The person plants (E254, E258) are built from the
// lists in evals/lib/people.mjs for the same reason.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, symlinkSync, rmSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// harness's runner copies files without .git; these checks read the real checkout (read-only).
if (process.env.HARNESS_PROJECT_DIR) process.chdir(process.env.HARNESS_PROJECT_DIR);
const ROOT = process.cwd();
const TOOL = join(ROOT, "scripts/publish.mjs");
const NOREPLY = "67236942+timgriffin-dev@users.noreply.github.com";
const IDENTITY = `Tim Griffin <${NOREPLY}>`;
const MESSAGE = "First public commit of timgriffin.dev";

const mode = process.argv[2];
const problems = [];
const tmp = mkdtempSync(join(tmpdir(), "publish-eval-"));
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: gitEnv() });
function gitEnv(extra = {}) {
  return { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", ...extra };
}
const run = (args, { env = {}, path } = {}) => {
  const r = spawnSync(process.execPath, [TOOL, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...gitEnv(), ...(path ? { PATH: path } : {}), ...env },
    timeout: 120_000,
  });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};
const finish = () => {
  rmSync(tmp, { recursive: true, force: true });
  if (problems.length) {
    for (const p of problems) console.log(`FAIL: ${p}`);
    process.exit(1);
  }
  console.log(`PASS: ${mode}`);
};
const clean = (r) => r.code === 0 && /^CLEAN [0-9a-f]{40}$/m.test(r.out);

// Planted values, built from parts.
const CANARY = ["Zq", "vorth", "ellim"].join(""); // a made-up private term
const SECRET = ["gh", "p_", "R8x2Lm4QvT7nK9pW3sY6dF1hJ5gB0cZ8aE2u"].join(""); // GitHub PAT shape, not real
const PERSONAL = ["someone", "@", "outlook", ".com"].join("");
const ALLOW = ["gitleaks", "allow"].join(":"); // gitleaks' inline "skip this line" marker
const IGNORE = ["trufflehog", "ignore"].join(":"); // trufflehog's
const IGNORE_FILE = "." + "gitleaks" + "ignore";

// The two secret scanners: found in $PUBLISH_TOOLS_DIR (default ~/.cache/scan-tools/bin, where
// scripts/setup-scan-tools.sh puts the pinned builds), then on PATH. Stub dirs replace one of them.
const TOOLS_DIR = process.env.PUBLISH_TOOLS_DIR || join(process.env.HOME ?? "", ".cache/scan-tools/bin");
function real(cmd) {
  if (existsSync(join(TOOLS_DIR, cmd))) return join(TOOLS_DIR, cmd);
  try {
    return execFileSync("sh", ["-c", `command -v ${cmd}`], { encoding: "utf8" }).trim() || null;
  } catch {
    return null;
  }
}
// A tools dir holding git, node and the real scanners, with `replace` swapping some for stubs
// (null: left out). Used as both PUBLISH_TOOLS_DIR and the whole PATH.
function toolsDir(name, replace = {}) {
  const dir = join(tmp, `tools-${name}`);
  mkdirSync(dir, { recursive: true });
  symlinkSync(real("git"), join(dir, "git"));
  symlinkSync(process.execPath, join(dir, "node"));
  for (const t of ["gitleaks", "trufflehog"]) {
    if (t in replace) {
      if (replace[t] !== null) {
        writeFileSync(join(dir, t), replace[t]);
        chmodSync(join(dir, t), 0o755);
      }
    } else if (real(t)) symlinkSync(real(t), join(dir, t));
  }
  return { path: dir, env: { PUBLISH_TOOLS_DIR: dir } };
}

if (!existsSync(join(ROOT, ".git"))) {
  problems.push("not at the root of a git checkout (run from the repo root)");
  finish();
}
if (!["ruleset", "readme"].includes(mode) && !existsSync(TOOL)) {
  problems.push("no scripts/publish.mjs (the stage and scan tool this spec adds)");
  finish();
}

// A tiny source repo, committed with a throwaway identity, that stage turns into a candidate.
function sourceRepo(name, files) {
  const dir = join(tmp, `src-${name}`);
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  git(dir, "add", "-A");
  execFileSync("git", ["commit", "-q", "-m", "fixture"], {
    cwd: dir,
    env: gitEnv({ GIT_AUTHOR_NAME: "x", GIT_AUTHOR_EMAIL: "x@example.com", GIT_COMMITTER_NAME: "x", GIT_COMMITTER_EMAIL: "x@example.com" }),
  });
  return dir;
}
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489", "hex");
const CLEAN_FILES = {
  "README.md": "# fixture\n\nWrite to hello@timgriffin.dev or someone@example.com.\n",
  "src/a.ts": "export const a = 1;\n",
  "public/pic.png": PNG,
  "scripts/publish-assets.tsv": "public/pic.png\tmade for this fixture\n",
};
function terms(name, body) {
  const f = join(tmp, `terms-${name}.txt`);
  writeFileSync(f, body);
  return f;
}
const TERMS = () => terms("canary", `# fixture list\n${CANARY}\n`);
function staged(name, files, cwd) {
  const src = sourceRepo(name, files);
  const out = join(tmp, `out-${name}`);
  const r = spawnSync(process.execPath, [TOOL, "stage", "HEAD", out], { cwd: src, encoding: "utf8", env: gitEnv() });
  if (r.status !== 0) problems.push(`stage failed on the ${name} fixture: ${(r.stdout + r.stderr).trim().slice(0, 200)}`);
  return out;
}

if (mode === "stage") {
  const out = join(tmp, "candidate");
  const r = run(["stage", "HEAD", out]);
  if (r.code !== 0) problems.push(`stage exited ${r.code}: ${r.out.trim().slice(0, 200)}`);
  else {
    const commits = git(out, "rev-list", "--all").trim().split("\n");
    if (commits.length !== 1) problems.push(`candidate has ${commits.length} commits, want exactly 1`);
    const parents = git(out, "rev-list", "--parents", "-n1", "HEAD").trim().split(" ").length - 1;
    if (parents !== 0) problems.push(`the commit has ${parents} parents, want none`);
    const want = git(ROOT, "rev-parse", "HEAD^{tree}").trim();
    const got = git(out, "rev-parse", "HEAD^{tree}").trim();
    if (got !== want) problems.push(`candidate tree ${got} isn't HEAD's tree ${want}`);
    const who = git(out, "log", "-1", "--format=%an <%ae>|%cn <%ce>|%B").trim();
    const [author, committer, msg] = who.split("|");
    if (author !== IDENTITY) problems.push(`author is ${author}, want ${IDENTITY}`);
    if (committer !== IDENTITY) problems.push(`committer is ${committer}, want ${IDENTITY}`);
    if (msg.trim() !== MESSAGE) problems.push(`message is ${JSON.stringify(msg.trim())}, want ${JSON.stringify(MESSAGE)}`);
    if (git(out, "for-each-ref", "--format=%(refname)").trim() !== "refs/heads/main")
      problems.push("candidate should have exactly one ref, refs/heads/main");
    if (git(out, "status", "--porcelain").trim()) problems.push("candidate's working tree isn't clean");
    // Control: stage refuses to write over something that exists.
    if (run(["stage", "HEAD", out]).code === 0) problems.push("control: stage wrote into an existing directory");
  }
} else if (mode === "scan-catches") {
  const list = TERMS();
  const ok = staged("clean", CLEAN_FILES);
  const c = run(["scan", ok, "--terms", list]);
  if (!clean(c)) problems.push(`control: the clean fixture didn't print CLEAN (exit ${c.code}): ${c.out.trim().slice(0, 300)}`);
  const cases = [
    ["secret", { ...CLEAN_FILES, "src/b.ts": `export const t = "${SECRET}";\n` }, /secret/i],
    ["term in a file", { ...CLEAN_FILES, "notes.txt": `about ${CANARY.toLowerCase()} today\n` }, /term #1/i],
    ["term in a path", { ...CLEAN_FILES, [`src/${CANARY}.ts`]: "export {};\n" }, /term #1/i],
    ["personal email", { ...CLEAN_FILES, "src/c.ts": `// mail ${PERSONAL}\n` }, /email/i],
    ["NOTES.md", { ...CLEAN_FILES, "NOTES.md": "notes\n" }, /path/i],
    ["CLAUDE.local.md", { ...CLEAN_FILES, "CLAUDE.local.md": "local\n" }, /path/i],
    [".env", { ...CLEAN_FILES, ".env.local": "A=1\n" }, /path/i],
    ["tfstate", { ...CLEAN_FILES, "infra/terraform.tfstate": "{}\n" }, /path/i],
    ["unlisted gif", { ...CLEAN_FILES, "public/clip.gif": Buffer.from("GIF89a\x01\x00\x01\x00") }, /asset/i],
    ["listed asset missing", { ...CLEAN_FILES, "scripts/publish-assets.tsv": "public/pic.png\tmade for this fixture\npublic/gone.png\tx\n" }, /asset/i],
    ["asset with no source", { ...CLEAN_FILES, "scripts/publish-assets.tsv": "public/pic.png\t\n" }, /asset/i],
  ];
  for (const [name, files, kind] of cases) {
    const out = staged(name.replace(/\W+/g, "-"), files);
    const r = run(["scan", out, "--terms", list]);
    if (clean(r) || r.code === 0) problems.push(`${name}: scan passed (exit ${r.code})`);
    else if (!kind.test(r.out)) problems.push(`${name}: scan failed but didn't say why (${kind}): ${r.out.trim().slice(0, 200)}`);
    if (r.out.toLowerCase().includes(CANARY.toLowerCase())) problems.push(`${name}: scan printed the private term`);
    if (r.out.includes(SECRET)) problems.push(`${name}: scan printed the secret`);
  }
  // The commit itself: identity, message and history are part of what gets published.
  const meta = [
    ["author email", ["commit", "-q", "--amend", "--no-edit", "--author", `Tim Griffin <${PERSONAL}>`], {}, /identity|email/i],
    ["committer email", ["commit", "-q", "--amend", "--no-edit"], { GIT_COMMITTER_NAME: "Tim Griffin", GIT_COMMITTER_EMAIL: PERSONAL }, /identity|email/i],
    ["term in message", ["commit", "-q", "--amend", "-m", `${MESSAGE}\n\nfor ${CANARY}`], {}, /term #1/i],
    ["second commit", ["commit", "-q", "--allow-empty", "-m", "two"], {}, /history|commit/i],
  ];
  for (const [name, args, env, kind] of meta) {
    const out = staged(name.replace(/\W+/g, "-"), CLEAN_FILES);
    try {
      execFileSync("git", args, { cwd: out, stdio: "ignore", env: gitEnv({ GIT_AUTHOR_NAME: "Tim Griffin", GIT_AUTHOR_EMAIL: NOREPLY, GIT_COMMITTER_NAME: "Tim Griffin", GIT_COMMITTER_EMAIL: NOREPLY, ...env }) });
    } catch (e) {
      problems.push(`${name}: couldn't plant (${e.message.slice(0, 100)})`);
      continue;
    }
    const r = run(["scan", out, "--terms", list]);
    if (clean(r) || r.code === 0) problems.push(`${name}: scan passed (exit ${r.code})`);
    else if (!kind.test(r.out)) problems.push(`${name}: scan failed but didn't say why (${kind}): ${r.out.trim().slice(0, 200)}`);
    if (r.out.toLowerCase().includes(CANARY.toLowerCase())) problems.push(`${name}: scan printed the private term`);
  }
} else if (mode === "scan-closed") {
  const ok = staged("clean", CLEAN_FILES);
  const list = TERMS();
  const c = run(["scan", ok, "--terms", list]);
  if (!clean(c)) problems.push(`control: the clean fixture didn't print CLEAN (exit ${c.code}): ${c.out.trim().slice(0, 300)}`);
  const ERR = "#!/bin/sh\necho 'config error' >&2\nexit 2\n";
  const SILENT = "#!/bin/sh\nexit 0\n"; // claims success, shows no sign of having scanned
  const t = {
    noGitleaks: toolsDir("no-gitleaks", { gitleaks: null }),
    badGitleaks: toolsDir("bad-gitleaks", { gitleaks: ERR }),
    silentGitleaks: toolsDir("silent-gitleaks", { gitleaks: SILENT }),
    noTruffle: toolsDir("no-trufflehog", { trufflehog: null }),
    badTruffle: toolsDir("bad-trufflehog", { trufflehog: ERR }),
    silentTruffle: toolsDir("silent-trufflehog", { trufflehog: SILENT }),
  };
  const dirty = staged("dirty", CLEAN_FILES);
  writeFileSync(join(dirty, "extra.txt"), "not committed\n");
  const changed = staged("changed", CLEAN_FILES);
  writeFileSync(join(changed, "README.md"), "# edited after the commit\n");
  // Each case must fail for its own reason, not an earlier one (say, a scanner not found).
  const cases = [
    ["no terms list", ["scan", ok, "--terms", join(tmp, "missing.txt")], {}, /no terms list at/],
    ["empty terms list", ["scan", ok, "--terms", terms("empty", "# only a comment\n\n")], {}, /has no terms/],
    ["#name-only with no term", ["scan", ok, "--terms", terms("broken", `${CANARY}\n#name-only\n`)], {}, /#name-only with no term/],
    ["no default lists", ["scan", ok], { env: { HOME: join(tmp, "nohome"), XDG_CONFIG_HOME: join(tmp, "nohome"), PUBLISH_TOOLS_DIR: TOOLS_DIR } }, /no terms list at .*nohome.*private-terms\.txt/],
    ["no gitleaks", ["scan", ok, "--terms", list], t.noGitleaks, /gitleaks not found/],
    ["gitleaks errors", ["scan", ok, "--terms", list], t.badGitleaks, /gitleaks \w+ exited 2/],
    ["gitleaks shows no sign of scanning", ["scan", ok, "--terms", list], t.silentGitleaks, /gitleaks \w+ wrote no report/],
    ["no trufflehog", ["scan", ok, "--terms", list], t.noTruffle, /trufflehog not found/],
    ["trufflehog errors", ["scan", ok, "--terms", list], t.badTruffle, /trufflehog \w+ exited 2/],
    ["trufflehog shows no sign of scanning", ["scan", ok, "--terms", list], t.silentTruffle, /trufflehog \w+ shows no sign of having scanned/],
    ["a --skip flag", ["scan", ok, "--terms", list, "--skip", "term"], {}, /doesn't take --skip/],
    ["untracked file", ["scan", dirty, "--terms", list], {}, /working tree differs/],
    ["edited file", ["scan", changed, "--terms", list], {}, /working tree differs/],
    ["not a git repo", ["scan", tmp + "/nowhere", "--terms", list], {}, /isn't a git repo/],
    ["no directory given", ["scan"], {}, /usage: scan/],
  ];
  for (const [name, args, opts, why] of cases) {
    const r = run(args, opts);
    if (r.code === 0 || clean(r)) problems.push(`${name}: scan passed (exit ${r.code}); it must fail closed`);
    else if (!why.test(r.out)) problems.push(`${name}: scan failed, but not for this reason (${why}): ${r.out.trim().slice(0, 200)}`);
  }
} else if (mode === "main-tree") {
  // A path that trips a private term or the person rule is never printed, as in the scan itself:
  // a tracked file shows as `file N` (its place in `git ls-files`), a listed path by its line.
  // The test is built first, before the scan runs. Its terms are the stand-in list and each of the
  // machine's own lists that loads, each tried on its own, so a missing or broken list is skipped
  // alone. The machine's lists only decide what to hide; the scan still gets the stand-in list.
  const { loadTerms, termFiles } = await import(pathToFileURL(TOOL).href);
  const { personRulesInPath } = await import(new URL("./lib/people.mjs", import.meta.url).href);
  const termList = loadTerms([TERMS()]);
  for (const f of termFiles()) {
    try {
      termList.push(...loadTerms([f]));
    } catch {}
  }
  const trips = (t) => termList.some((x) => [...t.normalize("NFKC").matchAll(x.re)].some((m) => !x.nameOnly || /\p{Lu}/u.test(m[0])));
  const hidden = (p) => personRulesInPath(p).length > 0 || trips(p);
  const tracked = git(ROOT, "ls-files").split("\n");
  const assets = existsSync("scripts/publish-assets.tsv") ? readFileSync("scripts/publish-assets.tsv", "utf8") : null;
  const listedPaths = (assets ?? "").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t")[0]);
  // The scan's lines, made safe to repeat (E261): every path that can't be shown is swapped out,
  // longest first, and a line that still trips a term after that is not printed at all.
  const masked = (text) => {
    const swaps = [
      ...tracked.filter((f) => f && hidden(f)).map((f) => [f, `file ${tracked.indexOf(f) + 1}`]),
      ...listedPaths.filter((f) => f && !tracked.includes(f) && hidden(f)).map((f) => [f, "a path that can't be shown"]),
    ].sort((x, y) => y[0].length - x[0].length);
    for (const [from, to] of swaps) text = text.split(from).join(to);
    return text.split("\n").map((l) => (trips(l) ? "a line that can't be shown" : l)).join("\n");
  };
  const out = join(tmp, "candidate");
  const s = run(["stage", "HEAD", out]);
  if (s.code !== 0) problems.push(`stage exited ${s.code}: ${s.out.trim().slice(0, 200)}`);
  else {
    const list = TERMS();
    const r = run(["scan", out, "--terms", list]);
    if (!clean(r)) problems.push(`today's tree doesn't scan CLEAN (exit ${r.code}):\n${masked(r.out.trim()).slice(0, 1500)}`);
    const tree = git(out, "rev-parse", "HEAD^{tree}").trim();
    if (clean(r) && !r.out.includes(`CLEAN ${tree}`)) problems.push("CLEAN line names a different tree than the candidate's");
    // Control: the same candidate with the canary in README fails.
    writeFileSync(join(out, "README.md"), readFileSync(join(out, "README.md"), "utf8") + `\n${CANARY}\n`);
    git(out, "add", "README.md");
    execFileSync("git", ["commit", "-q", "--amend", "--no-edit"], { cwd: out, env: gitEnv({ GIT_COMMITTER_NAME: "Tim Griffin", GIT_COMMITTER_EMAIL: NOREPLY }) });
    if (clean(run(["scan", out, "--terms", list]))) problems.push("control: a planted term in README.md wasn't caught");
  }
  // Every media file in the tree has a row, and every row a file and a source.
  if (assets === null) problems.push("no scripts/publish-assets.tsv");
  else {
    const shown = (f) => (hidden(f) ? `file ${tracked.indexOf(f) + 1}` : f);
    const listed = (f, n) => (hidden(f) ? `a path that can't be shown (line ${n})` : f);
    const rows = new Map();
    assets.split("\n").forEach((l, i) => {
      if (!l || l.startsWith("#")) return;
      const [f, src] = l.split("\t");
      rows.set(f, { src, n: i + 1 });
    });
    const media = tracked.filter((f) => /\.(gif|png|jpe?g|webp|avif|svg|ico|mp4|webm|mov|mp3|wav|ogg|woff2?|ttf|otf|pdf)$/i.test(f));
    if (!media.includes("public/og.png")) problems.push("control: public/og.png wasn't found among the media files");
    for (const f of media) if (!rows.has(f)) problems.push(`${shown(f)} has no row in scripts/publish-assets.tsv`);
    for (const [f, { src, n }] of rows) {
      if (!media.includes(f)) problems.push(`scripts/publish-assets.tsv lists ${listed(f, n)}, which isn't tracked`);
      if (!src || !src.trim()) problems.push(`scripts/publish-assets.tsv gives ${listed(f, n)} no source`);
    }
  }
} else if (mode === "ruleset") {
  const file = ".github/rulesets/protect-main.json";
  const check = (rs) => {
    const bad = [];
    const yml = readFileSync(".github/workflows/checks.yml", "utf8");
    const line = yml.split("\n").find((l) => /^\s*shard:/.test(l)) ?? "";
    const shards = [...line.matchAll(/"(\d+\/6)"/g)].map((m) => `checks (${m[1]})`);
    if (shards.length !== 6) bad.push(`control: found ${shards.length} shards in checks.yml, expected 6`);
    if (rs.name !== "protect-main") bad.push("name isn't protect-main");
    if (rs.target !== "branch") bad.push("target isn't branch");
    if (rs.enforcement !== "active") bad.push("enforcement isn't active");
    if (JSON.stringify(rs.conditions?.ref_name?.include) !== '["~DEFAULT_BRANCH"]') bad.push("doesn't cover exactly the default branch");
    if ((rs.bypass_actors ?? []).length) bad.push("has bypass actors");
    const types = (rs.rules ?? []).map((r) => r.type);
    for (const t of ["deletion", "non_fast_forward", "pull_request", "required_status_checks"])
      if (!types.includes(t)) bad.push(`no ${t} rule`);
    const ctx = (rs.rules ?? []).find((r) => r.type === "required_status_checks")?.parameters?.required_status_checks?.map((c) => c.context) ?? [];
    if (JSON.stringify([...ctx].sort()) !== JSON.stringify([...shards].sort())) bad.push(`required checks ${JSON.stringify(ctx)} aren't checks.yml's ${JSON.stringify(shards)}`);
    for (const k of ["id", "source", "source_type", "node_id", "_links", "created_at", "updated_at"])
      if (k in rs) bad.push(`has the old repo's ${k} (strip it, so the file posts as is)`);
    return bad;
  };
  if (!existsSync(file)) problems.push(`no ${file}`);
  else {
    let rs;
    try {
      rs = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      problems.push(`${file} isn't JSON: ${e.message}`);
    }
    if (rs) {
      problems.push(...check(rs));
      const five = structuredClone(rs);
      const r = five.rules?.find((x) => x.type === "required_status_checks");
      if (r) r.parameters.required_status_checks.pop();
      if (!check(five).some((b) => b.startsWith("required checks"))) problems.push("control: a ruleset with 5 of 6 checks wasn't flagged");
    }
  }
} else if (mode === "readme") {
  const md = readFileSync("README.md", "utf8");
  const at = md.search(/^## History\s*$/m);
  const rest = at < 0 ? null : md.slice(at).split("\n").slice(1).join("\n");
  const m = rest === null ? null : [null, rest.split(/^## /m)[0]];
  if (!/^## /m.test(md)) problems.push("control: README has no sections at all");
  if (!m) problems.push("README has no '## History' section");
  else {
    const s = m[1];
    if (!/first public commit/i.test(s)) problems.push("History doesn't say the public history starts at the first public commit");
    if (!/private/i.test(s)) problems.push("History doesn't say the earlier history is kept private");
    if (!/(issue|PR|pull request)[\s\S]{0,80}(number|#)|#\d|numbers/i.test(s))
      problems.push("History doesn't say issue and PR numbers in older specs refer to the private repo");
  }
} else if (mode === "issues") {
  const list = TERMS();
  const exp = join(tmp, "issues.json");
  const issues = [
    { number: 7, title: "Make the sky bluer", body: "The sky could be bluer.", labels: [{ name: "look" }, { name: "from-lead" }] },
    { number: 9, title: "Holds a term", body: `About ${CANARY}.`, labels: [] },
    { number: 11, title: "Holds an address", body: `Write to ${PERSONAL}.`, labels: [] },
    { number: 12, title: "Holds a secret", body: `token ${SECRET}`, labels: [] },
    { number: 14, title: `Title with ${CANARY}`, body: "fine", labels: [] },
    { number: 15, title: "Add the resume page", body: "A plain page.", labels: [{ name: "idea" }] },
    { number: 16, title: "Resume as a PDF too", body: "Print styles.", labels: [] },
    { number: 18, title: "Old idea nobody wants", body: "Stale.", labels: [] },
  ];
  writeFileSync(exp, JSON.stringify(issues));
  // A gh that records any call, so neither command can touch the network.
  const bin = join(tmp, "ghbin");
  mkdirSync(bin);
  const log = join(tmp, "gh-called");
  writeFileSync(join(bin, "gh"), `#!/bin/sh\necho called >> '${log}'\nexit 1\n`);
  chmodSync(join(bin, "gh"), 0o755);
  const opts = { path: `${bin}:${process.env.PATH}`, env: { GH_TOKEN: "", GITHUB_TOKEN: "" } };
  const leaked = (out) => out.toLowerCase().includes(CANARY.toLowerCase()) || out.includes(SECRET) || out.includes(PERSONAL);
  const json = (r, what) => {
    try {
      return JSON.parse(r.out.slice(r.out.indexOf("{")));
    } catch {
      problems.push(`${what} didn't print JSON: ${r.out.trim().slice(0, 200)}`);
      return null;
    }
  };

  // 1. The triage sheet: every issue, scanned, with no decision yet; held text never shown.
  const t = run(["issues", "--triage", exp, "--terms", list], opts);
  if (t.code !== 0) problems.push(`issues --triage exited ${t.code}: ${t.out.trim().slice(0, 300)}`);
  else {
    const sheet = json(t, "issues --triage");
    const rows = sheet?.issues ?? [];
    if (JSON.stringify(rows.map((x) => x.number)) !== "[7,9,11,12,14,15,16,18]") problems.push(`triage sheet lists ${JSON.stringify(rows.map((x) => x.number))}, want all 8 in order`);
    for (const x of rows) {
      const held = [9, 11, 12, 14].includes(x.number);
      if (held !== /^held/.test(String(x.scan))) problems.push(`triage #${x.number}: scan is ${JSON.stringify(x.scan)}, want ${held ? "held: <reason>" : "clean"}`);
      if (held && "title" in x) problems.push(`triage #${x.number}: a held issue's title is shown`);
      if (!held && x.title !== issues.find((i) => i.number === x.number).title) problems.push(`triage #${x.number}: title missing or changed`);
      if (x.decision !== null || x.reason !== null) problems.push(`triage #${x.number}: decision and reason should start empty`);
    }
    if (leaked(t.out)) problems.push("the triage sheet printed a held issue's private text");
  }

  // 2. The plan from a filled-in sheet: keep, close, merge; only kept, clean issues are carried.
  const filled = {
    labels: ["look", "idea"],
    issues: [
      { number: 7, decision: "keep", reason: "Still wanted", labels: ["look"] },
      { number: 9, decision: "close", reason: "Done elsewhere" },
      { number: 11, decision: "keep", reason: "Still wanted, reworded", labels: ["idea"], rewrite: { title: "Add a contact form", body: "Use the public alias." } },
      { number: 12, decision: "close", reason: "Obsolete" },
      { number: 14, decision: "close", reason: "Obsolete" },
      { number: 15, decision: "keep", reason: "Next up", labels: ["idea"] },
      { number: 16, decision: "merge", into: 15, reason: "Same page" },
      { number: 18, decision: "close", reason: "Stale" },
    ],
  };
  const sheetFile = (name, obj) => {
    const f = join(tmp, `triage-${name}.json`);
    writeFileSync(f, JSON.stringify(obj));
    return f;
  };
  const p = run(["issues", "--plan", exp, "--triage", sheetFile("good", filled), "--terms", list], opts);
  if (p.code !== 0) problems.push(`issues --plan exited ${p.code} on a good sheet: ${p.out.trim().slice(0, 300)}`);
  else {
    const plan = json(p, "issues --plan");
    const carry = plan?.carry ?? [];
    if (JSON.stringify(carry.map((x) => x.from)) !== "[7,11,15]") problems.push(`carries ${JSON.stringify(carry.map((x) => x.from))}, want [7,11,15]`);
    const by = Object.fromEntries(carry.map((x) => [x.from, x]));
    if (by[7] && (by[7].title !== "Make the sky bluer" || !by[7].body.startsWith("The sky could be bluer."))) problems.push("#7: title or body changed");
    if (by[7] && JSON.stringify(by[7].labels) !== '["look"]') problems.push(`#7: labels ${JSON.stringify(by[7].labels)}, want ["look"] (the tidy set, not the old labels)`);
    if (by[11] && (by[11].title !== "Add a contact form" || !by[11].body.startsWith("Use the public alias."))) problems.push("#11: the rewrite wasn't used");
    if (by[15] && !(by[15].body.startsWith("A plain page.") && by[15].body.includes("Print styles.") && by[15].body.includes("Resume as a PDF too"))) problems.push("#15: #16's title and body weren't merged in");
    for (const x of carry) if (/github\.com\/timgriffin-dev\/portfolio-site[^/\s]*\/(issues|pull)\//.test(x.body)) problems.push(`#${x.from}: body links the private repo`);
    if (leaked(p.out)) problems.push("the plan printed a held issue's private text");
  }

  // 3. Sheets the plan must refuse (non-zero, nothing carried).
  const edit = (f) => {
    const c = structuredClone(filled);
    f(c.issues, c);
    return c;
  };
  const bad = [
    ["a missing decision", edit((xs) => xs.splice(7, 1))],
    ["no decision on an issue", edit((xs) => (xs[0].decision = null))],
    ["an unknown decision", edit((xs) => (xs[0].decision = "maybe"))],
    ["merge into a closed issue", edit((xs) => (xs[6].into = 18))],
    ["merge into a missing issue", edit((xs) => (xs[6].into = 99))],
    ["a label outside the tidy set", edit((xs) => (xs[0].labels = ["from-lead"]))],
    ["a held issue kept as it is", edit((xs) => (xs[1] = { number: 9, decision: "keep", reason: "x", labels: [] }))],
    ["a rewrite that holds a term", edit((xs) => (xs[2].rewrite.body = `About ${CANARY}`))],
    ["a reason over one line", edit((xs) => (xs[0].reason = "one\ntwo"))],
    ["no reason", edit((xs) => (xs[0].reason = ""))],
    ["an issue not in the export", edit((xs) => xs.push({ number: 40, decision: "close", reason: "x" }))],
  ];
  for (const [name, sheet] of bad) {
    const r = run(["issues", "--plan", exp, "--triage", sheetFile(name.replace(/\W+/g, "-"), sheet), "--terms", list], opts);
    if (r.code === 0) problems.push(`plan accepted ${name}`);
    if (/"carry"/.test(r.out)) problems.push(`plan printed carried issues for ${name}`);
    if (leaked(r.out)) problems.push(`plan printed private text for ${name}`);
  }
  if (existsSync(log)) problems.push("a triage or plan command called gh");
} else if (mode === "checks-matter") {
  // scripts/publish.mjs is also a module: scan(dir, { terms, skip }) runs every check except the
  // skipped ones and returns { clean, tree, problems: [{ check, kind, text }] }. Only this eval
  // passes skip; the command line has no way to (E249 checks a --skip flag is refused).
  const mod = await import(pathToFileURL(TOOL).href);
  const WANT = ["history", "identity", "gitleaks", "trufflehog", "tokens", "term", "email", "path", "asset", "suppress", "person"];
  if (JSON.stringify([...(mod.CHECKS ?? [])].sort()) !== JSON.stringify([...WANT].sort())) {
    problems.push(`CHECKS is ${JSON.stringify(mod.CHECKS)}, want exactly ${JSON.stringify(WANT)} (a new check needs its own plant here)`);
    finish();
  }
  const people = await import(new URL("./lib/people.mjs", import.meta.url).href);
  const WHOSE = `Then ${people.POSSESSIVES[0]} ${people.RELATIONS[4]} came along.`; // the person check's plant, built from the lists
  const list = TERMS();
  const scan = async (dir, skip = []) => mod.scan(dir, { terms: [list], skip });
  // One plant per check, each caught by that check alone.
  const amend = (dir, args, env) =>
    execFileSync("git", args, { cwd: dir, stdio: "ignore", env: gitEnv({ GIT_AUTHOR_NAME: "Tim Griffin", GIT_AUTHOR_EMAIL: NOREPLY, GIT_COMMITTER_NAME: "Tim Griffin", GIT_COMMITTER_EMAIL: NOREPLY, ...env }) });
  const plants = {
    history: () => { const d = staged("m-history", CLEAN_FILES); amend(d, ["commit", "-q", "--allow-empty", "-m", "two"]); return d; },
    identity: () => { const d = staged("m-identity", CLEAN_FILES); amend(d, ["commit", "-q", "--amend", "--no-edit", "--author", "Tim Griffin <someone@example.com>"]); return d; },
    secret: () => staged("m-secret", { ...CLEAN_FILES, "src/b.ts": `export const t = "${SECRET}";\n` }),
    term: () => staged("m-term", { ...CLEAN_FILES, "notes.txt": `about ${CANARY} today\n` }),
    email: () => staged("m-email", { ...CLEAN_FILES, "src/c.ts": `// mail ${PERSONAL}\n` }),
    path: () => staged("m-path", { ...CLEAN_FILES, "NOTES.md": "notes\n" }),
    asset: () => staged("m-asset", { ...CLEAN_FILES, "public/extra.png": PNG }),
    suppress: () => staged("m-suppress", { ...CLEAN_FILES, "src/d.ts": `const a = 1; // ${ALLOW}\nconst b = 2; // ${IGNORE}\n`, [IGNORE_FILE]: "src/x.ts:generic-api-key:1\n" }),
    person: () => staged("m-person", { ...CLEAN_FILES, "src/e.ts": `// ${WHOSE}\n` }),
  };
  const ok = staged("m-clean", CLEAN_FILES);
  const base = await scan(ok);
  if (!base.clean) problems.push(`control: the clean fixture isn't clean: ${JSON.stringify(base.problems).slice(0, 300)}`);
  for (const [plant, make] of Object.entries(plants)) {
    const dir = make();
    const full = await scan(dir);
    if (full.clean) problems.push(`${plant}: the full scan missed its plant`);
    const checks = plant === "secret" ? ["gitleaks", "trufflehog", "tokens"] : [plant];
    for (const c of checks) if (!full.problems.some((x) => x.check === c)) problems.push(`${plant}: check ${c} didn't report it`);
    const off = await scan(dir, checks);
    if (!off.clean) problems.push(`${plant}: with ${checks.join(" and ")} removed, something else still caught it (${[...new Set(off.problems.map((x) => x.check))].join(", ")}), so the check isn't shown to matter`);
    if (plant === "secret")
      for (const c of checks) if ((await scan(dir, [c])).clean) problems.push(`secret: with only ${c} removed the token got through; the three detectors must overlap`);
  }
  // Each way of switching a scanner off is caught on its own.
  for (const [name, files] of [
    [`inline ${ALLOW.split(":")[0]} marker`, { "src/d.ts": `const a = 1; // ${ALLOW}\n` }],
    [`inline ${IGNORE.split(":")[0]} marker`, { "src/d.ts": `const a = 1; // ${IGNORE}\n` }],
    ["gitleaks ignore file", { [IGNORE_FILE]: "src/x.ts:generic-api-key:1\n" }],
    ["trufflehog ignore file", { ["." + "trufflehog" + "ignore"]: "src/x.ts\n" }],
  ]) {
    const res = await scan(staged(`m-sup-${name.replace(/\W+/g, "-")}`, { ...CLEAN_FILES, ...files }));
    if (!res.problems.some((x) => x.check === "suppress")) problems.push(`suppress: ${name} wasn't reported`);
  }
  // Every plant at once: every check reports, and nothing private is in the text.
  const all = staged("m-all", {
    ...CLEAN_FILES,
    "src/b.ts": `export const t = "${SECRET}";\n`,
    "notes.txt": `about ${CANARY} today\n`,
    "src/c.ts": `// mail ${PERSONAL}\n`,
    "NOTES.md": "notes\n",
    "public/extra.png": PNG,
    "src/d.ts": `const a = 1; // ${ALLOW}\n`,
    "src/e.ts": `// ${WHOSE}\n`,
  });
  amend(all, ["commit", "-q", "--allow-empty", "-m", "two"]);
  amend(all, ["commit", "-q", "--amend", "--allow-empty", "--no-edit", "--author", "Tim Griffin <someone@example.com>"]);
  const res = await scan(all);
  for (const c of WANT) if (!res.problems.some((x) => x.check === c)) problems.push(`all plants at once: check ${c} reported nothing`);
  const text = JSON.stringify(res);
  if (text.toLowerCase().includes(CANARY.toLowerCase()) || text.includes(SECRET)) problems.push("the scan's result holds the private term or the secret");
  if (text.toLowerCase().includes(WHOSE.toLowerCase())) problems.push("the scan's result holds the planted person line");
} else if (mode === "push") {
  const list = TERMS();
  const bare = (name) => {
    const d = join(tmp, `remote-${name}.git`);
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", d], { env: gitEnv() });
    return d;
  };
  const empty = (remote) => git(tmp, "ls-remote", remote).trim() === "";
  const ok = staged("p-clean", CLEAN_FILES);
  const tree = git(ok, "rev-parse", "HEAD^{tree}").trim();
  const commit = git(ok, "rev-parse", "HEAD").trim();
  // Control: a clean candidate with the right tree is pushed and verified.
  const good = bare("good");
  const r = run(["push", ok, good, "--expect", tree, "--terms", list]);
  if (r.code !== 0 || !r.out.includes(`VERIFIED ${tree}`)) problems.push(`control: a clean push wasn't verified (exit ${r.code}): ${r.out.trim().slice(0, 300)}`);
  else if (!git(tmp, "ls-remote", good).includes(`${commit}\trefs/heads/main`))
    problems.push("the remote doesn't hold the candidate's commit on main");
  // Refusals: the remote must stay empty.
  const termy = staged("p-term", { ...CLEAN_FILES, "notes.txt": `about ${CANARY}\n` });
  const refuse = [
    ["no --expect", ["push", ok, bare("a"), "--terms", list]],
    ["the wrong --expect", ["push", ok, bare("b"), "--expect", "0".repeat(40), "--terms", list]],
    ["a planted term (expect = its own tree)", ["push", termy, bare("c"), "--expect", git(termy, "rev-parse", "HEAD^{tree}").trim(), "--terms", list]],
    ["a missing terms list", ["push", ok, bare("d"), "--expect", tree, "--terms", join(tmp, "missing.txt")]],
  ];
  for (const [name, args] of refuse) {
    const x = run(args);
    if (x.code === 0) problems.push(`push went ahead with ${name}`);
    if (!empty(args[2])) problems.push(`push wrote to the remote with ${name}`);
  }
  // verify alone: a remote that holds anything but exactly the expected commit fails.
  const other = staged("p-other", { ...CLEAN_FILES, "extra.txt": "more\n" });
  const wrong = bare("wrong");
  git(other, "push", "-q", wrong, "main");
  if (run(["verify", wrong, "--expect", tree, "--terms", list]).code === 0) problems.push("verify passed a remote with a different tree");
  const branchy = bare("branchy");
  git(ok, "push", "-q", branchy, "main", "main:refs/heads/extra");
  if (run(["verify", branchy, "--expect", tree, "--terms", list]).code === 0) problems.push("verify passed a remote with an extra branch");
  if (run(["verify", good, "--expect", tree, "--terms", list]).code !== 0) problems.push("control: verify failed on the good remote");
} else if (mode === "secrets") {
  // Eight kinds of real-format secrets (all made up here, built from parts, random but fixed):
  // each must be caught by at least two of the three secret detectors (gitleaks, trufflehog and
  // the scan's own tokens check), never printed, and a token in the commit message is caught too.
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (n, cs = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789") => Array.from({ length: n }, () => cs[Math.floor(rnd() * cs.length)]).join("");
  const b64 = (n) => Buffer.from(Array.from({ length: n }, () => Math.floor(rnd() * 256))).toString("base64");
  const UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const KINDS = {
    "GitHub classic token": `const t = "${"gh" + "p_" + pick(36)}";`,
    "GitHub fine-grained token": `const t = "${"github" + "_pat_" + pick(22) + "_" + pick(59)}";`,
    "AWS key pair": `aws_access_key_id = ${"AK" + "IA" + pick(16, UP)}\naws_secret_access_key = ${pick(40, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/+")}`,
    "private key": ["-----BEGIN " + "RSA PRIVATE KEY-----", ...Array.from({ length: 12 }, () => b64(48)), "-----END " + "RSA PRIVATE KEY-----"].join("\n"),
    "Slack token": `const s = "${"xo" + "xb-" + pick(12, "0123456789") + "-" + pick(12, "0123456789") + "-" + pick(24)}";`,
    "Stripe live key": `const k = "${"sk" + "_live_" + pick(24)}";`,
    "Google API key": `const g = "${"AI" + "za" + pick(35, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-")}";`,
    "Azure storage key": `DefaultEndpointsProtocol=https;AccountName=demo;${"Account" + "Key="}${b64(64)};EndpointSuffix=core.windows.net`,
  };
  const mod = await import(pathToFileURL(TOOL).href);
  const list = TERMS();
  const DETECTORS = ["gitleaks", "trufflehog", "tokens"];
  // The parts of each plant that must never be printed: the Azure key itself, one body line of
  // the private key, the quoted value, or each value after "=" (both AWS halves).
  const secretsOf = (kind, v) => {
    if (kind === "private key") return [v.split("\n")[1]];
    const azure = v.match(/Key=([^;]+)/);
    if (azure) return [azure[1]];
    const quoted = v.match(/"([^"]+)"/);
    if (quoted) return [quoted[1]];
    return [...v.matchAll(/=\s*(\S+)/g)].map((m) => m[1]);
  };
  for (const [kind, value] of Object.entries(KINDS)) {
    const s = secretsOf(kind, value);
    if (!s.length || s.some((x) => x.length < 20 || x.includes("\n") || !value.includes(x))) problems.push(`${kind}: the eval can't pick out its secret (${s.length} parts)`);
  }
  for (const [kind, value] of Object.entries(KINDS)) {
    const dir = staged(`s-${kind.replace(/\W+/g, "-")}`, { ...CLEAN_FILES, "src/config.txt": `${value}\n` });
    const res = await mod.scan(dir, { terms: [list] });
    const by = [...new Set(res.problems.filter((x) => DETECTORS.includes(x.check)).map((x) => x.check))];
    if (res.clean) problems.push(`${kind}: the scan missed it`);
    else if (by.length < 2) problems.push(`${kind}: caught by ${by.join(", ") || "no secret detector"}; want at least two of ${DETECTORS.join(", ")}`);
    const r = run(["scan", dir, "--terms", list]);
    if (clean(r) || r.code === 0) problems.push(`${kind}: the command line passed it`);
    if (secretsOf(kind, value).some((x) => r.out.includes(x) || JSON.stringify(res).includes(x))) problems.push(`${kind}: the scan printed the secret`);
  }
  // A secret whose line tells the scanners to skip it, and one listed in an ignore file: the scan
  // still fails, the suppress check names it, and the inline one is still caught by two detectors.
  const token = "gh" + "p_" + pick(36);
  const inline = await mod.scan(staged("s-inline", { ...CLEAN_FILES, "src/config.txt": `const t = "${token}"; // ${ALLOW} ${IGNORE}\n` }), { terms: [list] });
  const inlineBy = [...new Set(inline.problems.filter((x) => DETECTORS.includes(x.check)).map((x) => x.check))];
  if (inline.clean) problems.push("a token marked to be skipped got through");
  if (!inline.problems.some((x) => x.check === "suppress")) problems.push("the skip markers on a token's line weren't reported");
  if (inlineBy.length < 2) problems.push(`a token marked to be skipped was caught by ${inlineBy.join(", ") || "no secret detector"}; want at least two of ${DETECTORS.join(", ")}`);
  const ignored = staged("s-ignorefile", { ...CLEAN_FILES, "src/config.txt": `const t = "${token}";\n`, [IGNORE_FILE]: "src/config.txt:github-pat:1\n", ["." + "trufflehog" + "ignore"]: "src/config.txt\n" });
  const ig = await mod.scan(ignored, { terms: [list] });
  if (ig.clean) problems.push("a token listed in ignore files got through");
  if (ig.problems.filter((x) => x.check === "suppress").length < 2) problems.push("the two ignore files weren't both reported");
  const igCli = run(["scan", ignored, "--terms", list]);
  if (clean(igCli) || igCli.code === 0) problems.push("the command line passed a token listed in ignore files");
  if (igCli.out.includes(token) || inline.problems.some((x) => x.text.includes(token))) problems.push("the scan printed a skipped token");
  // A token in the commit message, where file scanners don't look.
  const msg = staged("s-message", CLEAN_FILES);
  execFileSync("git", ["commit", "-q", "--amend", "-m", `${MESSAGE}\n\nkey ${SECRET}`], { cwd: msg, stdio: "ignore", env: gitEnv({ GIT_COMMITTER_NAME: "Tim Griffin", GIT_COMMITTER_EMAIL: NOREPLY }) });
  const m = await mod.scan(msg, { terms: [list] });
  if (m.clean) problems.push("a token in the commit message got through");
  if (JSON.stringify(m).includes(SECRET)) problems.push("the scan printed the commit message's token");
  // Control: the clean fixture is clean, so the hits above are the plants.
  if (!(await mod.scan(staged("s-clean", CLEAN_FILES), { terms: [list] })).clean) problems.push("control: the clean fixture isn't clean");
} else if (mode === "person") {
  // E258: the scan's `person` check refuses a candidate that says whose relation someone
  // is, by the one rule in evals/lib/people.mjs, and today's tree, staged, has no such line.
  // The two outside secret scanners aren't under test here and are skipped through the module, so
  // this runs on a machine without them; `person` is skipped only to show it is the check that matters.
  const mod = await import(pathToFileURL(TOOL).href);
  const { POSSESSIVES: P, RELATIONS: R, THINGS } = await import(new URL("./lib/people.mjs", import.meta.url).href);
  if (!(mod.CHECKS ?? []).includes("person")) {
    problems.push(`scripts/publish.mjs has no person check (CHECKS is ${JSON.stringify(mod.CHECKS)})`);
    finish();
  }
  const list = TERMS();
  const scan = (dir, skip = []) => mod.scan(dir, { terms: [list], skip: ["gitleaks", "trufflehog", ...skip] });
  const person = (r) => r.problems.filter((x) => x.check === "person");
  const whose = `Then ${P[0]} ${R[5]} came along.`;
  const listed = `words like (${R[7]}, ${R[8]}, ...)`;
  const named = `${P[1]}-${R[9]}`;
  const base = await scan(staged("p-clean", CLEAN_FILES));
  if (!base.clean) problems.push(`control: the clean fixture isn't clean: ${JSON.stringify(base.problems).slice(0, 300)}`);
  const plants = [
    ["a line in a file", () => staged("p-line", { ...CLEAN_FILES, "notes.txt": `one\ntwo\n${whose}\n` }), /notes\.txt:3\b/, whose],
    ["a list in a dot-folder", () => staged("p-list", { ...CLEAN_FILES, ".claude/skills/x/SKILL.md": `one\n${listed}\n` }), /\.claude\/skills\/x\/SKILL\.md:2\b/, listed],
    ["a path", () => staged("p-path", { ...CLEAN_FILES, [`docs/${named}.md`]: "plain\n" }), /the path of file \d+/, named],
    ["the commit message", () => {
      const d = staged("p-message", CLEAN_FILES);
      execFileSync("git", ["commit", "-q", "--amend", "-m", `${MESSAGE}\n\n${whose}`], { cwd: d, stdio: "ignore", env: gitEnv({ GIT_COMMITTER_NAME: IDENTITY.split(" <")[0], GIT_COMMITTER_EMAIL: NOREPLY }) });
      return d;
    }, /the commit/, whose],
  ];
  for (const [name, make, where, planted] of plants) {
    const dir = make();
    const full = await scan(dir);
    const mine = person(full);
    if (!mine.length) problems.push(`${name}: the person check reported nothing`);
    if (mine.some((x) => x.kind !== "person" || !x.text.startsWith("person:"))) problems.push(`${name}: a person problem isn't kind "person" with text starting "person:"`);
    if (mine.length && !mine.some((x) => where.test(x.text))) problems.push(`${name}: no person line names the place (${where})`);
    if (full.problems.some((x) => x.check !== "person")) problems.push(`${name}: another check reported too (${[...new Set(full.problems.map((x) => x.check))].join(", ")}), so the fixture isn't a clean test of this one`);
    if (JSON.stringify(full).toLowerCase().includes(planted.toLowerCase())) problems.push(`${name}: the scan's result holds the planted words`);
    if (!(await scan(dir, ["person"])).clean) problems.push(`${name}: with person removed something else still caught it, so the check isn't shown to matter`);
  }
  // The scan uses the whole rule, not part of it: every possessive with every relation word is
  // reported, line by line, and the harmless lines beside them aren't.
  const lines = P.flatMap((p) => R.map((r) => `Then ${p} ${r} came along.`));
  const fine = [...R.map((r) => `Type ${r} to give up.`), `${THINGS[0]}, ${THINGS[1]}`, `Replaces an element's ${THINGS[1]} with these parts.`];
  const every = await scan(staged("p-every", { ...CLEAN_FILES, "all.txt": lines.join("\n") + "\n", "fine.txt": fine.join("\n") + "\n" }));
  const got = new Set(person(every).map((x) => Number(x.text.match(/all\.txt:(\d+)\b/)?.[1])).filter(Boolean));
  if (got.size !== lines.length) problems.push(`the scan reported ${got.size} of ${lines.length} possessive + relation lines (it must use evals/lib/people.mjs's whole rule)`);
  if (person(every).some((x) => /fine\.txt/.test(x.text))) problems.push("the scan flagged a harmless line (a relation word alone, two words for things, a thing's)");
  // Today's tree, staged: nothing for this check to report. Control: one such line added to README is.
  const out = join(tmp, "candidate");
  const s = run(["stage", "HEAD", out]);
  if (s.code !== 0) problems.push(`stage exited ${s.code}: ${s.out.trim().slice(0, 200)}`);
  else {
    for (const x of person(await scan(out))) problems.push(`today's tree, staged: ${x.text}`);
    const readme = readFileSync(join(out, "README.md"), "utf8").replace(/\n*$/, "\n");
    writeFileSync(join(out, "README.md"), readme + `${whose}\n`);
    git(out, "add", "README.md");
    execFileSync("git", ["commit", "-q", "--amend", "--no-edit"], { cwd: out, env: gitEnv({ GIT_COMMITTER_NAME: IDENTITY.split(" <")[0], GIT_COMMITTER_EMAIL: NOREPLY }) });
    const at = new RegExp(`README\\.md:${readme.split("\n").length}\\b`);
    if (!person(await scan(out)).some((x) => at.test(x.text))) problems.push("control: a line added to the staged README wasn't reported at its line");
  }
} else if (mode === "masks") {
  // E261: when main-tree (E250) fails, it never prints a path that holds a term from the
  // machine's own lists: not in the scan's lines it repeats, and not in its own asset rows, whether
  // the machine has one default list or both. This runs main-tree itself, as a child, on a throwaway
  // repo with planted failures, with stand-in lists where the machine's own would be. The real lists
  // are never read: HOME and XDG_CONFIG_HOME point into the temp folder.
  const SELF = fileURLToPath(import.meta.url);
  const STANDIN = ["xu", "mbral", "quine"].join(""); // a made-up term on a stand-in machine list
  const OTHER = ["ve", "ldram", "osk"].join(""); // another, planted nowhere
  const LISTS = ["portfolio-site", ["some", "lights", "on"].join("-")].map((d) => join(d, "private-terms.txt")); // the two default lists
  const hiddenFile = `public/${STANDIN}-pic.png`;
  const hiddenRow = `public/${STANDIN}-gone.png`;
  const copy = (rel) => readFileSync(join(ROOT, rel));
  const repo = sourceRepo("masks", {
    "README.md": "# fixture\n",
    ".gitleaks.toml": copy(".gitleaks.toml"),
    "scripts/publish.mjs": copy("scripts/publish.mjs"),
    "evals/lib/people.mjs": copy("evals/lib/people.mjs"),
    "public/og.png": PNG,
    "public/plain.png": PNG, // no row either, but nothing to hide: it must still be named
    [hiddenFile]: PNG, // a media file with no row, whose path holds the term
    "scripts/publish-assets.tsv": `public/og.png\tmade for this fixture\n${hiddenRow}\t\n`, // and a listed path that holds it
  });
  const N = git(repo, "ls-files").split("\n").indexOf(hiddenFile) + 1;
  const runCase = (name, lists) => {
    const cfg = join(tmp, `cfg-${name}`);
    mkdirSync(join(cfg, "home"), { recursive: true });
    lists.forEach((term, i) => {
      if (!term) return;
      mkdirSync(dirname(join(cfg, LISTS[i])), { recursive: true });
      writeFileSync(join(cfg, LISTS[i]), `# stand-in list\n${term}\n`);
    });
    const r = spawnSync(process.execPath, [SELF, "main-tree"], {
      cwd: repo,
      encoding: "utf8",
      timeout: 240_000,
      env: { ...gitEnv(), HARNESS_PROJECT_DIR: repo, HOME: join(cfg, "home"), XDG_CONFIG_HOME: cfg, PUBLISH_TOOLS_DIR: TOOLS_DIR },
    });
    return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
  };
  const shows = (out) => out.toLowerCase().split(STANDIN).length - 1;
  // The planted failures are all reported: the scan's lines are repeated, and the asset rows are listed.
  const reported = (name, r) => {
    if (r.code !== 1) problems.push(`control (${name}): main-tree exited ${r.code} on the planted repo, want 1`);
    if (!/doesn't scan CLEAN/.test(r.out) || !/^asset: .* has no source in /m.test(r.out)) problems.push(`control (${name}): main-tree didn't repeat the scan's asset lines`);
    if (!r.out.includes("public/plain.png has no row in")) problems.push(`control (${name}): a plain-named file with no row isn't named`);
    if (!/^asset: public\/plain\.png has no source in /m.test(r.out)) problems.push(`control (${name}): the scan's line for a plain-named file doesn't name it`);
  };
  // Control: with no list on the machine there is nothing to hide by, and the path is printed. So
  // this check can see a path when one is shown.
  const none = runCase("none", [null, null]);
  reported("no list", none);
  if (!shows(none.out)) problems.push("control: with no list on the machine the planted path isn't printed, so this check couldn't see one that is");
  for (const [name, lists] of [["only the first default list", [STANDIN, null]], ["only the second default list", [null, STANDIN]], ["both default lists", [STANDIN, OTHER]]]) {
    const r = runCase(name.replaceAll(" ", "-"), lists);
    reported(name, r);
    const n = shows(r.out);
    if (n) problems.push(`${name}: main-tree's output shows, ${n} times, a path that holds a term from the machine's list`);
    if (!new RegExp(`^asset: file ${N} has no source in `, "m").test(r.out)) problems.push(`${name}: the scan's line for the planted file doesn't show it as file ${N}`);
    if (!r.out.includes(`file ${N} has no row in`)) problems.push(`${name}: the asset rows don't show the planted file as file ${N}`);
    if (!/lists a path that can't be shown/.test(r.out)) problems.push(`${name}: the planted listed path isn't shown as "a path that can't be shown"`);
  }
} else {
  console.error("usage: node evals/publish.mjs stage|scan-catches|scan-closed|main-tree|ruleset|readme|issues|checks-matter|push|secrets|person|masks");
  process.exit(2);
}
finish();
