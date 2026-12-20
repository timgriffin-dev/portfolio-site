// Walking: along the A* path at walkSpeed, slower the deeper the water, easing onto the spot
// (v = √(2·decel·distance left), the last step clamped: no overshoot), a walk cycle whose phase
// only ever moves forwards and whose weight fades over gaitFade (the stutter fix), and hold to
// follow the pointer.
import { bodyY, inWater, nearestLand, wetness } from "../island-data.ts";
import { findPath } from "./grid.ts";
import { face, go, grounded, next, startHop } from "./hop.ts";
import { STEP, type Feature, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

const vmax = (s: State, x: number, z: number, island: Parameters<typeof wetness>[0]) =>
  T.walkSpeed * (s.leave ? 1.6 : 1) * (1 + (T.swimSpeed - 1) * wetness(island, x, z, T.chestDepth)); // brisker on the way back to the bench

export const walk: Feature = {
  id: "walk",
  command(s, cmd, ctx) {
    if (cmd.kind === "move") { go(s, ctx, { kind: "ground", x: cmd.x, z: cmd.z }); return true; }
    if (cmd.kind === "hold") {
      const f = s.follow;
      if (!f.held) { f.held = true; f.at = s.t; f.last = s.t; }
      f.x = cmd.x; f.z = cmd.z;
      return true;
    }
    if (cmd.kind === "release") { s.follow.held = false; s.follow.on = false; return true; }
    return false;
  },
  step(s, ctx) {
    const c = s.curly, I = ctx.island;
    let moving = false;
    c.speed = 0;
    if (s.mode === "walk") {
      const v0 = vmax(s, c.x, c.z, I);
      let rem = 0;
      for (let i = 0, a = { x: c.x, z: c.z }; i < s.path.length; a = s.path[i++]) rem += Math.hypot(s.path[i].x - a.x, s.path[i].z - a.z);
      const v = Math.min(v0, Math.max(v0 * 0.12, Math.sqrt(((2 * v0 * v0) / (2 * T.arriveDist)) * rem)));
      let left = Math.min(v * STEP, rem);
      const x0 = c.x, z0 = c.z, wasIn = inWater(I, c.x, c.z);
      while (left > 0 && s.path.length) {
        const n = s.path[0], dx = n.x - c.x, dz = n.z - c.z, d = Math.hypot(dx, dz);
        if (d <= left) { c.x = n.x; c.z = n.z; left -= d; s.path.shift(); } else { c.x += (dx / d) * left; c.z += (dz / d) * left; left = 0; }
        if (d > 1e-4) face(s, Math.atan2(dx, dz));
      }
      c.y = bodyY(I, c.x, c.z, T.chestDepth);
      c.speed = Math.hypot(c.x - x0, c.z - z0) / STEP; // the speed he actually moved at
      moving = c.speed > 0;
      const nowIn = inWater(I, c.x, c.z);
      c.on = nowIn ? "water" : "ground";
      if (!nowIn) s.last = { x: c.x, z: c.z, on: "ground" };
      if (wasIn && !nowIn) {
        // Out at the bank with a small hop up, then on along the rest of the path.
        const end = s.path[s.path.length - 1];
        const out = nearestLand(I, c.x + Math.sin(c.yaw) * 0.3, c.z + Math.cos(c.yaw) * 0.3, (x, z) => !inWater(I, x, z) && Math.hypot(x - I.pond.x, z - I.pond.z) >= I.pond.r) ?? { x: c.x, z: c.z };
        if (end) s.queue.unshift({ kind: "walk", x: end.x, z: end.z });
        s.path = [];
        startHop(s, ctx, { kind: "ground", x: out.x, z: out.z }, 0.16);
      } else if (!s.path.length) next(s, ctx);
    }
    // In the water he's swimming, not walking: no walking bob.
    c.swimming = (s.mode === "walk" || s.mode === "idle") && inWater(I, c.x, c.z);
    // Out of his depth (over 90% wet, as the prototype): only then the swimming pose. Wading, he walks.
    c.deep = c.swimming && wetness(I, c.x, c.z, T.chestDepth) > 0.9;
    if (s.mode === "idle" && grounded(c.on)) c.on = c.swimming ? "water" : "ground";
    if (wetness(I, c.x, c.z, T.chestDepth) > 0.5) moving = false;
    const g = c.gait;
    // The phase keeps turning (slowly) while the weight fades, and never runs back.
    g.phase += STEP * Math.max(moving ? c.speed : 0, g.weight * T.walkSpeed * 0.35) * 11;
    g.weight = moving ? Math.min(1, g.weight + STEP / 0.15) : Math.max(0, g.weight - STEP / T.gaitFade);
    // Hold to follow: after holdDelay, repath to the pointer every repathEvery.
    const f = s.follow;
    f.on = f.held && s.t - f.at >= T.holdDelay - 1e-9;
    if (f.on && s.t - f.last >= T.repathEvery - 1e-9 && (s.mode === "idle" || s.mode === "walk") && grounded(c.on)) {
      f.last = s.t;
      const p = findPath(I, c.x, c.z, f.x, f.z, ctx.blockers());
      if (p) { s.queue = []; s.path = p; s.mode = "walk"; f.repaths++; }
    }
  },
};
