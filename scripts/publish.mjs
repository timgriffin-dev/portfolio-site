#!/usr/bin/env node
// Publishes the site as a fresh public repo (spec 026): one commit holding exactly main's tree,
// behind a scan that fails closed. Nothing here talks to GitHub except `push`, `verify` on a
// GitHub URL, and `issues --apply`, which only lead runs, after the spec's gates.
//
//   node scripts/publish.mjs stage <ref> <dir>                    one parentless commit of <ref>'s tree
//   node scripts/publish.mjs scan <dir> [--terms FILE]...         prints CLEAN <tree> only if every check passes
//   node scripts/publish.mjs push <dir> <remote> --expect <tree>  scans again, pushes, clones back, verifies
//   node scripts/publish.mjs verify <remote> --expect <tree> [--signed-out]
//   node scripts/publish.mjs issues --triage <export.json>        the triage sheet, scanned, no decisions
//   node scripts/publish.mjs issues --plan <export.json> --triage <sheet>
//   node scripts/publish.mjs issues --apply <export.json> --triage <sheet> --repo OWNER/NAME --project N
//
// The secret scanners come from $PUBLISH_TOOLS_DIR (default ~/.cache/scan-tools/bin, filled by
// scripts/setup-scan-tools.sh), then PATH. Private terms come from --terms, else both
// ~/.config/portfolio-site/private-terms.txt and ~/.config/some-lights-on/private-terms.txt.
// Nothing private is ever printed: hits name the check, the place and a term's number.
// The `person` check uses the one rule in evals/lib/people.mjs and names the place only.
// Imported as a module it exports CHECKS and scan(); only E254 (spec 026) and E258 pass
// `skip`: E254 to show each check matters, E258 to leave out the two outside scanners, which it
// doesn't test, and `person` to show it matters. The command line has no way to skip a check.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { personRules, personRulesInPath } from "../evals/lib/people.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const GITLEAKS_CONFIG = join(HERE, "..", ".gitleaks.toml");
const NOREPLY = "67236942+timgriffin-dev@users.noreply.github.com";
const IDENTITY = { GIT_AUTHOR_NAME: "Tim Griffin", GIT_AUTHOR_EMAIL: NOREPLY, GIT_COMMITTER_NAME: "Tim Griffin", GIT_COMMITTER_EMAIL: NOREPLY };
const MESSAGE = "First public commit of timgriffin.dev";

export const CHECKS = ["history", "identity", "gitleaks", "trufflehog", "tokens", "term", "email", "path", "asset", "suppress", "person"];

// Strict, real-format secrets. Loose look-alikes in tests (such as the Growing tab's planted
// shapes) don't match on purpose; a real-format one is never allowlisted.
const TOKENS = [
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ["AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Slack token", /\bxox[baprs]-\d{10,13}-\d{10,13}(?:-\d{10,13})?-[A-Za-z0-9]{24,34}\b/],
  ["Stripe live key", /\b[sr]k_live_[0-9A-Za-z]{20,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Azure storage key", /AccountKey=[A-Za-z0-9+/]{40,}={0,2}/],
];
// For issue text only: looser shapes too, since an issue is held for a person to read, not failed.
const LOOSE = [/\bgh[pousr]_[A-Za-z0-9]{16,}/, /\bgithub_pat_/i, /\bsk-[A-Za-z0-9-]{16,}/, /\bxox[baprs]-/];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Planted controls in the email-link eval, built from parts so this file passes its own scan.
const EMAIL_PAIRS = [
  ["evals/email-link.mjs", ["someone", "proton.me"].join("@")],
  ["evals/email-link.mjs", ["tim.x", "timgriffin.dev"].join("@")],
];
const emailOk = (address, path) =>
  address === ["hello", "timgriffin.dev"].join("@") ||
  /@example\.(com|org|net)$/i.test(address) ||
  /@users\.noreply\.github\.com$/i.test(address) ||
  EMAIL_PAIRS.some(([p, a]) => p === path && a === address);

const NEVER = [
  /^NOTES\.md$/, /^CLAUDE\.local\.md$/, /^\.claude\/settings\.local\.json$/, /^\.claude\/worktrees\//,
  /(^|\/)\.env/, /\.tfstate/, /\.tfvars$/, /\.tfplan$/, /\.pem$/, /(^|\/)\.terraform\//, /^posts\//,
];
// Ways a candidate could switch off its own secret scanners: inline markers and ignore files.
// Built from parts so this file doesn't trip its own check.
const MARKERS = [["gitleaks", "allow"], ["trufflehog", "ignore"]].map(([a, b]) => new RegExp(`${a}\\s*:\\s*${b}`, "i"));
const IGNORE_FILES = /(^|\/)\.(gitleaks|trufflehog)ignore$/i;
// What the person check says for each rule of evals/lib/people.mjs. The words are never printed,
// and there is no allowlist: a line that trips the rule is reworded.
const PERSON = { whose: "a relation after a possessive", list: "a list of relation words" };
const MEDIA = /\.(gif|png|jpe?g|webp|avif|svg|ico|mp4|webm|mov|mp3|wav|ogg|woff2?|ttf|otf|pdf)$/i;

class Refused extends Error {}
const refuse = (msg) => {
  throw new Refused(msg);
};

const git = (cwd, args, env = {}) =>
  execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });

