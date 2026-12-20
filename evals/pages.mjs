// E3: every note page renders. Run after `npm run build`.
// For each note in src/content/notes/: dist/notes/<slug>/index.html exists and has
// the note's title in <h1> and <title>, plus a description, canonical URL and Open Graph tags;
// its plant's page links to it and the homepage links that plant (spec 015: the homepage lists
// plants only; a note is one click further, on its plant's page); the sitemap lists it. Also: robots.txt points at the sitemap,
// and a 404 page exists (the old post's URL lands there).
// Control: at least one note must be found, so an empty or misread folder can't pass.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SITE = "https://timgriffin.dev";
const NOTES_DIR = "src/content/notes";
const problems = [];
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : null);
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const notes = readdirSync(NOTES_DIR)
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    const src = readFileSync(join(NOTES_DIR, f), "utf8");
    const m = src.match(/^title:\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(.+))\s*$/m);
    const title = m ? (m[1] ?? m[2] ?? m[3]).replace(/\\"/g, '"').trim() : null;
    const plant = src.match(/^plant:\s*"?([\w-]+)"?\s*$/m)?.[1];
    return { slug: f.replace(/\.md$/, ""), title, plant };
  });

if (notes.length === 0) problems.push(`control failed: no notes found in ${NOTES_DIR}`);

const home = read("dist/index.html");
const sitemap = (existsSync("dist") ? readdirSync("dist") : [])
  .filter((f) => /^sitemap.*\.xml$/.test(f))
  .map((f) => readFileSync(join("dist", f), "utf8"))
  .join("\n");
if (!home) problems.push("dist/index.html missing (run npm run build first)");

for (const { slug, title, plant } of notes) {
  const url = `/notes/${slug}/`;
  if (!title) { problems.push(`${slug}: no title in frontmatter`); continue; }
  const html = read(`dist${url}index.html`);
  if (!html) { problems.push(`${slug}: dist${url}index.html missing`); continue; }
  const t = esc(title);
  const checks = {
    "<h1> with the title": new RegExp(`<h1[^>]*>\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*</h1>`),
    "<title> with the title": `<title>${t} | Tim Griffin</title>`,
    "meta description": /<meta name="description" content="[^"]+"/,
    "canonical URL": `<link rel="canonical" href="${SITE}${url}"`,
    "og:title": `<meta property="og:title" content="${t}"`,
    "og:type article": `<meta property="og:type" content="article"`,
    "og:url": `<meta property="og:url" content="${SITE}${url}"`,
  };
  for (const [name, want] of Object.entries(checks)) {
    const ok = typeof want === "string" ? html.includes(want) : want.test(html);
    if (!ok) problems.push(`${slug}: missing ${name}`);
  }
  const plantPage = plant && read(`dist/plants/${plant}/index.html`);
  if (!plantPage) problems.push(`${slug}: no plant page dist/plants/${plant}/index.html`);
  else if (!plantPage.includes(`href="${url}"`)) problems.push(`${slug}: its plant's page /plants/${plant}/ doesn't link to ${url}`);
  if (home && plant && !home.includes(`href="/plants/${plant}/"`)) problems.push(`${slug}: homepage doesn't link to its plant /plants/${plant}/`);
  if (!sitemap.includes(`${SITE}${url}`)) problems.push(`${slug}: sitemap doesn't list ${url}`);
}

const robots = read("dist/robots.txt");
if (!robots || !robots.includes(`Sitemap: ${SITE}/sitemap-index.xml`)) problems.push("robots.txt missing or has no sitemap line");
if (!existsSync("dist/404.html")) problems.push("dist/404.html missing");

if (problems.length) {
  console.error("FAIL:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS: ${notes.length} note page(s) render with title and SEO tags, linked from their plant's page (linked from the homepage) and the sitemap; robots.txt and 404 page present`);
