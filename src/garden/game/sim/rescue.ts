// Birds fly him home (spec 020: "how bout the birds fly the toddler back?" ... "from the clouds").
// After a missed jump he falls rescueDrop, the nearest cloud lets out three birds, which swoop to
// him (birdSwoop), carry him home (birdTime) and set him down where he last stood, then fly off.
import { groundY } from "../island-data.ts";
import { add, lerp, smooth, toIsland, v3, type V3 } from "./math.ts";
import { face, land, platformNamed } from "./hop.ts";
import { STEP, type Ctx, type Feature, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

// Where each bird holds him (round his shoulders), and how they spread leaving the cloud.
const HOLD = [v3(-0.24, 0.7, 0.04), v3(0.24, 0.7, 0.04), v3(0, 0.82, -0.16)];
const SPREAD = [v3(-0.5, 0, 0), v3(0, 0.3, 0), v3(0.5, 0, 0)];
const SET = 0.35, AWAY = 1.2;

export function startRescue(s: State, ctx: Ctx) {
  const c = s.curly, me = v3(c.x, c.y, c.z);
  s.mode = "rescue"; s.queue = []; s.pending = null; s.path = [];
  s.vel = v3(s.vel.x * 0.4, s.vel.y * 0.4, s.vel.z * 0.4);
  // The nearest cloud (the garden's, in world space; a spot high over the island without one).
  const clouds = (ctx.env.clouds?.length ? ctx.env.clouds : [toWorldDefault()]).map((w) => toIsland(w, s.islandAngle));
  let best = 0;
  clouds.forEach((p, i) => { if (Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) < Math.hypot(clouds[best].x - me.x, clouds[best].y - me.y, clouds[best].z - me.z)) best = i; });
  const p = platformNamed(ctx, s.last.on);
  const to = v3(s.last.x, p ? p.top : groundY(ctx.island, s.last.x, s.last.z), s.last.z);
  s.rescue = { phase: "swoop", cloud: best, t: -STEP, from: me, to, on: p ? p.name : "ground", heading: c.yaw, cloudAt: clouds[best] };
  s.birds = HOLD.map((_, i) => add(clouds[best], SPREAD[i]));
}
const toWorldDefault = () => v3(0, 6, -7);

export const rescue: Feature = {
  id: "rescue",
  step(s, ctx) {
    const r = s.rescue, c = s.curly;
    c.carried = s.mode === "rescue";
    if (!r) return;
    r.t += STEP;
    if (r.t <= 0) return; // (the step he's caught: held right there)
    const at = () => v3(c.x, c.y, c.z);
    if (r.phase === "swoop") {
      // He slows to a hang as they dive in from the cloud.
      s.vel = v3(s.vel.x * Math.exp(-5 * STEP), s.vel.y * Math.exp(-5 * STEP) - T.gravity * 0.15 * STEP, s.vel.z * Math.exp(-5 * STEP));
      c.x += s.vel.x * STEP; c.y += s.vel.y * STEP; c.z += s.vel.z * STEP;
      r.from = at();
      const k = Math.min(1, r.t / T.birdSwoop), e = 1 - (1 - k) * (1 - k);
      s.birds = HOLD.map((h, i) => add(lerp(add(r.cloudAt, SPREAD[i]), add(at(), h), e), v3(0, Math.sin(k * Math.PI) * 0.6, 0)));
      if (r.t >= T.birdSwoop - 1e-9) { r.phase = "carry"; r.t = 0; }
    } else if (r.phase === "carry") {
      const k = Math.min(1, r.t / T.birdTime), e = smooth(k), u = 1 - e;
      const a = r.from, b = add(r.to, v3(0, 0.45, 0)), m = lerp(a, b, 0.5);
      m.y = Math.max(a.y, b.y) + 1.1;
      c.x = u * u * a.x + 2 * u * e * m.x + e * e * b.x;
      c.y = u * u * a.y + 2 * u * e * m.y + e * e * b.y + Math.sin(s.t * 7) * 0.025 * (1 - e);
      c.z = u * u * a.z + 2 * u * e * m.z + e * e * b.z;
      r.heading = Math.atan2(b.x - a.x, b.z - a.z);
      face(s, r.heading);
      s.birds = HOLD.map((h, i) => add(add(at(), h), v3(0, Math.sin(s.t * 9 + i) * 0.03, 0)));
      if (r.t >= T.birdTime - 1e-9) { r.phase = "set"; r.t = 0; }
    } else if (r.phase === "set") {
      const k = Math.min(1, r.t / SET), p = lerp(add(r.to, v3(0, 0.45, 0)), r.to, k * k);
      c.x = p.x; c.y = p.y; c.z = p.z;
      s.birds = HOLD.map((h) => add(at(), h));
      if (k >= 1) { r.phase = "away"; r.t = 0; r.from = at(); land(s, ctx, r.on); }
    } else {
      const k = r.t / AWAY;
      s.birds = HOLD.map((h, i) => add(add(r.from, h), v3((i - 1) * 2.2 * k, 3 * k * k + 0.6 * k, -2.5 * k)));
      if (k >= 1) { s.rescue = null; s.birds = []; }
    }
  },
};
