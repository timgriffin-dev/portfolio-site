// E4: the old post is gone. Run after `npm run build`.
// Control: the same sitemap search finds the first note, so an empty or broken
// sitemap can't pass by finding nothing.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const OLD = "access-tokens-id-tokens-and-rbac-dotnet";
const FIRST_NOTE = "/notes/battleship-lite/";
const problems = [];

if (existsSync("posts")) problems.push("posts/ still exists");
if (!existsSync("dist")) problems.push("no dist/ (run npm run build first)");

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
if (existsSync("dist")) {
  for (const f of files("dist")) {
    if (f.includes(OLD)) problems.push(`dist has a file for the old post: ${f}`);
    else if (/\.(html|xml|txt|json)$/.test(f) && readFileSync(f, "utf8").includes(OLD))
      problems.push(`dist file mentions the old post: ${f}`);
  }
  const sitemaps = existsSync("dist") ? files("dist").filter((f) => /sitemap.*\.xml$/.test(f)) : [];
  const text = sitemaps.map((f) => readFileSync(f, "utf8")).join("\n");
  if (!sitemaps.length) problems.push("no sitemap in dist/");
  else if (!text.includes(FIRST_NOTE)) problems.push(`control failed: sitemap doesn't list ${FIRST_NOTE}`);
}

if (problems.length) {
  console.error("FAIL:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS: old post gone; control found ${FIRST_NOTE} in the sitemap`);
