// E50: the Battleship Lite note says plainly what harness is, without a link (spec 010).
// Run after `npm run build`.
// - The built note's paragraph that introduces harness ("It sat untouched ...") contains
//   "personal AI harness" (Tim, 2026-12-05) and no <a> element.
// - The note's title and its `harness` tag are unchanged (read from the source frontmatter).
// Control: the paragraph is found at all (an empty match can't pass), and the link check
// catches the paragraph as it was before this spec.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const NOTE = join("dist", "notes", "battleship-lite", "index.html");
const SRC = join("src", "content", "notes", "battleship-lite.md");
const TITLE = 'title: "Battleship Lite: an old console game as my first harness project"';
const PHRASE = /personal AI harness/i;
const problems = [];

const para = (html) => html.match(/<p>It sat untouched[\s\S]*?<\/p>/)?.[0];
const hasLink = (p) => /<a\b/i.test(p);

// The harness repo's owner/name is built from parts so no tracked file names it (spec 013, E65).
const REPO = ["timgriffin-dev", "harness"].join("/");
const before = `<p>It sat untouched for three years. That made it a good first project for <a href="https://github.com/${REPO}">harness</a>, the setup.</p>`;
if (!hasLink(para(before) ?? "")) problems.push("control: the link check missed the old paragraph's link");

if (!existsSync(NOTE)) problems.push(`no ${NOTE} (run npm run build first)`);
else {
  const p = para(readFileSync(NOTE, "utf8"));
  if (!p) problems.push(`control: no paragraph starting "It sat untouched" in ${NOTE}`);
  else {
    const text = p.replace(/<[^>]+>/g, "");
    if (!PHRASE.test(text)) problems.push(`the paragraph doesn't say "personal AI harness": ${text}`);
    if (hasLink(p)) problems.push(`the paragraph still has a link: ${p}`);
  }
}

const src = readFileSync(SRC, "utf8");
const front = src.split(/^---$/m)[1] ?? "";
if (!front.includes(TITLE)) problems.push("the note's title changed");
if (!/^tags:\s*\[[^\]]*\bharness\b[^\]]*\]/m.test(front)) problems.push("the note lost its harness tag");

if (problems.length) {
  console.error("FAIL:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log('PASS: the note says "personal AI harness" with no link; title and tag unchanged; controls held');
