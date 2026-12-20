// E190-E194 (spec 021): notes stay one-pagers with the key lessons, kept current by a skill.
// Plain file checks on src/content and the skill file: no install, no site build. From the repo root:
//   node evals/notes-format.mjs words      (E190, guard) every note and plant body is <= 600 words
//   node evals/notes-format.mjs lessons    (E191) every note ends in "What I learned" with Software
//                                          development and/or AI engineering; every plant is a summary
//                                          ending in a Creativity section, with no lessons
//   node evals/notes-format.mjs privacy    (E192, guard) no note or plant names the private repo,
//                                          the unannounced game or a relation, or gains tags
//   node evals/notes-format.mjs skill      (E193) .claude/skills/update-notes/SKILL.md holds its rules
//   node evals/notes-format.mjs this-site  (E194) the "This site" plant covers the work merged since 2026-12-06
// Each check first runs on built-in fixtures (a bad one it must catch, a good one it must pass) and
// checks it read the files it meant to, so a broken check can't pass.
// The private repo's name is built from parts so this file doesn't itself name it (E65).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { POSSESSIVES, RELATIONS, personRules } from "./lib/people.mjs";

const mode = process.argv[2];
const problems = [];
const control = (what, got, want) => {
  if (got !== want) problems.push(`control: ${what} gave ${got}, expected ${want}`);
};

const MAX_WORDS = 600;
// Notes hold the engineering lessons; creativity lives on the plant (project) page, since not every
// note is creative by nature (Tim, 2026-12-08). A note needs at least one of the two headings.
const CATEGORIES = ["Software development", "AI engineering"];
const PLANT_MAX_CREATIVE = 6;
const MAX_BULLETS = 3;
const MAX_BULLET_WORDS = 45;

// Split a Markdown file into frontmatter text and body.
const split = (text) => {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  return m ? { front: m[1], body: m[2] } : { front: "", body: text };
};
const words = (s) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’.\-]*/gu) ?? []).length;
const frontList = (front, key) => {
  const m = front.match(new RegExp(`^${key}:\\s*\\[([^\\]]*)\\]`, "m"));
  return m ? m[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean) : null;
};
const frontValue = (front, key) => front.match(new RegExp(`^${key}:\\s*"?([^"\\n]*)"?`, "m"))?.[1]?.trim();

const pages = () => {
  const out = [];
  for (const kind of ["notes", "plants"]) {
    const dir = join("src", "content", kind);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
      const path = join(dir, f);
      const text = readFileSync(path, "utf8");
      out.push({ kind, slug: f.replace(/\.md$/, ""), path, text, ...split(text) });
    }
  }
  return out;
};
const need = (list) => {
  const notes = list.filter((p) => p.kind === "notes").length;
  const plants = list.filter((p) => p.kind === "plants").length;
  if (notes < 3 || plants < 2) problems.push(`control: read ${notes} notes and ${plants} plants; expected at least 3 and 2`);
};