function tool(cmd) {
  const dir = process.env.PUBLISH_TOOLS_DIR || join(homedir(), ".cache/scan-tools/bin");
  if (existsSync(join(dir, cmd))) return join(dir, cmd);
  const r = spawnSync("sh", ["-c", `command -v ${cmd}`], { encoding: "utf8" });
  if (r.status !== 0 || !r.stdout.trim()) refuse(`setup: ${cmd} not found (run scripts/setup-scan-tools.sh)`);
  return r.stdout.trim();
}

// ---- private terms (same list format as the game's tools/privacy_check.py) ----
// The two default lists on this machine, in the order they are read.
export function termFiles() {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return [join(base, "portfolio-site/private-terms.txt"), join(base, "some-lights-on/private-terms.txt")];
}
export function loadTerms(files = []) {
  if (!files.length) files = termFiles();
  const terms = [];
  for (const f of files) {
    if (!f || !existsSync(f)) refuse(`setup: no terms list at ${f}`);
    let count = 0;
    let nameOnly = false;
    for (const raw of readFileSync(f, "utf8").split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (/^#\s*name-only\s*$/i.test(line)) {
        if (nameOnly) refuse(`setup: ${f} has #name-only twice in a row`);
        nameOnly = true;
        continue;
      }
      if (line.startsWith("#")) {
        if (nameOnly) refuse(`setup: ${f} has #name-only with no term after it`);
        continue;
      }
      count++;
      const body = line.normalize("NFKC").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      terms.push({ n: terms.length + 1, re: new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "giu"), nameOnly });
      nameOnly = false;
    }
    if (nameOnly) refuse(`setup: ${f} has #name-only with no term after it`);
    if (!count) refuse(`setup: terms list ${f} has no terms`);
  }
  return terms;
}
const termHits = (terms, text) => {
  const t = text.normalize("NFKC");
  return terms.filter((x) => [...t.matchAll(x.re)].some((m) => !x.nameOnly || /\p{Lu}/u.test(m[0]))).map((x) => x.n);
};

