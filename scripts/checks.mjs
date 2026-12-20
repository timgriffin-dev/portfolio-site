#!/usr/bin/env node
// The public check runner (spec 022): `npm run checks`.
//
// Runs this repo's checks one at a time, exactly as evals/evals.toml writes them, and prints one
// line per finished check in the public format the site's Growing tab shows:
//
//   E189 pass The first flip is smooth · 2.8° per frame (limit 3°)
//
// It is the same command CI runs (.github/workflows/checks.yml). Plain Node, no dependencies.
//
//   npm run checks                      every check, in file order
//   npm run checks -- --only E200 E201  just these
//   npm run checks -- --list            <id> <GitHub|local> <public name>, running nothing
//   npm run checks -- --ci              skip the timing checks (they run on a quiet machine, not in CI)
//   npm run checks -- --shard 2/6       every 6th check, starting with the 2nd
//   npm run checks -- --baseline        "failing first": exit 0 only if every check it ran failed
//   npm run checks -- --log             also print each check's own output (CI does, so its log has it)
//   npm run checks -- --post            in GitHub Actions: post the lines as a check run on the commit
//   npm run checks -- --file other.toml read another checks file
//   npm run checks -- --write-names     write api/src/public-names.json, the names the site may show
//
// A check's own output is never part of a line and is never posted: only its result, its public
// name and its last `MEASURE: <text>` line, and those only if they pass the same sanitiser the
// site uses (api/src/contract.ts).
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MEASURE, formatLine, parseLine } from "../api/src/contract.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const NAMES_FILE = join(HERE, "..", "api", "src", "public-names.json");
const DRAFTS_FILE = join("specs", "022-public-names.tsv"); // names drafted with the spec, until evals.toml holds them
const FLAGS = ["--list", "--ci", "--baseline", "--log", "--post", "--write-names"];
const TAKES_VALUE = ["--file", "--shard"];

function usage(problem) {
  console.error(`${problem}\nusage: npm run checks -- [--only <id>...] [--list] [--ci] [--shard i/n] [--baseline] [--log] [--post] [--file <toml>] [--write-names]`);
  process.exit(2);
}

// ---- arguments -------------------------------------------------------------------------------
const opt = { only: null, file: join("evals", "evals.toml"), shard: null };
for (let argv = process.argv.slice(2), i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (FLAGS.includes(a)) opt[a.slice(2)] = true;
  else if (TAKES_VALUE.includes(a)) {
    if (argv[i + 1] === undefined) usage(`${a} needs a value`);
    opt[a.slice(2)] = argv[++i];
  } else if (a === "--only") {
    opt.only = [];
    while (argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) opt.only.push(argv[++i]);
    if (!opt.only.length) usage("--only needs at least one id");
  } else usage(`unknown argument ${a}`);
}
let shard = null;
if (opt.shard !== null) {
  const m = /^(\d+)\/(\d+)$/.exec(opt.shard);
  if (!m || +m[1] < 1 || +m[1] > +m[2]) usage(`--shard wants i/n, such as 2/6 (got ${opt.shard})`);
  shard = { i: +m[1], n: +m[2] };
}

// ---- the checks file -------------------------------------------------------------------------
// Reads [[eval]] blocks of the simple form this repo uses: one `key = "string"` or `key = number` per line.
function readChecks(path) {
  if (!existsSync(path)) usage(`no ${path}`);
  const out = [];
  let cur = null;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (/^\s*\[\[eval\]\]\s*$/.test(line)) { cur = {}; out.push(cur); continue; }
    const m = /^\s*([A-Za-z_]+)\s*=\s*(.+?)\s*$/.exec(line);
    if (!cur || !m) continue;
    const text = /^"(?:[^"\\]|\\.)*"/.exec(m[2])?.[0];
    cur[m[1]] = text ? JSON.parse(text) : Number(m[2].replace(/\s+#.*$/, ""));
  }
  return out.filter((c) => typeof c.id === "string" && typeof c.run === "string");
}

