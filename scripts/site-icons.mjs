// Makes the site's icons and link card from the island mark (spec 009), with the pinned eval
// browser, like the garden posters. Run when the mark or the card's look changes:
//   npm run site:icons
// Writes, in public/:
// - favicon.svg: the island, with its own night colours for a dark browser tab;
// - favicon.ico: 16 px (no bush, so it reads at that size) and 32 px, day colours, as PNGs;
// - apple-touch-icon.png: 180 px, the island on a sky-coloured square;
// - og.png: the 1200 x 630 link-preview card: daytime sky, the island, the name and the tagline.
import { readFileSync, writeFileSync } from "node:fs";
import { launch } from "../evals/lib/browser.mjs";
import { islandCss, islandSvg } from "../src/components/island-mark.mjs";

const font = (w) => readFileSync(`node_modules/@fontsource/jost/files/jost-latin-${w}-normal.woff2`).toString("base64");
const SKY = "linear-gradient(180deg, #9fd0f0 0%, #cfe8f7 55%, #eef6f4 100%)";

// favicon.svg
const svg = islandSvg({ inner: `<style>${islandCss("svg", { themes: false })}</style>` });
writeFileSync("public/favicon.svg", svg + "\n");
console.log(`public/favicon.svg: ${svg.length} bytes`);

const browser = await launch({ webgl: false });
try {
  const page = await browser.newPage();
  async function shot(html, width, height, transparent = false) {
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>
      @font-face { font-family: Jost; font-weight: 300; src: url(data:font/woff2;base64,${font(300)}) format("woff2"); }
      @font-face { font-family: Jost; font-weight: 400; src: url(data:font/woff2;base64,${font(400)}) format("woff2"); }
      html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: transparent; }
      svg { display: block; }
    </style></head><body>${html}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    return Buffer.from(await page.screenshot({ type: "png", omitBackground: transparent, clip: { x: 0, y: 0, width, height } }));
  }

  // favicon.ico: PNG images inside an ICO container (every browser that reads .ico takes these).
  const icons = [];
  for (const size of [16, 32]) {
    icons.push({ size, png: await shot(islandSvg({ small: size === 16, scheme: "day", attrs: `width="${size}" height="${size}"` }), size, size, true) });
  }
  const head = Buffer.alloc(6 + icons.length * 16);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(icons.length, 4);
  let offset = head.length;
  icons.forEach(({ size, png }, i) => {
    const at = 6 + i * 16;
    head[at] = size; head[at + 1] = size; head[at + 2] = 0; head[at + 3] = 0;
    head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8); head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  const ico = Buffer.concat([head, ...icons.map((x) => x.png)]);
  writeFileSync("public/favicon.ico", ico);
  console.log(`public/favicon.ico: 16 + 32 px, ${ico.length} bytes`);

  // apple-touch-icon.png: iOS rounds the corners itself.
  const touch = await shot(`<div style="width:180px;height:180px;background:${SKY};display:grid;place-items:center">
    ${islandSvg({ scheme: "day", attrs: 'width="132" height="132"' })}</div>`, 180, 180);
  writeFileSync("public/apple-touch-icon.png", touch);
  console.log(`public/apple-touch-icon.png: 180 px, ${(touch.length / 1024).toFixed(1)} KB`);

  // og.png: the link-preview card.
  const og = await shot(`<div style="width:1200px;height:630px;background:${SKY};display:flex;align-items:center;gap:64px;padding:0 120px;box-sizing:border-box;color:#13243a;font-family:Jost,sans-serif">
    ${islandSvg({ scheme: "day", attrs: 'width="300" height="300"' })}
    <div>
      <div style="font-weight:300;font-size:64px;letter-spacing:0.32em;text-transform:uppercase;line-height:1.1">Tim Griffin</div>
      <div style="font-weight:400;font-size:30px;letter-spacing:0.05em;margin-top:26px;color:#2c3e55">Software engineer · have a wander</div>
    </div></div>`, 1200, 630);
  writeFileSync("public/og.png", og);
  console.log(`public/og.png: 1200 x 630, ${(og.length / 1024).toFixed(1)} KB`);
} finally {
  await browser.close();
}
