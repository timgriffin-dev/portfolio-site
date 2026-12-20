// E259 and E262: wording checks on every tracked file.
// Run from the repo root:
//   node evals/wording.mjs repo-path   (E259) no tracked file or path spells the private repo's GitHub path,
//                                      and E12 still searches built pages for a link to it
//   node evals/wording.mjs stale       (E262) no tracked file holds a home-folder path to the tooling's
//                                      checkout or a branch preview hostname
// A hit prints as `path:line`, never the line. Every needle and every planted line is built from
// parts at run time, so this file passes its own searches. Each "nothing found" has controls: the
// pattern must catch planted spellings, the file walk must find places planted in a throwaway repo,
// and it must have read this repo's own folders.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { privateRepoLink, repoPath, spell } from "./lib/private-repo.mjs";

// harness's runner copies files without .git; these checks read the real checkout (read-only).
if (process.env.HARNESS_PROJECT_DIR) process.chdir(process.env.HARNESS_PROJECT_DIR);

const mode = process.argv[2];
const problems = [];
const control = (what, ok) => {
  if (!ok) problems.push(`control: ${what}`);
};
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const tmp = mkdtempSync(join(tmpdir(), "wording-eval-"));
const finish = (id, pass) => {
  rmSync(tmp, { recursive: true, force: true });
  if (problems.length) {
    console.log(`FAIL (${id}):\n- ` + [...new Set(problems)].slice(0, 40).join("\n- "));
    process.exit(1);
  }
  console.log(`PASS (${id}): ${pass}`);
  process.exit(0);
};

// Every tracked file in dir: its path, then each line of its text, against each named pattern.
function walk(dir, patterns) {
  const files = git(dir, "ls-files", "-z").split("\0").filter(Boolean);
  const hits = [];
  const read = [];
  for (const f of files) {
    for (const [name, re] of patterns) if (re.test(f)) hits.push({ name, file: f, at: `the path ${f}` });
    let buf;
    try {
      buf = readFileSync(join(dir, f));
    } catch {
      continue; // tracked but deleted in the working tree
    }
    if (buf.includes(0)) continue; // binary
    read.push(f);
    buf.toString("utf8").split("\n").forEach((line, i) => {
      for (const [name, re] of patterns) if (re.test(line)) hits.push({ name, file: f, at: `${f}:${i + 1}` });
    });
  }
  return { files, read, hits };
}

// A throwaway repo: tracked files (one in a dot-folder), and one untracked file the walk must skip.
function throwaway(name, tracked, untracked) {
  const dir = join(tmp, name);
  const put = (files) => {
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), body);
    }
  };
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  put(tracked);
  git(dir, "add", "-A");
  put(untracked);
  return dir;
}

// The walk read this repo's own folders (a search that reads nothing also finds nothing).
function readControls(read) {
  control(`at least 200 text files read (read ${read.length})`, read.length >= 200);
  for (const f of ["README.md", "evals/evals.toml", "evals/wording.mjs", "evals/seedling.mjs", "specs/001-astro-migration.md", "specs/006-quick-fixes.md"])
    control(`${f} was read`, read.includes(f));
  for (const d of [".claude/", "evals/", "scripts/", "specs/", "src/"]) control(`a file under ${d} was read`, read.some((f) => f.startsWith(d)));
}

if (!existsSync(".git")) {
  problems.push("not at the root of a git checkout (run from the repo root)");
  finish("setup", "");
}

