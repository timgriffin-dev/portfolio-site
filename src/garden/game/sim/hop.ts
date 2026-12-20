// Getting where he's sent: turning a tap into walks and hops (plan), hopping (a straight line
// plus a parabola of height hopArc + |climb|/2, the prototype's; shorter hops take down to 60% of hopTime),
// landing, and falling when a hop for the plane misses.
import { groundY, nearestLand, cellAt, onIsland, type Platform } from "../island-data.ts";
import { findPath } from "./grid.ts";
import { lerp, turnTo, v3, type V3 } from "./math.ts";
import { catchFrom, seatAt } from "./plane.ts";
import { startJoyride } from "./joyride.ts";
import { startRescue } from "./rescue.ts";
import { STEP, type Act, type Ctx, type Feature, type State, type Target } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

export const grounded = (on: string) => on === "ground" || on === "water";
export const platformNamed = (ctx: Ctx, name: string) => ctx.platforms().find((p) => p.name === name);
export const hopDur = (d: number) => T.hopTime * (0.6 + 0.4 * Math.min(1, d / T.hopMaxDist));
export const face = (s: State, yaw: number, k = T.turnRate * STEP) => { s.curly.yaw = turnTo(s.curly.yaw, yaw, k); };

// "Go to that": walks and hops from where he is now.
export function plan(s: State, ctx: Ctx, t: Target): Act[] {
  const c = s.curly, I = ctx.island;
  if (t.kind === "plane" || c.on === "plane") return [{ kind: "hop", t }];
  if (grounded(c.on)) {
    if (t.kind === "ground") return [{ kind: "walk", x: t.x, z: t.z }];
    const p = platformNamed(ctx, t.name);
    // Never a tree from the grass (each hop is tapped: a bush first, then the tree).
    if (!p || p.kind === "tree") return [];
    // A launch spot beside it, close and low enough to hop from (onto the bench from its path
    // end, never over its back).
    const spot = p.name === "bench" ? I.benchHop : nearestLand(I, c.x, c.z, (x, z) => {
      const d = Math.hypot(x - p.x, z - p.z);
      return d > p.r + 0.15 && d < Math.min(T.hopMaxDist, p.r + 0.75) && p.top - groundY(I, x, z) <= T.hopMaxUp;
    });
    if (!spot) return [];
    return [{ kind: "walk", x: spot.x, z: spot.z }, { kind: "hop", t }];
  }
  // On a platform.
  const q = platformNamed(ctx, c.on);
  if (!q) return [];
  if (t.kind === "platform") {
    if (t.name === q.name) return [];
    const p = platformNamed(ctx, t.name);
    if (!p) return [];
    if (Math.hypot(p.x - q.x, p.z - q.z) <= T.hopMaxDist && p.top - q.top <= T.hopMaxUp) return [{ kind: "hop", t }];
  } else if (Math.hypot(t.x - q.x, t.z - q.z) <= T.hopMaxDist && cellAt(I, t.x, t.z) === ".") return [{ kind: "hop", t }];
  // Hop down on the side facing where he's going, then carry on from the ground.
  const to = t.kind === "ground" ? t : platformNamed(ctx, t.name)!;
  const l = Math.hypot(to.x - q.x, to.z - q.z) || 1;
  const down = nearestLand(I, q.x + ((to.x - q.x) / l) * (q.r + 0.5), q.z + ((to.z - q.z) / l) * (q.r + 0.5), (x, z) => Math.hypot(x - q.x, z - q.z) <= T.hopMaxDist);
  return down ? [{ kind: "hop", t: { kind: "ground", x: down.x, z: down.z } }, { kind: "plan", t }] : [];
}

// A new target: mid-hop (or mid-fall) it waits until he lands.
export function go(s: State, ctx: Ctx, t: Target) {
  if (s.mode === "hop" || s.mode === "fall") { s.pending = t; return; }
  s.queue = plan(s, ctx, t);
  s.path = [];
  next(s, ctx);
}
export function next(s: State, ctx: Ctx) {
  const a = s.queue.shift();
  if (!a) { s.mode = s.curly.on === "bench" && s.curly.sitK >= 1 ? (s.leave ? "leaving" : "sit") : "idle"; return; }
  if (a.kind === "plan") { s.queue = [...plan(s, ctx, a.t), ...s.queue]; return next(s, ctx); }
  if (a.kind === "walk") {
    const p = findPath(ctx.island, s.curly.x, s.curly.z, a.x, a.z, ctx.blockers());
    if (!p) { s.readout = "nopath"; s.queue = []; s.mode = "idle"; return; }
    s.path = p; s.mode = "walk";
    return;
  }
  startHop(s, ctx, a.t, a.arc);
}

