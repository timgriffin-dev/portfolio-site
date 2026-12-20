// E6: pages don't wait on JavaScript. Run after `npm run build`.
// - Note pages: no <script> at all except JSON-LD data.
// - Other pages: every script must be JSON-LD, a module (deferred by default),
//   or have defer/async; any Astro island must hydrate with client:idle or client:visible.
// Control: evals/fixtures/blocking-script.html has a plain blocking script and must be rejected,
// so a checker that finds nothing can't pass.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function problemsIn(html, { notePage }) {
  const problems = [];
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = m[1];
    if (/type\s*=\s*["']?application\/ld\+json/i.test(attrs)) continue;
    if (notePage) { problems.push(`script on a note page: <script${attrs}>`); continue; }
    const deferred =
      /type\s*=\s*["']?module/i.test(attrs) || /\b(defer|async)\b/i.test(attrs);
    if (!deferred) problems.push(`blocking script: <script${attrs}>`);
  }
  for (const m of html.matchAll(/<astro-island\b([^>]*)>/gi)) {
    const client = m[1].match(/client="([^"]+)"/)?.[1];
    if (!["idle", "visible"].includes(client)) problems.push(`island hydrates with client:${client ?? "?"}`);
  }
  return problems;
}

const control = problemsIn(readFileSync("evals/fixtures/blocking-script.html", "utf8"), { notePage: false });
if (control.length === 0) {
  console.error("FAIL: control fixture with a blocking script was not caught; the checker is broken");
  process.exit(1);
}

if (!existsSync("dist/index.html")) {
  console.error("FAIL: no dist/ (run npm run build first)");
  process.exit(1);
}
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
const pages = files("dist").filter((f) => f.endsWith(".html"));
const problems = pages.flatMap((f) =>
  problemsIn(readFileSync(f, "utf8"), { notePage: f.startsWith(join("dist", "notes")) }).map((p) => `${f}: ${p}`),
);

if (problems.length) {
  console.error("FAIL:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS: ${pages.length} page(s) have no blocking JavaScript; control fixture was caught`);
