// GET /api/growing (spec 022): what the Growing tab shows, read from GitHub and nothing else.
//
// - No input. GET() takes no arguments, so nothing a visitor sends can choose what is read. The
//   repo comes from the GROWING_REPO application setting (this repo when unset) and the token
//   from GITHUB_TOKEN, both read here when a call comes in, so no build output holds either.
// - An allowlist. A line reaches the reply only if its name is the public name for its ID
//   (public-names.json) and its measure fits the measure grammar. Titles, branches, users and
//   GitHub's own links never pass through: every link below is built from the repo and a number
//   or SHA that was checked first.
// - Polite to GitHub. One round is at most 6 calls, sent with ETags (a 304 costs nothing with a
//   token). The reply is kept for 60 s, and calls that arrive together share one round.
// - Honest when GitHub says no: still a 200, "unavailable" or the last good reply marked stale,
//   a slower poll, and never GitHub's own message.
import names from "./public-names.json" with { type: "json" };
import { MEASURE, commitUrlOf, conclusionOf, isRepo, logUrlOf, parseCheckRun, parseStatuses, shaOf, timeOf } from "./contract.ts";
import type { Conclusion, Line, Run, Source } from "./contract.ts";

const NAMES: Record<string, string> = names;
const POLL = 60; // seconds between the tab's fetches
const POLL_SLOW = 300; // when GitHub can't be reached
const KEEP_MS = 60_000; // how long a reply is reused
const HOLD_MAX_MS = 15 * 60_000; // the longest wait after a rate limit
const MISSING_MS = 10 * 60_000; // how long a 404 is remembered
const TIMEOUT_MS = 8_000;
// Open pull requests looked at. Two, not three: with main, statuses and history that is 6 calls.
const PULLS = 2;
const HISTORY = 10;
const SHOWN = /^evals( \(\d+\/\d+\))?$/; // CI's check runs; "evals (failing first)" is history only

type Json = Record<string, any>;

interface ReplyRun {
  where: "pr" | "main";
  pr: number | null;
  url: string;
  sha: string;
  commitUrl: string;
  source: Source;
  logUrl?: string;
  status: "running" | "done";
  conclusion: Conclusion | null;
  startedAt: string;
  completedAt: string | null;
  total: number;
  hidden: number;
  lines: Line[];
}
interface Past {
  url: string;
  where: "pr" | "main";
  pr: number | null;
  sha: string;
  status: "running" | "done";
  conclusion: Conclusion | null;
  failingFirst: boolean;
  at: string;
}
interface Reply {
  v: 1;
  state: "running" | "idle" | "none" | "unavailable";
  poll: number;
  stale: boolean;
  fetchedAt: string;
  run: ReplyRun | null;
  history: Past[];
}

// GitHub said no or couldn't be reached. `until` is when it said to come back, if it did.
class Down extends Error {
  until = 0;
}

interface Kept { etag: string | null; body: Json | null; missingAt?: number }
interface Memory {
  key: string;
  kept: Map<string, Kept>; // per path: the last ETag and body, or when it was a 404
  asked: Set<string>;
  at: number;
  holdUntil: number;
  reply: Reply | null;
  good: Reply | null;
  round: Promise<Reply> | null;
}
let memory: Memory | null = null;

export async function GET(): Promise<Response> {
  const now = Date.now();
  const repo = process.env.GROWING_REPO || "timgriffin-dev/portfolio-site";
  // A setting that isn't exactly owner/name is refused before any call, and never echoed.
  if (!isRepo(repo)) return send(unavailable(now));
  const api = (process.env.GITHUB_API || "https://api.github.com").replace(/\/+$/, "");
  const token = process.env.GITHUB_TOKEN || "";
  const key = `${api} ${repo}`;
  if (!memory || memory.key !== key) memory = { key, kept: new Map(), asked: new Set(), at: -Infinity, holdUntil: 0, reply: null, good: null, round: null };
  const m = memory;
  if (m.reply && (now - m.at < KEEP_MS || now < m.holdUntil)) return send(m.reply);
  m.round ??= round(m, api, repo, token, now)
    .then(
      (reply) => {
        m.good = reply;
        m.holdUntil = 0;
        for (const path of m.kept.keys()) if (!m.asked.has(path)) m.kept.delete(path);
        return reply;
      },
      (e: unknown) => {
        m.holdUntil = e instanceof Down ? Math.min(e.until, now + HOLD_MAX_MS) : 0;
        return m.good ? { ...m.good, stale: true, poll: POLL_SLOW } : unavailable(now);
      },
    )
    .then((reply) => {
      m.reply = reply;
      m.at = now;
      m.round = null;
      return reply;
    });
  return send(await m.round);
}

