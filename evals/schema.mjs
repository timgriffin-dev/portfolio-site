// E2: frontmatter is enforced. A note with stage "weed" must fail the build,
// and the error must name `stage`. Control: without the fixture the build passes,
// so a failure really comes from the schema and not from a broken build.
import { spawnSync } from "node:child_process";
import { copyFileSync, rmSync } from "node:fs";

const fixture = "src/content/notes/__eval-bad-stage.md";
const build = () =>
  spawnSync("npx", ["astro", "build"], { encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } });
const fail = (msg, out = "") => {
  console.error(`FAIL: ${msg}\n${out.split("\n").slice(-20).join("\n")}`);
  process.exit(1);
};

const control = build();
if (control.status !== 0) fail("control build (no fixture) failed", control.stdout + control.stderr);

copyFileSync("evals/fixtures/bad-stage.md", fixture);
let result;
try {
  result = build();
} finally {
  rmSync(fixture, { force: true });
}
const out = result.stdout + result.stderr;
if (result.status === 0) fail("build passed with an invalid stage", out);
if (!/stage/i.test(out)) fail("build failed but the error doesn't name `stage`", out);
console.log("PASS: invalid stage fails the build and names `stage`; control build passes");
