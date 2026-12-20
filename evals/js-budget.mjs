// E11: JavaScript size budget for the homepage (gzipped). Run after `npm run build`.
// - "Before the garden": inline scripts plus script files dist/index.html loads, and their
//   static imports. Must be <= 5 KB.
// - "The garden": everything those load later through dynamic import(), and its imports
//   (Three.js included). Must be <= 200 KB.
// Control: the garden's code must be found (size > 0), so a broken search can't pass.
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { gzipSync } from "node:zlib";

const BEFORE_MAX = 5 * 1024;
const GARDEN_MAX = 200 * 1024;
const fail = (m) => { console.error(`FAIL (E11): ${m}`); process.exit(1); };
if (!existsSync("dist/index.html")) fail("no dist/ (run npm run build first)");

const html = readFileSync("dist/index.html", "utf8");
const gz = (s) => gzipSync(s).length;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

// Script files referenced by the page (src= and modulepreload).
const entry = [
  ...[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/gi)].map((m) => m[1]),
  ...[...html.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"/gi)].map((m) => m[1]),
];
const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);

const fileOf = (url) => join("dist", url.replace(/^\//, ""));
const resolve = (fromUrl, spec) => (spec.startsWith("/") ? spec : posix.join(posix.dirname(fromUrl), spec));
const staticImports = (code) => [...code.matchAll(/(?:import|export)\s*(?:[\w*{}\s,$]*from\s*)?["'`](\.{0,2}\/[^"'`]+\.js)["'`]/g)].map((m) => m[1]);
const dynamicImports = (code) => [...code.matchAll(/import\(\s*["'`](\.{0,2}\/[^"'`]+\.js)["'`]\s*\)/g)].map((m) => m[1]);

// Walks static imports from the given URLs; returns the set of URLs and the dynamic imports found.
function walk(urls) {
  const seen = new Set();
  const dynamic = new Set();
  const stack = [...urls];
  while (stack.length) {
    const url = stack.pop();
    if (seen.has(url) || !existsSync(fileOf(url))) continue;
    seen.add(url);
    const code = readFileSync(fileOf(url), "utf8");
    for (const s of staticImports(code)) stack.push(resolve(url, s));
    for (const d of dynamicImports(code)) dynamic.add(resolve(url, d));
  }
  return { seen, dynamic };
}

const inlineDynamic = inline.flatMap((code) => dynamicImports(code).map((d) => resolve("/", d)));
const before = walk(entry);
const garden = walk([...before.dynamic, ...inlineDynamic]);
for (const u of before.seen) garden.seen.delete(u);

const beforeSize = inline.reduce((n, c) => n + (c.trim() ? gz(c) : 0), 0) +
  [...before.seen].reduce((n, u) => n + gz(readFileSync(fileOf(u))), 0);
const gardenSize = [...garden.seen].reduce((n, u) => n + gz(readFileSync(fileOf(u))), 0);
console.log(`before the garden: ${kb(beforeSize)} (${before.seen.size} file(s), ${inline.filter((c) => c.trim()).length} inline)`);
console.log(`the garden: ${kb(gardenSize)} (${garden.seen.size} file(s))`);

const problems = [];
if (gardenSize === 0) problems.push("control: found no garden code loaded by dynamic import(), so the budget check proves nothing");
if (beforeSize > BEFORE_MAX) problems.push(`before the garden: ${kb(beforeSize)} > ${kb(BEFORE_MAX)}`);
if (gardenSize > GARDEN_MAX) problems.push(`the garden: ${kb(gardenSize)} > ${kb(GARDEN_MAX)}`);
if (problems.length) fail("\n- " + problems.join("\n- "));
console.log(`PASS (E11): before the garden ${kb(beforeSize)} <= ${kb(BEFORE_MAX)}; garden ${kb(gardenSize)} <= ${kb(GARDEN_MAX)}; garden code found`);
