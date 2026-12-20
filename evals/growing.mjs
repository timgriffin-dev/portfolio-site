// Spec 022 (the Growing tab, #99): E200-E209. Run from the repo root as `node evals/growing.mjs <part>`:
//   names    (E200) every eval in evals.toml has a short, plain `public` name a visitor can read
//   contract (E201) api/src/contract.ts reads the public line format from a check run and from
//                   commit statuses into the same shape
//   sanitise (E202) lines with paths, tokens, addresses, links or private words are dropped and
//                   counted as hidden, and nothing of them reaches the output
//   route    (E203) api/growing.ts: GitHub with the token, conditional requests, a CDN cache header,
//                   the token never in the reply, graceful when GitHub says no
//   tab      (E204) homepage: Notes and Growing tabs; the tab's code and data load only when opened
//   poll     (E205) the tab fetches only while open and visible, at the interval the reply sets
//   stream   (E206) lines stream in without redrawing old ones; dot only while running; "ran N ago"
//   motion   (E207) Reduce Motion: the dot stays, but doesn't pulse
//   empty    (E208) nothing yet, or GitHub unreachable: honest words, never made-up lines
//   weight   (E209) the tab is its own chunk, reached only by import(); the first load barely grows
//   provenance (E210) where a line ran comes from GitHub's own record (the app or bot that posted
//                   it), never from its text; the route merges a commit's runs and lists recent
//                   runs, red ones and failing-first ones included
//   trail    (E211) each row says where it ran and links its log or commit; history keeps red runs
//   runner   (E212) `npm run checks`: the public runner anyone can rerun, its lines and its posts
//   clean-clone (E212) the README's commands from a clean clone with a fresh HOME match this checkout
//   workflow (E213) the CI workflow and the README's "check it yourself" command
//   baseline-link (E214) every spec from 022 on links the CI run where its checks failed first
// Security (2026-12-09: the route is an Azure Static Web Apps managed Function in api/, no Astro adapter):
//   allowlist (E215) the route's reply holds only allowlisted public names, results, times and links
//                   it builds itself; a stand-in GitHub full of private text leaks none of it
//   token    (E216) built (site and api/) with a canary token in the environment, no output file holds
//                   it; only the route reads it, from process.env at request time
//   inputs   (E217) the route ignores every query, body, header and param; the repo is fixed in code
//   text     (E218) the tab puts hostile names and links on the page as text, never as HTML
//   pages    (E219) every page main builds is still a static file, its size within budget, and no
//                   Static Web Apps route sends a page to the function
// (E203 also covers the cache: Cache-Control s-maxage=60 and one GitHub round for many calls.)
// names, contract, sanitise, route, provenance, runner, workflow, baseline-link, allowlist and inputs need
// no build; token and pages build for themselves. The rest run after `npm run build`.
// The browser parts answer /api/growing themselves (request interception), so they never touch
// GitHub. Selector contract the tab must meet: tabs are [role=tab] in a [role=tablist] in the
// notes section, named "Notes" and "Growing"; the panel is [role=tabpanel] labelled by its tab;
// each check is a [data-check] row with data-result="pass|fail|skip"; the running dot is .growing-dot.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const part = process.argv[2];
const problems = [];
const bad = (m) => problems.push(m);
const control = (what, ok) => { if (!ok) bad(`control: ${what}`); };
const finish = (id, passMsg) => {
  if (problems.length) {
    console.error(`FAIL (${id}):\n- ` + [...new Set(problems)].slice(0, 40).join("\n- "));
    process.exit(1);
  }
  console.log(`PASS (${id}): ${passMsg}`);
  process.exit(0);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = "timgriffin-dev/portfolio-site";
const PR_URL = `https://github.com/${REPO}/pull/99`;
// The route is an Azure Static Web Apps managed Function (spec 022, 2026-12-09). Its logic is
// api/src/growing.ts, `GET()` with no parameters, returning a web Response; the Functions
// registration in api/src/functions/growing.ts only calls it. Node imports the logic directly.
// Calls pass what Azure would (a request with query and params, and an invocation context), so
// a GET that starts reading them is caught.
const ROUTE = "api/src/growing.ts";
const REGISTER = "api/src/functions/growing.ts";
const CONTRACT = "api/src/contract.ts";
const NAMES_JSON = "api/src/public-names.json";
// Where the hosting move (spec 023) put the Static Web Apps config: the deploy's config_file_location.
const SWA_CONFIG = "infra/swa/staticwebapp.config.json";
// The eval runner runs each eval in a copy of the project with no .git, and says where the real
// checkout is. Git questions (tracked files, the base commit, a clone of this commit) go there.
const GIT_ROOT = process.env.HARNESS_PROJECT_DIR || ".";
const callRoute = (GET, href = "https://timgriffin.dev/api/growing", init = {}, extra = {}) => {
  const request = Object.assign(new Request(href, init), { query: new URL(href).searchParams, params: extra.params ?? {} });
  return GET(request, { invocationId: "e022", functionName: "growing", ...extra });
};
// The static site Astro builds (Static Web Apps serves dist/).
const SITE = existsSync("dist/client") ? "dist/client" : "dist";
// The route's clock is Date.now(); evals move it to step past the 60 s cache.
const realNow = Date.now;
let skew = 0;
Date.now = () => realNow() + skew;

// ---------------------------------------------------------------------------------------------
// Words and shapes no public text may hold (E200 for names, E202 for streamed lines). The same
// private words as E60 and E66, plus paths, links, tokens and eval-only jargon.
const PRIVATE = [
  [/harness/i, "harness"], [/\blead\b/i, "lead"], [/build's report/i, "the build's report"],
  [/notes\.md/i, "NOTES.md"], [/some[- ]?lights[- ]?on/i, "the private game"],
  [/\bTim\b(?! Griffin)/, "Tim by first name"], [/\(public\b/i, '"(public"'],
  [/\bclaude\b/i, "Claude"], [/\bagents?\b/i, "agent"], [/\bsessions?\b/i, "session"],
  [/\bprompts?\b/i, "prompt"], [/\btranscripts?\b/i, "transcript"],
];
const SECRETS = [
  [/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}/, "a GitHub token"], [/github_pat_/i, "a GitHub token"],
  [/\bsk-[A-Za-z0-9-]{8,}/, "an API key"], [/\bAKIA[0-9A-Z]{16}\b/, "an AWS key"],
  [/\bxox[abpr]-/, "a Slack token"], [/\b[A-Fa-f0-9]{32,}\b/, "a long hex string"],
  [/[A-Za-z0-9+_=-]{40,}/, "a long opaque string"],
];
const PLACES = [
  [/(^|[\s(])(\/(home|Users|root|tmp|var|etc|mnt|private)\b|~\/|\.\.?\/)/, "a path"],
  [/\b[A-Za-z]:\\/, "a Windows path"], [/file:\/\//i, "a file URL"], [/https?:\/\/|www\./i, "a link"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/, "an email address"],
];
const JARGON = [
  [/\bE\d+\b/, "an eval ID"], [/\bcontrols?\b/i, "control"], [/\bguards?\b/i, "guard"],
  [/\bfixtures?\b/i, "fixture"], [/\bevals?\b/i, "eval"], [/\bspecs?\b/i, "spec"],
  [/\bbaseline\b/i, "baseline"], [/\bchunks?\b/i, "chunk"], [/\bregex\b/i, "regex"],
  [/\bpuppeteer\b/i, "puppeteer"], [/#\d+/, "an issue number"], [/\//, "a slash"],
  [/\.(mjs|js|ts|astro|md|json|toml|html|css|py|sh|tsv)\b/i, "a file name"], [/[`"\t]/, "a quote, backtick or tab"],
];
const flags = (text, lists) => lists.flat().filter(([re]) => re.test(text)).map(([, what]) => what);

// Reads [[eval]] blocks of the simple form this repo uses (key = "string" | number per line).
function readEvals(path = "evals/evals.toml") {
  const out = [];
  let cur = null;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (/^\s*\[\[eval\]\]\s*$/.test(line)) { cur = {}; out.push(cur); continue; }
    const m = line.match(/^\s*([A-Za-z_]+)\s*=\s*(.+?)\s*$/);
    if (!cur || !m) continue;
    let v = m[2];
    if (v.startsWith('"')) v = JSON.parse(v.replace(/\s+#.*$/, "").match(/^"(?:[^"\\]|\\.)*"/)?.[0] ?? '""');
    else v = Number(v.replace(/\s+#.*$/, ""));
    cur[m[1]] = v;
  }
  return out;
}

export function nameProblems(name) {
  if (typeof name !== "string" || !name.trim()) return ["no public name"];
  const p = [];
  if (name.length > 60) p.push(`${name.length} characters (limit 60)`);
  if (name !== name.trim()) p.push("leading or trailing space");
  if (/\.$/.test(name)) p.push("ends with a full stop");
  for (const w of flags(name, [PRIVATE, SECRETS, PLACES, JARGON])) p.push(`names ${w}`);
  return p;
}

// ---------------------------------------------------------------------------------------------
// The public line format (data contract, spec 022). Fixtures shared by contract and sanitise.
const L189 = "E189 pass The first flip is smooth · 2.8° per frame (limit 3°)";
const WANT189 = { id: "E189", result: "pass", name: "The first flip is smooth", measure: "2.8° per frame (limit 3°)" };
const run = (over = {}) => ({
  id: 1, name: "evals", head_sha: "a".repeat(40), status: "in_progress", conclusion: null,
  started_at: "2026-12-08T10:00:00Z", completed_at: null,
  html_url: `https://github.com/${REPO}/runs/1`,
  output: { title: "3 of 40 checks", summary: "3 of 40 checks", text: [L189, "E5 fail Home and note pages score 95+ on mobile Lighthouse · 93 (limit 95)", "E7 skip Old browsers get the poster"].join("\n") },
  ...over,
});
const status = (context, state, description, created_at) => ({ context, state, description, created_at, target_url: null });

async function importSrc(rel, tag = "") {
  const path = resolve(rel);
  if (!existsSync(path)) { bad(`no ${rel} yet`); return null; }
  try { return await import(pathToFileURL(path).href + tag); }
  catch (e) { bad(`${rel} doesn't import in Node: ${String(e).split("\n")[0]}`); return null; }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strip = (l) => Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined && v !== null));

// The allowlist of public names: each eval's `public` field in evals.toml, or its draft in
// specs/022-public-names.tsv until the field lands (phase 7). The route may show no other name.
let ALLOWED = null;
function allowed() {
  if (ALLOWED) return ALLOWED;
  ALLOWED = {};
  for (const row of readFileSync("specs/022-public-names.tsv", "utf8").split("\n")) {
    const [id, name] = row.split("\t");
    if (/^E\d+$/.test(id) && name) ALLOWED[id] = name.trim();
  }
  for (const e of readEvals()) if (e.id && typeof e.public === "string") ALLOWED[e.id] = e.public;
  return ALLOWED;
}
const pub = (id, result, measure) => `${id} ${result} ${allowed()[id]}${measure ? ` · ${measure}` : ""}`;
// What a measure may be: a number, a unit, "per frame", and a limit. Nothing else passes the route.
const MEASURE = /^-?\d+(\.\d+)?\s?(°|%|ms|s|min|B|KB|MB|px|fps|frames?)?( per frame)?( \((limit|at most|at least) -?\d+(\.\d+)?\s?(°|%|ms|s|min|B|KB|MB|px|fps|frames?)?\))?$/;

// ---------------------------------------------------------------------------------------------
async function names() {
  for (const n of ["The garden draws by day and night", "Tim Griffin's name sits in the sky", "The plane turns under 3° a frame"])
    control(`good name "${n}" passes (${nameProblems(n)})`, nameProblems(n).length === 0);
  for (const n of ["Runs evals/foo.mjs", "The harness check passes", "E12 still holds", "Control holds", "x".repeat(61),
    "Token ghp_abcdefghijklmnopqrstuvwx", "Built in /home/someone", "Tim says so", "Some Lights On stays covered", "Guard: weight", "See #51", "The lead signs off"])
    control(`bad name "${n.slice(0, 30)}" caught`, nameProblems(n).length > 0);
  const evals = readEvals();
  control(`>= 150 evals read (read ${evals.length})`, evals.length >= 150);
  control("E1 found", evals.some((e) => e.id === "E1"));
  const seen = new Map();
  let missing = 0;
  for (const e of evals) {
    if (e.public === undefined) { missing++; continue; }
    for (const p of nameProblems(e.public)) bad(`${e.id}: "${e.public}": ${p}`);
    const k = String(e.public).toLowerCase();
    if (seen.has(k)) bad(`${e.id} has the same public name as ${seen.get(k)}`);
    seen.set(k, e.id);
  }
  if (missing) bad(`${missing} of ${evals.length} evals have no public name (first: ${evals.find((e) => e.public === undefined).id})`);
  finish("E200", `all ${evals.length} evals have a unique, plain public name of 60 characters or fewer`);
}

async function contract() {
  const c = await importSrc(CONTRACT);
  if (c) {
    for (const f of ["parseLine", "parseCheckRun", "parseStatuses"]) if (typeof c[f] !== "function") bad(`contract.ts doesn't export ${f}`);
  }
  if (problems.length) finish("E201");
  const got = c.parseLine(L189);
  if (!got || !same(strip(got), WANT189)) bad(`parseLine("${L189}") gave ${JSON.stringify(got)}`);
  const e5 = c.parseLine("E5 fail Home and note pages score 95+ on mobile Lighthouse");
  if (!e5 || e5.result !== "fail" || e5.measure) bad(`a line with no measure: ${JSON.stringify(e5)}`);
  if (c.parseLine("E7 skip Old browsers get the poster")?.result !== "skip") bad("skip isn't read");
  for (const l of ["E189 passed The first flip", "189 pass The first flip", "E189 pass ", "", "E189 pass " + "x".repeat(61),
    "E189 pass Fine · " + "y".repeat(61), "e189 pass lower-case id", "E12345 pass Too many digits"])
    if (c.parseLine(l) !== null) bad(`parseLine accepted a malformed line: "${l.slice(0, 40)}"`);

  const r = c.parseCheckRun(run());
  const want = { status: "running", conclusion: null, total: 40, startedAt: "2026-12-08T10:00:00Z", completedAt: null, hidden: 0 };
  for (const [k, v] of Object.entries(want)) if (!same(r?.[k], v)) bad(`parseCheckRun ${k}: ${JSON.stringify(r?.[k])} (want ${JSON.stringify(v)})`);
  if (!same(r?.lines?.map((l) => l.id), ["E189", "E5", "E7"])) bad(`parseCheckRun lines out of order: ${JSON.stringify(r?.lines?.map((l) => l.id))}`);
  for (const [conc, want] of [["success", "pass"], ["failure", "fail"], ["timed_out", "fail"], ["cancelled", "stopped"], ["neutral", "stopped"]]) {
    const d = c.parseCheckRun(run({ status: "completed", conclusion: conc, completed_at: "2026-12-08T10:20:00Z" }));
    if (d?.status !== "done" || d?.conclusion !== want) bad(`completed/${conc} read as ${d?.status}/${d?.conclusion} (want done/${want})`);
  }
  const queued = c.parseCheckRun(run({ status: "queued", output: { title: null, summary: null, text: null } }));
  if (queued?.status !== "running" || !same(queued?.lines, []) || queued?.total !== null) bad(`a queued run with no output: ${JSON.stringify(queued)}`);

  // The same run as commit statuses: newest first, as GitHub lists them, with older duplicates.
  const st = [
    status("evals", "pending", "3 of 40 checks", "2026-12-08T10:03:00Z"),
    status("evals/E7", "error", "Old browsers get the poster", "2026-12-08T10:02:30Z"),
    status("evals/E5", "failure", "Home and note pages score 95+ on mobile Lighthouse · 93 (limit 95)", "2026-12-08T10:02:00Z"),
    status("evals/E189", "success", "The first flip is smooth · 2.8° per frame (limit 3°)", "2026-12-08T10:01:00Z"),
    status("evals/E9", "pending", "Without a graphics chip the poster still shows", "2026-12-08T10:00:30Z"),
    status("evals/E189", "pending", "The first flip is smooth", "2026-12-08T10:00:10Z"),
    status("Vercel", "success", "Deployment has completed", "2026-12-08T10:00:05Z"),
    status("evals", "pending", "0 of 40 checks", "2026-12-08T10:00:00Z"),
  ];
  const s = c.parseStatuses(st);
  if (!same(s?.lines?.map(strip), r?.lines?.map(strip))) bad(`statuses and the check run disagree on lines: ${JSON.stringify(s?.lines)}`);
  if (s?.status !== "running" || s?.total !== 40 || s?.startedAt !== "2026-12-08T10:00:00Z") bad(`statuses summary: ${JSON.stringify({ status: s?.status, total: s?.total, startedAt: s?.startedAt })}`);
  const done = c.parseStatuses([status("evals", "failure", "40 of 40 checks", "2026-12-08T10:20:00Z"), ...st]);
  if (done?.status !== "done" || done?.conclusion !== "fail" || done?.completedAt !== "2026-12-08T10:20:00Z") bad(`statuses when done: ${JSON.stringify({ status: done?.status, conclusion: done?.conclusion, completedAt: done?.completedAt })}`);
  if (c.parseStatuses([status("Vercel", "success", "ok", "2026-12-08T10:00:00Z")]) !== null) bad("statuses with no evals context should read as null (no run)");
  finish("E201", "lines, check runs and commit statuses read into the same shape");
}

async function sanitise() {
  const c = await importSrc(CONTRACT);
  if (problems.length) finish("E202");
  // Full-format GitHub and AWS keys aren't planted here: the secret scan on commits blocks them, as it
  // should. The sanitiser must still drop them (spec 022, data contract); E202 plants the other shapes.
  const dirty = [
    ["E1 pass Built at /home/someone/code/site", "/home/someone"], ["E2 pass Built · /Users/someone/x", "/Users/someone"],
    ["E3 pass Read C:\\Users\\x", "C:\\Users"], ["E4 pass Saved to ~/cache", "~/cache"],
    ["E6 pass Key github_pat_11ABCDEFG0123456789_abcdefghij", "github_pat_"], ["E7 pass sk-ant-abc123def456ghi789", "sk-ant"],
    ["E9 pass xoxb-1234-5678-abcdef", "xoxb-"],
    ["E10 pass Hash 0123456789abcdef0123456789abcdef01234567", "0123456789abcdef0123"],
    ["E11 pass Mail someone@example.com", "someone@example"], ["E12 pass See https://evil.example/x", "evil.example"],
    ["E13 pass The harness ran it", "harness ran"], ["E14 pass Tim says hi", "Tim says"],
    ["E15 pass some-lights-on level one", "lights-on"], ["E16 pass Read file:///etc/passwd", "etc/passwd"],
    ["E17 pass Fine · read /var/log/x", "/var/log"], ["E18 pass The lead signed off", "lead signed"],
    ["E19 pass From the agent session prompt", "agent session"],
  ];
  const clean = [L189, "E21 fail Phone card fits · 412 px wide (limit 375 px)", "E22 pass Tim Griffin's name sits in the sky"];
  for (const [l, frag] of dirty) control(`planted "${frag}" is in its line`, l.includes(frag));
  const text = [clean[0], ...dirty.map(([l]) => l), clean[1], clean[2]].join("\n");
  const r = c.parseCheckRun(run({ output: { title: "x", summary: "22 of 40 checks", text } }));
  const out = JSON.stringify(r);
  if (!same(r?.lines?.map((l) => l.id), ["E189", "E21", "E22"])) bad(`kept ${JSON.stringify(r?.lines?.map((l) => l.id))} (want E189, E21, E22: clean lines kept verbatim, the rest dropped)`);
  if (r?.hidden !== dirty.length) bad(`hidden is ${r?.hidden} (want ${dirty.length})`);
  for (const [l, frag] of dirty) if (out.includes(frag)) bad(`"${frag}" reached the output (from "${l}")`);
  if (c.parseLine(clean[2])?.name !== "Tim Griffin's name sits in the sky") bad("a clean name was changed");
  // Statuses go through the same rules.
  const st = dirty.slice(0, 6).map(([l], i) => status(`evals/E${i + 1}`, "success", l.replace(/^E\d+ pass /, ""), `2026-12-08T10:0${i}:00Z`));
  const s = c.parseStatuses([status("evals", "pending", "6 of 40 checks", "2026-12-08T10:09:00Z"), ...st.reverse(), status("evals/E189", "success", "The first flip is smooth", "2026-12-08T09:59:00Z")]);
  const sOut = JSON.stringify(s);
  if (s?.hidden !== 6 || s?.lines?.length !== 1) bad(`statuses: hidden ${s?.hidden}, kept ${s?.lines?.length} (want 6 and 1)`);
  for (const [, frag] of dirty.slice(0, 6)) if (sOut.includes(frag)) bad(`"${frag}" reached the output through a status`);
  // A huge output is capped.
  const many = Array.from({ length: 900 }, (_, i) => `E${i + 1} pass Check number ${i + 1}`).join("\n");
  const big = c.parseCheckRun(run({ output: { title: "x", summary: "900 of 900 checks", text: many } }));
  if (!(big?.lines?.length <= 500)) bad(`900 lines in, ${big?.lines?.length} out (cap 500)`);
  finish("E202", `${dirty.length} unsafe lines dropped and counted, clean lines kept as they are`);
}

// ---------------------------------------------------------------------------------------------
// E203: a stand-in for api.github.com, with ETags, and the route imported fresh per scenario.
async function route() {
  if (!existsSync(ROUTE)) { bad(`no ${ROUTE} yet`); finish("E203"); }
  let data = {};
  let mode = "ok";
  const seen = [];
  const sha = (n) => n.repeat(40);
  const etag = (body) => `"${Buffer.from(body).toString("base64url").slice(-24)}"`;
  const server = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    seen.push({ path: u.pathname, query: u.search, headers: req.headers });
    if (mode === "limited") {
      res.writeHead(403, { "content-type": "application/json", "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 1800) });
      return res.end(JSON.stringify({ message: "API rate limit exceeded for 203.0.113.7." }));
    }
    const base = `/repos/${REPO}`;
    let body = null;
    if (u.pathname === `${base}/pulls`) body = data.pulls ?? [];
    let m = u.pathname.match(new RegExp(`^${base}/commits/([^/]+)/check-runs$`));
    if (m) {
      const runs = [...(data.runs?.[m[1]] ?? []), { ...run({ name: "Vercel", head_sha: m[1] }), output: { title: "Vercel", summary: "deployed", text: "E1 pass Not ours" } }];
      const name = u.searchParams.get("check_name");
      const list = name ? runs.filter((r) => r.name === name) : runs;
      body = { total_count: list.length, check_runs: list };
    }
    m = u.pathname.match(new RegExp(`^${base}/commits/([^/]+)/(statuses|status)$`));
    if (m) body = data.statuses?.[m[1]] ?? [];
    if (body === null) { res.writeHead(404, { "content-type": "application/json" }); return res.end('{"message":"Not Found"}'); }
    const text = JSON.stringify(body);
    const tag = etag(text);
    if (req.headers["if-none-match"] === tag) { res.writeHead(304, { etag: tag }); return res.end(); }
    res.writeHead(200, { "content-type": "application/json", etag: tag, "x-ratelimit-remaining": "4999" });
    res.end(text);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const API = `http://127.0.0.1:${server.address().port}`;
  const fetched = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => { fetched.push(String(input?.url ?? input)); return realFetch(input, init); };
  process.env.GITHUB_API = API;
  let n = 0;
  const load = async () => (await importSrc(ROUTE, `?s=${++n}`))?.GET;
  const call = async (GET, label) => {
    const before = seen.length;
    fetched.length = 0;
    let res;
    try { res = await callRoute(GET); }
    catch (e) { bad(`${label}: GET threw ${String(e).split("\n")[0]}`); return { body: null, reqs: [], text: "", headers: {} }; }
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { bad(`${label}: reply isn't JSON: ${text.slice(0, 80)}`); }
    if (res.status !== 200) bad(`${label}: status ${res.status} (want 200)`);
    const headers = Object.fromEntries(res.headers);
    const reqs = seen.slice(before);
    if (reqs.length > 5) bad(`${label}: ${reqs.length} GitHub requests for one reply (limit 5)`);
    for (const f of fetched) if (!f.startsWith(API)) bad(`${label}: fetched ${f} (only GitHub's API is allowed)`);
    return { body, reqs, text, headers };
  };

  // A: an open PR mid-run, main finished earlier. The PR title has a path in it. Lines carry
  // allowlisted public names: the route drops any other (E215).
  const text = [pub("E189", "pass", "2.8° per frame (limit 3°)"), pub("E5", "fail", "93 (limit 95)"), pub("E11", "skip")].join("\n");
  data = {
    pulls: [{ number: 99, title: "Growing tab /home/someone/site", html_url: PR_URL, head: { sha: sha("a") }, updated_at: "2026-12-08T10:03:00Z" }],
    runs: { [sha("a")]: [run({ head_sha: sha("a"), output: { title: "3 of 40 checks", summary: "3 of 40 checks", text } })], main: [run({ id: 2, head_sha: sha("m"), status: "completed", conclusion: "success", started_at: "2026-12-08T09:00:00Z", completed_at: "2026-12-08T09:20:00Z" })] },
    statuses: {},
  };
  process.env.GITHUB_TOKEN = "e203-test-token";
  let GET = await load();
  if (!GET) { server.close(); finish("E203"); }
  const a = await call(GET, "A (running PR)");
  const b = a.body;
  if (b?.v !== 1) bad(`A: v is ${b?.v} (want 1)`);
  if (b?.state !== "running") bad(`A: state ${b?.state} (want running)`);
  if (b?.poll !== 60) bad(`A: poll ${b?.poll} (want 60)`);
  const r = b?.run;
  if (r?.where !== "pr" || r?.pr !== 99 || r?.url !== PR_URL || r?.sha !== sha("a")) bad(`A: run is ${JSON.stringify({ where: r?.where, pr: r?.pr, url: r?.url, sha: r?.sha })}`);
  if (!same(r?.lines?.map((l) => l.id), ["E189", "E5", "E11"]) || r?.total !== 40) bad(`A: lines ${JSON.stringify(r?.lines?.map((l) => l.id))}, total ${r?.total}`);
  if (a.text.includes("Not ours")) bad("A: another app's check run leaked into the reply");
  if (a.text.includes("/home/someone")) bad("A: the PR title's path reached the reply");
  if (!a.reqs.length) bad("A: no GitHub requests seen");
  for (const q of a.reqs) if (!/^(Bearer|token) e203-test-token$/.test(q.headers.authorization ?? "")) bad(`A: ${q.path} sent without the token`);
  if ((a.text + JSON.stringify(a.headers)).includes("e203-test-token")) bad("A: the token is in the reply");
  const cc = a.headers["cache-control"] ?? "";
  const sm = Number(cc.match(/s-maxage=(\d+)/)?.[1]);
  if (sm !== 60 || !/\bpublic\b/.test(cc) || /private|no-store|no-cache/.test(cc)) bad(`A: cache-control "${cc}" (want public, s-maxage=60, nothing private)`);
  if (a.headers["set-cookie"]) bad("A: the reply sets a cookie (the edge won't share it)");
  const vary = (a.headers.vary ?? "").toLowerCase().split(/,\s*/).filter(Boolean);
  if (vary.some((v) => v !== "accept-encoding")) bad(`A: Vary "${a.headers.vary}" splits the edge cache (only Accept-Encoding)`);
  if (!/application\/json/.test(a.headers["content-type"] ?? "")) bad(`A: content-type ${a.headers["content-type"]}`);

  // B: a minute later nothing has changed: every request is conditional, GitHub answers 304, the reply is the same.
  skew += 61_000;
  const c2 = await call(GET, "B (unchanged, 61 s later)");
  if (!c2.reqs.length) bad("B: no GitHub requests (the route must check again, not only cache)");
  for (const q of c2.reqs) if (!q.headers["if-none-match"]) bad(`B: ${q.path} sent without If-None-Match`);
  const { fetchedAt: _1, ...ra } = a.body ?? {};
  const { fetchedAt: _2, ...rb } = c2.body ?? {};
  if (!same(ra, rb)) bad("B: after 304s the reply changed");

  // H: the cache. Ten calls at once and ten more over the next 59 s cost one round of GitHub
  // requests (no path twice); 61 s on, one more round. Static Web Apps has no edge cache of its
  // own for functions, so this memory is what absorbs repeat calls on each warm instance.
  GET = await load();
  const h0 = seen.length;
  const hs = await Promise.all(Array.from({ length: 10 }, () => callRoute(GET).then((x) => x.status)));
  for (let i = 0; i < 10; i++) { skew += 5_900; await callRoute(GET); }
  const round = seen.slice(h0).map((q) => q.path + q.query);
  if (hs.some((x) => x !== 200)) bad(`H: concurrent calls answered ${JSON.stringify(hs)}`);
  if (!round.length) bad("H: no GitHub requests at all");
  if (round.length > 6 || new Set(round).size !== round.length) bad(`H: 20 calls within 60 s made ${round.length} GitHub requests (want one round, no path twice): ${JSON.stringify(round.slice(0, 6))}…`);
  skew += 2_000;
  const h1 = seen.length;
  await callRoute(GET);
  if (seen.length === h1) bad("H: 61 s after the first call the route didn't ask GitHub again");

  // E: GitHub says no (rate limit): still a 200, its message not passed on, poll slowed down.
  skew += 61_000;
  mode = "limited";
  const lim = await call(GET, "E (rate limited)");
  mode = "ok";
  if (!["unavailable", "running"].includes(lim.body?.state)) bad(`E: state ${lim.body?.state} (want unavailable, or the last good reply)`);
  if (lim.body?.state === "running" && lim.body?.stale !== true) bad("E: an old reply isn't marked stale");
  if (!(lim.body?.poll >= 300)) bad(`E: poll ${lim.body?.poll} when rate limited (want >= 300)`);
  if (/203\.0\.113|rate limit exceeded/i.test(lim.text)) bad("E: GitHub's error message reached the reply");

  // C: no open PRs; main's last run failed.
  data = { pulls: [], runs: { main: [run({ id: 3, head_sha: sha("m"), status: "completed", conclusion: "failure", completed_at: "2026-12-08T09:20:00Z" })] }, statuses: {} };
  GET = await load();
  const c = (await call(GET, "C (main, idle)")).body;
  if (c?.state !== "idle" || c?.run?.where !== "main" || c?.run?.pr !== null || c?.run?.conclusion !== "fail") bad(`C: ${JSON.stringify({ state: c?.state, where: c?.run?.where, pr: c?.run?.pr, conclusion: c?.run?.conclusion })}`);
  if (c?.run?.url !== `https://github.com/${REPO}/commit/${sha("m")}`) bad(`C: url ${c?.run?.url} (want the commit on GitHub)`);

  // D: nothing anywhere.
  data = { pulls: [], runs: {}, statuses: {} };
  GET = await load();
  const d = (await call(GET, "D (nothing)")).body;
  if (d?.state !== "none" || d?.run !== null) bad(`D: ${JSON.stringify({ state: d?.state, run: d?.run })} (want none, null)`);

  // G: no token set: no Authorization header, still answers.
  delete process.env.GITHUB_TOKEN;
  data = { pulls: [], runs: { main: [run({ id: 4, head_sha: sha("m"), status: "completed", conclusion: "success", completed_at: "2026-12-08T09:20:00Z" })] }, statuses: {} };
  GET = await load();
  const g = await call(GET, "G (no token)");
  for (const q of g.reqs) if (q.headers.authorization) bad("G: sent an Authorization header with no token set");
  if (g.body?.state !== "idle") bad(`G: state ${g.body?.state} (want idle)`);

  // F: GitHub unreachable.
  server.close();
  await sleep(100);
  GET = await load();
  fetched.length = 0;
  try {
    const res = await callRoute(GET);
    const body = await res.json();
    if (res.status !== 200 || body.state !== "unavailable") bad(`F: unreachable GitHub gave ${res.status} ${body.state}`);
  } catch (e) { bad(`F: unreachable GitHub threw ${String(e).split("\n")[0]}`); }
  globalThis.fetch = realFetch;
  finish("E203", "the route reads GitHub with the token and ETags, never leaks either, and degrades to honest states");
}

// ---------------------------------------------------------------------------------------------
// Browser parts. /api/growing is answered here from a queue of replies (the last one repeats).
async function browserPart(id, body, { webgl = true, reducedMotion = false, viewport, js = true } = {}) {
  const { serve, launch, newPage, LAPTOP } = await import("./lib/browser.mjs");
  const server = await serve(SITE);
  const browser = await launch({ webgl });
  try {
    const page = await newPage(browser, { viewport: viewport ?? LAPTOP, reducedMotion });
    if (!js) await page.setJavaScriptEnabled(false);
    page.api = { replies: [{ v: 1, state: "none", poll: 15, run: null }], calls: [], delay: 0, inFlight: 0, maxInFlight: 0 };
    page.scripts = [];
    page.on("response", (r) => { if (r.request().resourceType() === "script") page.scripts.push(r.url()); });
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const u = new URL(req.url());
      if (u.pathname === "/api/growing") {
        const a = page.api;
        a.calls.push(Date.now());
        a.inFlight++; a.maxInFlight = Math.max(a.maxInFlight, a.inFlight);
        const reply = typeof a.replies === "function" ? a.replies(a.calls.length) : a.replies.length > 1 ? a.replies.shift() : a.replies[0];
        if (a.delay) await sleep(a.delay);
        a.inFlight--;
        if (reply === "error") return req.respond({ status: 500, contentType: "text/plain", body: "oops" });
        return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ fetchedAt: new Date().toISOString(), ...reply }) });
      }
      if (/api\.github\.com/.test(u.host)) { bad(`the page called GitHub directly: ${u.href}`); return req.abort(); }
      req.continue();
    });
    page.base = server.url;
    await body(page, browser);
  } catch (e) {
    bad(`threw: ${String(e).split("\n")[0]}`);
  } finally {
    await browser.close();
    server.close();
  }
}
const tabs = (page) => page.evaluate(() => {
  const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const list = document.querySelector("section [role=tablist]");
  const t = [...(list?.querySelectorAll("[role=tab]") ?? [])].map((el) => ({ name: el.textContent.replace(/\s+/g, " ").trim(), selected: el.getAttribute("aria-selected"), visible: vis(el), id: el.id }));
  const panel = document.querySelector("[role=tabpanel][aria-labelledby]") && [...document.querySelectorAll("[role=tabpanel]")].find((p) => /growing/i.test(document.getElementById(p.getAttribute("aria-labelledby"))?.textContent ?? ""));
  return { list: !!list, tabs: t, panelVisible: vis(panel), notesVisible: vis(document.querySelector(".note-list")) };
});
const clickTab = (page, name) => page.evaluate((name) => {
  const t = [...document.querySelectorAll("[role=tab]")].find((el) => el.textContent.trim().startsWith(name));
  t?.click();
  return !!t;
}, name);
const RUNNING = (lines, total = 5, extra = {}) => ({ v: 1, state: "running", poll: 1, run: { where: "pr", pr: 99, title: "Growing tab", url: PR_URL, sha: "aaaaaaa", status: "running", conclusion: null, startedAt: new Date(Date.now() - 60000).toISOString(), completedAt: null, total, hidden: 0, lines }, ...extra });
const LINES = [
  { id: "E189", result: "pass", name: "The first flip is smooth", measure: "2.8° per frame (limit 3°)" },
  { id: "E5", result: "fail", name: "Home and note pages score 95+ on mobile", measure: "93 (limit 95)" },
  { id: "E7", result: "skip", name: "Old browsers get the poster" },
  { id: "E8", result: "pass", name: "The garden draws by day and night" },
  { id: "E9", result: "pass", name: "Without a graphics chip the poster still shows" },
];
const rows = (page) => page.$$eval("[role=tabpanel] [data-check]", (els) => els.map((e) => ({ text: e.textContent.replace(/\s+/g, " ").trim(), result: e.dataset.result, mark: !!e.__mark, colour: getComputedStyle(e.querySelector("[data-mark]") ?? e).color })));
const dotShown = (page) => page.evaluate(() => [...document.querySelectorAll(".growing-dot")].some((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden" && Number(getComputedStyle(el).opacity) > 0.3));

async function tab() {
  const { LAPTOP, PHONE } = await import("./lib/browser.mjs");
  for (const [vp, label, webgl] of [[LAPTOP, "laptop", true], [PHONE, "phone", true], [LAPTOP, "no WebGL", false]]) {
    await browserPart("E204", async (page) => {
      page.api.replies = [{ v: 1, state: "idle", poll: 15, run: { ...RUNNING(LINES).run, status: "done", conclusion: "pass", completedAt: new Date().toISOString() } }];
      // When the garden leaves "loading" (live or poster): the tab must wait for it.
      await page.evaluateOnNewDocument(() => document.addEventListener("DOMContentLoaded", () => {
        const g = document.getElementById("garden");
        const note = () => { if (g && g.dataset.state !== "loading" && window.__gardenUp == null) window.__gardenUp = performance.now(); };
        note();
        if (g) new MutationObserver(note).observe(g, { attributes: true, attributeFilter: ["data-state"] });
      }));
      // Growing is chosen before the first paint: already so at DOMContentLoaded, with nothing fetched for it.
      // ?eval keeps the garden live on the eval browser's software GL (else it falls back and Notes opens).
      await page.goto(page.base + (webgl ? "/?eval" : "/"), { waitUntil: "domcontentloaded" });
      const early = await page.evaluate(() => {
        const vis = (el) => !!el && el.getClientRects().length > 0;
        return { notes: vis(document.querySelector(".note-list")), panel: vis(document.getElementById("panel-growing")) };
      });
      if (webgl && (early.notes || !early.panel)) bad(`${label}: at DOMContentLoaded the ${early.notes ? "notes list shows" : "Growing panel is hidden"} (want Growing shown from the first paint)`);
      await page.waitForFunction(() => document.readyState === "complete");
      await sleep(3000);
      const t0 = await tabs(page);
      if (!t0.list) return bad(`${label}: no [role=tablist] in the notes section`);
      const names = t0.tabs.map((t) => t.name);
      if (!(names[0]?.startsWith("Growing") && names[1]?.startsWith("Notes") && names.length === 2)) bad(`${label}: tabs are ${JSON.stringify(names)} (want Growing, Notes)`);
      if (!webgl) {
        // Without 3D the garden falls back to its poster and Notes opens (the list view); Growing waits for a click.
        if (t0.tabs[1]?.selected !== "true" || !t0.notesVisible || t0.panelVisible) bad(`${label}: Notes should be selected and shown when the garden can't run`);
        if (/#notes/.test(page.url())) bad(`${label}: Notes opened by itself but the address says #notes`);
        if (page.api.calls.length || page.scripts.some((s) => /growing/i.test(s))) bad(`${label}: the Growing tab's code or data loaded with Notes open`);
        await clickTab(page, "Growing");
        await sleep(2000);
        const g = await tabs(page);
        if (g.tabs[0]?.selected !== "true" || !g.panelVisible || page.api.calls.length < 1) bad(`${label}: a click on Growing doesn't open and load it`);
        return;
      }
      if (t0.tabs[0]?.selected !== "true" || t0.notesVisible || !t0.panelVisible) bad(`${label}: on load Growing should be selected and shown, the notes hidden`);
      // Lazy: the tab's code and data come after the load event (the browser idle), not with the page.
      const timing = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const g = performance.getEntriesByType("resource").filter((e) => /growing/i.test(e.name));
        return { load: nav.loadEventEnd, up: window.__gardenUp ?? null, first: g.length ? Math.min(...g.map((e) => e.startTime)) : null };
      });
      if (page.api.calls.length < 1) bad(`${label}: no /api/growing request within 3 s of load`);
      if (!page.scripts.some((s) => /growing/i.test(s))) bad(`${label}: no growing script loaded within 3 s of load`);
      if (timing.up === null) bad(`${label}: the garden never left "loading"`);
      else if (timing.first !== null && timing.first < timing.up) bad(`${label}: the tab's code or data was fetched at ${Math.round(timing.first)} ms, before the garden was up (${Math.round(timing.up)} ms)`);
      if (timing.first !== null && timing.first < timing.load) bad(`${label}: the tab's code or data was fetched at ${Math.round(timing.first)} ms, before the load event (${Math.round(timing.load)} ms)`);
      await clickTab(page, "Notes");
      await sleep(300);
      const t1 = await tabs(page);
      if (t1.tabs[1]?.selected !== "true" || t1.panelVisible || !t1.notesVisible) bad(`${label}: after a click Notes should be selected and shown, Growing hidden`);
      // Keyboard: arrows move between the tabs.
      await page.focus("[role=tab]");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      const k = await page.evaluate(() => ({ focus: document.activeElement?.textContent.trim(), sel: document.activeElement?.getAttribute("aria-selected") }));
      if (!k.focus?.startsWith("Growing") || k.sel !== "true") bad(`${label}: ArrowLeft to Growing left focus on ${k.focus} (selected ${k.sel})`);
      await page.keyboard.press("ArrowRight");
      const k2 = await page.evaluate(() => ({ focus: document.activeElement?.textContent.trim(), sel: document.activeElement?.getAttribute("aria-selected") }));
      if (!k2.focus?.startsWith("Notes") || k2.sel !== "true") bad(`${label}: ArrowRight to Notes left focus on ${k2.focus} (selected ${k2.sel})`);
      // A link to #notes opens the Notes tab, from the first paint.
      await page.goto(page.base + "/?eval#notes", { waitUntil: "domcontentloaded" });
      const n0 = await page.evaluate(() => !!document.querySelector(".note-list")?.getClientRects().length);
      await sleep(1500);
      const t2 = await tabs(page);
      if (!n0 || t2.tabs[1]?.selected !== "true" || !t2.notesVisible || t2.panelVisible) bad(`${label}: /#notes doesn't open the Notes tab`);
    }, { viewport: vp, webgl });
  }
  // No JavaScript: the notes list as today, and no Growing control that can't work.
  await browserPart("E204", async (page) => {
    await page.goto(page.base + "/", { waitUntil: "load" });
    const s = await page.evaluate(() => {
      const vis = (el) => !!el && el.getClientRects().length > 0;
      return { notes: vis(document.querySelector(".note-list")), growing: [...document.querySelectorAll("button, [role=tab]")].filter((el) => /growing/i.test(el.textContent) && vis(el)).length, heading: !!document.getElementById("notes-heading") };
    });
    if (!s.notes) bad("no JS: the notes list isn't shown");
    if (s.growing) bad("no JS: a Growing button shows that can't work");
    if (!s.heading) bad("no JS: #notes-heading is gone");
  }, { js: false });
  finish("E204", "Growing and Notes tabs on laptop, phone and without WebGL; Growing open from the first paint, its code and data after load");
}

async function poll() {
  // A reply that changes every time (its hidden count moves), so the tab never backs off.
  const changing = (poll = 1) => { const base = RUNNING(LINES.slice(0, 2), 5, { poll }); return (n) => ({ ...base, run: { ...base.run, hidden: n } }); };
  const gapsFrom = (calls, from) => calls.slice(from).map((t, i, a) => (i ? t - a[i - 1] : null)).filter(Boolean);
  await browserPart("E205", async (page) => {
    page.api.replies = changing(1);
    await page.goto(page.base + "/", { waitUntil: "load" });
    await sleep(1500);
    // Growing is open by default (it may already be polling): count from the click.
    const before = page.api.calls.length;
    await clickTab(page, "Growing");
    await sleep(5500);
    const open = page.api.calls.length - before;
    if (open < 4 || open > 7) bad(`poll 1 s, changing replies: ${open} requests in 5.5 s open (want 4-7)`);
    await clickTab(page, "Notes");
    await sleep(300);
    const n0 = page.api.calls.length;
    await sleep(3000);
    if (page.api.calls.length !== n0) bad(`${page.api.calls.length - n0} requests in 3 s with Notes shown (want 0)`);
    await clickTab(page, "Growing");
    await sleep(1000);
    if (page.api.calls.length === n0) bad("no request within 1 s of reopening the tab");
    // Hidden page (visibilitychange): no requests.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await sleep(300);
    const h0 = page.api.calls.length;
    await sleep(4000);
    if (page.api.calls.length !== h0) bad(`${page.api.calls.length - h0} requests in 4 s while the page was hidden (want 0)`);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await sleep(1500);
    if (page.api.calls.length === h0) bad("no request within 1.5 s of the page showing again");
    // The reply sets the pace: poll 3.
    page.api.replies = changing(3);
    await sleep(1500);
    const b0 = page.api.calls.length;
    await sleep(5000);
    const g3 = gapsFrom(page.api.calls, b0);
    if (page.api.calls.length - b0 > 2 || g3.some((g) => g < 2700)) bad(`poll 3 s: ${page.api.calls.length - b0} requests in 5 s, gaps ${JSON.stringify(g3)}`);
    // Back-off: the same reply again and again (poll 1) doubles the wait each time (1, 2, 4 s…).
    const same = RUNNING(LINES.slice(0, 2), 5, { poll: 1 });
    page.api.replies = [same];
    await sleep(3200);
    const s0 = page.api.calls.length;
    await sleep(11000);
    const gs = gapsFrom(page.api.calls, s0 - 1);
    if (page.api.calls.length - s0 > 4) bad(`unchanged replies, poll 1 s: ${page.api.calls.length - s0} requests in 11 s (want the wait to grow: at most 4)`);
    if (!gs.some((g) => g >= 3500)) bad(`unchanged replies: gaps ${JSON.stringify(gs)} (want one of 4 s or more)`);
    // A change brings the pace back to poll.
    page.api.replies = changing(1);
    await sleep(10000);
    const r0 = page.api.calls.length;
    await sleep(3500);
    if (page.api.calls.length - r0 < 2) bad(`after a change: ${page.api.calls.length - r0} requests in 3.5 s (want the 1 s pace back: 2 or more)`);
    // Slow replies never overlap.
    page.api.replies = changing(1);
    page.api.delay = 1500;
    await sleep(5000);
    if (page.api.maxInFlight > 1) bad(`${page.api.maxInFlight} requests in flight at once (want 1)`);
  });
  // No poll field: the default is 60 s (one request in 20 s).
  await browserPart("E205", async (page) => {
    const { poll: _, ...noPoll } = RUNNING(LINES.slice(0, 2));
    page.api.replies = [noPoll];
    await page.goto(page.base + "/", { waitUntil: "load" });
    await clickTab(page, "Growing");
    await sleep(20000);
    if (page.api.calls.length !== 1) bad(`no poll field: ${page.api.calls.length} requests in 20 s (want 1: the default is 60 s)`);
  });
  finish("E205", "fetches only while open and visible, at the reply's interval, backing off while nothing changes, one at a time");
}

async function stream() {
  await browserPart("E206", async (page) => {
    const evil = { id: "E10", result: "pass", name: '<img src=x onerror="window.__pwned=1">' };
    const doneAt = new Date(Date.now() - 12 * 60000).toISOString();
    // The eval hands out the next reply only once the tab shows the last one, so a slow runner
    // can't skip a step (the tab polls every second; a fixed sleep raced it on CI).
    const steps = [
      RUNNING([LINES[0], LINES[1]]),
      RUNNING([LINES[0], LINES[1], LINES[2], evil]),
      { v: 1, state: "idle", poll: 1, run: { ...RUNNING(LINES).run, status: "done", conclusion: "pass", completedAt: doneAt, lines: LINES } },
    ];
    const settle = async (want) => {
      for (let t = 0; t < 100 && (await rows(page)).length < want; t++) await sleep(100);
      await sleep(150);
    };
    page.api.replies = [steps[0]];
    await page.goto(page.base + "/", { waitUntil: "load" });
    await clickTab(page, "Growing");
    await settle(2);
    let r = await rows(page);
    if (r.length !== 2) bad(`first reply: ${r.length} rows (want 2)`);
    if (r[0]?.text !== "E189 ✓ The first flip is smooth · 2.8° per frame (limit 3°)") bad(`pass row reads "${r[0]?.text}"`);
    if (r[1]?.text !== "E5 ✗ Home and note pages score 95+ on mobile · 93 (limit 95)") bad(`fail row reads "${r[1]?.text}"`);
    if (r[0]?.result !== "pass" || r[1]?.result !== "fail") bad("rows lack data-result");
    // One plain line first in the panel: N is the run's own count, in allowed words only.
    const intro = await page.evaluate(() => { const p = document.getElementById("panel-growing"); const f = p?.firstElementChild; return { text: f?.textContent ?? "", shown: !!f?.getClientRects().length }; });
    if (!intro.shown || !/^This site is built with .+ and checked by 5 tests on every change\. Watch them run\.$/.test(intro.text)) bad(`intro line reads "${intro.text}" (want it first, saying 5 tests, the run's total)`);
    // "agent" is allowed in this line only (spec 022 Decisions); every other private word still isn't.
    if (!/built with AI agents and checked/.test(intro.text)) bad(`intro line reads "${intro.text}" (want "built with AI agents")`);
    for (const [re, what] of PRIVATE) if (what !== "agent" && re.test(intro.text)) bad(`intro line names ${what}`);
    if (/\bagents?\b/i.test(intro.text.replace("AI agents", ""))) bad("intro line uses 'agent' beyond 'AI agents'");
    if (r[0]?.colour === r[1]?.colour) bad("a failed check's mark looks the same as a passed one");
    if (!(await dotShown(page))) bad("no running dot while a run is going");
    if (!(await page.evaluate(() => /growing/i.test(document.querySelector(".growing-dot")?.closest("[role=tab]")?.textContent ?? "")))) bad("the running dot isn't on the Growing tab");
    await page.$$eval("[role=tabpanel] [data-check]", (els) => els.forEach((e) => (e.__mark = true)));
    page.api.replies = [steps[1]];
    await settle(4);
    r = await rows(page);
    if (r.length !== 4) bad(`second reply: ${r.length} rows (want 4)`);
    if (!r[0]?.mark || !r[1]?.mark) bad("old rows were redrawn instead of new ones appended");
    if (r[2]?.text !== "E7 – Old browsers get the poster") bad(`skip row reads "${r[2]?.text}"`);
    const inj = await page.evaluate(() => ({ img: !!document.querySelector("[role=tabpanel] img"), pwned: window.__pwned === 1 }));
    if (inj.img || inj.pwned || !r[3]?.text.includes("<img src=x")) bad("a name with markup was rendered as HTML, not text");
    const live = await page.evaluate(() => [...document.querySelectorAll("[role=tabpanel] [aria-live=polite]")].map((e) => e.textContent).join(" "));
    if (!/4 of 5 checks/.test(live)) bad(`polite summary reads "${live.trim()}" (want "4 of 5 checks …")`);
    page.api.replies = [steps[2]];
    await settle(5);
    r = await rows(page);
    if (r.length !== 5) bad(`finished: ${r.length} rows (want 5)`);
    if (await dotShown(page)) bad("the running dot still shows after the run finished");
    const idle = await page.evaluate(() => {
      const p = [...document.querySelectorAll("[role=tabpanel]")].find((x) => x.querySelector("[data-check]"));
      return { text: p?.textContent.replace(/\s+/g, " ") ?? "", links: [...(p?.querySelectorAll("a") ?? [])].map((a) => a.getAttribute("href")) };
    });
    if (!/ran 1[12] min ago/.test(idle.text)) bad(`idle text lacks "ran 12 min ago": "${idle.text.slice(0, 120)}"`);
    if (!/passed/i.test(idle.text)) bad("idle text doesn't say the run passed");
    if (!idle.links.includes(PR_URL)) bad(`no link to ${PR_URL} (links: ${JSON.stringify(idle.links)})`);
  });
  // main's run, three hours ago, failed.
  await browserPart("E206", async (page) => {
    const sha = "m".repeat(40);
    page.api.replies = [{ v: 1, state: "idle", poll: 15, run: { where: "main", pr: null, title: "main", url: `https://github.com/${REPO}/commit/${sha}`, sha: "mmmmmmm", status: "done", conclusion: "fail", startedAt: new Date(Date.now() - 3.3 * 3600e3).toISOString(), completedAt: new Date(Date.now() - 3 * 3600e3 - 60e3).toISOString(), total: 7, hidden: 1, lines: LINES } }];
    await page.goto(page.base + "/", { waitUntil: "load" });
    await clickTab(page, "Growing");
    await sleep(800);
    const t = await page.evaluate(() => [...document.querySelectorAll("[role=tabpanel]")].map((p) => p.textContent.replace(/\s+/g, " ")).join(" "));
    if (!/checked by 7 tests/.test(t)) bad("main run: the intro line doesn't follow the run's total (want 7 tests)");
    if (!/ran 3 h(ours?)? ago/.test(t)) bad(`main run: no "ran 3 h ago" in "${t.slice(0, 120)}"`);
    if (!/main/.test(t) || !/failed/i.test(t)) bad("main run: doesn't say main, or that it failed");
    if (!/1 (line|check) hidden/i.test(t)) bad("main run: doesn't say 1 line was hidden");
    if (await dotShown(page)) bad("main run: a dot shows with nothing running");
    const links = await page.$$eval("[role=tabpanel] a", (as) => as.map((a) => a.getAttribute("href")));
    if (!links.includes(`https://github.com/${REPO}/commit/${sha}`)) bad("main run: no link to the commit");
  });
  finish("E206", "rows stream in as ✓/✗/– lines, old rows kept, dot only while running, idle says when and links the PR");
}

async function motion() {
  for (const reducedMotion of [false, true])
    await browserPart("E207", async (page) => {
      page.api.replies = [RUNNING(LINES.slice(0, 2), 5, { poll: 15 })];
      await page.goto(page.base + "/", { waitUntil: "load" });
      await clickTab(page, "Growing");
      await sleep(800);
      const s = await page.evaluate(() => [...document.querySelectorAll(".growing-dot")].filter((el) => el.getClientRects().length).map((el) => ({
        running: el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length,
        opacity: Number(getComputedStyle(el).opacity), w: el.getBoundingClientRect().width,
      })));
      if (!s.length) return bad(`${reducedMotion ? "reduced" : "normal"} motion: no dot shown while running`);
      if (s.some((d) => d.w < 4 || d.opacity < 0.5)) bad(`a dot is too small or faint: ${JSON.stringify(s)}`);
      if (reducedMotion && s.some((d) => d.running)) bad("Reduce Motion: the dot still pulses");
      if (!reducedMotion && !s.some((d) => d.running)) bad("control: with normal motion the dot doesn't pulse");
    }, { reducedMotion });
  finish("E207", "the dot pulses, and holds still under Reduce Motion");
}

async function empty() {
  await browserPart("E208", async (page) => {
    page.api.replies = [{ v: 1, state: "none", poll: 1, run: null }];
    await page.goto(page.base + "/", { waitUntil: "load" });
    await clickTab(page, "Growing");
    await sleep(800);
    const t = await page.evaluate(() => [...document.querySelectorAll("[role=tabpanel]")].map((p) => p.textContent).join(" "));
    if (!/no check runs yet/i.test(t)) bad(`none: the panel doesn't say "No check runs yet": "${t.trim().slice(0, 100)}"`);
    if ((await rows(page)).length) bad("none: rows shown with no run");
    if (await dotShown(page)) bad("none: a dot shows");
    // Then running, then GitHub unreachable (as a reply, then as an HTTP error): rows stay, honest note, no dot.
    for (const gone of [{ v: 1, state: "unavailable", poll: 1, run: null }, "error"]) {
      // Wait for the tab to have fetched both replies (not a fixed time: a slow runner lagged).
      const c0 = page.api.calls.length;
      page.api.replies = [RUNNING(LINES.slice(0, 2)), gone];
      for (let t = 0; t < 120 && page.api.calls.length < c0 + 2; t++) await sleep(100);
      await sleep(400);
      const r = await rows(page);
      const t2 = await page.evaluate(() => [...document.querySelectorAll("[role=tabpanel]")].map((p) => p.textContent).join(" "));
      const label = gone === "error" ? "HTTP 500" : "unavailable";
      if (r.length !== 2) bad(`${label}: ${r.length} rows (want the last 2 kept)`);
      if (!/can.t reach GitHub/i.test(t2)) bad(`${label}: no "Can't reach GitHub" note`);
      if (await dotShown(page)) bad(`${label}: a dot shows though nothing is known to be running`);
    }
  });
  // No made-up results ship: no file in dist/ holds a line in the public format.
  const LINE = /\bE\d{1,4} (pass|fail|skip) [A-Z]/;
  control("the line matcher finds a planted line", LINE.test(L189));
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
  if (existsSync("dist")) walk("dist"); else bad("no dist/ (run npm run build first)");
  control(`dist/ scanned (${files.length} files)`, files.length > 10);
  for (const f of files.filter((f) => /\.(html|js|json|txt|xml)$/.test(f))) if (LINE.test(readFileSync(f, "utf8"))) bad(`${f} ships a made-up result line`);
  finish("E208", "honest words when nothing has run or GitHub can't be reached; no made-up results in the build");
}

async function weight() {
  const dir = join(SITE, "_astro");
  if (!existsSync(dir)) { bad(`no ${dir} (run npm run build first)`); finish("E209"); }
  const gz = (b) => gzipSync(b, { level: 9 }).length;
  const js = readdirSync(dir).filter((f) => f.endsWith(".js"));
  const tabChunks = js.filter((f) => /^growing/i.test(f));
  control(`chunks found in dist/_astro (${js.length})`, js.some((f) => /^scene\./.test(f)));
  if (!tabChunks.length) bad("no growing*.js chunk in dist/_astro (the tab's code must be its own chunk)");
  let raw = 0, z = 0;
  for (const f of tabChunks) { const b = readFileSync(join(dir, f)); raw += b.length; z += gz(b); }
  if (raw > 12 * 1024 || z > 5 * 1024) bad(`the tab's chunks are ${raw} raw / ${z} gzipped (limit 12 KB / 5 KB)`);
  for (const f of tabChunks) if (/three|WebGLRenderer/.test(readFileSync(join(dir, f), "utf8"))) bad(`${f} carries three.js`);
  const home = readFileSync(join(SITE, "index.html"), "utf8");
  for (const f of tabChunks) if (home.includes(f)) bad(`dist/index.html names ${f} (it must load only by import())`);
  for (const f of tabChunks) {
    const refs = js.filter((g) => g !== f && readFileSync(join(dir, g), "utf8").includes(f));
    if (!refs.length) bad(`nothing imports ${f}`);
    for (const g of refs) {
      const src = readFileSync(join(dir, g), "utf8");
      const i = src.indexOf(f);
      if (!/import\(\s*["'`][^"'`]*$/.test(src.slice(Math.max(0, i - 80), i)) && !/__vite__mapDeps|__vitePreload/.test(src.slice(Math.max(0, i - 400), i + 400))) bad(`${g} names ${f} other than in an import()`);
    }
  }
  // First load: homepage HTML plus the scripts it names, gzipped, may grow 1.5 KB (6,906 bytes on main, 2026-12-08).
  const named = [...home.matchAll(/<script[^>]*\ssrc="([^"]+)"/g), ...home.matchAll(/rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  control("the homepage names its entry script", named.length > 0);
  const first = gz(Buffer.from(home)) + named.reduce((s, p) => s + gz(readFileSync(join(SITE, p))), 0);
  if (first > 6906 + 1536) bad(`first load is ${first} bytes gzipped (limit ${6906 + 1536})`);
  // Other pages don't load it; no page calls GitHub directly or carries a token.
  const pages = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : f.name.endsWith(".html") && pages.push(join(d, f.name)); };
  walk(SITE);
  const loads = (html) => [...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>|<link\b[^>]*>/g)].map((m) => m[0]).join("");
  for (const p of pages.filter((p) => p !== join(SITE, "index.html"))) if (/growing/i.test(loads(readFileSync(p, "utf8")))) bad(`${p} loads growing code`);
  for (const f of js) {
    const s = readFileSync(join(dir, f), "utf8");
    if (/api\.github\.com/.test(s)) bad(`${f} calls GitHub's API directly (only /api/growing)`);
    if (/GITHUB_TOKEN|e203-test-token|check-runs/.test(s)) bad(`${f} carries server-side code or token names`);
  }
  finish("E209", `the tab is ${tabChunks.join(", ")} (${raw} / ${z} B), reached by import() only; first load ${first} B`);
}

// ---------------------------------------------------------------------------------------------
// Provenance (spec 022, from the lead chat 2026-12-08: "how can we PROVE the verification is legit?").
const ACTIONS_APP = { slug: "github-actions", name: "GitHub Actions" };
const LOG = `https://github.com/${REPO}/actions/runs/7001/job/9001`;
async function provenance() {
  const c = await importSrc(CONTRACT);
  if (c && typeof c.parseCheckRun !== "function") bad("contract.ts doesn't export parseCheckRun");
  if (!existsSync(ROUTE)) bad(`no ${ROUTE} yet`);
  if (problems.length) finish("E210");
  const ci = c.parseCheckRun(run({ app: ACTIONS_APP, details_url: LOG }));
  if (ci?.source !== "github") bad(`a check run by GitHub Actions reads as source ${ci?.source} (want github)`);
  if (ci?.logUrl !== LOG) bad(`logUrl ${ci?.logUrl} (want the run's details_url)`);
  if (ci?.sha !== "a".repeat(40)) bad(`sha ${ci?.sha} (want the full 40-character head_sha)`);
  if (ci?.commitUrl !== `https://github.com/${REPO}/commit/${"a".repeat(40)}`) bad(`commitUrl ${ci?.commitUrl}`);
  if (!ci?.lines?.length || ci.lines.some((l) => l.source !== "github")) bad("lines of a GitHub Actions run aren't each marked github");
  // The same text from any other app, or with words claiming GitHub, is local.
  const liar = c.parseCheckRun(run({ app: { slug: "garden-runner", name: "github-actions" }, details_url: LOG, output: { title: "ran on GitHub", summary: "1 of 1 checks", text: "E1 pass Ran on GitHub Actions" } }));
  if (liar?.source !== "local") bad(`a run by another app (named like Actions) reads as ${liar?.source} (want local)`);
  if (liar?.logUrl) bad("a local run offers a log link (only GitHub's runs have a public log)");
  const noApp = c.parseCheckRun(run({ app: undefined }));
  if (noApp?.source !== "local") bad(`a run with no app reads as ${noApp?.source} (want local)`);
  // Statuses: GitHub's bot is github; anyone else (a token on a laptop) is local.
  const bot = { login: "github-actions[bot]", type: "Bot" };
  const sts = [
    { ...status("evals", "pending", "2 of 40 checks", "2026-12-08T10:03:00Z"), creator: bot, target_url: LOG },
    { ...status("evals/E8", "success", "The garden draws by day and night", "2026-12-08T10:02:00Z"), creator: bot, target_url: LOG },
    { ...status("evals/E9", "success", "Without a graphics chip the poster still shows", "2026-12-08T10:01:00Z"), creator: { login: "github-actions", type: "User" }, target_url: LOG },
  ];
  const sp = c.parseStatuses(sts);
  const src = Object.fromEntries((sp?.lines ?? []).map((l) => [l.id, l.source]));
  if (src.E8 !== "github" || src.E9 !== "local") bad(`status sources ${JSON.stringify(src)} (want E8 github from the bot, E9 local from a user named like it)`);

  // The route: shards and local statuses on one commit merge, each line keeps its source; history.
  let data = {};
  const seen = [];
  const server = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    seen.push(u.pathname + u.search);
    const base = `/repos/${REPO}`;
    let body = null;
    if (u.pathname === `${base}/pulls`) body = data.pulls;
    let m = u.pathname.match(new RegExp(`^${base}/commits/([^/]+)/check-runs$`));
    if (m) { const l = (data.runs[m[1]] ?? []).filter((r) => !u.searchParams.get("check_name") || r.name === u.searchParams.get("check_name")); body = { total_count: l.length, check_runs: l }; }
    m = u.pathname.match(new RegExp(`^${base}/commits/([^/]+)/(statuses|status)$`));
    if (m) body = m[2] === "status" ? { state: "pending", statuses: data.statuses[m[1]] ?? [] } : data.statuses[m[1]] ?? [];
    if (/^\/repos\/[^/]+\/[^/]+\/actions\/(workflows\/[^/]+\/)?runs$/.test(u.pathname)) body = data.actions;
    if (body == null) { res.writeHead(404); return res.end("{}"); }
    res.writeHead(200, { "content-type": "application/json", etag: `"${seen.length}"` });
    res.end(JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.GITHUB_API = `http://127.0.0.1:${server.address().port}`;
  const sha = "b".repeat(40);
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const wf = (id, conclusion, title, branch, min, pr = null) => ({ id, name: "checks", display_title: title, status: "completed", conclusion, head_sha: String(id % 10).repeat(40), head_branch: branch, event: pr ? "pull_request" : "push", html_url: `https://github.com/${REPO}/actions/runs/${id}`, run_started_at: ago(min + 10), updated_at: ago(min), pull_requests: pr ? [{ number: pr }] : [] });
  data = {
    pulls: [{ number: 99, title: "Growing tab", html_url: PR_URL, head: { sha }, updated_at: ago(1) }],
    runs: { [sha]: [
      run({ id: 11, name: "evals (1/2)", head_sha: sha, app: ACTIONS_APP, details_url: LOG, output: { title: "x", summary: "1 of 20 checks", text: pub("E8", "pass") } }),
      run({ id: 12, name: "evals (2/2)", head_sha: sha, app: ACTIONS_APP, details_url: LOG.replace("9001", "9002"), output: { title: "x", summary: "1 of 20 checks", text: pub("E9", "fail") } }),
      run({ id: 13, name: "Vercel", head_sha: sha, app: { slug: "vercel" }, output: { title: "x", summary: "x", text: "E1 pass Not ours" } }),
    ], main: [] },
    statuses: { [sha]: [
      { ...status("evals-local", "success", "1 of 1 checks", ago(2)), creator: { login: "timgriffin-dev", type: "User" } },
      { ...status("evals-local/E84", "success", `${allowed().E84} · 97 (limit 95)`, ago(3)), creator: { login: "timgriffin-dev", type: "User" } },
    ] },
    actions: { total_count: 4, workflow_runs: [
      wf(7004, null, "Growing tab", "claude/x", 1, 99), wf(7003, "failure", "Growing tab", "claude/x", 30, 99),
      wf(7002, "success", "checks (failing first)", "claude/spec-x", 90), wf(7001, "success", "Merge pull request #80", "main", 600),
    ].map((r, i) => (i === 0 ? { ...r, status: "in_progress" } : r)) },
  };
  const GET = (await importSrc(ROUTE, "?prov=1"))?.GET;
  if (!GET) { server.close(); finish("E210"); }
  const before = seen.length;
  const body = await (await callRoute(GET)).json();
  server.close();
  if (seen.length - before > 6) bad(`${seen.length - before} GitHub requests for one reply (limit 6 with history)`);
  const lines = body?.run?.lines ?? [];
  const by = Object.fromEntries(lines.map((l) => [l.id, l]));
  if (!same(Object.keys(by).sort(), ["E8", "E84", "E9"])) bad(`merged lines ${JSON.stringify(Object.keys(by))} (want E8, E9 from two shards and E84 from the laptop; not Vercel's)`);
  if (by.E8?.source !== "github" || by.E9?.source !== "github" || by.E84?.source !== "local") bad(`line sources ${JSON.stringify(lines.map((l) => [l.id, l.source]))}`);
  if (by.E8?.logUrl !== LOG || by.E9?.logUrl !== LOG.replace("9001", "9002")) bad("each GitHub line must carry its own shard's log URL");
  if (by.E84?.logUrl) bad("a local line carries a log URL");
  if (body?.run?.sha !== sha || body?.run?.commitUrl !== `https://github.com/${REPO}/commit/${sha}`) bad(`run sha/commitUrl ${body?.run?.sha} ${body?.run?.commitUrl}`);
  const h = body?.history ?? [];
  if (h.length !== 4) bad(`history has ${h.length} runs (want all 4, red included)`);
  const h3 = h.find((x) => x.url?.endsWith("/7003"));
  if (h3?.conclusion !== "fail") bad(`the red run reads ${JSON.stringify(h3)} (want conclusion fail, kept in history)`);
  if (h.find((x) => x.url?.endsWith("/7002"))?.failingFirst !== true) bad("the failing-first run isn't marked failingFirst");
  if (h.find((x) => x.url?.endsWith("/7004"))?.status !== "running") bad("the running run isn't marked running");
  const h1 = h.find((x) => x.url?.endsWith("/7001"));
  if (h1?.where !== "main" || h1?.sha?.length !== 40) bad(`main's run reads ${JSON.stringify(h1)}`);
  if (h.find((x) => x.url?.endsWith("/7003"))?.pr !== 99) bad("a PR's run doesn't name its PR");
  finish("E210", "sources come from GitHub's record of who posted, shards and local lines merge, red and failing-first runs stay in history");
}

async function trail() {
  const sha = "b".repeat(40);
  const line = (id, result, name, source, logUrl) => ({ id, result, name, source, ...(logUrl ? { logUrl } : {}) });
  const reply = {
    v: 1, state: "idle", poll: 15,
    run: { where: "pr", pr: 99, title: "Growing tab", url: PR_URL, sha, commitUrl: `https://github.com/${REPO}/commit/${sha}`, logUrl: LOG, source: "github", status: "done", conclusion: "fail", startedAt: new Date(Date.now() - 20 * 60000).toISOString(), completedAt: new Date(Date.now() - 5 * 60000).toISOString(), total: 3, hidden: 0,
      lines: [line("E8", "pass", "The garden draws by day and night", "github", LOG), line("E9", "fail", "Without a graphics chip the poster still shows", "github", LOG), line("E84", "pass", "Notes index pages ship no scripts", "local")] },
    history: [
      { url: `https://github.com/${REPO}/actions/runs/7003`, where: "pr", pr: 99, sha, status: "done", conclusion: "fail", failingFirst: false, at: new Date(Date.now() - 30 * 60000).toISOString() },
      { url: `https://github.com/${REPO}/actions/runs/7002`, where: "pr", pr: null, sha: "2".repeat(40), status: "done", conclusion: "pass", failingFirst: true, at: new Date(Date.now() - 90 * 60000).toISOString() },
      { url: `https://github.com/${REPO}/actions/runs/7001`, where: "main", pr: null, sha: "1".repeat(40), status: "done", conclusion: "pass", failingFirst: false, at: new Date(Date.now() - 600 * 60000).toISOString() },
    ],
  };
  await browserPart("E211", async (page) => {
    page.api.replies = [reply];
    await page.goto(page.base + "/", { waitUntil: "load" });
    await clickTab(page, "Growing");
    await sleep(800);
    const rs = await page.$$eval("[role=tabpanel] [data-check]", (els) => els.map((e) => ({ text: e.textContent.replace(/\s+/g, " ").trim(), source: e.dataset.source, links: [...e.querySelectorAll("a")].map((a) => a.getAttribute("href")) })));
    const by = Object.fromEntries(rs.map((r) => [r.text.split(" ")[0], r]));
    if (!by.E8 || !by.E84) return bad(`rows ${JSON.stringify(rs.map((r) => r.text))}`);
    if (!/ran on GitHub/.test(by.E8.text) || by.E8.source !== "github") bad(`E8's row doesn't say "ran on GitHub": "${by.E8.text}"`);
    if (!/ran locally/.test(by.E84.text) || by.E84.source !== "local") bad(`E84's row doesn't say "ran locally": "${by.E84.text}"`);
    if (!by.E8.links.includes(LOG)) bad(`E8's row doesn't link its CI log (links ${JSON.stringify(by.E8.links)})`);
    if (by.E84.links.includes(LOG)) bad("E84 (local) links a CI log");
    if (!by.E84.links.includes(`https://github.com/${REPO}/commit/${sha}`)) bad("E84 (local) doesn't link the commit it ran on");
    const panel = await page.evaluate(() => [...document.querySelectorAll("[role=tabpanel]")].map((p) => ({ text: p.textContent.replace(/\s+/g, " "), links: [...p.querySelectorAll("a")].map((a) => a.getAttribute("href")) })).find((p) => p.text.includes("E8")));
    if (!panel?.links.includes(`https://github.com/${REPO}/commit/${sha}`) || !panel.text.includes("bbbbbbb")) bad("the run doesn't show its short SHA linked to the commit");
    const hist = await page.$$eval("[role=tabpanel] [data-run]", (els) => els.map((e) => ({ text: e.textContent.replace(/\s+/g, " ").trim(), result: e.dataset.result, links: [...e.querySelectorAll("a")].map((a) => a.getAttribute("href")) })));
    if (hist.length !== 3) bad(`history shows ${hist.length} runs (want 3, the red one included)`);
    const red = hist.find((x) => x.links.includes(`https://github.com/${REPO}/actions/runs/7003`));
    if (!red || red.result !== "fail" || !/✗/.test(red.text)) bad(`the red run isn't shown as failed: ${JSON.stringify(red)}`);
    const ff = hist.find((x) => x.links.includes(`https://github.com/${REPO}/actions/runs/7002`));
    if (!ff || !/failing first/i.test(ff.text)) bad(`the failing-first run isn't labelled: ${JSON.stringify(ff)}`);
    if (!panel?.links.some((l) => /#check-it-yourself$|README/.test(l ?? ""))) bad("no link to how to rerun the checks yourself");
  });
  finish("E211", "rows say where they ran and link their log or commit; red and failing-first runs stay in the history");
}

// The public runner: `npm run checks` (scripts/checks.mjs), tried on a small evals file of its own.
async function runner() {
  const { spawn, spawnSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { homedir } = await import("node:os");
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  if (!/scripts\/checks\.mjs/.test(pkg.scripts?.checks ?? "")) bad(`package.json has no "checks" script running scripts/checks.mjs (has ${JSON.stringify(pkg.scripts?.checks)})`);
  if (!existsSync("scripts/checks.mjs")) bad("no scripts/checks.mjs yet");
  if (problems.length) finish("E212");
  const tmp = mkdtempSync(join(homedir(), ".cache", "growing-e212-"));
  const toml = join(tmp, "evals.toml");
  writeFileSync(toml, [
    '[[eval]]\nid = "E1"\nchecks = "x"\npublic = "The sky is blue"\nrun = "echo working; echo \'MEASURE: 3 clouds (limit 5)\'"\ntimeout = 30\n',
    '[[eval]]\nid = "E2"\nchecks = "x"\npublic = "The grass is green"\nrun = "echo /home/someone/secret-path >&2; exit 1"\ntimeout = 30\n',
    '[[eval]]\nid = "E3"\nchecks = "x"\npublic = "It loads quickly"\nrun = "exit 0"\ntimeout = 30\nlane = "timing"\n',
  ].join("\n"));
  const cli = (args, env = {}) => spawnSync("node", ["scripts/checks.mjs", "--file", toml, ...args], { encoding: "utf8", env: { ...process.env, ...env }, timeout: 120000 });
  const list = cli(["--list"]);
  const want = ["E1 GitHub The sky is blue", "E2 GitHub The grass is green", "E3 local It loads quickly"];
  const got = list.stdout.trim().split("\n").map((l) => l.replace(/\s+/g, " ").trim());
  if (!same(got, want)) bad(`--list printed ${JSON.stringify(got)} (want ${JSON.stringify(want)})`);
  const r = cli(["--ci"]);
  const out = r.stdout.trim().split("\n").filter((l) => /^E\d/.test(l));
  if (!same(out, ["E1 pass The sky is blue · 3 clouds (limit 5)", "E2 fail The grass is green"])) bad(`--ci printed ${JSON.stringify(out)} (want E1 pass with its measure, E2 fail, E3 skipped as local-only)`);
  if (r.status === 0) bad("--ci exited 0 with a failing check");
  if ((r.stdout + r.stderr).includes("/home/someone")) bad("a check's own output leaked into the runner's output");
  const b = cli(["--ci", "--baseline", "--only", "E2"]);
  if (b.status !== 0 || !/E2 fail/.test(b.stdout)) bad(`--baseline --only E2 (which fails) exited ${b.status} (want 0: failing first is the expected result)`);
  const b2 = cli(["--ci", "--baseline", "--only", "E1"]);
  if (b2.status === 0) bad("--baseline with a check that passes exited 0 (it proves nothing)");
  // Posting: one check run on GITHUB_SHA, lines as they finish, the log as its details_url.
  const calls = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      calls.push({ method: req.method, path: req.url, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : null });
      res.writeHead(req.method === "POST" ? 201 : 200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: 4242 }));
    });
  });
  await new Promise((rs) => server.listen(0, "127.0.0.1", rs));
  const env = { GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_TOKEN: "e212-test-token", GITHUB_REPOSITORY: REPO, GITHUB_SHA: "c".repeat(40), GITHUB_SERVER_URL: "https://github.com", GITHUB_RUN_ID: "7777", GITHUB_JOB: "checks" };
  // Async, so this process's stand-in GitHub can answer while the runner posts.
  await new Promise((rs) => {
    const p = spawn("node", ["scripts/checks.mjs", "--file", toml, "--ci", "--post"], { env: { ...process.env, ...env }, stdio: "ignore" });
    const t = setTimeout(() => { p.kill(); bad("--post didn't finish in 120 s"); rs(); }, 120000);
    p.on("exit", () => { clearTimeout(t); rs(); });
  });
  server.close();
  const post = calls.find((c) => c.method === "POST" && c.path === `/repos/${REPO}/check-runs`);
  if (!post) bad(`--post made no POST /repos/${REPO}/check-runs (calls: ${JSON.stringify(calls.map((c) => c.method + " " + c.path))})`);
  else {
    if (post.body?.head_sha !== "c".repeat(40) || !/^evals/.test(post.body?.name ?? "") || post.body?.status !== "in_progress") bad(`check run created as ${JSON.stringify({ sha: post.body?.head_sha, name: post.body?.name, status: post.body?.status })}`);
    if (post.body?.details_url !== `https://github.com/${REPO}/actions/runs/7777`) bad(`details_url ${post.body?.details_url} (want the Actions run)`);
    if (!/^(Bearer|token) e212-test-token$/.test(post.auth ?? "")) bad("posted without GITHUB_TOKEN");
  }
  const last = calls.filter((c) => c.method === "PATCH" && c.path === `/repos/${REPO}/check-runs/4242`).at(-1);
  if (last?.body?.status !== "completed" || last?.body?.conclusion !== "failure") bad(`the last update is ${JSON.stringify({ status: last?.body?.status, conclusion: last?.body?.conclusion })} (want completed, failure)`);
  if (last?.body?.output?.text !== "E1 pass The sky is blue · 3 clouds (limit 5)\nE2 fail The grass is green" || !/^2 of 2 checks/.test(last?.body?.output?.summary ?? "")) bad(`the posted output is ${JSON.stringify(last?.body?.output)}`);
  if (JSON.stringify(calls).includes("/home/someone")) bad("a check's own output was posted");
  finish("E212", "the public runner lists, runs, skips local-only checks in CI, prints and posts the contract's lines");
}

async function workflow() {
  const f = ".github/workflows/checks.yml";
  const readme = existsSync("README.md") ? readFileSync("README.md", "utf8") : "";
  control("README.md read", readme.length > 200);
  if (!existsSync(f)) bad(`no ${f} yet`);
  else {
    const y = readFileSync(f, "utf8");
    for (const [re, what] of [
      [/^on:[\s\S]*\bpull_request:/m, "runs on pull_request"], [/\bpush:\s*\n\s+branches:\s*\[?\s*["']?main/m, "runs on pushes to main"],
      [/workflow_dispatch:[\s\S]*\binputs:[\s\S]*\bref:[\s\S]*\bonly:[\s\S]*\bbaseline:/m, "workflow_dispatch with ref, only and baseline inputs"],
      [/^permissions:\s*\n\s+contents:\s*read\s*\n\s+checks:\s*write\s*$/m, "top-level permissions exactly contents: read, checks: write"],
      [/npm run checks --[^\n]*--ci[^\n]*--post/, "runs `npm run checks -- --ci … --post`"], [/npm run setup:chrome/, "installs the pinned Chrome"],
      [/run-name:[^\n]*failing first/, "names baseline runs \"failing first\""], [/strategy:[\s\S]*matrix:[\s\S]*shard/, "splits the checks into shards"],
    ]) if (!re.test(y)) bad(`${f} doesn't ${what}`);
    if (/pull_request_target/.test(y)) bad(`${f} uses pull_request_target (a fork's code would get a write token)`);
    for (const m of y.matchAll(/secrets\.(\w+)/g)) if (m[1] !== "GITHUB_TOKEN") bad(`${f} uses secrets.${m[1]} (only GITHUB_TOKEN)`);
    for (const m of y.matchAll(/uses:\s*([^\s#]+)/g)) if (!/@[0-9a-f]{40}$/.test(m[1])) bad(`${f}: ${m[1]} isn't pinned to a full commit SHA`);
  }
  const sec = readme.match(/^## Check it yourself\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1];
  if (!sec) bad('README has no "## Check it yourself" section');
  else for (const cmd of [`git clone https://github.com/${REPO}`, "npm ci", "npm run setup:chrome", "npm run checks"]) if (!sec.includes(cmd)) bad(`"Check it yourself" doesn't say ${cmd}`);
  finish("E213", "CI runs the same public command on PRs and main with a read-only, checks-write token; the README says how to rerun it");
}

async function baselineLink() {
  const LINK = new RegExp(`^\\*\\*Baseline run:\\*\\* https://github\\.com/${REPO.replace("/", "\\/")}/actions/runs/\\d+`, "m");
  control("the matcher finds a planted line", LINK.test(`**Baseline run:** https://github.com/${REPO}/actions/runs/123 (failing first)`));
  control("the matcher refuses another repo", !LINK.test("**Baseline run:** https://github.com/someone/else/actions/runs/123"));
  const specs = readdirSync("specs").filter((f) => /^\d{3}-.*\.md$/.test(f));
  control(`specs read (${specs.length})`, specs.includes("020-garden-game.md"));
  const due = specs.filter((f) => Number(f.slice(0, 3)) >= 22);
  control("spec 022 is checked", due.some((f) => f.startsWith("022-")));
  for (const f of due) if (!LINK.test(readFileSync(join("specs", f), "utf8"))) bad(`specs/${f} has no "**Baseline run:** <this repo's Actions run>" line`);
  finish("E214", `${due.length} specs from 022 on link the CI run where their checks failed first`);
}

// ---------------------------------------------------------------------------------------------
// Security (spec 022, 2026-12-09, Azure Static Web Apps hosting): E215-E219.
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
// A stand-in GitHub that answers from `data` and records every request.
async function standIn(getData) {
  const seen = [];
  const server = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    seen.push({ path: u.pathname, query: u.search, auth: req.headers.authorization ?? null });
    const data = getData();
    const base = `/repos/${REPO}`;
    let body = null;
    if (u.pathname === `${base}/pulls`) body = data.pulls ?? [];
    let m = u.pathname.match(new RegExp(`^${base}/commits/([^/]+)/check-runs$`));
    if (m) { const l = (data.runs?.[m[1]] ?? []).filter((r) => !u.searchParams.get("check_name") || r.name === u.searchParams.get("check_name")); body = { total_count: l.length, check_runs: l }; }
    m = u.pathname.match(new RegExp(`^${base}/commits/([^/]+)/(statuses|status)$`));
    if (m) body = m[2] === "status" ? { state: "pending", statuses: data.statuses?.[m[1]] ?? [] } : data.statuses?.[m[1]] ?? [];
    if (new RegExp(`^${base}/actions/(workflows/[^/]+/)?runs$`).test(u.pathname)) body = data.actions ?? { total_count: 0, workflow_runs: [] };
    // Anything outside this repo gets a reply full of someone else's private data.
    if (!u.pathname.startsWith(`${base}/`)) body = data.elsewhere ?? null;
    if (body == null) { res.writeHead(404, { "content-type": "application/json" }); return res.end('{"message":"Not Found"}'); }
    res.writeHead(200, { "content-type": "application/json", etag: `"${seen.length}"` });
    res.end(JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, seen, api: `http://127.0.0.1:${server.address().port}` };
}

// Checks a reply against the contract field by field: every key known, every string either an
// allowlisted name for its ID, an ID, a measure, an enum, a time, a SHA or a link the route built.
const GH = `https://github\\.com/${REPO.replace("/", "\\/")}`;
const SHAPES = {
  top: { v: "int", state: ["running", "idle", "none", "unavailable"], poll: "int", stale: "bool", fetchedAt: "time", run: "run", history: "history" },
  run: { where: ["pr", "main"], pr: "intOrNull", url: new RegExp(`^${GH}/(pull/\\d+|commit/[0-9a-f]{40})$`), sha: /^[0-9a-f]{40}$/, commitUrl: new RegExp(`^${GH}/commit/[0-9a-f]{40}$`), source: ["github", "local"], logUrl: new RegExp(`^${GH}/actions/runs/\\d+(/job/\\d+)?$`), status: ["running", "done"], conclusion: ["pass", "fail", "stopped", null], startedAt: "time", completedAt: "timeOrNull", total: "int", hidden: "int", lines: "lines" },
  line: { id: /^E\d{1,4}$/, result: ["pass", "fail", "skip"], name: "name", measure: MEASURE, source: ["github", "local"], logUrl: new RegExp(`^${GH}/actions/runs/\\d+(/job/\\d+)?$`) },
  hist: { url: new RegExp(`^${GH}/actions/runs/\\d+$`), where: ["pr", "main"], pr: "intOrNull", sha: /^[0-9a-f]{40}$/, status: ["running", "done"], conclusion: ["pass", "fail", "stopped", null], failingFirst: "bool", at: "time" },
};
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
function shapeProblems(obj, kind = "top", at = "reply", out = []) {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) { out.push(`${at} isn't an object`); return out; }
  const shape = SHAPES[kind];
  for (const [k, v] of Object.entries(obj)) {
    const rule = shape[k];
    const here = `${at}.${k}`;
    if (rule === undefined) { out.push(`${here}: a key the contract doesn't have (${JSON.stringify(v).slice(0, 60)})`); continue; }
    if (rule === "run") { if (v !== null) shapeProblems(v, "run", here, out); continue; }
    if (rule === "lines" || rule === "history") {
      if (!Array.isArray(v)) { out.push(`${here} isn't a list`); continue; }
      v.forEach((x, i) => shapeProblems(x, rule === "lines" ? "line" : "hist", `${here}[${i}]`, out));
      continue;
    }
    const ok =
      rule === "int" ? Number.isInteger(v) :
      rule === "intOrNull" ? v === null || Number.isInteger(v) :
      rule === "bool" ? typeof v === "boolean" :
      rule === "time" ? typeof v === "string" && TIME.test(v) :
      rule === "timeOrNull" ? v === null || (typeof v === "string" && TIME.test(v)) :
      rule === "name" ? typeof v === "string" && allowed()[obj.id] === v :
      Array.isArray(rule) ? rule.includes(v) :
      rule instanceof RegExp ? typeof v === "string" && rule.test(v) : false;
    if (!ok) out.push(`${here} = ${JSON.stringify(v).slice(0, 80)} isn't allowed`);
  }
  return out;
}

async function allowlistPart() {
  const A = allowed();
  control(`allowlist read (${Object.keys(A).length} names)`, Object.keys(A).length >= 150);
  for (const m of ["2.8° per frame (limit 3°)", "93 (limit 95)"]) control(`"${m}" is a measure`, MEASURE.test(m));
  for (const m of ["see the notes", "moonbeam 47", "93 (limit 95) and more"]) control(`"${m}" isn't a measure`, !MEASURE.test(m));
  control("the shape check flags a name not on the list", shapeProblems({ v: 1, run: { lines: [{ id: "E8", name: "Something else" }] } }).length === 1);
  control("the shape check flags an unknown key", shapeProblems({ v: 1, title: "x" }).length === 1);
  control("the shape check flags another repo's link", shapeProblems({ run: { url: "https://github.com/someone/else/pull/1" } }).length === 1);
  // The route's copy of the allowlist matches its source.
  const J = NAMES_JSON;
  if (!existsSync(J)) bad(`no ${J} yet (the route's allowlist)`);
  else {
    let j = {};
    try { j = JSON.parse(readFileSync(J, "utf8")); } catch (e) { bad(`${J} isn't JSON`); }
    const off = Object.keys(A).filter((id) => j[id] !== A[id]);
    const extra = Object.keys(j).filter((id) => !(id in A));
    if (off.length) bad(`${J} differs from the public names for ${off.length} checks (first: ${off[0]})`);
    if (extra.length) bad(`${J} names checks that don't exist: ${extra.slice(0, 5).join(", ")}`);
  }
  if (!existsSync(ROUTE)) bad(`no ${ROUTE} yet`);
  if (problems.length) finish("E215");

  // A stand-in GitHub full of private text: a private repo's name, PR title and body, branch, user,
  // links elsewhere, names that aren't on the list and measures that aren't measures.
  const PRIV = "timgriffin-dev/secret-garden-notes";
  const MARKS = ["secret-garden-notes", "moonbeam-47", "moonbeam 47", "someone-private", "Private PR text", "Rotate keys", "private-host.example"];
  const sha = "c".repeat(40);
  control("the fixture's checks are on the list", ["E5", "E8", "E11", "E16", "E30", "E84", "E189"].every((id) => A[id]));
  const data = {
    pulls: [{ number: 99, title: "Rotate keys for secret-garden-notes before launch", body: "Private PR text: launch is moonbeam-47", html_url: `https://github.com/${PRIV}/pull/3`, user: { login: "someone-private" }, head: { sha, ref: "moonbeam-47", repo: { full_name: PRIV } }, base: { repo: { full_name: REPO } }, updated_at: ago(1) }],
    runs: { [sha]: [
      run({ id: 21, name: "evals (1/2)", head_sha: sha, app: ACTIONS_APP, details_url: LOG, html_url: `https://github.com/${PRIV}/runs/21`, output: { title: "secret-garden-notes progress", summary: "6 of 40 checks", text: [
        pub("E8", "pass"), pub("E5", "fail", "93 (limit 95)"),
        "E9 pass moonbeam-47 notes from secret-garden-notes",
        `E10 pass ${A.E8}`,
        `E11 pass ${A.E11} · see secret-garden-notes`,
        `E189 pass ${A.E189} · moonbeam 47`,
      ].join("\n") } }),
      run({ id: 22, name: "evals (2/2)", head_sha: sha, app: ACTIONS_APP, details_url: `https://github.com/${PRIV}/actions/runs/5/job/6`, output: { title: "x", summary: "1 of 40 checks", text: pub("E16", "pass") } }),
    ], main: [] },
    statuses: { [sha]: [
      { ...status("evals-local/E84", "success", `${A.E84} · moonbeam-47`, ago(2)), creator: { login: "someone-private", type: "User" }, target_url: `https://private-host.example/${PRIV}` },
      { ...status("evals-local/E30", "failure", A.E30, ago(2)), creator: { login: "someone-private", type: "User" }, target_url: "https://private-host.example/x" },
    ] },
    actions: { total_count: 1, workflow_runs: [{ id: 7101, name: "checks", display_title: "Merge secret-garden-notes into moonbeam-47", status: "completed", conclusion: "failure", head_sha: sha, head_branch: "moonbeam-47", head_repository: { full_name: PRIV }, event: "pull_request", html_url: `https://github.com/${PRIV}/actions/runs/7101`, run_started_at: ago(20), updated_at: ago(10), pull_requests: [{ number: 99 }] }] },
  };
  const gh = await standIn(() => data);
  process.env.GITHUB_API = gh.api;
  process.env.GITHUB_TOKEN = "e215-test-token";
  const GET = (await importSrc(ROUTE, "?allow=1"))?.GET;
  if (!GET) { gh.server.close(); finish("E215"); }
  let text = "", headers = "", body = null;
  try {
    const res = await callRoute(GET);
    text = await res.text();
    headers = JSON.stringify(Object.fromEntries(res.headers));
    body = JSON.parse(text);
  } catch (e) { bad(`the route threw or didn't answer JSON: ${String(e).split("\n")[0]}`); }
  gh.server.close();
  delete process.env.GITHUB_TOKEN;
  for (const m of MARKS) if ((text + headers).includes(m)) bad(`"${m}" leaked into the reply`);
  for (const p of shapeProblems(body ?? {})) bad(p);
  const ids = (body?.run?.lines ?? []).map((l) => l.id).sort();
  if (!same(ids, ["E16", "E30", "E5", "E8"])) bad(`lines kept ${JSON.stringify(ids)} (want E5, E8, E16 and E30: allowlisted names with real measures)`);
  if (!((body?.run?.hidden ?? 0) >= 5)) bad(`hidden ${body?.run?.hidden} (want >= 5: E9, E10, E11, E189 and E84 dropped and counted)`);
  if (body?.run?.url !== PR_URL) bad(`run.url ${body?.run?.url} (want ${PR_URL}, built from the PR number)`);
  const e16 = body?.run?.lines?.find((l) => l.id === "E16");
  if (e16 && e16.logUrl) bad(`E16 keeps a log link to another repo: ${e16.logUrl}`);
  if (body?.history?.[0]?.url !== `https://github.com/${REPO}/actions/runs/7101`) bad(`history link ${body?.history?.[0]?.url} (want this repo's run 7101)`);
  finish("E215", "the reply holds only allowlisted names, results, times and links the route built; no private text from GitHub got through");
}

async function tokenPart() {
  const { spawnSync } = await import("node:child_process");
  const { randomBytes } = await import("node:crypto");
  const { rmSync, writeFileSync } = await import("node:fs");
  // Source: only the route names the token, and it reads it from process.env when a request comes in
  // (import.meta.env would bake it into the server bundle at build time; PUBLIC_ would ship it).
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
  walk("src");
  control(`src/ read (${files.length} files)`, files.length > 10);
  if (existsSync("api/src")) walk("api/src");
  for (const f of files) {
    const t = readFileSync(f, "utf8");
    if (/GITHUB_TOKEN/.test(t) && f !== ROUTE) bad(`${f} names GITHUB_TOKEN (only the route may)`);
    if (/PUBLIC_\w*TOKEN|import\.meta\.env\.\w*TOKEN/.test(t)) bad(`${f} reads a token through import.meta.env or a PUBLIC_ variable`);
  }
  if (!existsSync(ROUTE)) bad(`no ${ROUTE} yet`);
  else if (!/process\.env\.GITHUB_TOKEN/.test(readFileSync(ROUTE, "utf8"))) bad(`${ROUTE} doesn't read process.env.GITHUB_TOKEN`);
  for (const f of ["astro.config.mjs", SWA_CONFIG, "staticwebapp.config.json", "api/host.json", "api/local.settings.json"])
    if (existsSync(f) && /TOKEN/.test(readFileSync(f, "utf8"))) bad(`${f} mentions a token (it belongs only in the Static Web App's application settings)`);
  const tracked = spawnSync("git", ["-C", GIT_ROOT, "ls-files"], { encoding: "utf8" }).stdout.split("\n");
  control(`git ls-files read (${tracked.length})`, tracked.includes("package.json"));
  for (const f of tracked) if (/(^|\/)\.env(\.|$)/.test(f) && !/\.example$/.test(f)) bad(`${f} is tracked`);
  // Build with a canary in GITHUB_TOKEN; no file the build writes may hold it.
  const canary = `canary${randomBytes(9).toString("base64url")}`;
  const b = spawnSync("npm", ["run", "build"], { env: { ...process.env, GITHUB_TOKEN: canary }, encoding: "utf8", timeout: 400_000 });
  if (b.status !== 0) bad(`npm run build failed: ${(b.stderr || b.stdout).trim().split("\n").slice(-2).join(" / ")}`);
  if (!existsSync("api/package.json") || !existsSync("api/host.json")) bad("no api/package.json and api/host.json (the route isn't a Static Web Apps managed Function)");
  else {
    const a = spawnSync("npm", ["--prefix", "api", "run", "build"], { env: { ...process.env, GITHUB_TOKEN: canary }, encoding: "utf8", timeout: 400_000 });
    if (a.status !== 0) bad(`npm --prefix api run build failed: ${(a.stderr || a.stdout).trim().split("\n").slice(-2).join(" / ")}`);
  }
  const out = [];
  const walkOut = (d) => { if (existsSync(d)) for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isSymbolicLink()) continue; f.isDirectory() ? (f.name !== "node_modules" && walkOut(p)) : (!p.startsWith(join("api", "src")) && out.push(p)); } };
  walkOut("dist"); walkOut("api");
  const plant = join("dist", "__e216_control.txt");
  writeFileSync(plant, `x${canary}x`);
  out.push(plant);
  const hits = out.filter((f) => readFileSync(f).includes(canary));
  rmSync(plant);
  control(`a planted copy of the canary is found (${out.length} files scanned)`, hits.includes(plant) && out.length > 20);
  for (const f of hits.filter((f) => f !== plant)) bad(`${f} holds the token`);
  finish("E216", `only the route reads the token, at request time; ${out.length - 1} built files hold no trace of it`);
}

async function inputsPart() {
  if (!existsSync(ROUTE)) { bad(`no ${ROUTE} yet`); finish("E217"); }
  const src = readFileSync(ROUTE, "utf8");
  if (!src.includes(REPO)) bad(`${ROUTE} doesn't name ${REPO} as the default repo`);
  if (!/process\.env\.GROWING_REPO\b/.test(src)) bad(`${ROUTE} doesn't read the repo from process.env.GROWING_REPO (the app setting)`);
  if (!/export\s+(async\s+function\s+GET\s*\(\s*\)|const\s+GET\s*=\s*async\s*\(\s*\)\s*=>)/.test(src)) bad(`${ROUTE}'s GET takes parameters (want GET() with none, so no input can reach it)`);
  for (const [re, what] of [[/searchParams|\.query\b|\burl\.search\b|\burl\.pathname\b/, "the query or path"], [/request\.(json|text|formData|arrayBuffer|blob|body)\b/, "the body"], [/request\.headers|x-ms-client-principal|clientPrincipal/i, "the request's headers or the signed-in user"], [/\bparams\b|\btriggerMetadata\b/, "route params or trigger data"]])
    if (re.test(src)) bad(`${ROUTE} reads ${what}`);
  // The registration: one anonymous GET function at /api/growing whose handler passes it nothing.
  if (!existsSync(REGISTER)) bad(`no ${REGISTER} yet`);
  else {
    const r = readFileSync(REGISTER, "utf8");
    if ((r.match(/\bapp\.\w+\(/g) ?? []).length !== 1 || !/app\.http\(\s*["']growing["']/.test(r)) bad(`${REGISTER} must register exactly one function, app.http("growing", …)`);
    if (!/methods:\s*\[\s*["']GET["']\s*\]/.test(r)) bad(`${REGISTER} doesn't limit methods to ["GET"]`);
    if (!/authLevel:\s*["']anonymous["']/.test(r)) bad(`${REGISTER} isn't authLevel "anonymous" (Static Web Apps fronts managed functions)`);
    if (/route:\s*["'][^"']*[{*]/.test(r)) bad(`${REGISTER}'s route takes parameters`);
    if (!/\bGET\(\s*\)/.test(r) || /\b(request|req)\s*\.|\bGET\(\s*[^)\s]/.test(r)) bad(`${REGISTER} must call GET() with nothing from the request`);
  }
  // One finish time for every call: the stand-in builds its data per request, and a time that moved
  // with the clock would make each reply differ from the plain call for a reason that isn't an input.
  const doneAt = ago(5);
  const gh = await standIn(() => ({
    pulls: [], runs: { main: [run({ head_sha: "e".repeat(40), app: ACTIONS_APP, details_url: LOG, status: "completed", conclusion: "success", completed_at: doneAt, output: { title: "x", summary: "1 of 1 checks", text: pub("E8", "pass") } })] }, statuses: {},
    elsewhere: [{ number: 1, title: "private-thing secrets", head: { sha: "d".repeat(40) }, updated_at: ago(1) }],
  }));
  process.env.GITHUB_API = gh.api;
  process.env.GITHUB_TOKEN = "e217-test-token";
  delete process.env.GROWING_REPO;
  const mod = await importSrc(ROUTE, "?inputs=1");
  if (!mod?.GET) { gh.server.close(); finish("E217"); }
  const handlers = Object.keys(mod).filter((k) => k !== "GET");
  if (handlers.length) bad(`${ROUTE} exports ${handlers.join(", ")} (only GET)`);
  const HOSTILE = ["someone", "private-thing", "d".repeat(40), "127.0.0.1:9", "../", "someone-elses"];
  const plain = async () => { skew += 61_000; const n = gh.seen.length; const r = await callRoute(mod.GET); return { body: await r.json(), reqs: gh.seen.slice(n) }; };
  const base = await plain();
  control("a plain call reaches GitHub", base.reqs.length > 0);
  const strip2 = ({ fetchedAt, ...rest }) => rest;
  const cases = [
    ["query", "https://timgriffin.dev/api/growing?repo=someone/private-thing&owner=someone&name=private-thing&ref=main&sha=" + "d".repeat(40) + "&pr=1&path=../../x&url=http://127.0.0.1:9/x&api=http://127.0.0.1:9", {}, {}],
    ["path", "https://timgriffin.dev/api/growing/someone/private-thing", {}, { params: { repo: "someone/private-thing", owner: "someone" } }],
    ["headers", "https://timgriffin.dev/api/growing", { headers: { host: "127.0.0.1:9", "x-forwarded-host": "127.0.0.1:9", authorization: "Bearer someone-elses", cookie: "repo=someone/private-thing", "x-github-repo": "someone/private-thing", "if-none-match": '"someone"' } }, {}],
    ["context", "https://timgriffin.dev/api/growing", { headers: { "x-ms-client-principal": Buffer.from('{"userDetails":"someone"}').toString("base64") } }, { triggerMetadata: { repo: "someone/private-thing" }, extraInputs: { repo: "someone/private-thing" } }],
  ];
  for (const [label, href, init, extra] of cases) {
    skew += 61_000;
    const n = gh.seen.length;
    let body = null;
    try { body = await (await callRoute(mod.GET, href, init, extra)).json(); } catch (e) { bad(`${label}: ${String(e).split("\n")[0]}`); continue; }
    const reqs = gh.seen.slice(n);
    if (!reqs.length) bad(`${label}: no GitHub requests (the cache was stepped past)`);
    for (const q of reqs) {
      if (!q.path.startsWith(`/repos/${REPO}/`)) bad(`${label}: asked GitHub for ${q.path}`);
      for (const h of HOSTILE) if ((q.path + q.query).includes(h)) bad(`${label}: "${h}" reached a GitHub request (${q.path}${q.query})`);
      if (q.auth !== "Bearer e217-test-token" && q.auth !== "token e217-test-token") bad(`${label}: sent ${q.auth} to GitHub (want the server's own token)`);
    }
    if (!same(strip2(body ?? {}), strip2(base.body ?? {}))) bad(`${label}: the reply differs from a plain call`);
    for (const h of HOSTILE) if (JSON.stringify(body).includes(h)) bad(`${label}: "${h}" is in the reply`);
  }
  // The repo comes from the GROWING_REPO app setting (this repo when unset), read per request, never from the request.
  for (const q of base.reqs) if (!q.path.startsWith(`/repos/${REPO}/`)) bad(`unset GROWING_REPO: asked GitHub for ${q.path} (want ${REPO})`);
  const withRepo = async (value) => {
    process.env.GROWING_REPO = value;
    skew += 61_000;
    const n = gh.seen.length;
    let res = null, body = null;
    try { res = await callRoute(mod.GET); body = await res.json(); } catch (e) { bad(`GROWING_REPO=${JSON.stringify(value)}: ${String(e).split("\n")[0]}`); }
    return { status: res?.status, body, reqs: gh.seen.slice(n) };
  };
  const OTHER = "other-owner/other.repo_2";
  const other = await withRepo(OTHER);
  control(`GROWING_REPO=${OTHER} reaches GitHub`, other.reqs.length > 0);
  for (const q of other.reqs) if (!q.path.startsWith(`/repos/${OTHER}/`)) bad(`GROWING_REPO=${OTHER}: asked GitHub for ${q.path}`);
  for (const value of ["someone/..", "someone/../private-thing", "a/b/c", "someone /private-thing", "http://127.0.0.1:9/x", "someone", "someone/private-thing?x=1", "someone/private-thing#x"]) {
    const r = await withRepo(value);
    if (r.reqs.length) bad(`GROWING_REPO=${JSON.stringify(value)} reached GitHub (${r.reqs[0].path}); a malformed setting must make no request`);
    if (r.status !== 200 || r.body?.state !== "unavailable") bad(`GROWING_REPO=${JSON.stringify(value)}: ${r.status} ${r.body?.state} (want 200 "unavailable")`);
    if (JSON.stringify(r.body ?? {}).includes(value)) bad(`GROWING_REPO=${JSON.stringify(value)} is echoed in the reply`);
  }
  delete process.env.GROWING_REPO;
  gh.server.close();
  delete process.env.GITHUB_TOKEN;
  finish("E217", "the route asks GitHub only about the configured repo (this one by default), refuses a malformed setting, and answers the same whatever the request carries");
}

async function textPart() {
  // Source and build: the tab never parses HTML.
  const SINKS = /\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write|createContextualFragment|DOMParser|\.setHTML\b|\bsrcdoc\b|new Function\(|\beval\(/;
  control("the sink matcher finds a planted innerHTML", SINKS.test("row.innerHTML = name;"));
  control("the sink matcher passes textContent", !SINKS.test("row.textContent = name;"));
  const tabSrc = ["src/growing/growing-tab.ts"].filter(existsSync);
  if (!tabSrc.length) bad("no src/growing/growing-tab.ts yet");
  for (const f of tabSrc) if (SINKS.test(readFileSync(f, "utf8"))) bad(`${f} uses an HTML sink (${readFileSync(f, "utf8").match(SINKS)[0]})`);
  const dir = join(SITE, "_astro");
  const chunks = existsSync(dir) ? readdirSync(dir).filter((f) => /^growing.*\.js$/i.test(f)) : [];
  if (!chunks.length) bad(`no growing*.js chunk in ${dir}`);
  for (const f of chunks) if (SINKS.test(readFileSync(join(dir, f), "utf8"))) bad(`${f} uses an HTML sink`);
  // The page: hostile names, measures and links from a reply go on the page as text.
  const HOSTILE = [
    '<img src=x onerror="window.__xss=1">',
    "<script>window.__xss=2</script>",
    '"><svg onload="window.__xss=3">',
    '<a href="javascript:window.__xss=4">Open</a>',
    '<iframe srcdoc="<script>parent.__xss=5</script>"></iframe>',
  ];
  const lines = HOSTILE.map((name, i) => ({ id: `E${20 + i}`, result: i % 2 ? "fail" : "pass", name, ...(i === 0 ? { measure: '<b onmouseover="window.__xss=6">9</b>' } : {}), source: "github", logUrl: i === 3 ? "javascript:window.__xss=7" : i === 1 ? "https://github.com.evil.example/x" : i === 2 ? "https://evil.example/?https://github.com/" : LOG }));
  const reply = RUNNING(lines, 5);
  reply.run.url = "javascript:window.__xss=8";
  reply.run.commitUrl = "data:text/html,<script>window.__xss=9</script>";
  reply.history = [{ url: "javascript:window.__xss=10", where: "pr", pr: 99, sha: "a".repeat(40), status: "done", conclusion: "fail", failingFirst: false, at: ago(30) }];
  await browserPart("E218", async (page) => {
    page.api.replies = [reply];
    await page.goto(page.base + "/", { waitUntil: "load" });
    await clickTab(page, "Growing");
    await sleep(1200);
    const r = await page.evaluate((hostile) => {
      const panel = [...document.querySelectorAll("[role=tabpanel]")].find((p) => p.querySelector("[data-check]"));
      if (!panel) return null;
      for (const el of panel.querySelectorAll("*")) el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      const all = [...panel.querySelectorAll("*")];
      return {
        rows: panel.querySelectorAll("[data-check]").length,
        live: all.filter((e) => ["IMG", "SCRIPT", "IFRAME", "OBJECT", "EMBED", "B"].includes(e.tagName)).map((e) => e.tagName),
        handlers: all.flatMap((e) => [...e.attributes].filter((a) => /^on/i.test(a.name)).map((a) => `${e.tagName}[${a.name}]`)),
        hrefs: [...panel.querySelectorAll("[href], [src], [srcdoc]")].map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? "srcdoc"),
        missing: hostile.filter((h) => !panel.textContent.includes(h)),
      };
    }, HOSTILE);
    await sleep(300);
    const xss = await page.evaluate(() => window.__xss);
    if (!r) return bad("no Growing panel with rows");
    if (xss !== undefined) bad(`a hostile reply ran script (window.__xss = ${xss})`);
    if (r.rows !== HOSTILE.length) bad(`${r.rows} rows (want ${HOSTILE.length})`);
    if (r.live.length) bad(`the reply made elements: ${r.live.join(", ")}`);
    if (r.handlers.length) bad(`the reply made handlers: ${r.handlers.join(", ")}`);
    for (const h of r.hrefs) if (!/^https:\/\/github\.com\//.test(h)) bad(`a link to ${h} (only https://github.com/ links)`);
    for (const h of r.missing) bad(`"${h}" isn't shown as text`);
  });
  finish("E218", "hostile names, measures and links show as text; nothing runs, no element or handler is made, links stay on github.com");
}

async function pagesPart() {
  const { spawnSync } = await import("node:child_process");
  const { homedir } = await import("node:os");
  const { mkdirSync, rmSync, symlinkSync } = await import("node:fs");
  const gz = (b) => gzipSync(b, { level: 9 }).length;
  // A page's budget: the homepage may grow by E209's 1.5 KB (the tab stub); any other page within
  // 1% or 64 bytes gzipped, whichever is more. Other files (not hashed scripts) byte for byte.
  const over = (path, was, now) => now - was > (path === "index.html" ? 1536 : Math.max(64, was * 0.01));
  control("the budget flags a page that grew 20%", over("notes/x/index.html", 1000, 1200));
  control("the budget lets a page grow 10 bytes", !over("notes/x/index.html", 1000, 1010));
  // The poster's "inputs" fingerprint must change with any garden code (E17); the poster images
  // themselves stay byte for byte. Only that one key may differ (spec 024).
  const POSTER = "garden/poster.json";
  const posterSame = (a, b) => {
    const strip = (buf) => { const o = JSON.parse(buf.toString()); delete o.inputs; return JSON.stringify(o); };
    try { return strip(a) === strip(b); } catch { return a.equals(b); }
  };
  control("the poster check lets its fingerprint change", posterSame(Buffer.from('{"inputs":"a"}'), Buffer.from('{"inputs":"b"}')));
  control("the poster check flags any other change", !posterSame(Buffer.from('{"inputs":"a"}'), Buffer.from('{"inputs":"a","x":1}')));
  // Static Web Apps: no Astro adapter, the function lives in api/, and no route sends a page to it.
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const d of Object.keys(deps)) if (/^@astrojs\/(vercel|node|netlify|cloudflare)$/.test(d)) bad(`package.json has the ${d} adapter (pages stay static; the function is in api/)`);
  const cfg = readFileSync("astro.config.mjs", "utf8");
  if (/\badapter\s*:/.test(cfg) || /output:\s*["']server["']/.test(cfg)) bad("astro.config.mjs sets an adapter or output: \"server\"");
  const pages = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : pages.push(join(d, f.name)); };
  walk("src/pages");
  const dynamic = pages.filter((f) => /prerender\s*=\s*false/.test(readFileSync(f, "utf8")));
  if (dynamic.length) bad(`pages rendered on request: ${dynamic.join(", ")}`);
  if (pages.some((f) => f.startsWith(join("src", "pages", "api")))) bad("src/pages/api/ exists (it would shadow the function at /api/)");
  if (!existsSync("api/host.json") || !existsSync(REGISTER)) bad(`no api/host.json and ${REGISTER} (the managed function)`);
  const SWA = SWA_CONFIG;
  if (!existsSync(SWA)) bad(`no ${SWA} (from the hosting move, timgriffin-dev/portfolio-site#102)`);
  else {
    let c = {};
    try { c = JSON.parse(readFileSync(SWA, "utf8")); } catch { bad(`${SWA} isn't JSON`); }
    for (const r of c.routes ?? []) {
      const to = r.rewrite ?? r.redirect ?? "";
      if (/^\/api(\/|$)/.test(to) && !/^\/api\//.test(r.route ?? "")) bad(`${SWA} sends ${r.route} to ${to}`);
    }
    if (/^\/api(\/|$)/.test(c.navigationFallback?.rewrite ?? "")) bad(`${SWA}'s navigation fallback goes to the function`);
    if (c.navigationFallback?.rewrite && !(c.navigationFallback.exclude ?? []).some((e) => /^\/api\//.test(e))) bad(`${SWA}'s navigation fallback doesn't exclude /api/*`);
  }
  if (problems.length) finish("E219");

  // Build this tree, and the commit it branched from (under ~/.cache), and compare every page.
  const b = spawnSync("npm", ["run", "build"], { encoding: "utf8", timeout: 400_000 });
  if (b.status !== 0) { bad(`npm run build failed: ${(b.stderr || b.stdout).trim().split("\n").slice(-2).join(" / ")}`); finish("E219"); }
  const sh = (...a) => spawnSync("git", ["-C", GIT_ROOT, ...a], { encoding: "utf8" }).stdout.trim();
  const base = sh("merge-base", "HEAD", "origin/main");
  control(`the base commit is found (${base.slice(0, 7)})`, /^[0-9a-f]{40}$/.test(base));
  const dir = join(homedir(), ".cache", "portfolio-e219", base);
  if (!existsSync(join(dir, "dist", "index.html"))) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    spawnSync("bash", ["-c", `git -C "${resolve(GIT_ROOT)}" archive ${base} | tar -x -C "${dir}"`]);
    const sameLock = readFileSync(join(dir, "package-lock.json"), "utf8") === readFileSync("package-lock.json", "utf8");
    if (sameLock) symlinkSync(resolve("node_modules"), join(dir, "node_modules"));
    else spawnSync("npm", ["ci", "--no-audit", "--no-fund", "--silent"], { cwd: dir, timeout: 400_000 });
    const s = spawnSync("npm", ["run", "build"], { cwd: dir, encoding: "utf8", timeout: 400_000 });
    if (s.status !== 0) { bad(`the base build failed: ${(s.stderr || s.stdout).trim().split("\n").slice(-2).join(" / ")}`); finish("E219"); }
  }
  const list = (root) => { const o = []; const w = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? w(join(d, f.name)) : o.push(join(d, f.name).slice(root.length + 1)); }; if (existsSync(root)) w(root); return o; };
  const was = list(join(dir, "dist")).filter((f) => !f.startsWith("_astro/"));
  const now = new Set(list(SITE));
  control(`the base build has pages (${was.filter((f) => f.endsWith(".html")).length})`, was.filter((f) => f.endsWith(".html")).length >= 5);
  if ([...now].some((f) => f.startsWith("api/"))) bad(`${SITE}/api/ exists (a static file would shadow the function)`);
  let html = 0;
  for (const f of was) {
    if (!now.has(f)) { bad(`${SITE}/${f} is missing (the base build has it)`); continue; }
    const x = readFileSync(join(dir, "dist", f)), y = readFileSync(join(SITE, f));
    if (f.endsWith(".html")) {
      html++;
      if (over(f, gz(x), gz(y))) bad(`${f}: ${gz(x)} → ${gz(y)} B gzipped (over budget)`);
    } else if (f === POSTER) {
      if (!posterSame(x, y)) bad(`${f} changed beyond its "inputs" fingerprint`);
    } else if (!/^sitemap/.test(f) && !x.equals(y)) bad(`${f} changed (${x.length} → ${y.length} B)`);
  }
  finish("E219", `all ${html} pages from ${base.slice(0, 7)} still static, within budget; no route sends a page to the function`);
}

// E212, second half: from a clean clone of this commit, with nothing from this machine but Node on
// PATH (a fresh HOME, so no Chrome, npm config, git config or token), the README's "Check it
// yourself" commands work and give the same list and the same results as this checkout.
async function cleanClone() {
  const { spawnSync } = await import("node:child_process");
  const { homedir } = await import("node:os");
  const { mkdirSync, rmSync } = await import("node:fs");
  const SET = ["E201", "E202", "E213", "E8"];
  const readme = existsSync("README.md") ? readFileSync("README.md", "utf8") : "";
  const sec = readme.split(/^## /m).find((x) => /^Check it yourself\b/.test(x));
  if (!sec) { bad('README has no "## Check it yourself" section'); finish("E212"); }
  const cmds = [...sec.matchAll(/```(?:bash|sh|shell)?\n([\s\S]*?)```/g)].flatMap((m) => m[1].split("\n")).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const WANT = [/^git clone https:\/\/github\.com\/timgriffin-dev\/portfolio-site(\.git)?$/, /^cd portfolio-site$/, /^npm ci$/, /^npm run setup:chrome$/, /^npm run checks$/];
  for (const re of WANT) if (!cmds.some((c) => re.test(c))) bad(`README's commands lack ${re}`);
  const other = cmds.filter((c) => !WANT.some((re) => re.test(c)) && !/^npm run checks -- /.test(c));
  if (other.length) bad(`README's "Check it yourself" has steps this check doesn't run: ${other.join("; ")}`);
  if (!existsSync("scripts/checks.mjs")) bad("no scripts/checks.mjs yet");
  if (problems.length) finish("E212");

  const git = (...a) => spawnSync("git", ["-C", GIT_ROOT, ...a], { encoding: "utf8" }).stdout.trim();
  const sha = git("rev-parse", "HEAD");
  const root = join(homedir(), ".cache", "e212-clean");
  const home = join(root, "home"), work = join(root, "work");
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(home, { recursive: true });
  // Only PATH (for Node and git) comes from this machine. HOME is a folder only these steps have
  // written to (it keeps their npm cache and Chrome download between runs).
  const env = { PATH: process.env.PATH, HOME: home, LANG: "C.UTF-8", TERM: "dumb", GIT_CONFIG_NOSYSTEM: "1" };
  const sh = (cmd, cwd, e = env) => spawnSync("bash", ["-c", cmd], { cwd, env: e, encoding: "utf8", timeout: 1_500_000, maxBuffer: 64 << 20 });
  const tail = (r) => (r.stderr || r.stdout || "").trim().split("\n").slice(-2).join(" / ");
  let cwd = work;
  for (const c of cmds) {
    if (/^npm run checks/.test(c)) continue;
    if (/^cd /.test(c)) { cwd = join(cwd, c.slice(3).trim()); continue; }
    // The clone: this commit, from this checkout (the public repo may not have it yet).
    const r = /^git clone /.test(c)
      ? sh(`git clone --quiet --no-local "${resolve(GIT_ROOT)}" portfolio-site && git -C portfolio-site checkout --quiet ${sha}`, cwd)
      : sh(c, cwd);
    if (r.status !== 0) { bad(`"${c}" failed in the clean clone: ${tail(r)}`); finish("E212"); }
    if (/^git clone /.test(c)) {
      const dirty = sh("git status --porcelain --ignored", join(work, "portfolio-site")).stdout.trim();
      control("the clone starts with no untracked or ignored files", dirty === "");
    }
  }
  const clone = join(work, "portfolio-site");
  control("the clone is this commit", sh("git rev-parse HEAD", clone).stdout.trim() === sha);
  control("Chrome was set up inside the fresh HOME", existsSync(join(home, ".cache", "chrome-for-testing")));
  // The same list, and the same lines for a mixed set (contract, workflow file, a browser check).
  const here = { ...process.env };
  delete here.GITHUB_TOKEN; delete here.GH_TOKEN;
  const list = (cwd, e) => sh("npm run --silent checks -- --ci --list", cwd, e);
  const la = list(clone, env), lb = list(".", here);
  if (la.status !== 0) bad(`--ci --list failed in the clone: ${tail(la)}`);
  const rows = la.stdout.trim().split("\n");
  const ciIds = readEvals().filter((e) => e.id && e.lane !== "timing").map((e) => e.id);
  control(`the list is read (${rows.length} rows)`, rows.length >= 100);
  if (la.stdout !== lb.stdout) bad("--ci --list differs between the clean clone and this checkout");
  if (!same(rows.map((r) => r.split(" ")[0]), ciIds)) bad(`--ci --list gives ${rows.length} checks (want the ${ciIds.length} that aren't timing, in file order)`);
  for (const r of rows) if (!/^E\d{1,4} GitHub \S/.test(r)) { bad(`--ci --list row "${r}" isn't "<id> GitHub <name>"`); break; }
  const go = (cwd, e) => sh(`npm run --silent checks -- --ci --only ${SET.join(" ")}`, cwd, e);
  const ra = go(clone, env), rb = go(".", here);
  const LINE = /^(E\d{1,4}) (pass|fail|skip) (.+?)(?: · (.+))?$/;
  const lines = (out) => out.split("\n").map((l) => l.match(LINE)).filter(Boolean).map((m) => ({ id: m[1], result: m[2], name: m[3] }));
  const A = lines(ra.stdout), B = lines(rb.stdout);
  if (!same(A.map((l) => l.id).sort(), [...SET].sort())) bad(`the clean clone printed lines for ${JSON.stringify(A.map((l) => l.id))} (want ${SET.join(", ")})`);
  for (const l of A) if (l.name !== allowed()[l.id]) bad(`${l.id}'s line names "${l.name}" (want its public name)`);
  const key = (x) => x.map((l) => `${l.id} ${l.result}`).sort().join(", ");
  if (key(A) !== key(B)) bad(`clean clone: ${key(A)}; this checkout: ${key(B)} (want the same results)`);
  if ((ra.status === 0) !== (rb.status === 0)) bad(`exit codes differ: clone ${ra.status}, here ${rb.status}`);
  rmSync(work, { recursive: true, force: true });
  finish("E212", `a clean clone with a fresh HOME ran the README's commands and matched this checkout: ${key(A)}`);
}

const parts = { names, contract, sanitise, route, tab, poll, stream, motion, empty, weight, provenance, trail, runner, workflow, "baseline-link": baselineLink, allowlist: allowlistPart, token: tokenPart, inputs: inputsPart, text: textPart, pages: pagesPart, "clean-clone": cleanClone };
if (!parts[part]) { console.error(`usage: node evals/growing.mjs <${Object.keys(parts).join("|")}>`); process.exit(2); }
await parts[part]();
