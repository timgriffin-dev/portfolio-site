// The frog ("and a frog hops out", spec 020): it sits on the big lily pad; when he gets in the pond it
// hops out to the far bank (into the water, onto the bank's edge, up onto the grass, away from
// the path's stones), and back frogBack after he's out.
import { groundY, inPond, nearestLand } from "../island-data.ts";
import { lerp, v3, type V3 } from "./math.ts";
import { ripple } from "./swim.ts";
import { STEP, type Feature } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

export const frog: Feature = {
  id: "frog",
  init({ island, state }) {
    const p = island.pad;
    state.frog = { place: "pad", x: p.x, y: p.y, z: p.z, hops: 0, heading: 0, queue: [], from: v3(p.x, p.y, p.z), k: 0, wait: 0, away: 0 };
  },
  step(s, ctx) {
    const f = s.frog, I = ctx.island, P = I.pond, pad = I.pad, kidIn = s.curly.swimming;
    if (f.queue.length) {
      if (f.wait > 0) { f.wait -= STEP; return; }
      f.k += STEP / T.frogHop;
      const k = Math.min(1, f.k), to = f.queue[0], at = lerp(f.from, to, k);
      f.x = at.x; f.z = at.z; f.y = at.y + 4 * 0.13 * k * (1 - k);
      f.heading = Math.atan2(to.x - f.from.x, to.z - f.from.z);
      if (k >= 1) {
        f.x = to.x; f.y = to.y; f.z = to.z; f.from = { ...to }; f.queue.shift(); f.k = 0; f.wait = 0.14; f.hops++;
        if (inPond(I, to.x, to.z) && Math.hypot(to.x - pad.x, to.z - pad.z) > 0.01) ripple(s, to.x, to.z);
      }
      return;
    }
    const out = (a: V3) => { const d = Math.hypot(a.x - P.x, a.z - P.z) || 1; return v3(P.x + ((a.x - P.x) / d) * (P.r + 0.08), 0, P.z + ((a.z - P.z) / d) * (P.r + 0.08)); };
    if (f.place === "pad" && kidIn) {
      // Out on the far side from him, on the grass of the bank, not on a path stone.
      const a = Math.atan2(s.curly.z - P.z, s.curly.x - P.x) + Math.PI;
      const want = { x: P.x + Math.cos(a) * (P.r + 0.4), z: P.z + Math.sin(a) * (P.r + 0.4) };
      const b = nearestLand(I, want.x, want.z, (x, z) => !inPond(I, x, z) && Math.hypot(x - P.x, z - P.z) < P.r + 0.7
        && (x - P.x) * (s.curly.x - P.x) + (z - P.z) * (s.curly.z - P.z) < 0 && I.stones.every((p) => Math.hypot(x - p.x, z - p.z) > 0.4)) ?? want;
      const e = out(v3(b.x, 0, b.z)), mid = lerp(v3(pad.x, 0, pad.z), e, 0.5);
      f.queue = [v3(mid.x, P.surface - 0.03, mid.z), v3(e.x, groundY(I, e.x, e.z), e.z), v3(b.x, groundY(I, b.x, b.z), b.z)];
      f.place = "bank"; f.away = 0; f.hops = 0; f.from = v3(f.x, f.y, f.z);
    } else if (f.place === "bank" && !kidIn) {
      f.away += STEP;
      if (f.away >= T.frogBack - 1e-9) {
        const e = out(v3(f.x, 0, f.z)), w = lerp(v3(pad.x, 0, pad.z), v3(f.x, 0, f.z), 0.5);
        f.queue = [v3(e.x, groundY(I, e.x, e.z), e.z), v3(w.x, P.surface - 0.03, w.z), v3(pad.x, pad.y, pad.z)];
        f.place = "pad"; f.from = v3(f.x, f.y, f.z);
      }
    } else if (f.place === "bank") f.away = 0;
  },
};