export function startHop(s: State, ctx: Ctx, t: Target, arc?: number) {
  const c = s.curly, from = v3(c.x, c.y, c.z);
  let to: V3, miss = false, dur: number;
  if (t.kind === "plane") {
    const k = catchFrom(s, ctx, from);
    to = k.to;
    dur = k.dur;
    if (k.why) {
      // Falls short: lunges most of the way, below the seat.
      miss = true;
      to = lerp(to, from, 0.25); to.y = Math.min(from.y, to.y) - 0.45;
      s.readout = k.why;
    } else s.readout = "caught " + k.err.toFixed(2);
  } else {
    if (t.kind === "ground") to = v3(t.x, groundY(ctx.island, t.x, t.z), t.z);
    else { const p = platformNamed(ctx, t.name)!; to = v3(p.x, p.top, p.z); }
    dur = hopDur(Math.hypot(to.x - from.x, to.z - from.z));
    if (c.on === "plane" && Math.hypot(to.x - from.x, to.z - from.z) > T.hopMaxDist * 1.3) {
      miss = true; to = lerp(to, from, 0.35); to.y = from.y - 0.6; s.readout = "offfar";
    }
  }
  // (The prototype's arc, signed off: hopArc plus half the climb or drop, over the straight line.)
  const h = arc ?? T.hopArc + Math.abs(to.y - from.y) / 2;
  // (Still on what he hopped from until he lands.)
  s.hop = { from, to, dur, t: 0, target: t, miss, h, sit: t.kind === "platform" && t.name === "bench" };
  s.mode = "hop";
}

export function land(s: State, ctx: Ctx, on: string) {
  const c = s.curly, I = ctx.island;
  c.on = on; s.hop = null; s.vel = v3();
  if (s.offHop && on === "ground") {
    // Down off the bench with a squash, then the stroll (unless a tap already sent him on).
    s.offHop = false; c.sitK = 0; c.squash = 1;
    if (!s.pending && !s.queue.length) s.queue = [{ kind: "walk", x: I.stroll.x, z: I.stroll.z }];
  }
  if (on === "ground") {
    if (cellAt(I, c.x, c.z) !== ".") { const w = nearestLand(I, c.x, c.z); if (w) { c.x = w.x; c.z = w.z; } }
    c.y = groundY(I, c.x, c.z); s.last = { x: c.x, z: c.z, on: "ground" };
  } else if (on === "plane") { s.pending = null; s.queue = []; startJoyride(s, ctx); return; }
  else {
    const p = platformNamed(ctx, on)!;
    c.x = p.x; c.y = p.top; c.z = p.z; s.last = { x: p.x, z: p.z, on };
    if (on === "bench") { c.sitK = 1; c.sitWhere = "bench"; c.yaw = I.bench.facing; } // sat, facing the pond
  }
  if (s.pending) { const p = s.pending; s.pending = null; s.queue = []; s.mode = "idle"; go(s, ctx, p); return; }
  next(s, ctx);
}

export const hop: Feature = {
  id: "hop",
  command(s, cmd, ctx) {
    if (cmd.kind === "focus") { s.focus = cmd.target ?? null; return true; } // keyboard play's target
    if (cmd.kind !== "hop") return false;
    go(s, ctx, { kind: "platform", name: cmd.target });
    return true;
  },
  step(s, ctx) {
    const c = s.curly;
    // Stood on a platform that moves (a feature's), he moves with it.
    const on = !s.hop && s.mode !== "fall" && s.mode !== "cutscene" ? platformNamed(ctx, c.on) : undefined;
    if (on) { c.x = on.x; c.z = on.z; c.y = on.top; }
    if (s.mode === "hop" && s.hop) {
      const h = s.hop;
      h.t += STEP;
      const k = Math.min(1, h.t / h.dur);
      if (h.target.kind === "plane" && !h.miss) h.to = seatAt(s, ctx, s.plane.t + (h.dur - h.t));
      if (h.target.kind === "platform") { const p = platformNamed(ctx, h.target.name); if (p) { h.to.x = p.x; h.to.z = p.z; } } // it may move
      const p = lerp(h.from, h.to, k);
      c.x = p.x; c.z = p.z; c.y = p.y + 4 * h.h * k * (1 - k);
      if (h.sit) { c.sitK = k; face(s, ctx.island.bench.facing); } // he twists round to sit as he lands
      else face(s, Math.atan2(h.to.x - h.from.x, h.to.z - h.from.z));
      if (k >= 1) {
        if (h.miss) {
          s.vel = v3((h.to.x - h.from.x) / h.dur, (h.to.y - h.from.y - 4 * h.h) / h.dur, (h.to.z - h.from.z) / h.dur);
          s.hop = null; startFall(s);
        } else land(s, ctx, h.target.kind === "plane" ? "plane" : h.target.kind === "platform" ? h.target.name : "ground");
      }
    } else if (s.mode === "fall") {
      const prevY = c.y;
      s.vel.y -= T.gravity * STEP;
      c.x += s.vel.x * STEP; c.y += s.vel.y * STEP; c.z += s.vel.z * STEP;
      const p = ctx.platforms().find((q: Platform) => Math.hypot(c.x - q.x, c.z - q.z) < q.r + 0.1 && prevY >= q.top && c.y <= q.top);
      if (p) land(s, ctx, p.name);
      else if (onIsland(c.x, c.z, 0.05) && c.y <= groundY(ctx.island, c.x, c.z)) land(s, ctx, "ground");
      else if (c.y < s.fallFrom - T.rescueDrop) {
        // (Held at exactly rescueDrop below where he fell from, the moment the birds come.)
        const back = (s.fallFrom - T.rescueDrop - c.y) / Math.max(1e-9, prevY - c.y);
        c.x -= s.vel.x * STEP * back; c.z -= s.vel.z * STEP * back; c.y = s.fallFrom - T.rescueDrop;
        startRescue(s, ctx);
      }
    }
  },
};
export function startFall(s: State) { s.mode = "fall"; s.curly.on = "ground"; s.fallFrom = s.curly.y; }
