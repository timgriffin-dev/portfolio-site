// E25: on a laptop, a mouse click on a plant opens its page at once (under 500 ms; spec 015: /plants/<plant>/), since hover
// already showed its label (spec 003). Run after `npm run build`.
// Spec 006 (#19) replaced the phone part (a tap showed the label, then opened the note after
// 0.8 s) with a card that waits for "Read": E31 checks phones now.
// Control: on a phone, tapping empty sky shows no label and goes nowhere.
import { LAPTOP, PHONE, newPage, run, waitForGarden } from "./lib/browser.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const labelText = (page) => page.evaluate(() => {
  const l = document.querySelector("#garden-label");
  return l && !l.hidden && l.getBoundingClientRect().width > 0 ? l.textContent : "";
});

await run("E25", async ({ browser, base, problem }) => {
  const page = await newPage(browser, { viewport: PHONE });
  await page.goto(`${base}/?eval&still`);
  if (!(await waitForGarden(page))) return problem("the garden never got ready");
  const plant = (await page.evaluate(() => window.__garden.plants())).find((p) => !p.covered);
  if (!plant) return problem("no open plant to tap");
  const box = await (await page.$("#garden")).boundingBox();

  await page.touchscreen.tap(box.x + 10, box.y + box.height - 10);
  await wait(300);
  if (await labelText(page)) problem("control: tapping empty sky showed a label");
  if (!page.url().endsWith("/?eval&still")) problem(`control: tapping empty sky went to ${page.url()}`);

  await page.close();

  const laptop = await newPage(browser, { viewport: LAPTOP });
  await laptop.goto(`${base}/?eval&still`);
  await waitForGarden(laptop);
  const p2 = (await laptop.evaluate(() => window.__garden.plants())).find((p) => !p.covered);
  await laptop.mouse.move(p2.x, p2.y);
  await wait(200);
  const t0 = Date.now();
  await Promise.all([laptop.waitForNavigation({ timeout: 3000 }).catch(() => {}), laptop.mouse.click(p2.x, p2.y)]);
  const took = Date.now() - t0;
  console.log(`laptop: click to plant page took ${took} ms`);
  if (!laptop.url().includes(`/plants/${p2.slug}/`)) problem("a mouse click didn't open the plant's page");
  else if (took > 500) problem(`a mouse click took ${took} ms to open the plant's page (should be at once)`);
}, { passMessage: "a mouse click opens the plant's page at once; empty-sky control caught" });