function send(reply: Reply): Response {
  return new Response(JSON.stringify(reply), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Any shared cache in front may reuse the reply for a minute; nothing in it is per visitor.
      "cache-control": "public, s-maxage=60, stale-while-revalidate=60",
    },
  });
}

function unavailable(now: number): Reply {
  return { v: 1, state: "unavailable", poll: POLL_SLOW, stale: false, fetchedAt: new Date(now).toISOString(), run: null, history: [] };
}

// One GitHub read, conditional on the ETag kept from last time. Null for a 404.
async function ask(m: Memory, api: string, token: string, path: string): Promise<Json | null> {
  m.asked.add(path);
  const kept = m.kept.get(path);
  const now = Date.now();
  if (kept?.missingAt !== undefined && now - kept.missingAt < MISSING_MS) return null;
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "growing-tab" };
  if (token) headers.authorization = `Bearer ${token}`;
  if (kept?.etag) headers["if-none-match"] = kept.etag;
  let res: Response;
  try {
    res = await fetch(api + path, { headers, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Down();
  }
  if (res.status === 304 && kept) return kept.body;
  if (res.status === 404) {
    m.kept.set(path, { etag: null, body: null, missingAt: now });
    return null;
  }
  if (!res.ok) {
    const down = new Down();
    const after = Number(res.headers.get("retry-after"));
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    if (after > 0) down.until = now + after * 1000;
    else if (res.headers.get("x-ratelimit-remaining") === "0" && reset > 0) down.until = reset * 1000;
    throw down;
  }
  let body: Json;
  try {
    body = (await res.json()) as Json;
  } catch {
    throw new Down();
  }
  m.kept.set(path, { etag: res.headers.get("etag"), body });
  return body;
}

async function round(m: Memory, api: string, repo: string, token: string, now: number): Promise<Reply> {
  m.asked = new Set();
  const gh = (path: string) => ask(m, api, token, `/repos/${repo}/${path}`);
  const [pulls, past] = await Promise.all([
    gh(`pulls?state=open&sort=updated&direction=desc&per_page=${PULLS}`),
    gh(`actions/workflows/checks.yml/runs?per_page=${HISTORY}`),
  ]);
  // No pull request list at all: the repo isn't there, or this token can't see it.
  if (pulls === null) throw new Down();
  const prs: { pr: number | null; ref: string }[] = [];
  for (const p of Array.isArray(pulls) ? (pulls as Json[]).slice(0, PULLS) : []) {
    const sha = shaOf(p?.head?.sha);
    if (Number.isSafeInteger(p?.number) && p.number > 0 && sha) prs.push({ pr: p.number, ref: sha });
  }
  const places = [...prs, { pr: null, ref: "main" }];
  const found = await Promise.all(
    places.map(async (place) => ({ ...place, parts: evalsRuns(repo, (await gh(`commits/${place.ref}/check-runs?per_page=100`))?.check_runs) })),
  );
  // One run is shown: a running one first (the newest start), else the most recently finished.
  const seen = found.filter((f) => f.parts.length).map((f) => ({ ...f, run: combine(repo, f.parts) }));
  const newest = (key: "startedAt" | "completedAt") => (a: { run: Run }, b: { run: Run }) => (b.run[key] ?? "").localeCompare(a.run[key] ?? "");
  const shown =
    seen.filter((f) => f.run.status === "running").sort(newest("startedAt"))[0] ??
    seen.filter((f) => f.run.status === "done").sort(newest("completedAt"))[0] ??
    // No check runs anywhere: the newest pull request may still have results posted from a laptop.
    (prs[0] ? { ...prs[0], parts: [] as Run[] } : null);
  let run: ReplyRun | null = null;
  if (shown) {
    const sha = shown.parts.map((p) => p.sha).find(Boolean) ?? shaOf(shown.ref);
    if (sha) {
      const local = parseStatuses(await gh(`commits/${sha}/statuses?per_page=100`), repo, sha);
      const parts = local ? [...shown.parts, local] : shown.parts;
      if (parts.length) run = shape(repo, shown.pr, sha, combine(repo, parts), now);
    }
  }
  return {
    v: 1,
    state: run ? (run.status === "running" ? "running" : "idle") : "none",
    poll: POLL,
    stale: false,
    fetchedAt: new Date(now).toISOString(),
    run,
    history: history(repo, past),
  };
}

// CI's check runs on one commit ("evals", or "evals (i/n)" per shard), read through the contract.
// The latest of each name wins; another app's runs under other names are ignored.
function evalsRuns(repo: string, checkRuns: unknown): Run[] {
  const latest = new Map<string, Json>();
  for (const r of Array.isArray(checkRuns) ? (checkRuns as Json[]) : []) {
    if (typeof r?.name !== "string" || !SHOWN.test(r.name)) continue;
    const old = latest.get(r.name);
    if (!old || Number(r.id) > Number(old.id)) latest.set(r.name, r);
  }
  return [...latest.keys()].sort().map((name) => parseCheckRun(latest.get(name)!, repo));
}

// Several parts (shards, a laptop's statuses) as one run. Each line keeps its own source and log.
// This is where the allowlist is applied: a line whose name isn't the public name for its ID, or
// whose measure isn't a measure, is dropped and counted as hidden.
function combine(repo: string, parts: Run[]): Run {
  const lines: Line[] = [];
  const ids = new Set<string>();
  let hidden = 0;
  let total = 0;
  for (const part of parts) {
    hidden += part.hidden;
    total += part.total ?? part.lines.length + part.hidden;
    for (const line of part.lines) {
      if (!Object.hasOwn(NAMES, line.id) || NAMES[line.id] !== line.name || (line.measure !== undefined && !MEASURE.test(line.measure))) {
        hidden++;
        continue;
      }
      if (ids.has(line.id)) continue;
      ids.add(line.id);
      const kept: Line = { id: line.id, result: line.result, name: line.name };
      if (line.measure !== undefined) kept.measure = line.measure;
      kept.source = line.source === "github" ? "github" : "local";
      const log = kept.source === "github" ? logUrlOf(repo, line.logUrl) : null;
      if (log) kept.logUrl = log;
      lines.push(kept);
    }
  }
  const done = parts.every((p) => p.status === "done");
  const times = (key: "startedAt" | "completedAt") => parts.map((p) => p[key]).filter((t): t is string => !!t).sort();
  const github = parts.find((p) => p.source === "github");
  const log = logUrlOf(repo, parts.map((p) => (p.source === "github" ? p.logUrl : null)).find(Boolean))?.replace(/\/job\/\d+$/, "");
  const sha = parts.map((p) => p.sha).find(Boolean) ?? null;
  const out: Run = {
    status: done ? "done" : "running",
    conclusion: !done ? null : parts.some((p) => p.conclusion === "fail") ? "fail" : parts.some((p) => p.conclusion === "stopped") ? "stopped" : "pass",
    total,
    startedAt: times("startedAt")[0] ?? null,
    completedAt: done ? (times("completedAt").at(-1) ?? null) : null,
    hidden,
    lines,
    source: github ? "github" : "local",
    sha,
    commitUrl: commitUrlOf(repo, sha),
  };
  if (log) out.logUrl = log;
  return out;
}

// The run as the reply carries it. Every link is built here.
function shape(repo: string, pr: number | null, sha: string, run: Run, now: number): ReplyRun {
  const commitUrl = `https://github.com/${repo}/commit/${sha}`;
  const out: ReplyRun = {
    where: pr ? "pr" : "main",
    pr,
    url: pr ? `https://github.com/${repo}/pull/${pr}` : commitUrl,
    sha,
    commitUrl,
    source: run.source,
    status: run.status,
    conclusion: run.conclusion,
    startedAt: run.startedAt ?? run.completedAt ?? new Date(now).toISOString(),
    completedAt: run.completedAt,
    total: run.total ?? run.lines.length + run.hidden,
    hidden: run.hidden,
    lines: run.lines,
  };
  if (run.logUrl) out.logUrl = run.logUrl;
  return out;
}

// The last CI runs, red ones and failing-first ones included. Titles and branches are only
// compared, never copied; each link is built from the run's number.
function history(repo: string, body: Json | null): Past[] {
  const out: Past[] = [];
  for (const r of Array.isArray(body?.workflow_runs) ? (body.workflow_runs as Json[]).slice(0, HISTORY) : []) {
    const sha = shaOf(r?.head_sha);
    const done = r?.status === "completed";
    const at = timeOf(done ? r?.updated_at : r?.run_started_at) ?? timeOf(r?.created_at);
    if (!Number.isSafeInteger(r?.id) || r.id <= 0 || !sha || !at) continue;
    const pr = Array.isArray(r.pull_requests) ? r.pull_requests[0]?.number : null;
    out.push({
      url: `https://github.com/${repo}/actions/runs/${r.id}`,
      where: r.head_branch === "main" && r.event !== "pull_request" ? "main" : "pr",
      pr: Number.isSafeInteger(pr) && pr > 0 ? pr : null,
      sha,
      status: done ? "done" : "running",
      conclusion: done ? conclusionOf(r.conclusion) : null,
      failingFirst: typeof r.display_title === "string" && /failing first/i.test(r.display_title),
      at,
    });
  }
  return out;
}