// The bullets in a run of lines. A line after a bullet belongs to it when it's indented, or when it
// follows straight on (a lazy continuation, no blank line between), so an unindented run-on can't
// slip past the word cap. A blank line then an unindented line ends the bullet.
const bulletsOf = (lines) => {
  const bullets = [];
  let open = false;
  for (const l of lines) {
    if (/^[-*]\s+/.test(l)) { bullets.push(l); open = true; }
    else if (/^#{1,6}\s/.test(l)) open = false;
    else if (!l.trim()) { if (open) open = "blank"; }
    else if (bullets.length && (open === true || (open === "blank" && /^\s+\S/.test(l)))) { bullets[bullets.length - 1] += " " + l; open = true; }
    else open = false;
  }
  return bullets;
};

// --- lessons: returns the problems with one page's "What I learned" section.
const lessonProblems = (body) => {
  const out = [];
  const lines = body.split("\n");
  const start = lines.findIndex((l) => /^##\s+What I learned\s*$/.test(l));
  if (start < 0) return ['no "## What I learned" section'];
  const rest = lines.slice(start + 1);
  if (rest.some((l) => /^##\s/.test(l))) out.push('"What I learned" isn\'t the last ## section');
  const heads = rest.map((l, i) => [l.match(/^###\s+(.+?)\s*$/)?.[1], i]).filter(([h]) => h);
  const names = heads.map(([h]) => h);
  const inOrder = names.every((n, k) => CATEGORIES.includes(n) && (k === 0 || CATEGORIES.indexOf(names[k - 1]) < CATEGORIES.indexOf(n)));
  if (!names.length || !inOrder)
    out.push(`its ### headings are [${names.join(", ")}], expected one or both of [${CATEGORIES.join(", ")}] in that order`);
  if (/^#{2,3}\s+Creativity\b/m.test(body)) out.push("has a Creativity heading; creativity belongs on its plant page");
  heads.forEach(([h, i], k) => {
    const section = rest.slice(i + 1, k + 1 < heads.length ? heads[k + 1][1] : rest.length);
    const bullets = bulletsOf(section);
    if (bullets.length < 1 || bullets.length > MAX_BULLETS)
      out.push(`"${h}" has ${bullets.length} bullets; expected 1 to ${MAX_BULLETS}`);
    for (const b of bullets)
      if (words(b) > MAX_BULLET_WORDS) out.push(`a "${h}" bullet is ${words(b)} words; keep each to ${MAX_BULLET_WORDS}`);
  });
  return out;
};

// --- plants: a summary of at least MIN_SUMMARY_WORDS words, no lessons section, and a last
// "## Creativity" section of 1 to PLANT_MAX_CREATIVE bullets on the project's creative choices.
const MIN_SUMMARY_WORDS = 30;
const plantProblems = (body) => {
  const out = [];
  if (/^#{2,3}\s+What I learned\b/m.test(body)) out.push('has a "What I learned" section; lessons belong in its notes');
  const lines = body.split("\n");
  const start = lines.findIndex((l) => /^##\s+Creativity\s*$/.test(l));
  const summary = start < 0 ? body : lines.slice(0, start).join("\n");
  const n = words(summary);
  if (n < MIN_SUMMARY_WORDS) out.push(`summary is ${n} words; a project page needs at least ${MIN_SUMMARY_WORDS}`);
  if (start < 0) out.push('no "## Creativity" section');
  else {
    const rest = lines.slice(start + 1);
    if (rest.some((l) => /^#{2,3}\s/.test(l))) out.push('"Creativity" isn\'t the last section');
    const bullets = bulletsOf(rest);
    if (bullets.length < 1 || bullets.length > PLANT_MAX_CREATIVE)
      out.push(`"Creativity" has ${bullets.length} bullets; expected 1 to ${PLANT_MAX_CREATIVE}`);
    for (const b of bullets)
      if (words(b) > MAX_BULLET_WORDS) out.push(`a "Creativity" bullet is ${words(b)} words; keep each to ${MAX_BULLET_WORDS}`);
  }
  return out;
};

// --- privacy: what a note or plant must never say.
const OWNER = "timgriffin-dev";
const NAME = ["har", "ness"].join("");
const GAME = ["some", "lights", "on"];
const BANNED = [
  [new RegExp(`github\\.com\\/${OWNER}\\/${NAME}\\b`, "i"), "a link to the private repo"],
  [new RegExp(`\`${NAME}\``, "i"), "the private repo's name in code style"],
  [new RegExp(`\\b${NAME}\\s+(repo|repository|plugin|marketplace)\\b`, "i"), "the private repo by name"],
  [new RegExp(`\\/${NAME}:`, "i"), "a private step command"],
  [new RegExp(`\\b${GAME.join("[\\s-]+")}\\b`, "i"), "the unannounced game's name"],
];
// Tags each note had on 2026-12-08; #76 drops them. A note may lose tags, never gain them.
const TAGS_TODAY = {
  "battleship-lite": ["harness", "evals", "csharp"],
  "going-public": ["open-source"],
  "making-the-garden-fast": ["performance", "threejs"],
};
const privacyProblems = (page) => {
  const out = [];
  const text = page.front + "\n" + page.body;
  for (const [re, what] of BANNED) if (re.test(text)) out.push(`names ${what}`);
  // Whose relation someone is: the one rule in evals/lib/people.mjs. A hit names its
  // line and the rule, never the words.
  (page.text ?? text).split("\n").forEach((line, i) => {
    for (const rule of personRules(line))
      out.push(`line ${i + 1} ${rule === "whose" ? "names a relation after a possessive" : "lists relation words"} (reword it; the rule is in evals/lib/people.mjs)`);
  });
  if (page.kind === "notes") {
    const tags = frontList(page.front, "tags") ?? [];
    const allowed = TAGS_TODAY[page.slug] ?? [];
    // A tag is the note's own text, so a failing run says how many were added and where, never the tags.
    const added = tags.map((t, i) => (allowed.includes(t) ? 0 : i + 1)).filter(Boolean);
    if (added.length) out.push(`adds ${added.length} tag${added.length === 1 ? "" : "s"} (number ${added.join(", ")} in its tags list; a note may lose tags, never gain them)`);
  }
  return out;
};

const good = `Intro.\n\n## What I learned\n\n### Software development\n\n- One.\n- Two.\n\n### AI engineering\n\n- One.\n`;
const plantGood = "word ".repeat(30) + "\n\n## Creativity\n\n- One.\n- Two.\n";

if (mode === "words") {
  control("a 601-word fixture", words("word ".repeat(601)) > MAX_WORDS, true);
  control("a 600-word fixture", words("word ".repeat(600)) > MAX_WORDS, false);
  const list = pages();
  need(list);
  for (const p of list) {
    const n = words(p.body);
    if (n > MAX_WORDS) problems.push(`${p.path} body is ${n} words; one page is at most ${MAX_WORDS}`);
  }
} else if (mode === "lessons") {
  control("a good fixture's problems", lessonProblems(good).length, 0);
  control("a fixture with no section", lessonProblems("Just text.").length > 0, true);
  control("a fixture with only Software development", lessonProblems(good.replace(/### AI engineering[\s\S]*/, "")).length, 0);
  control("a fixture with only AI engineering", lessonProblems(good.replace(/### Software development[\s\S]*?(?=### AI)/, "")).length, 0);
  control("a fixture with neither heading", lessonProblems("Intro.\n\n## What I learned\n\n- One.\n").length > 0, true);
  control("a fixture with a Creativity heading", lessonProblems(good + "\n### Creativity\n\n- One.\n").length > 0, true);
  control("a fixture with ## Creativity above What I learned", lessonProblems("Intro.\n\n## Creativity\n\n- One.\n\n" + good.slice(good.indexOf("## What"))).length > 0, true);
  control("a fixture with a 60-word unindented run-on bullet", lessonProblems(good.replace("- Two.", "- Two.\n" + "word ".repeat(60).trim())).length > 0, true);
  control("a fixture with a paragraph after a blank line", lessonProblems(good.replace("- Two.", "- Two.\n\nA short note.")).length, 0);
  control("a fixture with the headings swapped", lessonProblems("Intro.\n\n## What I learned\n\n### AI engineering\n\n- One.\n\n### Software development\n\n- One.\n").length > 0, true);
  control("a fixture with four bullets", lessonProblems(good.replace("- Two.", "- Two.\n- Three.\n- Four.")).length > 0, true);
  control("a fixture with a section after", lessonProblems(good + "\n## Later\n\nMore.\n").length > 0, true);
  // Plants (projects) are a summary of the project plus anything very interesting; the lessons
  // live in notes (Tim, 2026-12-08). So a plant needs a summary and must not have the section.
  control("a plant fixture with lessons", plantProblems(plantGood + "\n## What I learned\n\n- One.\n").length > 0, true);
  control("a plant fixture with no summary", plantProblems("## Creativity\n\n- One.\n").length > 0, true);
  control("a plant fixture with no Creativity", plantProblems("word ".repeat(MIN_SUMMARY_WORDS)).length > 0, true);
  control("a plant fixture with seven Creativity bullets", plantProblems(plantGood + "- 3.\n- 4.\n- 5.\n- 6.\n- 7.\n").length > 0, true);
  control("a plant fixture with a 60-word unindented run-on bullet", plantProblems(plantGood + "word ".repeat(60).trim() + "\n").length > 0, true);
  control("a plant fixture with a summary and Creativity", plantProblems(plantGood).length, 0);
  const list = pages();
  need(list);
  let notes = 0;
  let plants = 0;
  for (const p of list) {
    const found = p.kind === "notes" ? (notes++, lessonProblems(p.body)) : (plants++, plantProblems(p.body));
    for (const x of found) problems.push(`${p.path}: ${x}`);
  }
  if (notes < 3 || plants < 2) problems.push(`control: checked ${notes} notes and ${plants} plants; expected at least 3 and 2`);
} else if (mode === "privacy") {
  const bad = (body, front = "") => privacyProblems({ kind: "notes", slug: "new-note", front, body }).length > 0;
  control("a planted repo link", bad(`see https://github.com/${OWNER}/${NAME}`), true);
  control("a planted repo name", bad(`my \`${NAME}\` setup`), true);
  control("a planted step command", bad(`I ran /${NAME}:spec`), true);
  control("a planted game name", bad(`${GAME.join(" ")} is coming`), true);
  // Built from the lists in evals/lib/people.mjs, so no phrase is written out here.
  control("every possessive with every relation word", POSSESSIVES.every((p) => RELATIONS.every((r) => bad(`Then ${p} ${r} drew it.`))), true);
  control("a planted relation in the frontmatter", bad("Fine.", `title: ${POSSESSIVES[0]} ${RELATIONS[0]}`), true);
  control("a planted list of relation words", bad(`words like (${RELATIONS[0]}, ${RELATIONS[1]}, ...)`), true);
  control("a relation word on its own", RELATIONS.some((r) => bad(`Type ${r} to give up.`)), false);
  control("a planted tag", bad("Fine.", "tags: [x]"), true);
  control("the allowed phrase", bad(`my personal AI ${NAME}, the setup I use`), false);
  const list = pages();
  need(list);
  for (const p of list) for (const x of privacyProblems(p)) problems.push(`${p.path}: ${x}`);
} else if (mode === "skill") {
  const path = join(".claude", "skills", "update-notes", "SKILL.md");
  if (!existsSync(path)) problems.push(`${path} doesn't exist`);
  else {
    const { front, body } = split(readFileSync(path, "utf8"));
    if (frontValue(front, "name") !== "update-notes") problems.push("frontmatter name isn't update-notes");
    if (!(frontValue(front, "description") ?? "")) problems.push("frontmatter has no description");
    const must = [
      [/600 words/i, "the 600-word limit"],
      [/What I learned/, 'the "What I learned" section'],
      [/summary/i, "plant (project) pages as a summary"],
      [/(plant|project) pages?[^.\n]*(no|never|without)[^.\n]*What I learned|What I learned[^.\n]*(only|just) (in|on) notes/i, "keeping lessons off plant pages"],
      ...CATEGORIES.map((c) => [new RegExp(c), `the "${c}" heading`]),
      [/## Creativity/, "the plant page's Creativity section"],
      [/notes? (never|don't|do not) (get|have)[^.\n]*Creativity|Creativity[^.\n]*(only|just) (on|in) (the )?plant/i, "keeping Creativity off notes"],
      [/not technical|technical wit|clever technical/i, "Creativity excluding technical wit"],
      [/reuse geometry/, "the bad Creativity example"],
      [/invitation matters more than the controls/, "the good Creativity example"],
      [/at most (three|3)/i, "at most three lessons per heading"],
      [/git log/, "reading git log for what merged"],
      [/gh pr list|merged pull requests|merged PRs/i, "reading merged pull requests"],
      [/\bupdated\b/, "the updated date"],
      [/first person/i, "Tim's first-person voice"],
      [/pull request/i, "opening a pull request"],
      [/never merge/i, "never merging"],
      [/notes-format\.mjs/, "running the format checks"],
      [/unannounced game|game under (the|its) (glass|cloche)/i, "the unannounced game"],
      [/real person/i, "real people"],
      [/\btags\b/i, "not adding tags"],
    ];
    for (const [re, what] of must) if (!re.test(body)) problems.push(`SKILL.md doesn't cover ${what}`);
    // Tracked files under .claude must never name the private repo's tool (E62).
    if (new RegExp(NAME, "i").test(front + body)) problems.push(`SKILL.md names the private repo's tool (E62 forbids it under .claude)`);
  }
} else if (mode === "this-site") {
  const path = join("src", "content", "plants", "this-site.md");
  if (!existsSync(path)) problems.push(`control: ${path} doesn't exist`);
  else {
    const { front, body } = split(readFileSync(path, "utf8"));
    const updated = frontValue(front, "updated");
    if (!updated || !(updated >= "2026-12-08")) problems.push(`updated is ${updated}; expected 2026-12-08 or later`);
    // Each merged piece of work since the last update, by a word its lesson or summary must use.
    const work = [
      [/notes index|\/notes\b|notes page/i, "the notes index (#59)"],
      [/sheep/i, "the sheep island (#16)"],
      [/Safari/, "the Safari fix (#38)"],
      [/email/i, "the email icon (#66)"],
      [/\bCurly\b|have a wander/i, "the garden game (#51)"],
    ];
    for (const [re, what] of work) if (!re.test(body)) problems.push(`This site doesn't mention ${what}`);
    const gameRe = work.find(([, what]) => what.includes("#51"))[0];
    control("a body where only the cloche bullet names a game", gameRe.test("- Another game I'm making sits under glass as a covered seedling."), false);
    control("a body naming Curly", gameRe.test("Press have a wander and you play Curly."), true);
    control("the date check on 2026-12-06", "2026-12-06" >= "2026-12-08", false);
  }
} else {
  console.error("usage: node evals/notes-format.mjs words|lessons|privacy|skill|this-site");
  process.exit(2);
}

if (problems.length) {
  console.error("FAIL:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS: ${mode}`);