// ---- the two outside secret scanners ----
function gitleaks(dir, shown) {
  if (!existsSync(GITLEAKS_CONFIG)) refuse(`setup: no ${GITLEAKS_CONFIG}`);
  const bin = tool("gitleaks");
  const help = spawnSync(bin, ["--help"], { encoding: "utf8" });
  const helpText = `${help.stdout ?? ""}${help.stderr ?? ""}`;
  const modern = /^\s+git\s/m.test(helpText);
  // 8.30 can be told to ignore inline allow markers; older builds can't (the suppress check still fails them).
  const ignoreAllow = (sub) => {
    const h = spawnSync(bin, [sub, "--help"], { encoding: "utf8" });
    return /--ignore-gitleaks-allow/.test(`${h.stdout ?? ""}${h.stderr ?? ""}`) ? ["--ignore-gitleaks-allow"] : [];
  };
  const runs = modern ? [["dir", dir], ["git", dir]] : [["detect", "--no-git", "--source", dir], ["detect", "--source", dir]];
  const work = mkdtempSync(join(tmpdir(), "publish-gitleaks-"));
  const found = [];
  try {
    for (const args of runs) {
      const report = join(work, "report.json");
      rmSync(report, { force: true });
      const r = spawnSync(bin, [...args, ...ignoreAllow(args[0]), "--config", GITLEAKS_CONFIG, "--redact", "--no-banner", "--report-format", "json", "--report-path", report, "--exit-code", "1"], { encoding: "utf8" });
      if (r.status !== 0 && r.status !== 1) refuse(`setup: gitleaks ${args[0]} exited ${r.status ?? r.signal}`);
      if (!existsSync(report)) refuse(`setup: gitleaks ${args[0]} wrote no report, so it can't be shown to have scanned`);
      let hits;
      try {
        hits = JSON.parse(readFileSync(report, "utf8") || "[]");
      } catch {
        refuse(`setup: gitleaks ${args[0]}'s report isn't JSON`);
      }
      if (r.status === 1 && !hits.length) refuse(`setup: gitleaks ${args[0]} failed but reported nothing`);
      for (const h of hits) {
        const rel = h.File ? String(h.File).replace(resolve(dir) + "/", "").replace(/^\.\//, "") : "";
        found.push({ check: "gitleaks", kind: "secret", text: `secret: gitleaks ${h.RuleID} at ${rel ? shown(rel) : "the commit"}:${h.StartLine}` });
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return found;
}

function trufflehog(dir) {
  const bin = tool("trufflehog");
  const found = [];
  for (const args of [["filesystem", dir], ["git", pathToFileURL(resolve(dir)).href]]) {
    const r = spawnSync(bin, [...args, "--json", "--no-verification", "--no-update", "--fail"], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (r.status !== 0 && r.status !== 183) refuse(`setup: trufflehog ${args[0]} exited ${r.status ?? r.signal}`);
    // It logs `finished scanning` with a chunk count; no such line, or 0 chunks, means it didn't scan.
    const logs = `${r.stderr ?? ""}\n${r.stdout ?? ""}`;
    const fin = logs.split("\n").find((l) => /finished scanning/.test(l)) ?? "";
    const chunks = Number(fin.match(/"?chunks"?["\s:=]+(\d+)/)?.[1] ?? 0);
    if (!(chunks > 0)) refuse(`setup: trufflehog ${args[0]} shows no sign of having scanned`);
    let n = 0;
    for (const line of (r.stdout ?? "").split("\n")) {
      let j;
      try {
        j = JSON.parse(line);
      } catch {
        continue;
      }
      if (!j?.DetectorName) continue;
      n++;
      found.push({ check: "trufflehog", kind: "secret", text: `secret: trufflehog ${j.DetectorName} in ${args[0] === "git" ? "the commit" : "the files"}` });
    }
    if (r.status === 183 && !n) refuse(`setup: trufflehog ${args[0]} failed but reported nothing`);
  }
  return found;
}

// What each scanner says its version is, printed beside CLEAN (never used to decide anything).
function versionOf(cmd) {
  try {
    const r = spawnSync(tool(cmd), cmd === "gitleaks" ? ["version"] : ["--version"], { encoding: "utf8", timeout: 20_000 });
    return `${r.stdout ?? ""}${r.stderr ?? ""}`.match(/\d+\.\d+\.\d+/)?.[0] ?? "unknown";
  } catch {
    return "unknown";
  }
}

// ---- the scan ----
export async function scan(dir, { terms: termFiles = [], skip = [] } = {}) {
  if (!dir || !existsSync(join(dir, ".git"))) refuse(`setup: ${dir || "(no directory)"} isn't a git repo`);
  const terms = loadTerms(termFiles);
  const on = (c) => !skip.includes(c);
  const problems = [];
  const add = (check, kind, text) => problems.push({ check, kind, text });

  if (git(dir, ["status", "--porcelain", "--untracked-files=all", "--ignored=no"]).trim())
    refuse("setup: the working tree differs from the commit, so the scan wouldn't cover what's pushed");
  if (git(dir, ["ls-files", "--others", "--ignored", "--exclude-standard"]).trim())
    refuse("setup: the directory holds ignored files that aren't in the commit");
  const tree = git(dir, ["rev-parse", "HEAD^{tree}"]).trim();

  const commits = git(dir, ["rev-list", "--all"]).trim().split("\n").filter(Boolean);
  if (on("history") && commits.length !== 1) add("history", "history", `history: ${commits.length} commits reachable, want exactly 1`);
  const [an, ae, cn, ce, ...msg] = git(dir, ["log", "-1", "--format=%an%n%ae%n%cn%n%ce%n%B"]).split("\n");
  const meta = [an, ae, cn, ce, ...msg].join("\n");
  if (on("identity") && (ae !== NOREPLY || ce !== NOREPLY)) add("identity", "identity", "identity: the author or committer email isn't the GitHub noreply address");
  if (on("term")) for (const n of termHits(terms, meta)) add("term", "term", `term #${n} in the commit's author, committer or message`);
  if (on("tokens")) for (const [k, re] of TOKENS) if (re.test(meta)) add("tokens", "secret", `secret: ${k} in the commit's author, committer or message`);
  if (on("suppress") && MARKERS.some((re) => re.test(meta))) add("suppress", "suppress", "suppress: a scanner-ignore marker in the commit's message");
  // Read as one run of words, so a line break in the message can't split a possessive from its relation.
  if (on("person")) for (const r of personRules(meta.replace(/\s+/g, " "))) add("person", "person", `person: ${PERSON[r]} in the commit's author, committer or message`);

  const files = git(dir, ["ls-files", "-z"]).split("\0").filter(Boolean);
  const tsv = files.includes("scripts/publish-assets.tsv") ? readFileSync(join(dir, "scripts/publish-assets.tsv"), "utf8") : "";
  const rows = new Map(
    tsv.split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
      const [p, ...src] = l.split("\t");
      return [p, src.join("\t")];
    }),
  );
  if (on("asset"))
    for (const [p, src] of rows) {
      // A listed path that trips the term or person check is never printed, like a file's path below.
      const listed = termHits(terms, p).length || personRulesInPath(p).length ? "a path that can't be shown" : p;
      if (!files.includes(p)) add("asset", "asset", `asset: scripts/publish-assets.tsv lists ${listed}, which isn't in the tree`);
      if (!src.trim()) add("asset", "asset", `asset: scripts/publish-assets.tsv gives ${listed} no source`);
    }

  files.forEach((f, i) => {
    const pathTerms = termHits(terms, f);
    const pathPerson = personRulesInPath(f);
    const shown = pathTerms.length || pathPerson.length ? `file ${i + 1}` : f;
    if (on("term")) for (const n of pathTerms) add("term", "term", `term #${n} in the path of file ${i + 1}`);
    if (on("person")) for (const r of pathPerson) add("person", "person", `person: ${PERSON[r]} in the path of file ${i + 1}`);
    if (on("path") && NEVER.some((re) => re.test(f))) add("path", "path", `path: ${shown} must never be published`);
    if (on("suppress") && IGNORE_FILES.test(f)) add("suppress", "suppress", `suppress: ${shown} is a scanner ignore file`);
    if (on("asset") && MEDIA.test(f) && !rows.has(f)) add("asset", "asset", `asset: ${shown} has no source in scripts/publish-assets.tsv`);
    const buf = readFileSync(join(dir, f));
    if (on("suppress") && buf.includes(0) && MARKERS.some((re) => re.test(buf.toString("latin1")))) add("suppress", "suppress", `suppress: ${shown} (binary) holds a scanner-ignore marker`);
    if (buf.includes(0)) return; // binary: the scanners still read it, line checks don't
    buf.toString("utf8").split("\n").forEach((line, j) => {
      const at = `${shown}:${j + 1}`;
      if (on("term")) for (const n of termHits(terms, line)) add("term", "term", `term #${n} at ${at}`);
      if (on("tokens")) for (const [k, re] of TOKENS) if (re.test(line)) add("tokens", "secret", `secret: ${k} at ${at}`);
      if (on("suppress") && MARKERS.some((re) => re.test(line))) add("suppress", "suppress", `suppress: a scanner-ignore marker at ${at}`);
      if (on("email")) for (const a of line.match(EMAIL) ?? []) if (!emailOk(a, f)) add("email", "email", `email: ${at} has an address that isn't on the allowlist`);
      if (on("person")) for (const r of personRules(line)) add("person", "person", `person: ${PERSON[r]} at ${at}`);
    });
  });

  const shownPath = (rel) => (termHits(terms, rel).length || personRulesInPath(rel).length ? `file ${files.indexOf(rel) + 1}` : rel);
  if (on("gitleaks")) problems.push(...gitleaks(dir, shownPath));
  if (on("trufflehog")) problems.push(...trufflehog(dir));
  const scanners = ["gitleaks", "trufflehog"].filter(on).map((c) => `${c} ${versionOf(c)}`).join(", ");
  return { clean: problems.length === 0, tree, problems, scanners };
}

// ---- stage, push, verify ----
function stage(ref, out) {
  if (!ref || !out) refuse("usage: stage <ref> <dir>");
  if (existsSync(out)) refuse(`stage: ${out} already exists`);
  const src = process.cwd();
  const commit = git(src, ["rev-parse", "--verify", `${ref}^{commit}`]).trim();
  const tree = git(src, ["rev-parse", `${commit}^{tree}`]).trim();
  mkdirSync(dirname(resolve(out)), { recursive: true });
  git(src, ["init", "-q", "-b", "main", out]);
  git(out, ["fetch", "-q", "--no-tags", "--depth=1", resolve(src), commit]);
  const c = git(out, ["commit-tree", tree, "-m", MESSAGE], IDENTITY).trim();
  git(out, ["update-ref", "refs/heads/main", c]);
  git(out, ["reset", "-q", "--hard", "main"]);
  // Drop everything from the private repo: the fetched commit, its shallow marker and the reflog.
  rmSync(join(out, ".git/FETCH_HEAD"), { force: true });
  rmSync(join(out, ".git/shallow"), { force: true });
  git(out, ["reflog", "expire", "--expire=now", "--all"]);
  git(out, ["gc", "-q", "--prune=now"]);
  if (git(out, ["rev-parse", "HEAD^{tree}"]).trim() !== tree) refuse("stage: the staged tree doesn't match");
  console.log(`STAGED ${c} tree ${tree}`);
}

async function verify(remote, expect, terms, signedOut) {
  if (!remote || !/^[0-9a-f]{40}$/.test(expect ?? "")) refuse("usage: verify <remote> --expect <tree>");
  const work = mkdtempSync(join(tmpdir(), "publish-verify-"));
  const clone = join(work, "clone");
  try {
    const env = signedOut ? { GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/bin/false", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } : { GIT_TERMINAL_PROMPT: "0" };
    // Signed out: no credential helper and no prompt, so a private repo can't be read.
    git(work, [...(signedOut ? ["-c", "credential.helper="] : []), "clone", "-q", "--no-local", remote, clone], env);
    const refs = git(clone, ["ls-remote", "origin"]).trim().split("\n").map((l) => l.split("\t")[1]).filter((r) => r && r !== "HEAD");
    if (JSON.stringify(refs) !== '["refs/heads/main"]') refuse(`verify: the remote has ${refs.length} refs (${refs.slice(0, 5).join(", ")}), want only refs/heads/main`);
    const r = await scan(clone, { terms });
    if (!r.clean) {
      for (const p of r.problems) console.log(p.text);
      refuse(`verify: the remote's copy doesn't scan clean (${r.problems.length} problems)`);
    }
    if (r.tree !== expect) refuse(`verify: the remote's tree ${r.tree} isn't the expected ${expect}`);
    return r.tree;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function push(dir, remote, expect, terms) {
  if (!dir || !remote || !/^[0-9a-f]{40}$/.test(expect ?? "")) refuse("usage: push <dir> <remote> --expect <tree>");
  const r = await scan(dir, { terms });
  if (!r.clean) {
    for (const p of r.problems) console.log(p.text);
    refuse(`push: the scan found ${r.problems.length} problems; nothing was pushed`);
  }
  if (r.tree !== expect) refuse(`push: the candidate's tree ${r.tree} isn't the approved ${expect}; nothing was pushed`);
  git(dir, ["push", "-q", remote, "refs/heads/main:refs/heads/main"]);
  console.log(`PUSHED ${r.tree}`);
  console.log(`VERIFIED ${await verify(remote, expect, terms, false)}`);
}

// ---- issues: triage, plan, apply ----
function issueRows(issues, terms) {
  return [...issues]
    .sort((a, b) => a.number - b.number)
    .map((i) => {
      const text = `${i.title ?? ""}\n${i.body ?? ""}`;
      const why = [];
      if (termHits(terms, text).length) why.push("a private term");
      if ((text.match(EMAIL) ?? []).some((a) => !emailOk(a, ""))) why.push("a personal address");
      if (TOKENS.some(([, re]) => re.test(text)) || LOOSE.some((re) => re.test(text))) why.push("a token shape");
      return { issue: i, held: why.length ? `held: ${why.join(", ")}` : null };
    });
}

function plan(issues, sheet, terms) {
  const rows = issueRows(issues, terms);
  const errors = [];
  if (!sheet || !Array.isArray(sheet.issues)) refuse("plan: the triage sheet has no issues list");
  const labels = new Set(Array.isArray(sheet.labels) ? sheet.labels : []);
  const by = new Map();
  for (const x of sheet.issues) {
    if (by.has(x.number)) errors.push(`#${x.number} is in the sheet twice`);
    by.set(x.number, x);
    if (!rows.some((r) => r.issue.number === x.number)) errors.push(`#${x.number} isn't in the export`);
  }
  for (const { issue, held } of rows) {
    const x = by.get(issue.number);
    if (!x) {
      errors.push(`#${issue.number} has no decision`);
      continue;
    }
    if (!["keep", "close", "merge"].includes(x.decision)) errors.push(`#${issue.number}: decision must be keep, close or merge`);
    if (typeof x.reason !== "string" || !x.reason.trim() || /[\r\n]/.test(x.reason) || x.reason.length > 120) errors.push(`#${issue.number}: the reason must be one line of at most 120 characters`);
    if (x.decision === "merge") {
      if (by.get(x.into)?.decision !== "keep") errors.push(`#${issue.number}: merges into #${x.into}, which isn't kept`);
      if (held) errors.push(`#${issue.number}: held, so it can't be merged into a public issue`);
    }
    if (x.decision === "keep") {
      for (const l of x.labels ?? []) if (!labels.has(l)) errors.push(`#${issue.number}: label "${l}" isn't in the sheet's label set`);
      if (held && !x.rewrite) errors.push(`#${issue.number}: held, so it can only be kept with a rewrite`);
      if (x.rewrite && (typeof x.rewrite.title !== "string" || typeof x.rewrite.body !== "string" || issueRows([{ number: 0, ...x.rewrite }], terms)[0].held))
        errors.push(`#${issue.number}: the rewrite needs a title and body and must scan clean`);
    }
  }
  if (errors.length) {
    for (const e of errors) console.log(e);
    refuse(`plan: the triage sheet has ${errors.length} problems; nothing planned`);
  }
  const decided = (n) => by.get(n);
  const carry = rows
    .filter(({ issue }) => decided(issue.number).decision === "keep")
    .map(({ issue }) => {
      const x = decided(issue.number);
      const base = x.rewrite ?? issue;
      let body = base.body ?? "";
      for (const { issue: m } of rows.filter(({ issue: o }) => decided(o.number).decision === "merge" && decided(o.number).into === issue.number))
        body += `\n\n### Merged from: ${m.title}\n\n${m.body ?? ""}`;
      return { from: issue.number, title: base.title, body: `${body}\n\n_Moved from the private repo, where it was #${issue.number}._`, labels: x.labels ?? [] };
    });
  return {
    labels: [...labels],
    carry,
    closed: rows.filter(({ issue }) => decided(issue.number).decision === "close").map(({ issue }) => issue.number),
    merged: rows.filter(({ issue }) => decided(issue.number).decision === "merge").map(({ issue }) => ({ from: issue.number, into: decided(issue.number).into })),
  };
}

function apply(p, repo, project) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "") || !/^\d+$/.test(project ?? "")) refuse("usage: issues --apply ... --repo OWNER/NAME --project N");
  const owner = repo.split("/")[0];
  const gh = (args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  for (const l of p.labels) gh(["label", "create", l, "--repo", repo, "--force"]);
  const map = {};
  const work = mkdtempSync(join(tmpdir(), "publish-issues-"));
  try {
    for (const x of p.carry) {
      const bodyFile = join(work, `${x.from}.md`);
      writeFileSync(bodyFile, x.body);
      const url = gh(["issue", "create", "--repo", repo, "--title", x.title, "--body-file", bodyFile, ...x.labels.flatMap((l) => ["--label", l])]);
      gh(["project", "item-add", project, "--owner", owner, "--url", url]);
      map[x.from] = Number(url.split("/").pop());
      console.log(`#${x.from} -> #${map[x.from]}`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
    const out = join(homedir(), ".cache/portfolio-site/publish/issue-map.json");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(map, null, 2) + "\n");
    console.log(`map: ${out}`);
  }
}

// ---- command line ----
const FLAGS = {
  stage: { value: [], bool: [] },
  scan: { value: ["--terms"], bool: [] },
  push: { value: ["--terms", "--expect"], bool: [] },
  verify: { value: ["--terms", "--expect"], bool: ["--signed-out"] },
  issues: { value: ["--terms", "--triage", "--plan", "--apply", "--repo", "--project"], bool: [] },
};

async function main(argv) {
  const [cmd, ...rest] = argv;
  const spec = FLAGS[cmd];
  if (!spec) refuse("usage: node scripts/publish.mjs stage|scan|push|verify|issues ... (see the top of this file)");
  const values = {};
  const bools = new Set();
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (spec.value.includes(a)) {
      if (rest[i + 1] === undefined) refuse(`usage: ${a} needs a value`);
      (values[a] ??= []).push(rest[++i]);
    } else if (spec.bool.includes(a)) bools.add(a);
    else if (a.startsWith("-")) refuse(`usage: ${cmd} doesn't take ${a}`);
    else pos.push(a);
  }
  const one = (f) => values[f]?.[0];
  const terms = values["--terms"] ?? [];

  if (cmd === "stage") stage(pos[0], pos[1]);
  else if (cmd === "scan") {
    if (pos.length !== 1) refuse("usage: scan <dir> [--terms FILE]...");
    const r = await scan(pos[0], { terms });
    for (const p of r.problems) console.log(p.text);
    if (!r.clean) {
      console.log(`NOT CLEAN: ${r.problems.length} problems`);
      return 1;
    }
    console.log(`scanners: ${r.scanners}`);
    console.log(`CLEAN ${r.tree}`);
  } else if (cmd === "push") await push(pos[0], pos[1], one("--expect"), terms);
  else if (cmd === "verify") console.log(`VERIFIED ${await verify(pos[0], one("--expect"), terms, bools.has("--signed-out"))}`);
  else if (cmd === "issues") {
    const t = loadTerms(terms);
    const readJson = (f, what) => {
      if (!f || !existsSync(f)) refuse(`usage: no ${what} file`);
      return JSON.parse(readFileSync(f, "utf8"));
    };
    if (one("--plan") || one("--apply")) {
      const exp = readJson(one("--plan") ?? one("--apply"), "export");
      const p = plan(exp, readJson(one("--triage"), "triage sheet"), t);
      if (one("--apply")) apply(p, one("--repo"), one("--project"));
      else console.log(JSON.stringify(p, null, 2));
    } else {
      const exp = readJson(one("--triage"), "export");
      const sheet = {
        labels: [],
        issues: issueRows(exp, t).map(({ issue, held }) =>
          held
            ? { number: issue.number, scan: held, decision: null, reason: null, labels: [] }
            : { number: issue.number, scan: "clean", title: issue.title, decision: null, reason: null, labels: [] },
        ),
      };
      console.log(JSON.stringify(sheet, null, 2));
    }
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code ?? 0),
    (e) => {
      console.error(e instanceof Refused ? e.message : `setup: ${String(e.message).split("\n")[0]}`);
      process.exit(2);
    },
  );
}
