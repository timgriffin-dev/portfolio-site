// The bench: he starts sat on it (where the garden had him), hops off towards the path as play
// starts and strolls on to a path stone; landing on it in play he sits and watches; on "done
// wandering" he finishes what he's doing, walks back (at 1.6x), hops up from the path side and
// sits, and play ends once the camera and plane are home. No way back on foot: the birds.
import { startRescue } from "./rescue.ts";
import { face, next, plan, startHop } from "./hop.ts";
import { STEP, type Feature, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

const OFF_AT = 0.3; // s into play he hops off
export const sat = (s: State) => s.curly.on === "bench" && s.curly.sitK >= 1 && !s.hop;

export const bench: Feature = {
  id: "bench",
  command(s, cmd) {
    if (cmd.kind !== "leave") return false;
    if (s.leave || s.mode === "done") return true;
    const p = s.features.plane;
    s.leave = {
      t: 0, rate: s.enter.turn, turn: 0, ref: p.gardenT + T.planeBlend, returning: false,
      p: { ...p.prev }, v: { ...p.vel }, roll: s.plane.roll, pitch: s.plane.pitch, scale: s.plane.scale, look: { ...s.view.look }, ydp: [...s.view.ydp],
    };
    s.queue = []; s.path = []; s.pending = null; s.follow.held = false; s.follow.on = false;
    if (s.mode === "walk") s.mode = "idle";
    return true;
  },
  step(s, ctx) {
    const c = s.curly, I = ctx.island, L = s.leave;
    // Off the bench: a small hop down towards the path as the camera comes in.
    if (!s.hoppedOff && s.t >= OFF_AT && !L) { s.hoppedOff = s.offHop = true; startHop(s, ctx, { kind: "ground", x: I.benchHop.x, z: I.benchHop.z }, 0.3); }
    if (s.offHop) c.sitK = Math.max(0, c.sitK - STEP / 0.25);
    if (L) {
      L.t += STEP;
      // Once whatever he's in the middle of is over (a ride, a fall, a hop), back to the bench.
      if (!L.returning && (["idle", "sit", "intro"].includes(s.mode) || (s.mode === "walk" && !s.path.length))) {
        L.returning = true;
        if (c.on !== "bench") {
          s.queue = plan(s, ctx, { kind: "platform", name: "bench" }); s.path = [];
          if (s.queue.length) next(s, ctx);
          else { s.last = { x: I.bench.x, z: I.bench.z, on: "bench" }; startRescue(s, ctx); }
        }
      }
      if (L.returning && c.on === "bench" && !s.hop && ["idle", "sit", "leaving", "intro"].includes(s.mode)) {
        c.sitWhere = "bench"; c.sitK = Math.min(1, c.sitK + STEP / 0.4); face(s, I.bench.facing);
        s.mode = L.t >= Math.max(T.leaveTime, T.planeBlend) && c.sitK >= 1 ? "done" : "leaving";
      }
      return;
    }
    // Sat on the bench in play he watches; anything that moves him on stands him up, quickly.
    if (s.hoppedOff && !s.offHop && s.mode !== "cutscene" && !s.hop?.sit) {
      if (c.on === "bench" && ["idle", "sit"].includes(s.mode)) {
        c.sitWhere = "bench"; c.sitK = Math.min(1, c.sitK + STEP / 0.4); face(s, I.bench.facing);
        if (c.sitK >= 1) s.mode = "sit";
      } else if (c.sitWhere === "bench") c.sitK = Math.max(0, c.sitK - STEP / 0.12);
    }
  },
};
