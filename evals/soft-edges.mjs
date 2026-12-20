// E28: the garden has no hard edges (spec 004). Run after `npm run build`.
// By day and night, on laptop and phone: the garden's bottom row of pixels is close to the page
// background (average difference <= 14), and on a laptop so are its left and right edges halfway
// down. Uses the live garden (?eval&still, so nothing moves).
// Control: a row 40% of the way down (open sky) does differ from the page, so the check can see
// a difference.
import { LAPTOP, PHONE, grabClip, newPage, run, waitForGarden } from "./lib/browser.mjs";

const NEAR = 14;
const avgDiff = (img, bg) => {
  let d = 0, n = 0;
  for (let i = 0; i < img.data.length; i += 4) { d += Math.abs(img.data[i] - bg[0]) + Math.abs(img.data[i + 1] - bg[1]) + Math.abs(img.data[i + 2] - bg[2]); n += 3; }
  return d / n;
};

await run("E28", async ({ browser, base, problem }) => {
  for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
    for (const scheme of ["light", "dark"]) {
      const page = await newPage(browser, { viewport, scheme });
      await page.goto(`${base}/?eval&still`);
      if (!(await waitForGarden(page))) { problem(`${size} ${scheme}: garden never ready`); continue; }
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).map(Number));
      const g = await (await page.$("#garden")).boundingBox();
      const row = (y) => grabClip(page, { x: g.x + 4, y: g.y + y, width: g.width - 8, height: 2 });
      const col = (x) => grabClip(page, { x: g.x + x, y: g.y + g.height / 2 - 20, width: 2, height: 40 });
      const sky = avgDiff(await row(g.height * 0.4), bg);
      if (sky <= NEAR) problem(`${size} ${scheme} control: open sky reads as the page colour (${sky.toFixed(1)}), so the check can't see edges`);
      const bottom = avgDiff(await row(g.height - 2), bg);
      console.log(`${size} ${scheme}: bottom edge ${bottom.toFixed(1)} from the page (sky ${sky.toFixed(1)})`);
      if (bottom > NEAR) problem(`${size} ${scheme}: hard bottom edge (${bottom.toFixed(1)} from the page colour, max ${NEAR})`);
      if (size === "laptop") {
        for (const [side, x] of [["left", 0], ["right", g.width - 2]]) {
          const d = avgDiff(await col(x), bg);
          if (d > NEAR) problem(`${size} ${scheme}: hard ${side} edge (${d.toFixed(1)} from the page colour, max ${NEAR})`);
        }
      }
      await page.close();
    }
  }
}, { passMessage: "the garden fades into the page at the bottom (and sides on a laptop), day and night; open-sky control caught" });