const readJson = (path) => { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return {}; } };
const known = readJson(NAMES_FILE);
const all = readChecks(opt.file);
// A check's public name: its `public` field, or the name this runner already knows for its ID.
const nameOf = (c) => (typeof c.public === "string" ? c.public : typeof known[c.id] === "string" ? known[c.id] : null);
const local = (c) => c.lane === "timing";

if (opt["write-names"]) {
  const drafts = {};
  if (existsSync(DRAFTS_FILE))
    for (const row of readFileSync(DRAFTS_FILE, "utf8").split("\n")) {
      const [id, name] = row.split("\t");
      if (/^E\d+$/.test(id) && name?.trim()) drafts[id] = name.trim();
    }
  const names = {};
  for (const c of all) {
    const name = typeof c.public === "string" ? c.public : drafts[c.id];
    if (name) names[c.id] = name;
    else console.error(`${c.id} has no public name yet`);
  }
  writeFileSync(NAMES_FILE, JSON.stringify(names, null, 2) + "\n");
  console.log(`wrote ${Object.keys(names).length} names to api/src/public-names.json`);
  process.exit(0);
}

let chosen = all;
if (opt.only) {
  const missing = opt.only.filter((id) => !all.some((c) => c.id === id));
  if (missing.length) usage(`no such check: ${missing.join(", ")}`);
  chosen = chosen.filter((c) => opt.only.includes(c.id));
}
if (opt.ci) chosen = chosen.filter((c) => !local(c));
if (shard) chosen = chosen.filter((_, k) => k % shard.n === shard.i - 1);

if (opt.list) {
  for (const c of chosen) console.log(`${c.id} ${local(c) ? "local" : "GitHub"} ${nameOf(c) ?? "(no public name yet)"}`);
  process.exit(0);
}

// ---- running one check -----------------------------------------------------------------------
const KEEP = 1 << 20; // the last megabyte of a check's output is enough for its MEASURE line and the log
let running = null;

