// E55-E57 (spec 012): the README and LICENSE a visitor finds when the repo goes public.
// Cheap file checks: no install, no site build. Run from the repo root:
//   node evals/readme.mjs sections   (E55) README has each section, with the facts it must give
//   node evals/readme.mjs links      (E56) every relative link/image exists; no harness repo named
//   node evals/readme.mjs license    (E57) LICENSE is MIT for the code and reserves the notes
// Controls: each check first runs on built-in fixtures, a good README/LICENSE that must pass
// and planted bad ones that must fail, so a check that finds nothing can't pass by being broken.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const mode = process.argv[2];

// Each README section: its "## " heading, then phrases it must contain (any case).
// An array inside the list means "any one of these".
const SECTIONS = [
  ["What this is", ["digital garden", "https://timgriffin.dev", "Astro", "Three.js"]],
  ["How it loads", ["poster", "WebGL", "import()", "idle", "Three.js", "note pages"]],
  ["Run it", ["npm ci", "npm run dev", "npm run build", "Node"]],
  ["Evals", ["evals/evals.toml", "npm run eval:", "personal AI harness", ["not in this repo", "isn't in this repo"]]],
  ["How I work", ["specs/", ["AI-assisted", "AI assisted"], "fail", "review", "merge"]],
  ["License", ["MIT", "LICENSE", "src/content/notes", "all rights reserved"]],
];
// The picture: the daytime poster only (Tim, 2026-12-06: "show the daytime island... one picture").
// GitHub picks a <picture> source from the computer's setting, not its own theme, so a night
// poster could show on a white page; the night poster must not be there.
const DAY = "public/garden/poster-wide-light.webp";
const NIGHT = "public/garden/poster-wide-dark.webp";

