// What the garden poster is drawn from (spec 002): the scene's code, the garden box, the plants'
// and notes' frontmatter (spec 015: plants grow on the island, their stages pick the kind, and
// notes say which plant they belong to) and the installed Three.js version. Bodies are left out,
// so editing a note's text doesn't make the poster stale.
// Used by scripts/garden-poster.mjs (writes the fingerprint) and evals/poster.mjs (checks it).
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name))
    .sort();

const frontmatter = (text) => text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";

// extraNotes: [name, text] pairs added as if they were notes (the eval's control uses this).
export function posterInputs(extraNotes = []) {
  const h = createHash("sha256");
  for (const f of [...files("src/garden"), "src/components/Garden.astro", "src/lib/plants.ts"]) h.update(f).update(readFileSync(f));
  const notes = ["src/content/plants", "src/content/notes"].flatMap((d) => files(d)).map((f) => [f, readFileSync(f, "utf8")]);
  for (const [name, text] of [...notes, ...extraNotes].sort(([a], [b]) => a.localeCompare(b)))
    h.update(name).update(frontmatter(text));
  h.update(JSON.parse(readFileSync("node_modules/three/package.json", "utf8")).version);
  return h.digest("hex").slice(0, 16);
}
