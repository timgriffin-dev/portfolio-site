// E24: the garden paints no canvas gradients (spec 003, bug found 2026-12-04). Static check.
// iPhone browsers dither 2D canvas gradients; used as a glow texture, that noise showed as
// coloured speckles round the sun. Glow textures are built from numbers instead.
// Fails if any file in src/garden uses a 2D canvas or a CanvasTexture.
// Control: the same search finds the pattern in a sample line, so a broken search can't pass.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const BAD = /getContext\(\s*["']2d["']\s*\)|createRadialGradient|createLinearGradient|CanvasTexture/;
const files = readdirSync("src/garden", { recursive: true }).filter((f) => /\.(ts|js|mjs)$/.test(f)).map((f) => join("src/garden", f));
const problems = [];
if (!BAD.test('const g = c.getContext("2d"); g.createRadialGradient(0, 0, 0, 1, 1, 1);')) problems.push("control: the search misses a 2D canvas gradient");
if (files.length === 0) problems.push("control: no garden source files found");
for (const f of files) if (BAD.test(readFileSync(f, "utf8"))) problems.push(`${f} paints on a 2D canvas or uses a CanvasTexture`);
if (problems.length) { console.error(`FAIL (E24):\n- ${problems.join("\n- ")}`); process.exit(1); }
console.log(`PASS (E24): ${files.length} garden files, no 2D canvas gradients; control caught`);
