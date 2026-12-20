// Flies the joyride (cutscenes/joyride.ts) after a catch: the plane along its path with the
// tricks, Curly in the cockpit (built from the plane's whole pose every step, so he can't come
// loose), his jump onto the drop stone, the plane climbing away and rejoining its line.
import { JOYRIDE } from "../cutscenes/joyride.ts";
import { add, bezier, catmullRom, lerp, pointAt, quatYZX, rng, rotate, smooth, sub, tangentAt, turnTo, v3, wrap, type Curve, type V3 } from "./math.ts";
import { FROM, PSEAT, TO, along, planeScale } from "./plane.ts";
import { trick, values, type Sequence } from "./sequence.ts";
import { STEP, type Ctx, type Feature, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

const SEQ = JOYRIDE as unknown as Sequence & typeof JOYRIDE;
// The cockpit, in the plane's model units: sat well back and leaning back a little, so his face is
// clear of the wheel. (His size is fixed while the plane's is scaled, hence the hip height.)
export const COCKPIT = v3(-0.03, 0.085 - 0.11 / (1.15 * 1.5), 0);
const UP = v3(0, 1, 0);
const P = (a: number[]) => v3(a[0], a[1], a[2]);

export function startJoyride(s: State, ctx: Ctx) {
  const I = ctx.island, P0 = v3(s.plane.x, s.plane.y, s.plane.z), rot = I.planeLine.rot;
  const dir = v3(-Math.cos(rot), 0, Math.sin(rot));
  const P1 = add(add(P0, dir, SEQ.run[0][0]), UP, SEQ.run[0][1]);
  const P2 = add(add(P1, dir, SEQ.run[1][0]), UP, SEQ.run[1][1]);
  const ahead = SEQ.ahead.map(P).filter((w) => (w.x - P2.x) * dir.x + (w.z - P2.z) * dir.z > 0);
  const L = I.dropSpot, J = v3(L.x, L.y + T.cutLow, L.z + SEQ.jumpAhead);
  const C2 = add(J, P(SEQ.approach));
  // (One step in: the hop lands before the plane would move this step, so at 0 it would stall a step.)
  s.mode = "cutscene"; s.curly.on = "plane";
  s.cutscene = {
    name: "joyride", by: "joyride", n: 1, t: STEP, seq: { ...SEQ, duration: T.cutFly + T.cutExit }, seated: false, // (its length as ?tune has it)
    pts: [P0, P1, P2, ...ahead, ...SEQ.over.map(P), C2, J], exit: [J, ...SEQ.exit.map((e) => add(J, P(e)))],
    jumpFrom: null, landed: false, v0: v3((dir.x * (FROM - TO)) / T.planePeriod, 0, (dir.z * (FROM - TO)) / T.planePeriod), night: s.night, reduce: s.view.reduce,
  };
  s.features.joyride = { done: false };
}

// Each path's curve, made once (keyed by the path itself: no new key string every step).
const curves = new WeakMap<V3[], Curve>();
function curve(kind: "turn" | "exit", pts: V3[]) {
  let c = curves.get(pts);
  if (!c) curves.set(pts, (c = kind === "turn" ? catmullRom(pts) : bezier(pts[0], pts[1], pts[2], pts[3])));
  return c;
}
// Its bank on the path: into the turn, up to 0.6 rad, leaning off that limit softly (a hard
// limit stopped a swinging bank dead). The turn is measured over a stretch either side of u (0.08
// of the path), so a sudden bend can't snap the wings over (over 0.02 ahead, it did, 10 degrees a step).
const bank = (turn: number) => 0.6 * Math.tanh(turn * 3.75);
function bankAt(c: Curve, u: number) {
  const tA = tangentAt(c, Math.max(0, u - 0.04)), tB = tangentAt(c, Math.min(1, u + 0.04)), d = Math.atan2(tB.z, -tB.x) - Math.atan2(tA.z, -tA.x);
  return bank(Math.atan2(Math.sin(d), Math.cos(d)));
}
// The plane's pose at ride time t: where it is (with any trick), the path alone (base: the camera
// follows that, so the tricks play out in view), heading, bank and climb.
export function cutPose(cut: NonNullable<State["cutscene"]>, t: number) {
  const onTurn = t < T.cutFly, ts = (t * 5.8) / T.cutFly;
  const c = onTurn ? curve("turn", cut.pts) : curve("exit", cut.exit);
  const u = onTurn ? values(SEQ, ts).u : Math.min(1, (t - T.cutFly) / T.cutExit);
  // Off the mark it carries on along its line at its own speed, easing onto the ride's path over
  // rideIn (it jumped from 0.83 to 2.5 units/s); its bank and climb ease in over the same time
  // (they snapped 15 degrees in a step). Not with Reduce Motion: no tilting. Climbing away after the
  // drop-off its wings settle level (a bank there swung one way and back).
  const k0 = smooth(t / T.rideIn), p = lerp(add(cut.pts[0], cut.v0, t), pointAt(c, u), k0), tA = tangentAt(c, u), yaw = Math.atan2(tA.z, -tA.x);
  let roll = cut.reduce || !onTurn ? 0 : k0 * bankAt(c, u), pitch = -k0 * Math.atan2(tA.y, Math.hypot(tA.x, tA.z));
  const base = { ...p };
  if (onTurn && !cut.reduce) {
    const fl = Math.hypot(tA.x, tA.z) || 1, fwd = v3(tA.x / fl, 0, tA.z / fl), side = v3(fwd.z, 0, -fwd.x);
    const lk = (ts - SEQ.tricks[0].from) / T.loopTime; // (the loop: its length is loopTime)
    if (lk > 0 && lk < 1) {
      const a = smooth(lk) * Math.PI * 2;
      Object.assign(p, add(add(p, fwd, SEQ.loopRadius * Math.sin(a)), UP, SEQ.loopRadius * (1 - Math.cos(a))));
      pitch -= a; // (negative pitch is nose up)
    }
    const bk = trick(SEQ, "roll", ts);
    if (bk > 0 && bk < 1) {
      // A whole turn about its nose, the way its bank is swinging (so the two don't cancel).
      const w = SEQ.tricks.find((x) => x.kind === "roll")!, at = (s: number) => bankAt(c, values(SEQ, s).u);
      const a = smooth(bk) * Math.PI * 2 * (at(w.to) >= at(w.from) ? 1 : -1);
      roll += a;
      Object.assign(p, add(add(p, UP, SEQ.rollCorkscrew * (1 - Math.cos(a))), side, SEQ.rollCorkscrew * Math.sin(a)));
    }
    const wk = trick(SEQ, "wave", ts);
    if (wk > 0 && wk < 1) roll += Math.sin(wk * Math.PI * 2 * SEQ.waveWaggles) * SEQ.waveRoll * Math.sin(wk * Math.PI);
  }
  return { p, base, yaw, roll, pitch, ride: onTurn ? values(SEQ, ts).ride : 0 };
}
// A point on the plane (its own model units) at this pose, in island space.
export const onPlane = (pose: { p: V3; yaw: number; roll: number; pitch: number }, model: V3) =>
  add(rotate(v3(model.x * planeScale(), model.y * planeScale(), model.z * planeScale()), quatYZX(pose.roll, pose.yaw, pose.pitch)), pose.p);

// The joyride's sky, placed from a fixed seed: puffs of cloud on the path by day (between the
// tricks), stars round it by night, a few close enough to fly past, and shooting stars.
export function skyFor(cut: NonNullable<State["cutscene"]>) {
  const r = rng(SEQ.skySeed), path = curve("turn", cut.pts), puffs: (V3 & { r: number; spin: number })[] = [];
  const stars: (V3 & { size: number; rate: number; phase: number })[] = [], streaks: { at: number; from: V3; dir: V3 }[] = [];
  if (!cut.night) {
    for (const t of SEQ.puffTimes) {
      const u = values(SEQ, t).u, at = pointAt(path, u);
      const p = add(at, v3((r() - 0.5) * 0.5, (r() - 0.5) * 0.3, (r() - 0.5) * 0.5));
      puffs.push({ ...p, r: (0.42 + r() * 0.2) * 1.3, spin: r() * Math.PI });
    }
  } else {
    for (let i = 0; i < SEQ.stars; i++) {
      const u = 0.2 + r() * 0.6, d = 0.35 + r() * r() * 2.4;
      const sd = v3(r() - 0.5, r() - 0.3, r() - 0.5), l = Math.hypot(sd.x, sd.y, sd.z) || 1;
      stars.push({ ...add(pointAt(path, u), sd, d / l), size: 0.025 + r() * 0.045, rate: 3 + r() * 6, phase: r() * 6.3 });
    }
    for (let i = 0; i < SEQ.shootingStars; i++) {
      const at = 1.2 + i * 1.1, u = Math.min(0.9, at / T.cutFly + 0.06);
      const from = add(pointAt(path, u), v3((r() - 0.5) * 3, 1 + r() * 1.5, (r() - 0.5) * 3));
      const d = v3(r() - 0.5, -0.4 - r() * 0.3, r() - 0.5), l = Math.hypot(d.x, d.y, d.z) || 1;
      streaks.push({ at, from, dir: v3(d.x / l, d.y / l, d.z / l) });
    }
  }
  return { puffs, stars, streaks };
}

export const joyride: Feature = {
  id: "joyride",
  step(s, ctx) {
    const cut = s.cutscene;
    if (!cut || cut.name !== "joyride") return;
    const c = s.curly, t = cut.t, raw = cutPose(cut, t);
    // The plane turns towards the ride's pose through a critically damped spring (rideSpring),
    // each angle the short way round, from how it was flying at the catch: no snap where the
    // ride's curves meet, no quick wobbles, and he's built from the plane as drawn.
    const f = (cut.f ??= { r: s.plane.roll, p: s.plane.pitch, y: s.plane.yaw, vr: 0, vp: 0, vy: 0 }), w = T.rideSpring;
    for (const [k, v, to] of [["r", "vr", raw.roll], ["p", "vp", raw.pitch], ["y", "vy", raw.yaw]] as const) {
      f[v] += (w * w * wrap(to - f[k]) - 2 * w * f[v]) * STEP; f[k] += f[v] * STEP;
    }
    const pose = { ...raw, roll: f.r, pitch: f.p, yaw: f.y };
    Object.assign(s.plane, { x: pose.p.x, y: pose.p.y, z: pose.p.z, yaw: pose.yaw, roll: pose.roll, pitch: pose.pitch, scale: T.planeScale, q: quatYZX(pose.roll, pose.yaw, pose.pitch) });
    cut.pathYaw = pose.yaw;
    cut.base = pose.base; cut.ride = pose.ride;
    cut.seated = t >= 0.45 && t < T.cutFly;
    if (t < T.cutFly) {
      const v = values(SEQ, (t * 5.8) / T.cutFly), k = v.scramble;
      const seat = lerp(PSEAT, COCKPIT, k);
      seat.y += 4 * 0.09 * k * (1 - k);
      Object.assign(c, onPlane(pose, seat));
      c.yaw = pose.yaw - Math.PI / 2;
      c.sitWhere = "cockpit"; c.sitK = v.sit;
    } else if (!cut.landed) {
      c.sitK = Math.max(0, c.sitK - STEP / 0.15); // up out of the cockpit for the jump
      c.on = "ground";
      if (!cut.jumpFrom) cut.jumpFrom = v3(c.x, c.y, c.z);
      const k = Math.min(1, (t - T.cutFly) / T.cutJump), L = ctx.island.dropSpot;
      const p = lerp(cut.jumpFrom, L, k);
      c.x = p.x; c.z = p.z; c.y = p.y + 4 * SEQ.jumpArc * k * (1 - k);
      c.yaw = turnTo(c.yaw, Math.atan2(L.x - cut.jumpFrom.x, L.z - cut.jumpFrom.z), T.turnRate * STEP);
      if (k >= 1) { cut.landed = true; c.squash = 1; c.sitK = 0; s.last = { x: c.x, z: c.z, on: "ground" }; }
    } else if (s.mode === "cutscene" && c.squash <= 0) s.mode = "idle"; // control comes back
    if (t >= T.cutFly + T.cutExit) {
      // The plane's climbed away: back onto its line without a jump (plane.ts), from here.
      // (Its velocity over the exit's last step: the ride can end a step after the exit does, and
      // a step at its end measured none, so the plane stalled and swung round to rejoin.)
      const prev = cutPose(cut, T.cutFly + T.cutExit - STEP).p, I = ctx.island;
      // Onto its line where it'll be level with the plane at the blend's end, never near the
      // line's end (it would wrap back to the start mid-blend, a jump).
      const ahead = along(I, add(pose.p, sub(pose.p, prev), T.planeBlend / STEP));
      const ph = Math.max(T.planeBlend / T.planePeriod + 0.01, Math.min(0.6, (FROM - ahead) / (FROM - TO)));
      s.plane.t = ph * T.planePeriod - T.planeBlend;
      s.features.plane.yawW = pose.yaw + s.islandAngle; // (its heading now, for the rejoin to turn from)
      s.features.plane.rejoin = { t: 0, p: pose.p, v: v3((pose.p.x - prev.x) / STEP, (pose.p.y - prev.y) / STEP, (pose.p.z - prev.z) / STEP), roll: wrap(pose.roll), pitch: wrap(pose.pitch) }; // (less any whole turns: the loop and roll)
      s.features.joyride.done = true;
      if (s.mode === "cutscene") s.mode = "idle";
      s.cutscene = null;
    }
  },
};