function runCheck(c) {
  return new Promise((done) => {
    // A check never sees the token this runner posts with, nor the commit it posts on (a check
    // that tries the runner itself, as E212 does, must not inherit either).
    const env = { ...process.env };
    for (const k of ["GITHUB_TOKEN", "GH_TOKEN", "ACTIONS_RUNTIME_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "CHECKS_SHA"]) delete env[k];
    const child = spawn("bash", ["-c", c.run], { env, stdio: ["ignore", "pipe", "pipe"], detached: true });
    running = child;
    let out = "", both = "", timedOut = false;
    child.stdout.on("data", (d) => { out = (out + d).slice(-KEEP); if (opt.log) both = (both + d).slice(-KEEP); });
    child.stderr.on("data", (d) => { if (opt.log) both = (both + d).slice(-KEEP); });
    const timer = setTimeout(() => { timedOut = true; stop(child); }, (Number(c.timeout) > 0 ? Number(c.timeout) : 600) * 1000);
    child.on("error", () => { clearTimeout(timer); running = null; done({ result: "fail", measure: null, log: both }); });
    child.on("close", (code) => {
      clearTimeout(timer);
      running = null;
      const measure = [...out.matchAll(/^MEASURE: (.+)$/gm)].at(-1)?.[1].trim() ?? null;
      done({ result: code === 0 && !timedOut ? "pass" : "fail", measure, log: both + (timedOut ? `\n(timed out after ${c.timeout} s)\n` : "") });
    });
  });
}
function stop(child) {
  try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
}

// The line for a finished check, or null if nothing about it may be shown.
function lineFor(c, result, measure) {
  const name = nameOf(c);
  if (!name) return null;
  const full = measure && measure.length <= 60 ? formatLine(c.id, result, name, measure) : null;
  if (full && parseLine(full)) {
    if (!MEASURE.test(measure)) console.error(`${c.id}: the site shows a measure only as a number, a unit and a limit; "${measure}" will be hidden there`);
    return full;
  }
  const plain = formatLine(c.id, result, name);
  return parseLine(plain) ? plain : null;
}

// ---- posting to GitHub (in Actions only) -----------------------------------------------------
// One check run on the commit, named "evals" ("evals (i/n)" per shard, "evals (failing first)"
// for a baseline), with the lines as its text and the Actions run as its details link. It uses
// the workflow's own GITHUB_TOKEN, so GitHub records it as posted by GitHub Actions.
const E = process.env;
const post = opt.post
  ? {
      api: (E.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, ""),
      token: E.GITHUB_TOKEN,
      repo: E.GITHUB_REPOSITORY,
      // On a pull request GITHUB_SHA is the merge commit; the workflow passes the commit it checked out.
      sha: E.CHECKS_SHA || E.GITHUB_SHA,
      details: `${E.GITHUB_SERVER_URL || "https://github.com"}/${E.GITHUB_REPOSITORY}/actions/runs/${E.GITHUB_RUN_ID}`,
      id: null,
      last: 0,
    }
  : null;
if (post && !(post.token && post.repo && post.sha && E.GITHUB_RUN_ID)) usage("--post needs GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA and GITHUB_RUN_ID (it is for GitHub Actions)");

async function github(method, path, body) {
  try {
    const res = await fetch(`${post.api}/repos/${post.repo}/${path}`, {
      method,
      headers: { authorization: `Bearer ${post.token}`, accept: "application/vnd.github+json", "content-type": "application/json", "x-github-api-version": "2022-11-28", "user-agent": "portfolio-site-checks" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return await res.json();
  } catch (e) {
    console.error(`couldn't post to GitHub (${method} ${path}): ${e.message}`);
    return null;
  }
}

const lines = [];
const results = [];
const tally = () => `${results.length} of ${chosen.length} checks`;
function output() {
  const failed = results.filter((r) => r === "fail").length;
  const note = opt.baseline ? "\n\nFailing first: these checks are run before the work they check exists, so each one is expected to fail." : "";
  const out = { title: `${tally()}${failed ? `, ${failed} failed` : ""}`, summary: tally() + note };
  if (lines.length) out.text = lines.join("\n");
  return out;
}
const expected = () => (opt.baseline ? results.length > 0 && results.every((r) => r === "fail") : !results.includes("fail"));

async function postStart() {
  const name = opt.baseline ? "evals (failing first)" : shard ? `evals (${shard.i}/${shard.n})` : "evals";
  const made = await github("POST", "check-runs", { name, head_sha: post.sha, status: "in_progress", started_at: new Date().toISOString(), details_url: post.details, output: output() });
  post.id = made?.id ?? null;
  post.last = Date.now();
}
async function postProgress() {
  if (post.id === null || Date.now() - post.last < 10_000) return;
  post.last = Date.now();
  await github("PATCH", `check-runs/${post.id}`, { output: output() });
}
async function postEnd(conclusion) {
  if (post.id === null) return;
  await github("PATCH", `check-runs/${post.id}`, { status: "completed", conclusion, completed_at: new Date().toISOString(), output: output() });
}

// ---- the run ---------------------------------------------------------------------------------
// Cancelled (Actions sends SIGINT, then SIGTERM): stop the check and close the check run, so the
// site doesn't show a run as going that never finished.
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    if (running) stop(running);
    if (post) await postEnd("cancelled");
    process.exit(130);
  });

if (post) await postStart();
for (const c of chosen) {
  const { result, measure, log } = await runCheck(c);
  if (stopping) break;
  results.push(result);
  if (opt.log && log.trim()) console.log(`::group::${c.id} output\n${log.trimEnd()}\n::endgroup::`);
  const line = lineFor(c, result, measure);
  if (line) { lines.push(line); console.log(line); }
  else console.error(`${c.id} ${result}, but it has no public name that can be shown`);
  if (post) await postProgress();
}
if (!stopping) {
  const ok = expected();
  if (post) await postEnd(ok ? "success" : "failure");
  const failed = results.filter((r) => r === "fail").length;
  console.error(`${results.length} checks: ${results.length - failed} passed, ${failed} failed${opt.baseline ? (ok ? " (failing first, as expected)" : " (failing first wanted every check to fail)") : ""}`);
  process.exit(ok ? 0 : 1);
}
