// Evals for spec 024: scene.ts's mount() split into lighting, input, loop and eval-hook modules,
// with no change in behaviour. Parts (evals/evals.toml, E240-E243):
//   modules, declare-order, projection, cleanups
// Static checks only: what the garden does is guarded by the existing evals, unchanged.
// Every part checks its own checker on a control first, so a broken search can't pass.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "@babel/parser";

const MODE = process.argv[2];
const SCENE = "src/garden/scene.ts";
const DIR = "src/garden/scene"; // the new modules
const MODULES = ["lighting.ts", "input.ts", "loop.ts", "eval-hooks.ts"];
const MOUNT_MAX = 450; // lines in mount(), first to last; 905 before this spec
const MODULE_MAX = 400; // lines in any file under src/garden/scene/ (the game's own limit, E168)

const problems = [];
const fail = (m) => problems.push(m);
const read = (f) => readFileSync(f, "utf8");
const sceneFiles = () => [SCENE, ...(existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".ts")).map((f) => join(DIR, f)) : [])];
const ast = (code) => parse(code, { sourceType: "module", plugins: ["typescript"], errorRecovery: false });

// Every node under `node`, depth first, with its parent.
function walk(node, visit, parent = null) {
  if (!node || typeof node.type !== "string") return;
  if (visit(node, parent) === false) return;
  for (const k of Object.keys(node)) {
    if (k === "loc" || k === "start" || k === "end" || k === "leadingComments" || k === "trailingComments" || k === "innerComments") continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach((c) => walk(c, visit, node));
    else if (v && typeof v.type === "string") walk(v, visit, node);
  }
}

// The function `mount`, exported from scene.ts.
function findMount(program) {
  let found = null;
  walk(program, (n) => {
    if (n.type === "FunctionDeclaration" && n.id?.name === "mount") { found = n; return false; }
  });
  return found;
}

// Use before declaration (ESLint's no-use-before-define with functions: false): a let, const or
// class binding read anywhere, closures included, at a point earlier in the file than where it's
// declared, unless an inner scope declares the same name. Function declarations are hoisted, and
// reading one early is allowed; their bodies are still checked.
function useBeforeDeclare(code) {
  const program = ast(code).program;
  const out = [];
  const isScope = (n) => /^(Program|BlockStatement|StaticBlock|SwitchStatement)$/.test(n.type) || /Function|ArrowFunction|ClassMethod|ObjectMethod|ForStatement|ForInStatement|ForOfStatement|CatchClause/.test(n.type);
  const patternNames = (p, add) => {
    if (!p) return;
    if (p.type === "Identifier") add(p.name, p);
    else if (p.type === "ObjectPattern") p.properties.forEach((x) => patternNames(x.type === "RestElement" ? x.argument : x.value, add));
    else if (p.type === "ArrayPattern") p.elements.forEach((x) => patternNames(x, add));
    else if (p.type === "AssignmentPattern") patternNames(p.left, add);
    else if (p.type === "RestElement") patternNames(p.argument, add);
    else if (p.type === "TSParameterProperty") patternNames(p.parameter, add);
  };
  // The bindings each scope node declares: name -> { kind, at }.
  const declared = new Map();
  const bindingsOf = (scope) => {
    if (declared.has(scope)) return declared.get(scope);
    const b = new Map();
    const add = (kind) => (name, id) => { if (!b.has(name)) b.set(name, { kind, at: id.start }); };
    if (/Function|ClassMethod|ObjectMethod/.test(scope.type)) {
      scope.params.forEach((p) => patternNames(p, add("param")));
      if (scope.type === "FunctionExpression" && scope.id) add("fn")(scope.id.name, scope.id);
    }
    if (scope.type === "CatchClause") patternNames(scope.param, add("param"));
    const body = scope.type === "SwitchStatement" ? scope.cases.flatMap((c) => c.consequent)
      : /For/.test(scope.type) ? [scope.init ?? scope.left].filter(Boolean)
      : scope.body && Array.isArray(scope.body) ? scope.body
      : scope.body?.type === "BlockStatement" ? scope.body.body : [];
    for (let s of body) {
      if (s.type === "ExportNamedDeclaration" && s.declaration) s = s.declaration;
      if (s.type === "VariableDeclaration") s.declarations.forEach((d) => patternNames(d.id, add(s.kind === "var" ? "var" : "let")));
      else if (s.type === "FunctionDeclaration" && s.id) add("fn")(s.id.name, s.id);
      else if (s.type === "ClassDeclaration" && s.id) add("let")(s.id.name, s.id);
      else if (s.type === "ImportDeclaration") s.specifiers.forEach((x) => add("import")(x.local.name, x.local));
    }
    declared.set(scope, b);
    return b;
  };
  const stack = [];
  const visit = (n, parent) => {
    if (/^TS/.test(n.type) && n.type !== "TSAsExpression" && n.type !== "TSNonNullExpression" && n.type !== "TSSatisfiesExpression" && n.type !== "TSParameterProperty") return false; // types aren't values
    if (n.type === "Identifier" && parent) {
      const p = parent;
      const notRef =
        ((p.type === "MemberExpression" || p.type === "OptionalMemberExpression") && p.property === n && !p.computed) ||
        ((p.type === "ObjectProperty" || p.type === "ObjectMethod" || p.type === "ClassMethod" || p.type === "ClassProperty") && p.key === n && !p.computed && !(p.shorthand && p.value === n)) ||
        (p.type === "VariableDeclarator" && p.id === n) ||
        (/Function/.test(p.type) && (p.id === n || p.params?.includes(n))) ||
        p.type === "LabeledStatement" || p.type === "BreakStatement" || p.type === "ContinueStatement" ||
        /^Import/.test(p.type) || /^Export/.test(p.type) || (p.type === "ClassDeclaration" && p.id === n) ||
        (p.type === "CatchClause" && p.param === n) || (p.type === "AssignmentPattern" && p.left === n && /Pattern|Function/.test(stack.at(-1)?.type ?? "")) ||
        p.type === "ArrayPattern" || (p.type === "ObjectProperty" && p.value === n && /Pattern/.test(p.__in ?? "")) || p.type === "RestElement";
      if (!notRef) {
        for (let i = stack.length - 1; i >= 0; i--) {
          const b = bindingsOf(stack[i]).get(n.name);
          if (!b) continue;
          if (b.kind === "let" && n.start < b.at) {
            const line = code.slice(0, n.start).split("\n").length, declLine = code.slice(0, b.at).split("\n").length;
            out.push(`${n.name} used on line ${line}, declared on line ${declLine}`);
          }
          break;
        }
      }
    }
    if (n.type === "ObjectPattern") n.properties.forEach((x) => (x.__in = "ObjectPattern"));
    if (isScope(n)) {
      stack.push(n);
      for (const k of Object.keys(n)) {
        if (k === "loc" || /Comments$/.test(k)) continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach((c) => walk(c, visit, n));
        else if (v && typeof v.type === "string") walk(v, visit, n);
      }
      stack.pop();
      return false;
    }
  };
  walk(program, visit);
  return out;
}

