// E181 (spec 020): a throwaway feature, written only against the Feature interface the spec
// defines, to show a new feature is a new module plus one line in the registry. It stands in
// for what #67 (the night cat), #77 (moving animals) and the cloud rides and shapes will need:
// a moving platform, a moving blocker, a tap target in the sky, a night-only actor and a sequence.
// Plain, erasable TypeScript, so Node runs it as is.

type Any = any;

const SPIN = { name: "fixture-spin", duration: 0.5, tracks: [{ key: "spin", keys: [[0, 0], [0.5, 1]] }], events: [{ at: 0.25, name: "half" }] };

// Where things go: a raft 1.4 from the bench's hop-off spot (towards the island's middle), a
// blocker half way to a walk target beyond it, a star high over the middle, and a cat by the pond.
function spots(island: Any) {
  const b = island.benchHop;
  const len = Math.hypot(b.x, b.z) || 1;
  const ux = -b.x / len, uz = -b.z / len;
  return {
    raft: { x: b.x + ux * 1.4, z: b.z + uz * 1.4 },
    block: { x: b.x + ux * 1.4 + uz * 0.9, z: b.z + uz * 1.4 - ux * 0.9 },
    walkTo: { x: b.x + ux * 1.4 + uz * 1.8, z: b.z + uz * 1.4 - ux * 1.8 },
    cat: { x: island.pond.x + island.pond.r + 0.5, z: island.pond.z },
  };
}

export const fixtureFeature = {
  id: "fixture",
  init(ctx: Any) {
    ctx.state.features.fixture = { t: 0, claimed: 0, events: [] as string[], at: spots(ctx.island) };
  },
  command(state: Any, cmd: Any) {
    if (cmd.kind === "tap" && cmd.target === "fixture-star") { state.features.fixture.claimed++; return true; }
    if (cmd.kind === "fixture-play") { state.features.fixture.wantPlay = true; return true; }
    return false;
  },
  step(state: Any, ctx: Any) {
    const f = state.features.fixture;
    f.t += 1 / 60;
    if (f.wantPlay) { f.wantPlay = false; ctx.play(SPIN); }
  },
  event(state: Any, name: string) { state.features.fixture.events.push(name); },
  platforms(state: Any) {
    const f = state.features.fixture, wob = Math.sin(f.t * 0.8) * 0.15;
    return [{ name: "fixture-raft", kind: "raft", x: f.at.raft.x + wob, z: f.at.raft.z, top: 0.45, r: 0.45 }];
  },
  blockers(state: Any) {
    const f = state.features.fixture, wob = Math.sin(f.t * 0.6) * 0.1;
    return [{ x: f.at.block.x + wob, z: f.at.block.z, r: 0.35 }];
  },
  targets(state: Any) {
    return [{ name: "fixture-star", x: 0, y: 7, z: 0, r: 0.6 }];
  },
  actors(state: Any) {
    const f = state.features.fixture;
    return state.night ? [{ name: "fixture-cat", x: f.at.cat.x, y: 0, z: f.at.cat.z }] : [];
  },
};

// Runs the fixture with the game's own registry, and reports what worked.
export function run({ createSim, FEATURES, island, night }: Any) {
  const sim = createSim(island, { features: [...FEATURES, fixtureFeature], night });
  const steps = (n: number, cmds: Any[] = []) => { sim.step(cmds); for (let i = 1; i < n; i++) sim.step([]); };
  const s = () => sim.state;
  const idle = (max = 60 * 20) => { for (let i = 0; i < max; i++) { if (i > 2 && s().mode === "idle") return true; sim.step([]); } return false; };
  idle(60 * 15); // off the bench and the stroll
  let actorSeen = (s().actors ?? []).some((a: Any) => a.name === "fixture-cat");
  // A walk past the moving blocker: never inside it.
  const at = s().features.fixture.at;
  let hitBlock = false;
  sim.step([{ kind: "move", x: at.walkTo.x, z: at.walkTo.z }]);
  for (let i = 0; i < 60 * 15; i++) {
    const f = s().features.fixture, b = fixtureFeature.blockers(s())[0];
    if (Math.hypot(s().curly.x - b.x, s().curly.z - b.z) < b.r - 0.05) hitBlock = true;
    sim.step([]);
    if (i > 2 && s().mode === "idle") break;
    void f;
  }
  // Hop onto the moving raft.
  sim.step([{ kind: "hop", target: "fixture-raft" }]);
  let onRaft = false;
  for (let i = 0; i < 60 * 15 && !onRaft; i++) { sim.step([]); onRaft = s().curly.on === "fixture-raft"; }
  // A tap on the star in the sky, claimed by the fixture.
  steps(5, [{ kind: "tap", target: "fixture-star" }]);
  const claimed = s().features.fixture.claimed === 1;
  // A sequence, with its event.
  let played = false;
  sim.step([{ kind: "fixture-play" }]);
  for (let i = 0; i < 60; i++) { if (s().cutscene?.name === "fixture-spin") played = true; sim.step([]); }
  const evented = s().features.fixture.events.includes("half");
  actorSeen = actorSeen || (s().actors ?? []).some((a: Any) => a.name === "fixture-cat");
  return {
    checks: {
      "the walk went round the moving blocker": !hitBlock,
      "he hopped onto the moving platform": onRaft,
      "the sky tap target claimed its command": claimed,
      "the fixture's sequence played": played,
      "the sequence's event reached the feature": evented,
    },
    actorSeen,
  };
}
