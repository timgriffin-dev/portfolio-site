// The Growing tab's data contract (spec 022): how one check result is written, read and kept safe.
//
// One finished check is one line:
//   <id> <pass|fail|skip> <public name>[ · <measure>]
//   E189 pass The first flip is smooth · 2.8° per frame (limit 3°)
// CI posts those lines as a check run's output.text; a laptop posts them as commit statuses.
// Both are read here into the same shape. Plain erasable TypeScript, so Node imports this file as
// it is: the route (growing.ts), the public runner (scripts/checks.mjs) and the evals all do.

export const THIS_REPO = "timgriffin-dev/portfolio-site";

export type Result = "pass" | "fail" | "skip";
export type Source = "github" | "local";
export type Conclusion = "pass" | "fail" | "stopped";

export interface Line {
  id: string;
  result: Result;
  name: string;
  measure?: string;
  source?: Source;
  logUrl?: string;
}

export interface Run {
  status: "running" | "done";
  conclusion: Conclusion | null;
  total: number | null;
  startedAt: string | null;
  completedAt: string | null;
  hidden: number;
  lines: Line[];
  source: Source;
  logUrl?: string;
  sha: string | null;
  commitUrl: string | null;
}

// JSON from GitHub: read field by field, never passed through.
type Json = Record<string, any>;

export const MAX_LINES = 500;

// ---------------------------------------------------------------------------------------------
// The sanitiser. A line holding any of these is dropped whole and counted, never shown redacted.
const UNSAFE: RegExp[] = [
  // Absolute, home and relative paths; Windows paths; file URLs.
  /(^|[\s(])(\/(home|Users|root|tmp|var|etc|mnt|private)\b|~\/|\.\.?\/)/,
  /\b[A-Za-z]:\\/,
  /file:\/\//i,
  // Links and email addresses.
  /https?:\/\/|www\./i,
  /[\w.+-]+@[\w-]+\.[\w.]+/,
  // Token shapes: GitHub, API keys, AWS, Slack, long hex, any long opaque run.
  /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}/,
  /github_pat_/i,
  /\bsk-[A-Za-z0-9-]{8,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abpr]-/,
  /\b[A-Fa-f0-9]{32,}\b/,
  /[A-Za-z0-9+_=-]{40,}/,
  // Private words: the tooling, its roles and files, the unreleased game, a first name alone.
  /harness/i,
  /\blead\b/i,
  /build's report/i,
  /notes\.md/i,
  /some[- ]?lights[- ]?on/i,
  /\bTim\b(?! Griffin)/,
  /\(public\b/i,
  /\bclaude\b/i,
  /\bagents?\b/i,
  /\bsessions?\b/i,
  /\bprompts?\b/i,
  /\btranscripts?\b/i,
];

export function isSafe(text: string): boolean {
  return !UNSAFE.some((re) => re.test(text));
}

// A measure the route lets through: a number, a unit, "per frame" and a limit. Nothing else.
const UNIT = "(°|%|ms|s|min|B|KB|MB|px|fps|frames?)?";
export const MEASURE = new RegExp(
  `^-?\\d+(\\.\\d+)?\\s?${UNIT}( per frame)?( \\((limit|at most|at least) -?\\d+(\\.\\d+)?\\s?${UNIT}\\))?$`,
);

const LINE = /^(E\d{1,4}) (pass|fail|skip) ([^·\n]{1,60}?)(?: · ([^\n]{1,60}))?$/u;

/** Reads one line of the public format. Null if it's malformed or holds anything unsafe. */
export function parseLine(text: unknown): Line | null {
  if (typeof text !== "string" || !isSafe(text)) return null;
  const m = LINE.exec(text);
  if (!m) return null;
  const [, id, result, name, measure] = m;
  if (name !== name.trim() || (measure !== undefined && measure !== measure.trim())) return null;
  const line: Line = { id, result: result as Result, name };
  if (measure !== undefined) line.measure = measure;
  return line;
}

/** Writes a line in the public format (the runner uses this, then checks it with parseLine). */
export function formatLine(id: string, result: Result, name: string, measure?: string | null): string {
  return `${id} ${result} ${name}${measure ? ` · ${measure}` : ""}`;
}

// ---------------------------------------------------------------------------------------------
// Small validators for GitHub's own fields.
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
export const timeOf = (v: unknown): string | null => (typeof v === "string" && TIME.test(v) ? v : null);

// A commit SHA as GitHub gives it: 40 characters, digits and lower-case letters only, so it is
// safe inside a link this code builds. (Stand-in SHAs in the evals use letters past f.)
const SHA = /^[0-9a-z]{40}$/;
export const shaOf = (v: unknown): string | null => (typeof v === "string" && SHA.test(v) ? v : null);

const REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
/** True for exactly `owner/name`, GitHub's own characters, and never `.` or `..` as the name. */
export function isRepo(v: unknown): v is string {
  return typeof v === "string" && REPO.test(v) && !/\/\.\.?$/.test(v);
}

export const commitUrlOf = (repo: string, sha: string | null): string | null =>
  sha ? `https://github.com/${repo}/commit/${sha}` : null;

/** GitHub's conclusion words, as the three the site shows. */
export function conclusionOf(v: unknown): Conclusion {
  if (v === "success") return "pass";
  if (v === "failure" || v === "timed_out" || v === "action_required" || v === "startup_failure") return "fail";
  return "stopped";
}

const SUMMARY = /^(\d{1,5}) of (\d{1,5}) checks\b/;
const totalOf = (summary: unknown): number | null => {
  const m = typeof summary === "string" ? SUMMARY.exec(summary) : null;
  return m ? Number(m[2]) : null;
};

/** A link to this repo's Actions run (and job), rebuilt from its numbers; null for anything else. */
export function logUrlOf(repo: string, url: unknown): string | null {
  if (typeof url !== "string") return null;
  const at = `https://github.com/${repo}/actions/runs/`;
  if (!url.startsWith(at)) return null;
  const m = /^(\d{1,20})(?:\/job\/(\d{1,20}))?$/.exec(url.slice(at.length));
  return m ? `${at}${m[1]}${m[2] ? `/job/${m[2]}` : ""}` : null;
}

// ---------------------------------------------------------------------------------------------
// Provenance comes from GitHub's record of who posted, which the poster can't set: the check
// run's app, or the status's creator. Words in a line ("ran on GitHub") are never read for it.
const fromActionsApp = (run: Json): boolean => run?.app?.slug === "github-actions";
const fromActionsBot = (status: Json): boolean =>
  status?.creator?.type === "Bot" && status?.creator?.login === "github-actions[bot]";

/** Reads one check run (as GitHub's API returns it) into a run with its lines. */
export function parseCheckRun(run: Json, repo: string = THIS_REPO): Run {
  const github = fromActionsApp(run);
  const source: Source = github ? "github" : "local";
  const logUrl = github && typeof run?.details_url === "string" ? run.details_url : undefined;
  const done = run?.status === "completed";
  const lines: Line[] = [];
  let hidden = 0;
  const text = typeof run?.output?.text === "string" ? run.output.text : "";
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    const line = lines.length < MAX_LINES ? parseLine(raw) : null;
    if (!line) { hidden++; continue; }
    line.source = source;
    if (logUrl) line.logUrl = logUrl;
    lines.push(line);
  }
  const sha = shaOf(run?.head_sha);
  const out: Run = {
    status: done ? "done" : "running",
    conclusion: done ? conclusionOf(run?.conclusion) : null,
    total: totalOf(run?.output?.summary),
    startedAt: timeOf(run?.started_at),
    completedAt: done ? timeOf(run?.completed_at) : null,
    hidden,
    lines,
    source,
    sha,
    commitUrl: commitUrlOf(repo, sha),
  };
  if (logUrl) out.logUrl = logUrl;
  return out;
}

