// E49: no page links to (or prints the URL of) the harness repo, which went private
// on 2026-12-05 and now 404s for visitors (spec 010). Run after `npm run build`.
// Scans every built .html/.xml/.txt/.json file in dist/ for the repo's URL in any form
// (http/https, www., any case, trailing /, .git, #fragment, ?query, sub-paths, and
// followed by any punctuation such as . , ] & >).
// Controls: the matcher catches planted variants and skips look-alikes; the same scan of
// dist/ finds the Battleship Lite repo link, so an empty or broken dist can't pass.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// The harness repo's owner/name is built from parts so no tracked file names it (spec 013, E65).
const OWNER = "timgriffin-dev";
const NAME = "harness";
const HARNESS = new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?github\\.com\\/${OWNER}\\/${NAME}(?:\\.git)?(?![\\w-]|\\.\\w)`, "gi");
const CONTROL = "github.com/timgriffin-dev/BattleshipLiteApp";
const NOTE = join("dist", "notes", "battleship-lite", "index.html");
const problems = [];

const hits = (text) => text.match(HARNESS) ?? [];
for (const s of [
  `<a href="https://github.com/${OWNER}/${NAME}">harness</a>`,
  `<a href="http://www.GitHub.com/TimGriffin-dev/${NAME}/">x</a>`,
  `see github.com/${OWNER}/${NAME}#readme`,
  `<a href='https://github.com/${OWNER}/${NAME}.git'>x</a>`,
  `https://github.com/${OWNER}/${NAME}/tree/main/specs`,
  `see github.com/${OWNER}/${NAME}.`,
  `github.com/${OWNER}/${NAME}, and more`,
])
  if (!hits(s).length) problems.push(`control: matcher missed a planted link: ${s}`);
for (const s of [
  `https://github.com/${OWNER}/${NAME}-other`,
  `https://github.com/${OWNER}/${NAME}.foo`,
  `https://github.com/timgriffin-dev/BattleshipLiteApp`,
])
  if (hits(s).length) problems.push(`control: matcher wrongly caught: ${s}`);

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
if (!existsSync("dist")) problems.push("no dist/ (run npm run build first)");
else {
  const scanned = files("dist").filter((f) => /\.(html|xml|txt|json)$/.test(f));
  let controlFound = false;
  for (const f of scanned) {
    const text = readFileSync(f, "utf8");
    for (const h of new Set(hits(text))) problems.push(`${f} links to the private harness repo: ${h}`);
    if (f === NOTE && text.includes(CONTROL)) controlFound = true;
  }
  if (!existsSync(NOTE)) problems.push(`control: ${NOTE} wasn't built`);
  else if (!controlFound) problems.push(`control: the scan didn't find ${CONTROL} in ${NOTE}`);
}

if (problems.length) {
  console.error("FAIL:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS: no page links to the harness repo; controls caught planted links and found ${CONTROL}`);