function sections(md) {
  const out = [];
  const parts = md.split(/^## +/m).slice(1);
  const found = new Map(parts.map((p) => [p.split("\n")[0].trim().toLowerCase(), p.toLowerCase()]));
  for (const [heading, phrases] of SECTIONS) {
    const body = found.get(heading.toLowerCase());
    if (body === undefined) {
      out.push(`no "## ${heading}" section`);
      continue;
    }
    for (const p of phrases) {
      const any = Array.isArray(p) ? p : [p];
      if (!any.some((x) => body.includes(x.toLowerCase())))
        out.push(`"## ${heading}" doesn't say ${any.map((x) => `"${x}"`).join(" or ")}`);
    }
  }
  const before = md.split(/^## +/m)[0];
  if (!before.includes(DAY)) out.push(`no ${DAY} picture above the first section`);
  if (md.includes(NIGHT)) out.push(`shows ${NIGHT}: the README has one picture, the daytime island`);
  if (!/^# +\S/m.test(before)) out.push("no '# ' title at the top");
  return out;
}

// Same matcher as E49 (evals/no-harness-link.mjs), plus the bare owner/name.
// The harness repo's owner/name is built from parts so no tracked file names it (spec 013, E65).
const OWNER = "timgriffin-dev";
const NAME = "harness";
const HARNESS = new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?github\\.com\\/${OWNER}\\/${NAME}(?:\\.git)?(?![\\w-]|\\.\\w)`, "gi");
const HARNESS_NAME = new RegExp(`${OWNER}\\/${NAME}(?![\\w-])`, "gi");

function links(md, exists) {
  const out = [];
  const targets = [
    ...[...md.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
    ...[...md.matchAll(/\b(?:src|srcset|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]),
  ];
  let relative = 0;
  for (const t of targets) {
    if (/^(?:[a-z]+:|#|\/\/)/i.test(t)) continue;
    relative++;
    const path = decodeURIComponent(t.split("#")[0].replace(/^\.\//, "").replace(/^\//, ""));
    if (path && !exists(path)) out.push(`broken relative link: ${t}`);
  }
  if (!relative) out.push("no relative links found (expected at least the poster pictures)");
  for (const h of new Set([...(md.match(HARNESS) ?? []), ...(md.match(HARNESS_NAME) ?? [])]))
    out.push(`names the private harness repo: ${h}`);
  return out;
}

function license(text) {
  const out = [];
  if (!/^MIT License\s*$/m.test(text.split("\n")[0])) out.push('first line isn\'t "MIT License"');
  if (!/Copyright \(c\) 2026 Tim Griffin/.test(text)) out.push('no "Copyright (c) 2026 Tim Griffin"');
  for (const p of [
    "Permission is hereby granted, free of charge",
    "The above copyright notice and this permission notice shall be included",
    'THE SOFTWARE IS PROVIDED "AS IS"',
  ])
    if (!text.includes(p)) out.push(`missing MIT text: "${p}"`);
  if (!text.includes("src/content/notes")) out.push("doesn't name src/content/notes as excluded");
  if (!/all rights reserved/i.test(text)) out.push('doesn\'t say the notes are "All rights reserved"');
  return out;
}

// ---- Fixtures for the controls ----
const GOOD_README = `# Tim Griffin's garden

<img src="public/garden/poster-wide-light.webp" alt="The garden island">

## What this is
A digital garden at https://timgriffin.dev, built with Astro and Three.js.

## How it loads
The poster shows first. Without WebGL it stays. Otherwise import() fetches the scene, built once idle; Three.js comes with it. Note pages ship no JavaScript.

## Run it
Node 22. npm ci, npm run dev, npm run build.

## Evals
Listed in [evals/evals.toml](evals/evals.toml); each runs as npm run eval:x. The runner is my personal AI harness, not in this repo.

## How I work
AI-assisted: a spec in [specs/](specs/) first, evals shown to fail first, review before merge.

## License
MIT for the code ([LICENSE](LICENSE)); the notes in src/content/notes are all rights reserved.
`;
const GOOD_LICENSE = `MIT License

Copyright (c) 2026 Tim Griffin

Permission is hereby granted, free of charge, to any person obtaining a copy...
The above copyright notice and this permission notice shall be included in all copies...
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND...

The notes in src/content/notes are not covered: All rights reserved.
`;
const fixtureFiles = new Set([DAY, NIGHT, "evals/evals.toml", "specs", "LICENSE"]);
const fixtureExists = (p) => fixtureFiles.has(p.replace(/\/$/, ""));
const realExists = (p) => existsSync(join(".", p));

const problems = [];
const control = (name, got, wantFail) => {
  if (wantFail && !got.length) problems.push(`control: ${name} wasn't caught`);
  if (!wantFail && got.length) problems.push(`control: ${name} failed: ${got.join("; ")}`);
};

function readOrFail(path) {
  if (!existsSync(path)) {
    problems.push(`no ${path}`);
    return null;
  }
  return readFileSync(path, "utf8");
}

if (mode === "sections") {
  control("good fixture README", sections(GOOD_README), false);
  control("README without '## Evals'", sections(GOOD_README.replace("## Evals", "## Tests")), true);
  control("README without the day poster", sections(GOOD_README.replace(DAY, "x.webp")), true);
  control("README with the night poster too", sections(GOOD_README.replace("<img", `<picture><source media="(prefers-color-scheme: dark)" srcset="${NIGHT}"><img`)), true);
  control("README hiding the runner", sections(GOOD_README.replace(", not in this repo", "")), true);
  const md = readOrFail("README.md");
  if (md !== null) problems.push(...sections(md));
} else if (mode === "links") {
  control("good fixture README", links(GOOD_README, fixtureExists), false);
  control("README with a broken link", links(GOOD_README + "\n[x](docs/missing.png)\n", fixtureExists), true);
  for (const bad of [
    `https://github.com/${OWNER}/${NAME}`,
    `see github.com/${OWNER}/${NAME}.`,
    `\`${OWNER}/${NAME}\``,
  ])
    control(`README naming ${bad}`, links(GOOD_README + `\n${bad}\n`, fixtureExists), true);
  control(`README naming ${OWNER}/${NAME}-other`, links(GOOD_README + `\n${OWNER}/${NAME}-other\n`, fixtureExists), false);
  const md = readOrFail("README.md");
  if (md !== null) problems.push(...links(md, realExists));
} else if (mode === "license") {
  control("good fixture LICENSE", license(GOOD_LICENSE), false);
  control("LICENSE covering the notes too", license(GOOD_LICENSE.split("\nThe notes")[0]), true);
  control("ISC LICENSE", license(GOOD_LICENSE.replace("MIT License", "ISC License")), true);
  const text = readOrFail("LICENSE");
  if (text !== null) problems.push(...license(text));
} else {
  problems.push(`usage: node evals/readme.mjs sections|links|license (got ${mode})`);
}

if (problems.length) {
  console.error(`FAIL (${mode}):\n- ` + problems.join("\n- "));
  process.exit(1);
}
console.log(`PASS (${mode}): controls behaved; the real file passes`);
