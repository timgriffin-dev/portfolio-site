// E59-E66 (spec 013): the repo reads as an engineer's project before it goes public.
// Cheap file and git checks: no install, no site build. Run from the repo root:
//   node evals/go-public.mjs notes          (E59) NOTES.md is git-ignored and untracked
//   node evals/go-public.mjs claude-md      (E60) CLAUDE.md is a short, neutral process doc
//   node evals/go-public.mjs local          (E61) agent-only files are git-ignored and copied into worktrees
//   node evals/go-public.mjs settings       (E62) no tracked Claude settings name the harness marketplace
//   node evals/go-public.mjs sign-offs      (E63) no "(Tim, date)" sign-offs in code comments under src/
//   node evals/go-public.mjs comments-only  (E64, guard) src/ code is unchanged apart from comments
//   node evals/go-public.mjs harness-name   (E65) no tracked file names the private harness repo
//   node evals/go-public.mjs spec-wording   (E66) spec 012's out-of-scope line has no private workflow words
// Every "nothing found" check first runs on built-in fixtures, a bad one it must catch and a
// good one it must pass, and checks it scanned what it meant to, so a broken check can't pass.
// The harness repo's name is built from parts so this file doesn't itself name it (E65).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

// harness's runner runs each eval in a copy of the files without .git; these checks are about
// what git tracks and ignores, so they read the real checkout it names (read-only).
if (process.env.HARNESS_PROJECT_DIR) process.chdir(process.env.HARNESS_PROJECT_DIR);
if (!existsSync(".git")) {
  console.error("FAIL: not at the root of a git checkout (run from the repo root)");
  process.exit(1);
}

const mode = process.argv[2];
const problems = [];
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const ok = (...args) => {
  try {
    git(...args);
    return true;
  } catch {
    return false;
  }
};
const tracked = (path) => git("ls-files", "--", path).trim() !== "";
const ignored = (path) => ok("check-ignore", "-q", "--no-index", "--", path);
const control = (what, got, want) => {
  if (got !== want) problems.push(`control: ${what} gave ${got}, expected ${want}`);
};
const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);

// The harness repo, "owner/name", in any form: a URL (http/https, www., .git, a sub-path,
// trailing punctuation) or the bare owner/name, with the slash escaped or not (as in a regex
// literal). Same shape as E49's matcher, plus the bare name.
const OWNER = "timgriffin-dev";
const NAME = "harness";
const HARNESS = new RegExp(`${OWNER}\\\\?/${NAME}(?:\\.git)?(?![\\w-]|\\.\\w)`, "gi");
const harnessHits = (text) => text.match(HARNESS) ?? [];

// A line comment, a block comment or an HTML comment that signs a decision off with
// "Tim" (any form but the name "Tim Griffin" itself, which pages print).
const TIM = /\bTim\b(?! Griffin)/;

// Strip comments from TS/JS/Astro/CSS source, then squeeze whitespace, so two files that
// differ only in comments compare equal. Naive about "//" inside strings, but it treats
// both sides the same way, so it can only hide a change made inside such a string.
const stripComments = (src) =>
  src
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ")
    .trim();

const srcCode = () =>
  git("ls-files", "src")
    .split("\n")
    .filter((f) => f && !f.startsWith("src/content/") && /\.(ts|js|mjs|astro|css)$/.test(f));

