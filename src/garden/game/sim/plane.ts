// The plane in play: it bends off the garden's loop onto a line past the hop tree (outside the
// rim, square to the way out through the tree, planeGap beyond it, planeDrop below its top), and
// back onto the loop when play ends. The catch: hop when it'll pass within reach, landing within
// catchWindow/2 of its closest pass. After the joyride it crossfades back onto its line.
import { gardenPlaneAt, PLANE_LOOP } from "../../plane-path.ts";
import { face, go, grounded, hopDur, platformNamed } from "./hop.ts";
import { add, lerp, quatYZX, smooth, toIsland, toWorld, v3, wrap, type V3 } from "./math.ts";
import { STEP, type Ctx, type Feature, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";
import type { IslandData } from "../island-data.ts";

export const FROM = 10, TO = -10; // the play line's ends, along it
// Which lap of its loop the garden plane is on (the loop jumps back to its start each lap), and
// the loop counted on from a reference clock without that jump, for blends that cross a wrap.
const lap = (time: number) => Math.floor((time + 18) / PLANE_LOOP.PERIOD);
function gardenPlaneUnwrapped(time: number, ref: number) {
  const p = gardenPlaneAt(time);
  p.x += (PLANE_LOOP.TO - PLANE_LOOP.FROM) * (lap(time) - lap(ref));
  return p;
}
export const PSEAT = v3(0.1, 0.11, 0); // on the fuselage behind the cockpit, in the plane's model units
const line = (I: IslandData) => {
  const { rot, tree } = I.planeLine;
  return { lc: Math.cos(rot), ls: Math.sin(rot), d: Math.max(Math.hypot(tree.x, tree.z) + T.planeGap, I.radius * 1.07 + 0.25), y: tree.top - T.planeDrop };
};
export const along = (I: IslandData, p: { x: number; z: number }) => { const l = line(I); return p.x * l.lc - p.z * l.ls; };
const speed = () => (FROM - TO) / T.planePeriod;
// The play line at its clock t (island space).
export function planeAt(I: IslandData, t: number): V3 {
  const l = line(I), ph = (((t % T.planePeriod) + T.planePeriod) % T.planePeriod) / T.planePeriod, x = FROM + (TO - FROM) * ph;
  return v3(x * l.lc - l.d * l.ls, l.y + Math.sin(t * 1.3) * 0.06, -x * l.ls - l.d * l.lc);
}
export const planeScale = () => PLANE_LOOP.SCALE * T.planeScale;
export function seatAt(s: State, ctx: Ctx, t: number) {
  const l = line(ctx.island), k = planeScale();
  return add(planeAt(ctx.island, t), v3(PSEAT.x * l.lc * k, PSEAT.y * k, -PSEAT.x * l.ls * k));
}
// Would a hop for the plane from `from`, with the plane at its clock t, catch it? (`why` it
// wouldn't is a short code, worded by ?tune's readout.)
export function catchFrom(s: State, ctx: Ctx, from: V3, t = s.plane.t, margin = 0) {
  let dur = T.hopTime, to = seatAt(s, ctx, t + dur);
  for (let k = 0; k < 3; k++) { to = seatAt(s, ctx, t + dur); dur = hopDur(Math.hypot(to.x - from.x, to.z - from.z)); }
  to = seatAt(s, ctx, t + dur);
  const closest = (along(ctx.island, planeAt(ctx.island, t)) - along(ctx.island, from)) / speed(); // s until it's nearest him
  const err = dur - closest, dist = Math.hypot(to.x - from.x, to.z - from.z);
  let why = "";
  if (to.y - from.y > T.hopMaxUp) why = "high";
  else if (dist > T.hopMaxDist + T.catchReach) why = "far " + dist.toFixed(1);
  else if (Math.abs(err) > T.catchWindow / 2 - margin) why = err < 0 ? "early" : "late";
  return { dur, err, why, to, closest };
}
// Steps until a plane hop made now would catch it (0: now), or -1 if not on this pass.
export function catchIn(s: State, ctx: Ctx) {
  const c = s.curly, from = v3(c.x, c.y, c.z), p = s.features.plane;
  if (!p || p.enterT < T.planeBlend || p.rejoin || s.cutscene?.name === "joyride" || !grounded(c.on) && !platformNamed(ctx, c.on)) return -1;
  for (let n = 0; n < T.planePeriod * 60; n++) {
    const k = catchFrom(s, ctx, from, s.plane.t + n * STEP, 1e-6);
    if (!k.why) return n;
    if (k.closest + T.catchWindow < 0) return -1;
  }
  return -1;
}

// A blend from a to b round the island, not across it: the angle about its middle, the distance
// out from it and the height each eased on their own, so two points outside its rim never have
// the plane cut through it (a straight blend did, when the play line and the garden's loop had
// drifted to opposite sides).
function around(a: V3, b: V3, k: number) {
  const ra = Math.hypot(a.x, a.z), ta = Math.atan2(a.z, a.x), r = ra + (Math.hypot(b.x, b.z) - ra) * k, t = ta + wrap(Math.atan2(b.z, b.x) - ta) * k;
  return v3(Math.cos(t) * r, a.y + (b.y - a.y) * k, Math.sin(t) * r);
}
function pose(s: State, at: V3, yaw: number, roll: number, pitch: number, scale: number) {
  Object.assign(s.plane, { x: at.x, y: at.y, z: at.z, yaw, roll, pitch, scale, q: quatYZX(roll, yaw, pitch) });
}
// Heading from how it's actually moving (world), held when it's barely moving.
function headFrom(p: any, w: V3) {
  const dx = w.x - p.prev.x, dz = w.z - p.prev.z;
  if (dx * dx + dz * dz > 1e-10) p.yawW += wrap(Math.atan2(dz, -dx) - p.yawW);
}

export const plane: Feature = {
  id: "plane",
  init({ island, state: s }) {
    const e = s.enter, I = island, l = line(I);
    // Seamless in: the plane carries on along the garden's loop and bends onto the play line over
    // planeBlend, at a phase where the play line ends level with where the garden plane would be.
    const stopAngle = e.angle + (e.turn * T.turnStop) / 2;
    const g = toIsland(gardenPlaneUnwrapped(e.clock + T.planeBlend, e.clock), stopAngle);
    const ph = Math.max(T.planeBlend / T.planePeriod + 0.01, Math.min(0.98, (FROM - (g.x * l.lc - g.z * l.ls)) / (FROM - TO)));
    s.plane.t = (((ph * T.planePeriod - T.planeBlend) % T.planePeriod) + T.planePeriod) % T.planePeriod;
    const g0 = gardenPlaneAt(e.clock), w = add(v3(g0.x, g0.y, g0.z), e.planeOff);
    s.features.plane = { gardenT: e.clock, enterT: 0, prev: w, vel: v3(), yawW: 0, roll0: g0.roll, rejoin: null };
    pose(s, toIsland(w, e.angle), -e.angle, 0, g0.roll, 1);
  },
  command(s, cmd, ctx) {
    if (cmd.kind !== "plane") return false;
    go(s, ctx, { kind: "plane" });
    return true;
  },
  step(s, ctx) {
    const I = ctx.island, p = s.features.plane, a = s.islandAngle, e = s.enter;
    s.plane.t += STEP;
    p.gardenT += STEP;
    let w: V3 | null = null;
    if (s.leave) {
      // Seamless out: from where it was, carrying on the way it was going, bending into the
      // garden's loop at the garden's own clock.
      const L = s.leave, k = smooth(L.t / T.planeBlend);
      const g = L.t < T.planeBlend ? gardenPlaneUnwrapped(p.gardenT, L.ref) : gardenPlaneAt(p.gardenT);
      w = around(add(L.p, L.v, L.t), v3(g.x, g.y, g.z), k);
      headFrom(p, w);
      pose(s, toIsland(w, a), p.yawW - a, L.roll * (1 - k), L.pitch + (g.roll - L.pitch) * k, L.scale + (1 - L.scale) * k);
    } else if (s.cutscene?.name === "joyride" && !s.features.joyride?.done) {
      // The joyride flies it (joyride.ts).
    } else if (p.rejoin) {
      // After the joyride: from where it climbed away, back onto its line (no jump).
      const r = p.rejoin;
      r.t += STEP;
      // A curve from where it climbed away, at its speed and heading then, to where it joins its line
      // at the line's own speed: it never slows to a stop and swings round (blending its climb
      // away into the line did, at the blend's end). (Hermite: ends and speeds both matched.)
      const D = T.planeBlend, u = Math.min(1, r.t / D), k = smooth(u), l = line(I), sp = (TO - FROM) / T.planePeriod;
      const P1 = planeAt(I, s.plane.t - r.t + D), V1 = v3(sp * l.lc, 0, -sp * l.ls);
      const h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = 1 - h00, h11 = u ** 3 - u * u;
      const at = add(add(add(v3(r.p.x * h00, r.p.y * h00, r.p.z * h00), r.v, h10 * D), P1, h01), V1, h11 * D);
      w = toWorld(at, a);
      headFrom(p, w);
      pose(s, at, p.yawW - a, r.roll * (1 - k), r.pitch + (Math.sin(s.plane.t * 1.3) * 0.05 - r.pitch) * k, T.planeScale);
      if (r.t >= T.planeBlend) p.rejoin = null;
    } else if (p.enterT < T.planeBlend) {
      p.enterT += STEP;
      const k = smooth(p.enterT / T.planeBlend), g = gardenPlaneUnwrapped(p.gardenT, e.clock);
      const garden = add(v3(g.x, g.y, g.z), e.planeOff, 1 - k);
      w = around(garden, toWorld(planeAt(I, s.plane.t), a), k);
      headFrom(p, w);
      pose(s, toIsland(w, a), p.yawW - a, 0, g.roll + (Math.sin(s.plane.t * 1.3) * 0.05 - g.roll) * k, 1 + (T.planeScale - 1) * k);
    } else {
      const at = planeAt(I, s.plane.t);
      w = toWorld(at, a);
      p.yawW = a + I.planeLine.rot;
      pose(s, at, I.planeLine.rot, 0, Math.sin(s.plane.t * 1.3) * 0.05, T.planeScale);
    }
    if (!w) w = toWorld(v3(s.plane.x, s.plane.y, s.plane.z), a);
    p.vel = v3((w.x - p.prev.x) / STEP, (w.y - p.prev.y) / STEP, (w.z - p.prev.z) / STEP);
    p.prev = w;
    // Up a tree with nothing to do, he turns to watch the plane go by.
    const c = s.curly, on = platformNamed(ctx, c.on);
    if (s.mode === "idle" && on?.kind === "tree" && !s.cutscene) face(s, Math.atan2(s.plane.x - c.x, s.plane.z - c.z));
  },
};
