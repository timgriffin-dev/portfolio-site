// The site's mark (spec 009): the homepage garden in miniature, a low-poly floating island with
// a grass top, brown rock underneath and one small tree. Drawn once, here, and used by
// IslandMark.astro (the note-page header) and scripts/site-icons.mjs (tab icons, link card).
// 32 x 32 units; each part is a flat-coloured polygon, like the garden's faceted look.

export const VIEWBOX = "0 0 32 32";

// Day and night colours per part. Day follows the garden's island (src/garden/island.ts);
// night is the same island under the moon: cooler, and light enough to read on a dark page.
export const COLOURS = {
  "rock-lit": ["#9a6a43", "#7b6a8c"],
  "rock-shade": ["#6e452c", "#5c4d70"],
  "grass-side": ["#5f8c4a", "#4f7a58"],
  "grass-top": ["#8cbc6d", "#7fae84"],
  bush: ["#557f3f", "#5b8a62"],
  trunk: ["#7a5236", "#8a7364"],
  "crown-lit": ["#5c9a45", "#79b07a"],
  "crown-shade": ["#3f7a34", "#4f8455"],
};

// Drawn back to front. `small: false` parts are left out of the 16 px tab icon, where they'd
// only be a smudge (spec 009, open question: the bush goes at 16 px).
export const PARTS = [
  { part: "rock-lit", points: "3,17 12,18.5 16,30" },
  { part: "rock-shade", points: "12,18.5 29,17 16,30" },
  { part: "grass-side", points: "2,16 30,15.5 29,17.5 16,19 3,17.5" },
  { part: "grass-top", points: "2,16 8,12.5 22,12 30,15.5 16,16.6" },
  { part: "bush", points: "5.5,13.6 6.6,11 9.2,10.4 11,12.6 10,13.8", small: false },
  { part: "trunk", points: "19.2,6 20.8,6 20.8,14.4 19.2,14.4" },
  { part: "crown-lit", points: "20,1.5 15,7.2 16.6,10.4 20,10.4" },
  { part: "crown-shade", points: "20,1.5 25,7.2 23.4,10.4 20,10.4" },
];

// The island as SVG markup. `small` drops the details; `scheme` ("day" or "night") fixes the
// colours; with no scheme, each part is filled from a CSS variable (--i-<part>, see islandCss).
export function islandSvg({ small = false, scheme, attrs = "", inner = "" } = {}) {
  const shapes = PARTS.filter((p) => !small || p.small !== false)
    .map((p) => {
      const fill = scheme ? COLOURS[p.part][scheme === "night" ? 1 : 0] : `var(--i-${p.part})`;
      return scheme ? `<polygon points="${p.points}" fill="${fill}"/>` : `<polygon points="${p.points}" style="fill:${fill}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}"${attrs ? " " + attrs : ""}>${inner}${shapes}</svg>`;
}

// The CSS variables for the island under `scope`: day, night when the visitor's setting is dark,
// and (with `themes`) the homepage's sun/moon switch, which sets data-theme on <html> and wins.
export function islandCss(scope, { themes = true } = {}) {
  const vars = (i) => `${scope}{${Object.entries(COLOURS).map(([k, v]) => `--i-${k}:${v[i]}`).join(";")}}`;
  let css = vars(0) + `@media (prefers-color-scheme: dark){${vars(1)}}`;
  if (themes) css += `:root[data-theme="light"] ${vars(0)}:root[data-theme="dark"] ${vars(1)}`;
  return css;
}