if (mode === "notes") {
  control("README.md is tracked", tracked("README.md"), true);
  control("README.md is not ignored", ignored("README.md"), false);
  if (tracked("NOTES.md")) problems.push("NOTES.md is still tracked by git");
  if (!ignored("NOTES.md")) problems.push("NOTES.md is not git-ignored");
} else if (mode === "claude-md") {
  const md = read("CLAUDE.md");
  if (md === null || !tracked("CLAUDE.md")) problems.push("no tracked CLAUDE.md (the process doc stays in the repo)");
  else {
    const lines = md.trimEnd().split("\n").length;
    if (lines > 40) problems.push(`CLAUDE.md is ${lines} lines; keep the process doc to 40 or fewer`);
    for (const must of ["specs/", "evals/evals.toml", "core.hooksPath .githooks", "--no-verify"])
      if (!md.includes(must)) problems.push(`CLAUDE.md doesn't mention ${must}`);
    const bad = [
      [/NOTES\.md/, "NOTES.md"],
      [/harness/i, "harness"],
      [/\/home\/|~\//, "a local path"],
      [/\bTim\b/, "Tim by first name (preferences belong in CLAUDE.local.md)"],
      [/some-lights-on/i, "the private game"],
      [/\(public\b/i, '"(public"'],
    ];
    for (const [re, what] of bad) if (re.test(md)) problems.push(`CLAUDE.md names ${what}`);
  }
} else if (mode === "local") {
  const include = read(".worktreeinclude");
  for (const f of ["CLAUDE.local.md", "NOTES.md", ".claude/settings.local.json"]) {
    if (!ignored(f)) problems.push(`${f} is not git-ignored`);
    if (tracked(f)) problems.push(`${f} is tracked by git`);
    if (include === null || !include.split("\n").some((l) => [f, `/${f}`].includes(l.trim()))) // root-anchored or not
      problems.push(`.worktreeinclude doesn't list ${f}, so new worktrees won't get it`);
  }
  if (include !== null && !tracked(".worktreeinclude")) problems.push(".worktreeinclude isn't tracked");
} else if (mode === "settings") {
  control("matcher on a marketplace entry", harnessHits(`"repo": "${OWNER}/${NAME}"`).length > 0, true);
  if (!ignored(".claude/settings.local.json")) problems.push(".claude/settings.local.json is not git-ignored");
  for (const f of git("ls-files", ".claude").split("\n").filter(Boolean)) {
    const text = readFileSync(f, "utf8");
    if (/extraKnownMarketplaces/.test(text)) problems.push(`${f} (tracked) declares a plugin marketplace`);
    if (/harness/i.test(text)) problems.push(`${f} (tracked) names harness`);
  }
} else if (mode === "sign-offs") {
  for (const s of ["// a touch bigger (Tim, 2026-12-04)", "/* Tim picked them, 2026-12-04 */", "// Tim's ask", "// (Tim: windier)"])
    control(`sign-off matcher on ${s}`, TIM.test(s), true);
  for (const s of ['<h1>Tim Griffin</h1>', "// Timer and Timing", "const startTime = 0;"])
    control(`sign-off matcher on ${s}`, TIM.test(s), false);
  const files = srcCode();
  if (!files.includes("src/pages/index.astro")) problems.push("control: src/pages/index.astro wasn't scanned");
  if (!/Tim Griffin/.test(readFileSync("src/pages/index.astro", "utf8")))
    problems.push("control: the scan didn't find Tim Griffin in src/pages/index.astro");
  for (const f of files)
    readFileSync(f, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (TIM.test(line)) problems.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
      });
} else if (mode === "comments-only") {
  control("comment-only change", stripComments("a(); // x (Tim, 2026-12-04)\n/* y */ b();") === stripComments("a(); // x\n/* y */ b();"), true);
  control("code change", stripComments("a(1); // x") === stripComments("a(2); // x"), false);
  control("URL in a string survives", stripComments('f("https://a.b/c")').includes("https://a.b/c"), true);
  let base;
  try {
    base = git("merge-base", "HEAD", "origin/main").trim();
  } catch {
    problems.push("no merge-base with origin/main (run git fetch origin)");
  }
  if (base) {
    const isCode = (f) => !f.startsWith("src/content/") && /\.(ts|js|mjs|astro|css)$/.test(f);
    const before = new Set(git("ls-tree", "-r", "--name-only", base, "src").split("\n").filter((f) => f && isCode(f)));
    const now = srcCode();
    if (now.length < 10) problems.push(`control: only ${now.length} src files found`);
    // A src/ code file deleted since the merge-base is a code change too.
    const gone = (was, is) => [...was].filter((f) => !is.includes(f));
    control("a deleted file is caught", gone(new Set(["src/a.ts", "src/b.ts"]), ["src/a.ts"]).length, 1);
    for (const f of gone(before, now)) problems.push(`${f}: deleted since ${base.slice(0, 7)} (comments only, no file removals)`);
    for (const f of now) {
      if (!before.has(f)) continue;
      const old = git("show", `${base}:${f}`);
      if (stripComments(old) !== stripComments(readFileSync(f, "utf8")))
        problems.push(`${f}: code changed (not only comments) since ${base.slice(0, 7)}`);
    }
  }
} else if (mode === "harness-name") {
  for (const s of [
    `https://github.com/${OWNER}/${NAME}`,
    `http://www.GitHub.com/TimGriffin-dev/${NAME}/`,
    `see github.com/${OWNER}/${NAME}.`,
    `"repo": "${OWNER}/${NAME}"`,
    "`" + `${OWNER}/${NAME}` + "`",
    `github.com/${OWNER}/${NAME}.git`,
    `/github\\.com\\/${OWNER}\\/${NAME}(?:\\.git)?/gi`, // the escaped slash of a regex literal
  ])
    control(`matcher on ${s}`, harnessHits(s).length > 0, true);
  for (const s of [`${OWNER}/${NAME}-other`, `${OWNER}/${NAME}.foo`, `${OWNER}/BattleshipLiteApp`, "my personal AI harness"])
    control(`matcher on ${s}`, harnessHits(s).length > 0, false);
  const files = git("ls-files").split("\n").filter(Boolean);
  if (files.length < 50) problems.push(`control: only ${files.length} tracked files listed`);
  let scanned = 0;
  let sawReadme = false;
  for (const f of files) {
    if (!existsSync(f)) continue;
    const buf = readFileSync(f);
    if (buf.includes(0)) continue; // binary
    scanned++;
    const text = buf.toString("utf8");
    if (f === "README.md" && text.includes("personal AI harness")) sawReadme = true;
    for (const h of new Set(harnessHits(text))) problems.push(`${f} names the private harness repo: ${h}`);
  }
  if (!sawReadme) problems.push("control: the scan didn't read README.md's 'personal AI harness'");
  if (scanned < 50) problems.push(`control: only ${scanned} text files scanned`);
} else if (mode === "spec-wording") {
  const spec = read("specs/012-readme-and-license.md");
  if (spec === null) problems.push("no specs/012-readme-and-license.md");
  else {
    const line = spec.split("\n").find((l) => l.includes(".claude/settings.json") && l.startsWith("- "));
    if (!line) problems.push("control: spec 012's out-of-scope line about .claude/settings.json wasn't found");
    else
      for (const [re, what] of [
        [/\blead\b/i, '"lead"'],
        [/build's report/i, `"the build's report"`],
      ])
        if (re.test(line)) problems.push(`spec 012's out-of-scope line says ${what}: ${line.slice(0, 120)}`);
  }
} else {
  console.error("usage: node evals/go-public.mjs notes|claude-md|local|settings|sign-offs|comments-only|harness-name|spec-wording");
  process.exit(2);
}

if (problems.length) {
  console.error(`FAIL (${mode}):\n- ` + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS (${mode})`);
