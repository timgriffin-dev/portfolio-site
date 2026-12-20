// E9: without WebGL the homepage shows the poster and the notes list, not a broken page. Run after
// `npm run build`. With WebGL off, and again with only software WebGL (no GPU): #garden says
// data-state="fallback", no garden canvas is visible, the poster picture has loaded and is visible,
// the notes list is visible, and the console has no errors.
// Control: with software WebGL and ?eval (which lets software through), the garden canvas does
// show. Otherwise "no canvas" proves nothing.
import { launch, newPage, run, waitForGarden } from "./lib/browser.mjs";

async function checkFallback(browser, base, name, problem) {
  const page = await newPage(browser);
  await page.goto(`${base}/`);
  if (!(await waitForGarden(page, "fallback", 10000))) problem(`${name}: #garden never reached data-state="fallback"`);
  const canvasVisible = await page.evaluate(() => {
    const c = document.querySelector("#garden canvas");
    if (!c) return false;
    const r = c.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(c).visibility !== "hidden" && getComputedStyle(c).display !== "none";
  });
  if (canvasVisible) problem(`${name}: a garden canvas is still visible`);
  const posterShown = await page.evaluate(async () => {
    const img = document.querySelector(".garden-poster img");
    if (!img) return false;
    await img.decode().catch(() => {});
    const r = img.getBoundingClientRect();
    return img.naturalWidth > 0 && r.width > 0 && r.height > 0 && getComputedStyle(img.parentElement).visibility !== "hidden";
  });
  if (!posterShown) problem(`${name}: the garden poster isn't showing`);
  const listVisible = await page.evaluate(() => {
    const l = document.querySelector(".note-list");
    return !!l && l.getBoundingClientRect().height > 0 && getComputedStyle(l).visibility !== "hidden";
  });
  if (!listVisible) problem(`${name}: the notes list isn't visible`);
  if (page.errors.length) problem(`${name}: console errors: ${page.errors.join(" | ")}`);
  await page.close();
}

await run("E9", async ({ browser, base, problem }) => {
  await checkFallback(browser, base, "WebGL off", problem);

  const gl = await launch({ webgl: true });
  try {
    await checkFallback(gl, base, "software WebGL", problem);
    // Control: with ?eval, software WebGL is let through and the canvas must show.
    const p = await newPage(gl);
    await p.goto(`${base}/?eval`);
    const ready = await waitForGarden(p);
    const hasCanvas = !!(await p.$("#garden canvas"));
    if (!ready || !hasCanvas) problem("control: with ?eval, the garden canvas doesn't show, so the fallback check proves nothing");
  } finally {
    await gl.close();
  }
}, { webgl: false, passMessage: "without WebGL, and with software-only WebGL, the poster and list show with no errors; control (?eval) shows the canvas" });
