// The sun and moon (spec 020: "Add sun toggle"): in play a tap on the sun or moon turns day to night
// (or back) for the visit, the garden and the page with it. The sim counts the flips (the page,
// index.ts, does the switching) and fades its own night blend over 1.6 s, as the garden does, for
// what it lights (the lamplight on Curly). Nothing is saved.
import { STEP, type Feature } from "./state.ts";

export const sun: Feature = {
  id: "sun",
  init({ state }) { state.features.sun = { k: state.night ? 1 : 0 }; },
  command(s, cmd) {
    if (cmd.kind === "sun") { s.night = !s.night; s.nightFlips++; return true; }
    if (cmd.kind === "night") { s.night = !!cmd.on; return true; } // the page's own setting, or __game.set
    return false;
  },
  step(s) {
    const f = s.features.sun;
    f.k = s.night ? Math.min(1, f.k + STEP / 1.6) : Math.max(0, f.k - STEP / 1.6);
  },
};