const CONTEXT = /^evals(?:-local)?(?:\/(E\d{1,4}))?$/;
const STATE_RESULT: Record<string, Result> = { success: "pass", failure: "fail", error: "skip" };

/**
 * Reads a commit's statuses into the same shape. One status per check (`evals-local/<id>`, state
 * for the result, description `<public name>[ · <measure>]`), plus `evals-local` for the whole
 * run (`<done> of <total> checks`). The latest status per context wins. Null if there are none.
 */
export function parseStatuses(statuses: unknown, repo: string = THIS_REPO, sha: string | null = null): Run | null {
  const latest = new Map<string, Json>();
  let started: string | null = null;
  for (const s of Array.isArray(statuses) ? (statuses as Json[]) : []) {
    if (typeof s?.context !== "string" || !CONTEXT.test(s.context)) continue;
    const at = timeOf(s.created_at);
    if (at && (!started || at < started)) started = at;
    const seen = latest.get(s.context);
    if (!seen || (at ?? "") > (timeOf(seen.created_at) ?? "")) latest.set(s.context, s);
  }
  if (!latest.size) return null;

  const lines: Line[] = [];
  let hidden = 0;
  let whole: Json | null = null;
  let anyGithub = false;
  const checks = [...latest.entries()].sort((a, b) => (timeOf(a[1].created_at) ?? "").localeCompare(timeOf(b[1].created_at) ?? ""));
  for (const [context, s] of checks) {
    const id = CONTEXT.exec(context)?.[1];
    if (!id) { whole = s; continue; }
    const result = STATE_RESULT[s.state as string];
    if (!result) continue; // pending: not finished, so not a line
    const line = lines.length < MAX_LINES ? parseLine(`${id} ${result} ${typeof s.description === "string" ? s.description : ""}`) : null;
    if (!line) { hidden++; continue; }
    const github = fromActionsBot(s);
    anyGithub ||= github;
    line.source = github ? "github" : "local";
    if (github && typeof s.target_url === "string") line.logUrl = s.target_url;
    lines.push(line);
  }

  // With no status for the whole run, every line here is a finished check: read it as done.
  const done = whole ? whole.state !== "pending" : true;
  const conclusion: Conclusion | null = !done
    ? null
    : whole
      ? whole.state === "success" ? "pass" : whole.state === "failure" ? "fail" : "stopped"
      : lines.some((l) => l.result === "fail") ? "fail" : "pass";
  const last = checks.at(-1)?.[1];
  const wholeGithub = whole ? fromActionsBot(whole) : false;
  const validSha = shaOf(sha);
  const out: Run = {
    status: done ? "done" : "running",
    conclusion,
    total: whole ? totalOf(whole.description) : null,
    startedAt: started,
    completedAt: done ? timeOf((whole ?? last)?.created_at) : null,
    hidden,
    lines,
    source: wholeGithub || anyGithub ? "github" : "local",
    sha: validSha,
    commitUrl: commitUrlOf(repo, validSha),
  };
  if (wholeGithub && typeof whole?.target_url === "string") out.logUrl = whole.target_url;
  return out;
}