if (mode === "repo-path") {
  const needle = repoPath();
  // The pattern: every way of writing owner-then-name is caught; near misses are not.
  const name = spell().split("/")[1];
  const owner = spell().split("/")[0];
  const spelled = [spell(), spell(undefined, "\\/"), spell(undefined, "%2F"), spell(undefined, ":"), spell(undefined, " / "), spell().toUpperCase(),
    `${owner}/${name.replaceAll("-", "_")}`, `${owner}/${name.replaceAll("-", "")}`, `${["git", "github.com"].join("@")}:${spell()}.git`];
  for (const [i, s] of spelled.entries()) control(`spelling ${i + 1} of ${spelled.length} is caught`, needle.test(s));
  const fine = [owner, name, spell(["portfolio", "site"]), `${owner} wrote about ${name}`, `${spell()}x`];
  for (const [i, s] of fine.entries()) control(`near miss ${i + 1} of ${fine.length} is left alone`, !needle.test(s));
  // The walk: three places planted in a throwaway repo are found, by place; an untracked file isn't read.
  const dir = throwaway("repo-path", {
    "README.md": "# fixture\n",
    ".hidden/notes.md": `one\ntwo\n${spell(undefined, "\\/")}\n`,
    [`docs/${spell()}/a.txt`]: `plain\n${spell()}\n`,
  }, { "untracked.txt": `${spell()}\n` });
  const planted = walk(dir, [["path", needle]]).hits.map((h) => h.at).sort();
  const want = [".hidden/notes.md:3", `docs/${spell()}/a.txt:2`, `the path docs/${spell()}/a.txt`].sort();
  control(`three planted places are found and an untracked file is not read (found ${planted.length})`, JSON.stringify(planted) === JSON.stringify(want));
  // This repo: its own GitHub path is found by the same walk; the private repo's must not be.
  const own = walk(".", [["own", repoPath(["portfolio", "site"])]]);
  control("the same walk finds this repo's own path in evals/growing.mjs", own.hits.some((h) => h.file === "evals/growing.mjs"));
  const here = walk(".", [["path", needle]]);
  readControls(here.read);
  for (const h of here.hits) problems.push(`${h.at.startsWith("the path") ? "a tracked path" : h.at} spells the private repo's path`);
  // E12 still looks for a link to the repo: its pattern comes from evals/lib/private-repo.mjs.
  const link = privateRepoLink();
  for (const s of [`<a href="https://github.com/${spell()}">`, `https://GitHub.com/${spell().toUpperCase()}.git`, `"url":"http://github.com/${spell()}/issues"`])
    control("the link pattern catches a link to the repo", link.test(s));
  control("the link pattern leaves this repo's own link alone", !link.test(`https://github.com/${spell(["portfolio", "site"])}`));
  const seedling = readFileSync("evals/seedling.mjs", "utf8");
  if (!/import\s*\{[^}]*\bprivateRepoLink\b[^}]*\}\s*from\s*["']\.\/lib\/private-repo\.mjs["']/.test(seedling))
    problems.push("evals/seedling.mjs doesn't import privateRepoLink from ./lib/private-repo.mjs");
  if (!/filesContaining\(\s*privateRepoLink\(\)\s*\)/.test(seedling)) problems.push("evals/seedling.mjs doesn't search dist/ with privateRepoLink()");
  control("evals/seedling.mjs still has its own control search", /control: the dist\/ search can't find/.test(seedling));
  finish("E259", `no tracked file or path spells the private repo's path (${here.read.length} text files read); E12 searches with the pattern built from parts`);
} else if (mode === "stale") {
  // Two shapes. Both needles are built from parts so this file doesn't hold either.
  const TOOLING = ["har", "ness"].join("");
  const HOME = ["~", "\\$HOME", "\\$\\{HOME\\}", "\\/home\\/[\\w.-]+", "\\/Users\\/[\\w.-]+"].join("|");
  const homePath = new RegExp(`(?:${HOME})(?:\\/[\\w.-]+)*\\/${TOOLING}(?![\\w-])`);
  const HOST = ["vercel", "app"].join("\\.");
  const previewHost = new RegExp(`[a-z0-9-]+-${"git"}-[a-z0-9-]+\\.${HOST}`, "i");
  const patterns = [["a home-folder path to the tooling's checkout", homePath], ["a branch preview hostname", previewHost]];
  const tilde = "~";
  const homes = [`${tilde}/code/${TOOLING}/evals/run.py`, `$HOME/${TOOLING}`, `\${HOME}/src/${TOOLING}/x`, `/home/someone/code/${TOOLING}/`, `/Users/someone/${TOOLING}`];
  for (const [i, s] of homes.entries()) control(`home path ${i + 1} of ${homes.length} is caught`, homePath.test(`run \`python3 ${s}\` first`));
  const fineHomes = [`/${TOOLING}:evals`, `the ${TOOLING} runner`, `${tilde}/code/portfolio-site`, `${tilde}/.cache/${TOOLING}-runs/x`, `evals/${TOOLING}-wording.mjs`];
  for (const [i, s] of fineHomes.entries()) control(`harmless path ${i + 1} of ${fineHomes.length} is left alone`, !homePath.test(s));
  const host = (name) => [name, HOST.replace("\\", "")].join(".");
  const hosts = [`https://${host("my-site-git-some-branch-someone")}/`, host("X-GIT-Y").toUpperCase()];
  for (const [i, s] of hosts.entries()) control(`preview host ${i + 1} of ${hosts.length} is caught`, previewHost.test(s));
  const fineHosts = [host("my-site"), "legit-git-repo.example.com", "a Vercel preview"];
  for (const [i, s] of fineHosts.entries()) control(`harmless host ${i + 1} of ${fineHosts.length} is left alone`, !previewHost.test(s));
  const dir = throwaway("stale", {
    "README.md": "# fixture\n",
    ".hidden/plan.md": `one\n| \`python3 ${homes[0]}\` |\n`,
    "specs/old.md": `one\ntwo\nloads on ${hosts[0]}\n`,
  }, { "untracked.txt": `${homes[0]}\n${hosts[0]}\n` });
  const planted = walk(dir, patterns).hits.map((h) => h.at).sort();
  control(`two planted places are found and an untracked file is not read (found ${planted.length})`, JSON.stringify(planted) === JSON.stringify([".hidden/plan.md:2", "specs/old.md:3"]));
  const here = walk(".", patterns);
  readControls(here.read);
  for (const h of here.hits) problems.push(`${h.at} holds ${h.name}`);
  finish("E262", `no tracked file holds a home-folder path to the tooling's checkout or a branch preview hostname (${here.read.length} text files read)`);
} else {
  console.error("usage: node evals/wording.mjs repo-path|stale");
  process.exit(2);
}
