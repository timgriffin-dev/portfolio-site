// E29: notes link to their code (spec 005). Run after `npm run build`.
// For every note whose frontmatter names a repo (`repo: owner/name` or `repos: [owner/name, ...]`),
// its page shows a link to https://github.com/<owner/name> for each, in the header under the
// title, before the note's text. A note naming none shows no such line.
// Control: the page's title (h1) is found, so a broken page can't pass.
import { readFileSync, readdirSync } from "node:fs";
import { LAPTOP, newPage, run } from "./lib/browser.mjs";

const notes = readdirSync("src/content/notes").filter((f) => f.endsWith(".md") && !f.startsWith("__eval")).map((f) => {
  const fm = readFileSync(`src/content/notes/${f}`, "utf8").split("---")[1] ?? "";
  const one = fm.match(/^repo:\s*"?([\w.-]+\/[\w.-]+)"?\s*$/m)?.[1];
  const list = fm.match(/^repos:\s*\[([^\]]*)\]/m)?.[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  return { slug: f.replace(/\.md$/, ""), repos: list?.length ? list : one ? [one] : [] };
});

await run("E29", async ({ browser, base, problem }) => {
  for (const n of notes) {
    const page = await newPage(browser, { viewport: LAPTOP });
    await page.goto(`${base}/notes/${n.slug}/`);
    const r = await page.evaluate(() => {
      const header = document.querySelector("article header");
      const h1 = header?.querySelector("h1");
      const links = [...(header?.querySelectorAll('a[href^="https://github.com/"]') ?? [])].map((a) => ({
        href: a.getAttribute("href"),
        afterTitle: !!(h1 && h1.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING),
      }));
      return { h1: h1?.textContent.trim() ?? "", links };
    });
    if (!r.h1) { problem(`${n.slug}: control: no title found on the page`); await page.close(); continue; }
    for (const repo of n.repos) {
      const link = r.links.find((l) => l.href === `https://github.com/${repo}`);
      if (!link) problem(`${n.slug}: no link to github.com/${repo} under the title`);
      else if (!link.afterTitle) problem(`${n.slug}: the link to ${repo} isn't under the title`);
    }
    if (!n.repos.length && r.links.length) problem(`${n.slug}: names no repo but shows a GitHub link in its header`);
    console.log(`${n.slug}: repos ${JSON.stringify(n.repos)}, header links ${JSON.stringify(r.links.map((l) => l.href))}`);
    await page.close();
  }
}, { passMessage: `every note with a repo links to it under its title (${notes.length} note(s)); control found each title` });
