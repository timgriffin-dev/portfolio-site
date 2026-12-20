// Shared bits for spec 009's evals (logo, social links, home link).
//
// The contract these evals expect (spec 009):
// - Every page links GitHub and LinkedIn, once each, in one <nav> with an accessible label, as
//   icon links whose accessible names are "GitHub" and "LinkedIn". Same tab, rel="me".
//   Homepage: on the right of the "Notes / N notes growing" line. Note pages: top right.
// - Note pages: the island mark, top left, is a link to "/" with no visible text and an
//   accessible name that says "Tim Griffin" (e.g. "Tim Griffin, home").
// - Homepage: the name in the sky stays as it is, with no mark beside it and no site header.
import { readdirSync } from "node:fs";

export const SOCIAL = [
  { name: "GitHub", href: "https://github.com/timgriffin-dev" },
  { name: "LinkedIn", href: "https://www.linkedin.com/in/timgriffin-dev/" },
];
// The email link (spec 018): a plain mailto to the forwarding alias, last in the same <nav>.
export const EMAIL = { name: "Email Tim Griffin", href: "mailto:hello@timgriffin.dev" };
// Links that must not appear (Tim, 2026-12-05: GitHub and LinkedIn only).
export const NOT_LINKED = /(twitter\.com|x\.com)\//i;

export const notePaths = () =>
  readdirSync("src/content/notes").filter((f) => f.endsWith(".md")).map((f) => `/notes/${f.replace(/\.md$/, "")}/`);

// Reads a PNG's width and height from its IHDR chunk; null if it isn't a PNG.
export function pngSize(buf) {
  if (!buf || buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// Lists the image sizes inside an .ico file ([16, 32, ...]); null if it isn't an ICO.
export function icoSizes(buf) {
  if (!buf || buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const n = buf.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < n; i++) {
    const at = 6 + i * 16;
    if (at + 16 > buf.length) return null;
    sizes.push(buf[at] || 256);
  }
  return sizes;
}

// Builds a tiny .ico header with the given sizes (for the controls).
export function fakeIco(sizes) {
  const buf = Buffer.alloc(6 + sizes.length * 16);
  buf.writeUInt16LE(0, 0); buf.writeUInt16LE(1, 2); buf.writeUInt16LE(sizes.length, 4);
  sizes.forEach((s, i) => { buf[6 + i * 16] = s; buf[7 + i * 16] = s; });
  return buf;
}

// Builds a PNG signature + IHDR of the given size (for the controls).
export function fakePng(width, height) {
  const buf = Buffer.alloc(24);
  buf.writeUInt32BE(0x89504e47, 0); buf.writeUInt32BE(0x0d0a1a0a, 4);
  buf.writeUInt32BE(13, 8); buf.write("IHDR", 12);
  buf.writeUInt32BE(width, 16); buf.writeUInt32BE(height, 20);
  return buf;
}

// The accessible name of an element, from Chrome's accessibility tree.
export async function accessibleName(page, handle) {
  const node = await page.accessibility.snapshot({ root: handle, interestingOnly: false });
  return node?.name?.trim() ?? "";
}

// Finds the social links on a page: [{ href, name, rect, rel, target, inNav, navLabel }].
export async function socialLinks(page) {
  const handles = await page.$$("a[href]");
  const out = [];
  for (const h of handles) {
    const info = await h.evaluate((a) => {
      const r = a.getBoundingClientRect();
      const nav = a.closest("nav");
      return {
        href: a.getAttribute("href"), rel: (a.getAttribute("rel") || "").split(/\s+/), target: a.getAttribute("target"),
        rect: { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, right: r.right, bottom: r.bottom + scrollY },
        inNav: !!nav, navLabel: nav ? (nav.getAttribute("aria-label") || nav.getAttribute("aria-labelledby") || "") : "",
        visibleText: a.innerText.trim(),
      };
    });
    out.push({ ...info, handle: h });
  }
  return out;
}
