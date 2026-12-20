// Makes the garden posters (spec 002): still pictures of the island that everyone sees at once,
// and that visitors without a GPU keep. Run after `npm run build`, whenever notes or the scene
// change (eval E17 says when):  npm run build && npm run garden:poster
// Draws the real scene in the pinned eval browser with ?eval&still (nothing moves), so it's the first
// frame the live garden starts from, then writes public/garden/poster-{wide,narrow}-{light,dark}.webp
// and poster.json (the fingerprint of what they were drawn from).
import { writeFileSync } from "node:fs";
import { launch, newPage, serve, waitForGarden } from "../evals/lib/browser.mjs";
import { posterInputs } from "./poster-inputs.mjs";

// Drawn at 1.5x: sharp enough on most screens, and about half the bytes of 2x.
export const SIZES = {
  wide: { width: 1280, height: 900, deviceScaleFactor: 1.5 },
  narrow: { width: 375, height: 812, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true },
};
// The narrow (phone) posters higher: the toy palette's bright facets (spec 016) blur more, and
// they're small. The wide ones a little lower: the wide day poster counts toward the page
// budget (E96), and still matches the live frame well within E17's 5%.
const QUALITY = { wide: 78, narrow: 90 };

const server = await serve();
const browser = await launch({ webgl: true });
try {
  for (const [size, viewport] of Object.entries(SIZES)) {
    for (const scheme of ["light", "dark"]) {
      const page = await newPage(browser, { viewport, scheme });
      await page.goto(`${server.url}/?eval&still`);
      if (!(await waitForGarden(page))) throw new Error(`${size} ${scheme}: the garden never got ready`);
      // Square corners: the box rounds its own corners where the screen is wide enough.
      // (And no title: the real text sits over the poster, so it would show twice.)
      await page.addStyleTag({ content: "#garden { border-radius: 0 !important; -webkit-mask-image: none !important; mask-image: none !important; } .intro { visibility: hidden !important; }" });
      const out = `public/garden/poster-${size}-${scheme}.webp`;
      const bytes = await (await page.$("#garden")).screenshot({ type: "webp", quality: QUALITY[size] });
      writeFileSync(out, bytes);
      console.log(`${out}: ${(bytes.length / 1024).toFixed(1)} KB`);
      await page.close();
    }
  }
  writeFileSync("public/garden/poster.json", JSON.stringify({ inputs: posterInputs() }, null, 2) + "\n");
  console.log("public/garden/poster.json written; rebuild to ship the new posters");
} finally {
  await browser.close();
  server.close();
}