const checks = {
  // E240: the four modules exist, scene.ts imports each, mount() is at most MOUNT_MAX lines, no
  // module is over MODULE_MAX, and each piece of work lives in its module.
  modules() {
    // Control: the line counter finds today's mount() and its size from a known snippet.
    const ctl = findMount(ast("export async function mount() {\n  a();\n  b();\n}\n").program);
    if (!ctl || ctl.loc.end.line - ctl.loc.start.line + 1 !== 4) return fail("control: mount() not found or miscounted in a 4-line snippet");
    const code = read(SCENE);
    const mount = findMount(ast(code).program);
    if (!mount) return fail(`${SCENE} has no function mount()`);
    const lines = mount.loc.end.line - mount.loc.start.line + 1;
    if (lines > MOUNT_MAX) fail(`mount() is ${lines} lines (at most ${MOUNT_MAX})`);
    for (const m of MODULES) {
      const f = join(DIR, m);
      if (!existsSync(f)) { fail(`${f} doesn't exist`); continue; }
      const spec = `./scene/${m.replace(/\.ts$/, "")}`;
      // A static import, or a dynamic import() (the eval hooks load only with ?eval; spec 024's build).
      if (!new RegExp(`(from\\s+|import\\(\\s*)["']${spec.replace(/[./]/g, "\\$&")}(\\.ts)?["']`).test(code)) fail(`${SCENE} doesn't import ${spec}`);
    }
    for (const f of sceneFiles().slice(1)) {
      const n = read(f).split("\n").length;
      if (n > MODULE_MAX) fail(`${f} is ${n} lines (at most ${MODULE_MAX})`);
    }
    // Where each piece lives: lights in lighting, pointer handlers in input, the frame loop in
    // loop, the __garden hooks in eval-hooks. Nothing of them left in scene.ts.
    const home = [
      ["lighting.ts", /new\s+(HemisphereLight|DirectionalLight)\b/, "the lights"],
      ["input.ts", /addEventListener\(\s*["']pointer(down|move|up|cancel|leave)["']/, "the pointer handlers"],
      ["loop.ts", /requestAnimationFrame\(\s*frame\s*\)/, "the frame loop"],
      ["eval-hooks.ts", /__garden\b/, "the __garden eval hooks"],
    ];
    // Control: each pattern finds its piece in today's code (main's scene.ts, saved below).
    const before = read("evals/fixtures/scene-split/scene-before.ts");
    for (const [, re, what] of home) if (!re.test(before)) fail(`control: the search for ${what} finds nothing in the saved scene.ts`);
    for (const [m, re, what] of home) {
      if (re.test(code)) fail(`${what} still in ${SCENE}`);
      const f = join(DIR, m);
      if (existsSync(f) && !re.test(read(f))) fail(`${what} not in ${f}`);
    }
  },

  // E241: nothing in scene.ts or src/garden/scene/ is read above where it's declared.
  "declare-order"() {
    const bad = useBeforeDeclare(read("evals/fixtures/scene-split/early.ts"));
    const want = ["flyer used on line 4", "tNight used on line 5", "late used on line 13"];
    for (const w of want) if (!bad.some((b) => b.startsWith(w))) fail(`control: early.ts's "${w}" not caught (got: ${bad.join("; ") || "nothing"})`);
    if (bad.length !== want.length) fail(`control: early.ts should give exactly ${want.length} findings, got ${bad.length}: ${bad.join("; ")}`);
    const ok = useBeforeDeclare(read("evals/fixtures/scene-split/ordered.ts"));
    if (ok.length) fail(`control: ordered.ts flagged: ${ok.join("; ")}`);
    let total = 0;
    for (const f of sceneFiles()) {
      const found = useBeforeDeclare(read(f));
      total += found.length;
      found.forEach((m) => fail(`${f}: ${m}`));
    }
    if (total) console.error(`${total} reads before declaration`);
  },

  // E242: the "island point to CSS pixels" maths is written once, not copied.
  projection() {
    const re = /\(\s*[\w.]+\.x\s*\+\s*1\s*\)\s*\/\s*2/g;
    const count = (s) => (s.match(re) || []).length;
    // Control: the pattern counts each copy in today's scene.ts (5, plus the one in onScreen2D's y).
    const ctl = count(read("evals/fixtures/scene-split/scene-before.ts"));
    if (ctl !== 5) return fail(`control: expected 5 copies of the projection in the saved scene.ts, found ${ctl}`);
    const n = sceneFiles().reduce((a, f) => a + count(read(f)), 0);
    if (n > 1) fail(`the projection to CSS pixels is written ${n} times in scene.ts and src/garden/scene/ (at most once)`);
  },

  // E243: the dead sun setup, the unused busy getter and the duplicate Stage type are gone.
  cleanups() {
    const sunSet = /\bsun\.(position\.set|color\.set)\(|new\s+DirectionalLight\(\s*["'#]/;
    const before = read("evals/fixtures/scene-split/scene-before.ts");
    if (!sunSet.test(before)) fail("control: the dead sun setup isn't found in the saved scene.ts");
    for (const f of sceneFiles()) {
      const code = read(f);
      // The sun's colour, strength and place are set by applyNight before the first frame; only
      // its shadow setup is live. (The rim light keeps its own constructor arguments.)
      const sunLine = code.split("\n").find((l) => /\bsun\s*=\s*new\s+DirectionalLight\(/.test(l));
      if (sunLine && /DirectionalLight\(\s*["'#\d]/.test(sunLine)) fail(`${f}: the sun is still built with a colour and strength applyNight overwrites`);
      if (/\bsun\.position\.set\(/.test(code)) fail(`${f}: sun.position.set() is overwritten by applyNight`);
    }
    if (/\bbusy\b/.test(read("src/garden/play.ts"))) fail("src/garden/play.ts still has the unused busy getter");
    if (!/get busy\(\)/.test(read("evals/fixtures/scene-split/play-before.ts"))) fail("control: busy not found in the saved play.ts");
    const union = /["']seed["']\s*\|\s*["']sprout["']\s*\|\s*["']budding["']\s*\|\s*["']evergreen["']/;
    if (!union.test(read("evals/fixtures/scene-split/plant-icon-before.astro"))) fail("control: the union isn't found in the saved PlantIcon.astro");
    const hits = [];
    const scan = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) { if (p !== "src/content") scan(p); }
        else if (/\.(ts|astro|mjs|js)$/.test(e.name) && union.test(read(p))) hits.push(p);
      }
    };
    scan("src");
    if (!hits.includes("src/garden/plants.ts")) fail("control: plants.ts's Stage type not found by the scan");
    const extra = hits.filter((h) => h !== "src/garden/plants.ts");
    if (extra.length) fail(`the Stage union is written again in ${extra.join(", ")} (import type Stage from src/garden/plants.ts)`);
  },
};

if (!checks[MODE]) {
  console.error(`usage: node evals/scene-split.mjs ${Object.keys(checks).join("|")}`);
  process.exit(2);
}
checks[MODE]();
if (problems.length) {
  for (const p of problems) console.error(`FAIL ${MODE}: ${p}`);
  process.exit(1);
}
console.log(`ok ${MODE}`);
