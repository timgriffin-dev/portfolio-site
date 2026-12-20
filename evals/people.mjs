// E257: no tracked file says whose relation someone is.
// Run from the repo root:
//   node evals/people.mjs tree [dir]   every tracked text file and path in dir (default: this checkout)
// The rule and its word list live in evals/lib/people.mjs. A hit prints as `path:line (rule)`,
// never the words; a file whose own path trips the rule prints as `file N` (its place in
// `git ls-files`), since its path holds the words. Nothing here spells a phrase: every control is built from the lists, so this
// file and the list pass their own check.
// "Nothing found" has controls: the rule must catch every possessive with every relation word and
// every neighbouring pair of them, must leave harmless uses alone, and the file walk must find three
// places planted in a throwaway repo and must have read this repo's own folders.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { PEOPLE, POSSESSIVES, RELATIONS, THINGS, personRules, personRulesInPath } from "./lib/people.mjs";

// harness's runner copies files without .git; this check reads the real checkout (read-only).
if (process.env.HARNESS_PROJECT_DIR) process.chdir(process.env.HARNESS_PROJECT_DIR);

const mode = process.argv[2];
const problems = [];
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });

// Every tracked file in dir: its path as words, then each line of its text.
function walk(dir) {
  const files = git(dir, "ls-files", "-z").split("\0").filter(Boolean);
  const hits = [];
  let text = 0;
  for (const [n, f] of files.entries()) {
    const inPath = personRulesInPath(f);
    const shown = inPath.length ? `file ${n + 1}` : f;
    for (const r of inPath) hits.push(`${shown} (its path: ${r})`);
    let buf;
    try {
      buf = readFileSync(join(dir, f));
    } catch {
      continue; // tracked but deleted in the working tree
    }
    if (buf.includes(0)) continue; // binary
    text++;
    buf.toString("utf8").split("\n").forEach((line, i) => {
      const rules = personRules(line);
      if (rules.length) hits.push(`${shown}:${i + 1} (${rules.join(", ")})`);
    });
  }
  return { files, text, hits };
}

function ruleControls() {
  const q = String.fromCharCode(39);
  const caught = (line, rule) => personRules(line).includes(rule);
  let missed = 0;
  // Rule "whose": every possessive, a name and each people noun, with every relation word, plain
  // and with two words between.
  const owners = [...POSSESSIVES, `Sam${q}s`, `Sam’s`, ...PEOPLE.map((p) => `the ${p}${q}s`)];
  for (const o of owners)
    for (const r of RELATIONS) {
      if (!caught(`Then ${o} ${r} came along.`, "whose")) missed++;
      if (!caught(`${o} two-year-old little ${r}${q}s phone`, "whose")) missed++;
    }
  if (missed) problems.push(`control: ${missed} of ${owners.length * RELATIONS.length * 2} possessive + relation lines weren't caught`);
  if (!caught(`it${q}s ${POSSESSIVES[0]} ${RELATIONS[0]}`, "whose")) problems.push("control: a contraction in front hid the possessive after it");
  // Rule "list": every pair of neighbours in the list, as prose and as a pattern, unless both are words for things.
  missed = 0;
  let pairs = 0;
  for (let i = 0; i + 1 < RELATIONS.length; i++) {
    const [a, b] = [RELATIONS[i], RELATIONS[i + 1]];
    if (THINGS.includes(a) && THINGS.includes(b)) continue;
    pairs += 2;
    if (!caught(`words like (${a}, ${b}, ...)`, "list")) missed++;
    if (!caught(`/(${a}|${b})/`, "list")) missed++;
  }
  if (missed) problems.push(`control: ${missed} of ${pairs} neighbouring pairs weren't caught`);
  // Harmless uses stay allowed.
  const fine = [
    ...RELATIONS.map((r) => `Type ${r} to give up.`), // a relation word on its own
    ...RELATIONS.map((r) => `if (/<a|\\${r}[a-z]+=/.test(x)) stop();`), // the letters after a backslash, in a pattern
    ...THINGS.map((t) => `Replaces an element${q}s ${t} with these parts.`), // a thing's, not a person's
    ...THINGS.map((t) => `it${q}s ${t} of the node`), // a contraction
    `${THINGS[0]}, ${THINGS[1]}`, // two words for things
    `${RELATIONS[0]}s and ${RELATIONS[1]}s alike`, // prose, not a list
    `${POSSESSIVES[0]} own code, ${POSSESSIVES[1]} checks, ${POSSESSIVES[3]}e and there`,
  ];
  const wrong = fine.filter((l) => personRules(l).length).length;
  if (wrong) problems.push(`control: ${wrong} of ${fine.length} harmless lines were flagged`);
}

function walkControl() {
  // The file walk itself: a throwaway repo with one planted line in a dot-folder and one planted path.
  const dir = mkdtempSync(join(tmpdir(), "people-eval-"));
  try {
    const put = (path, body) => {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), body);
    };
    git(dir, "init", "-q", "-b", "main");
    put("README.md", "# fixture\n\nNothing here.\n");
    put(".claude/skills/x/SKILL.md", `one\ntwo\nThen ${POSSESSIVES[1]} ${RELATIONS[2]} came along.\n`);
    put(`docs/${POSSESSIVES[0]}-${RELATIONS[4]}.md`, `plain\n${RELATIONS[6]}, ${RELATIONS[7]}\n`);
    put("untracked.txt", "left out on purpose\n");
    git(dir, "add", "README.md", ".claude", "docs");
    const got = walk(dir).hits;
    // The planted path is the third file git lists, and is shown by that number, never by its words.
    const want = [".claude/skills/x/SKILL.md:3 (whose)", "file 3 (its path: whose)", "file 3:2 (list)"];
    if (JSON.stringify([...got].sort()) !== JSON.stringify([...want].sort())) problems.push(`control: the file walk found ${got.filter((h) => want.includes(h)).length} of the 3 planted places in a throwaway repo, and ${got.filter((h) => !want.includes(h)).length} others`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (mode === "tree") {
  const dir = resolve(process.argv[3] ?? ".");
  ruleControls();
  walkControl();
  let found;
  try {
    found = walk(dir);
  } catch {
    problems.push(`${dir} isn't a git checkout (run from the repo root)`);
  }
  if (found) {
    if (!process.argv[3]) {
      // This repo: the walk must have reached every kind of place the lines have turned up in.
      for (const must of ["README.md", "evals/evals.toml", "evals/lib/people.mjs"]) if (!found.files.includes(must)) problems.push(`control: ${must} wasn't among the files read`);
      for (const top of [".claude/", "evals/", "scripts/", "specs/", "src/"]) if (!found.files.some((f) => f.startsWith(top))) problems.push(`control: no file under ${top} was read`);
      if (found.text < 200) problems.push(`control: only ${found.text} text files read, expected at least 200`);
    }
    for (const h of found.hits) problems.push(h);
    if (found.hits.length) problems.push(`${found.hits.length} places name a relation after a possessive, or list relation words (reword them; see evals/lib/people.mjs)`);
  }
} else {
  console.error("usage: node evals/people.mjs tree [dir]");
  process.exit(2);
}

if (problems.length) {
  for (const p of problems) console.log(`FAIL: ${p}`);
  process.exit(1);
}
console.log(`PASS: ${mode}`);
