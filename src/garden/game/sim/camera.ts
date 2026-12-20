// The island's turn and the camera. Play eases the island's slow turn to a stop over turnStop
// (and back up on leaving); the camera eases from the garden's own view to the play view over
// introTime (orbited viewTurn, so the plane passes beside the tree), follows him from camDist at
// camPitch, swings in front of him on the bench, comes closer and lower through the joyride,
// and eases back to the garden's view over leaveTime.
import { add, lerp, len, smooth, sub, toIsland, toWorld, v3, wrap, type V3 } from "./math.ts";
import { STEP, type Avoid, type Ctx, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

const BENCH_VIEW = 0.7; // rad off straight in front of him

export function stepTurn(s: State) {
  const e = s.enter, t = Math.min(s.t, T.turnStop), v = s.view, L = s.leave;
  v.turnExtra += v.turnRun * STEP;
  let rate = e.turn * (1 - t / T.turnStop) + v.turnRun;
  if (L) { const r = L.rate * smooth(L.t / T.leaveTime); L.turn += r * STEP; rate += r; }
  s.islandAngle = e.angle + e.turn * (t - (t * t) / (2 * T.turnStop)) + v.turnExtra + (L ? L.turn : 0);
  s.islandTurn = rate;
  s.intro = Math.min(1, s.intro + STEP / T.introTime);
  if (s.mode === "intro" && s.intro >= 1) s.mode = "idle";
}

export function stepCamera(s: State, ctx: Ctx) {
  const e = s.enter, v = s.view, c = s.curly, I = ctx.island, a = s.islandAngle;
  const stopAngle = e.angle + (e.turn * T.turnStop) / 2;
  const viewYaw = wrap(stopAngle - (T.viewTurn * Math.PI) / 180 + I.planeLine.rot);
  // The garden's own camera as distance, pitch and yaw round what it looks at.
  const o = v3(e.camera.x - e.look.x, e.camera.y - e.look.y, e.camera.z - e.look.z), gd = Math.hypot(o.x, o.y, o.z);
  const garden = { d: gd, p: Math.asin(o.y / gd), y: Math.atan2(o.x, o.z) };
  const cut = s.cutscene?.name === "joyride" && s.cutscene.t < T.cutFly ? s.cutscene : null;
  const ride = cut?.ride ?? 0;
  const dist = T.camDist * (v.phone ? 1.2 : 1) * (1 - 0.3 * ride), pitch = (T.camPitch * (1 - 0.85 * ride) * Math.PI) / 180;
  const goal = toWorld(cut?.base ? v3(cut.base.x, cut.base.y + 0.3, cut.base.z) : v3(c.x, c.y + 0.3, c.z), a);
  let d = dist, p = pitch, y = viewYaw + 0.75 * ride;
  // Sat on the bench (or heading there), it swings round in front of him, a little to one side.
  const toBench = (s.hop?.sit ?? false) || s.queue.some((q) => q.kind === "hop" && q.t.kind === "platform" && q.t.name === "bench");
  const onBench = !s.leave && s.hoppedOff && (toBench || (c.on === "bench" && c.sitWhere === "bench" && ["idle", "sit"].includes(s.mode)));
  v.benchView += ((onBench ? 1 : 0) - v.benchView) * (1 - Math.exp(-1.6 * STEP));
  if (v.benchView > 1e-3) y += wrap(a + I.bench.facing + BENCH_VIEW - y) * smooth(v.benchView);
  // Up the hop tree (and through the hop for the plane), it eases out a little, so the plane's
  // approach and he are both comfortably in view; back in once he's off it (or on the plane).
  v.treeView = Math.max(0, Math.min(1, v.treeView + (c.on === "hop tree" ? STEP : -STEP) / T.treeEase));
  d *= 1 + T.treeZoom * smooth(v.treeView);
  if (s.intro < 1 || s.leave) {
    const k = s.leave ? 1 - Math.min(1, s.leave.t / T.leaveTime) : s.intro, b = smooth(k);
    v.look = lerp(e.look, s.leave ? s.leave.look : goal, b);
    // (Leaving, from wherever the play view was: on the bench, mid-ride.)
    const [ty, td, tp] = s.leave ? s.leave.ydp : [viewYaw, dist, pitch];
    d = garden.d + (td - garden.d) * b; p = garden.p + (tp - garden.p) * b; y = garden.y + (ty - garden.y) * b;
  } else v.look = lerp(v.look, goal, 1 - Math.exp(-T.camEase * (1 + ride) * STEP));
  if (!s.leave) v.ydp = [y, d, p];
  v.world = v3(v.look.x + Math.sin(y) * Math.cos(p) * d, v.look.y + Math.sin(p) * d, v.look.z + Math.cos(y) * Math.cos(p) * d);
  s.camera = toIsland(v.world, a);
  // Keep the plane clear of the tagline: as it nears the words on screen, the picture slides
  // down (or up) a little, a lens shift, never losing him (render/view.ts applies it).
  const A = v.avoid, pl = s.features.plane;
  let want = 0;
  // (Not up the hop tree: there the picture is set for the plane's approach, below.)
  if (A && pl && !s.leave && v.treeView < 0.01) {
    const me = ndc(A, v.world, v.look, toWorld(v3(c.x, c.y, c.z), a));
    // (Where it is and where it'll be over the next second, near the words or about to be.)
    const seen = [0, 0.25, 0.5, 0.75, 1].map((k) => ndc(A, v.world, v.look, add(pl.prev, pl.vel, k))).filter((q) => q && q.x > A.x0 - 2.5 * A.mx && q.x < A.x1 + 2.5 * A.mx);
    // Above the words (the picture slides up: shift < 0) or below them (shift > 0): the least
    // shift that clears every sample, keeping to the side it chose while the plane's near (a
    // change of side would drag it across), and keeping him in view.
    if (seen.length) {
      const up = Math.min(0, ...seen.map((q) => q!.y - A.y1 - A.my - 0.01)), down = Math.max(0, ...seen.map((q) => q!.y - A.y0 + A.my + 0.01));
      const ok = (k: number) => !me || (me.y - k > -0.85 && me.y - k < 0.75);
      const side = v.shift < -1e-3 ? up : v.shift > 1e-3 ? down : Math.abs(up) <= Math.abs(down) ? up : down;
      want = Math.max(-T.shiftMax, Math.min(T.shiftMax, ok(side) ? side : side === up ? down : up));
    }
  }
  // Up the hop tree on a phone, the picture slides down by treeShift, so he stands about 60% down
  // the canvas and the plane comes in well below the tagline (at 47% it crowded the top).
  if (v.phone) want += T.treeShift * smooth(v.treeView);
  v.shift += (want - v.shift) * (1 - Math.exp(-T.shiftEase * STEP));
}
// Where a world point shows on screen (normalised, y up), or null behind the camera.
function ndc(A: Avoid, eye: V3, at: V3, p: V3) {
  const f = sub(at, eye), fl = len(f), fw = v3(f.x / fl, f.y / fl, f.z / fl);
  const r = v3(-fw.z, 0, fw.x), rl = len(r), rt = v3(r.x / rl, 0, r.z / rl);
  const up = v3(rt.y * fw.z - rt.z * fw.y, rt.z * fw.x - rt.x * fw.z, rt.x * fw.y - rt.y * fw.x);
  const d = sub(p, eye), z = d.x * fw.x + d.y * fw.y + d.z * fw.z, t = Math.tan((A.fov * Math.PI) / 360);
  return z <= 0.1 ? null : { x: (d.x * rt.x + d.z * rt.z) / z / (t * A.aspect), y: (d.x * up.x + d.y * up.y + d.z * up.z) / z / t };
}
