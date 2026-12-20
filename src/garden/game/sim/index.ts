// The game as a pure simulation: createSim(island) gives { state, step(commands) }, and each step
// advances exactly 1/60 s. No DOM, no renderer, no clocks, no Math.random: the same commands give
// the same states, in the browser and in Node.
import type { IslandData } from "../island-data.ts";
import { stepCamera, stepTurn } from "./camera.ts";
import { FEATURES } from "./features.ts";
import { v3 } from "./math.ts";
import { eventsAt, type Sequence } from "./sequence.ts";
import { STEP, type Command, type Ctx, type Enter, type Feature, type Options, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

export type { State, Command, Feature, Options };

// A sim started with nothing from the page starts from a fixed garden.
const DEFAULT_ENTER = (I: IslandData): Enter => ({ angle: I.angle, turn: 0, clock: 0, camera: v3(0, 10.2, 21.2), look: v3(0, -1.82, 0), planeOff: v3() });

function firstState(I: IslandData, o: Options): State {
  const enter = { ...DEFAULT_ENTER(I), ...o.enter };
  const seat = I.bench.seat;
  return {
    step: 0, t: 0, mode: "intro", locked: true, focus: null, readout: "",
    curly: { x: seat.x, y: I.bench.top, z: seat.z, yaw: I.bench.facing, speed: 0, on: "bench", sitK: 1, sitWhere: "bench", gait: { phase: 0, weight: 0 }, scale: [1, 1, 1], swimming: false, deep: false, squash: 0, carried: false },
    plane: { x: 0, y: 0, z: 0, q: [0, 0, 0, 1], yaw: 0, roll: 0, pitch: 0, scale: 1, t: 0 },
    camera: v3(),
    follow: { on: false, repaths: 0, held: false, x: 0, z: 0, at: 0, last: 0 },
    frog: { place: "pad", x: 0, y: 0, z: 0, hops: 0, heading: 0, queue: [], from: v3(), k: 0, wait: 0, away: 0 },
    birds: [], ripples: 0, rippleList: [], rescue: null, cutscene: null,
    islandAngle: enter.angle, islandTurn: enter.turn, night: !!o.night, nightFlips: 0, actors: [], features: {},
    queue: [], path: [], pending: null, last: { x: seat.x, z: seat.z, on: "bench" }, hop: null, vel: v3(), fallFrom: 0,
    ring: { x: 0, y: 0, z: 0, colour: "#ffffff", t: 1 },
    enter, intro: 0, hoppedOff: false, offHop: false, strolled: false, leave: null,
    view: { phone: !!o.phone, reduce: !!o.reduce, look: { ...enter.look }, world: { ...enter.camera }, benchView: 0, treeView: 0, turnRun: 0, turnExtra: 0, ydp: [0, 0, 0], shift: 0, avoid: o.avoid ?? null },
  };
}

// While these hold, a tap does nothing (the joyride is a treat: no skipping it).
const lockedNow = (s: State) => s.intro < 1 || s.mode === "cutscene" || s.mode === "rescue" || s.mode === "done" || !!s.leave;
const ALWAYS = new Set(["leave", "sun", "night", "release"]);

export function createSim(island: IslandData, opts: Options = {}) {
  const features: Feature[] = opts.features ?? FEATURES;
  const state: State = opts.state ?? firstState(island, opts);
  let current: Feature | null = null;
  const ctx: Ctx = {
    island,
    play(seq: Sequence) {
      state.cutscene = { name: seq.name, by: current?.id ?? "", n: 0, t: 0, seq: JSON.parse(JSON.stringify(seq)), seated: false };
    },
    platforms: () => [...island.platforms, ...features.flatMap((f) => f.platforms?.(state) ?? [])],
    blockers: () => features.flatMap((f) => f.blockers?.(state) ?? []),
    env: {},
  };
  if (!opts.state) {
    for (const f of features) f.init?.({ island, state, rng: () => 0.5 });
    stepCamera(state, ctx);
  }
  const byId = (id: string) => features.find((f) => f.id === id);
  return {
    state,
    features,
    ctx,
    // One fixed step. env: what the page knows that the sim can't (the garden's clouds, world space).
    step(commands: Command[] = [], env: Ctx["env"] = {}) {
      const s = state;
      ctx.env = env;
      s.step++;
      s.t = s.step * STEP;
      s.curly.squash = Math.max(0, s.curly.squash - STEP / T.squashTime);
      s.ring.t = Math.min(1, s.ring.t + STEP / T.ringTime);
      s.readout = s.readout && s.step % 240 === 0 ? "" : s.readout;
      stepTurn(s);
      const cut = s.cutscene;
      if (cut) {
        cut.n++; cut.t = cut.n * STEP;
        for (const name of eventsAt(cut.seq, cut.n)) { current = byId(cut.by) ?? null; current?.event?.(s, name, ctx); }
      }
      s.locked = lockedNow(s);
      for (const cmd of commands) {
        if (s.locked && !ALWAYS.has(cmd.kind)) continue;
        for (const f of features) { current = f; if (f.command?.(s, cmd, ctx)) break; }
      }
      for (const f of features) { current = f; f.step(s, ctx); }
      current = null;
      if (s.cutscene && s.cutscene.by !== "joyride" && s.cutscene.t >= s.cutscene.seq.duration - 1e-9) s.cutscene = null;
      const sq = s.curly.squash;
      s.curly.scale = [1 + sq * 0.22, 1 - sq * 0.3, 1 + sq * 0.22];
      s.actors = features.flatMap((f) => f.actors?.(s) ?? []);
      stepCamera(s, ctx);
      s.locked = lockedNow(s);
    },
    // Hop targets and the plane he can reach from where he stands, nearest first (keyboard play).
    targets() {
      return features.flatMap((f) => f.targets?.(state) ?? []);
    },
    byId,
  };
}
export type Sim = ReturnType<typeof createSim>;
