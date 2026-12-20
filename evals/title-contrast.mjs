// E23: the name is readable, day and night (spec 003). Run after `npm run build`.
// For the h1 and the tagline, at laptop and phone size, by day and night: the text's colour
// against the pixels behind it (screenshotted with the text hidden) has a contrast ratio of at
// least 4.5:1 (WCAG AA). The worst 5% of background pixels are ignored (edges, a stray star).
// Uses the live garden (?eval&still so nothing moves between the two screenshots).
// Control: a fixture with pale text on a pale sky must fail.
import { LAPTOP, PHONE, contrast, grabClip, newPage, run, waitForGarden } from "./lib/browser.mjs";

const MIN = 4.5;

async function worstContrast(page, selector) {
  const info = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const [r, g, bl] = getComputedStyle(el).color.match(/\d+(\.\d+)?/g).map(Number);
    return { rect: { x: Math.max(0, b.x), y: Math.max(0, b.y), width: b.width, height: b.height }, colour: [r, g, bl] };
  }, selector);
  if (!info || info.rect.width < 1) return null;
  await page.addStyleTag({ content: `${selector} { visibility: hidden !important; }` });
  const bg = await grabClip(page, info.rect);
  await page.evaluate((sel) => document.querySelectorAll("style").forEach((s) => s.textContent.includes(`${sel} { visibility: hidden`) && s.remove()), selector);
  const ratios = [];
  for (let i = 0; i < bg.data.length; i += 4) ratios.push(contrast(info.colour, [bg.data[i], bg.data[i + 1], bg.data[i + 2]]));
  ratios.sort((a, b) => a - b);
  return ratios[Math.floor(ratios.length * 0.05)];
}

const TAGLINE = "p.tagline";

await run("E23", async ({ browser, base, problem }) => {
  const ctrl = await newPage(browser);
  await ctrl.goto(`${base}/__fixtures/pale-title.html`);
  const c = await worstContrast(ctrl, "h1");
  if (!(c < MIN)) problem(`control: pale text on a pale sky read as ${c?.toFixed(2)}:1, so the check is broken`);
  await ctrl.close();

  for (const [size, viewport] of [["laptop", LAPTOP], ["phone", PHONE]]) {
    for (const scheme of ["light", "dark"]) {
      const page = await newPage(browser, { viewport, scheme });
      await page.goto(`${base}/?eval&still`);
      if (!(await waitForGarden(page))) { problem(`${size} ${scheme}: garden never ready`); continue; }
      for (const [name, sel] of [["name", "h1"], ["tagline", TAGLINE]]) {
        const ratio = await worstContrast(page, sel);
        if (ratio == null) { problem(`${size} ${scheme}: no ${name} (${sel}) on the page`); continue; }
        console.log(`${size} ${scheme} ${name}: ${ratio.toFixed(2)}:1`);
        if (ratio < MIN) problem(`${size} ${scheme}: the ${name} is hard to read (${ratio.toFixed(2)}:1, need >= ${MIN}:1)`);
      }
      await page.close();
    }
  }
}, { passMessage: "name and tagline reach WCAG AA contrast against the sky, day and night, laptop and phone; pale-text control caught" });
