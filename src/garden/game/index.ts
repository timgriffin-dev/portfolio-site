// The game's entry (its own chunk, loaded on "have a wander" or an idle prefetch): starts and
// ends play, runs the sim at a fixed 60 Hz from the page's frames (an accumulator, each frame
// capped at 0.1 s, nothing while the tab is hidden), draws the latest state once per frame, and
// wires input, the garden, the page's events and the ?eval hooks.
import type { Camera, InstancedMesh, Material, Mesh, Object3D, Scene, Vector3 } from "three";
import { lamp, type Curly } from "../curly";
import { gardenPlaneAt } from "../plane-path.ts";
import { fromLayout } from "./island-data.ts";
import { keys } from "./input/keys.ts";
import { pointer } from "./input/pointer.ts";
import { createView } from "./render/view.ts";
import { createSim, type Command } from "./sim/index.ts";
import { TUNING as T } from "./sim/tuning.ts";

export type Garden = {
  scene: Scene; island: Object3D; camera: Camera & { aspect: number }; canvas: HTMLCanvasElement; el: HTMLElement; render(): void;
  land: Mesh; details: Mesh; sheep: InstancedMesh; chickens: InstancedMesh; plants: Mesh[]; plane: { mesh: Mesh; hit: Mesh }; material: Material;
  clouds: { mesh: Mesh; grab(at: Vector3): void; pull(by: Vector3): void; release(): void }[]; curly: Curly; testing: boolean; reduce: boolean;
  night(): number; setNight(on: boolean): void; toggleTime(): void; orb(): Object3D; layout(): any;
  getAngle(): number; setAngle(a: number): void; turnSpeed(): number; gardenPlaneTime(): number;
  exit(o: { planeTime: number; turning: boolean }): void;
};
export const SAVE_KEY = "garden-tune";

export function start(g: Garden) {
  const params = new URLSearchParams(location.search), evals = params.has("eval");
  // Anything tuned in ?tune on this browser (only what was changed is saved).
  try { Object.assign(T, JSON.parse(localStorage.getItem(SAVE_KEY) || "{}")); } catch { /* private mode */ }
  const island = fromLayout(g.layout()), phone = g.camera.aspect < 1;
  const view = createView(g, island);
  const started = view.world();
  // From the garden as it is (seamless), or for testing (?play) from a fixed garden.
  const cam = view.cameraNow();
  const fromGarden = () => {
    const clock = g.gardenPlaneTime(), p = gardenPlaneAt(clock), m = g.plane.mesh.position;
    return { angle: g.getAngle(), turn: g.turnSpeed(), clock, ...cam, planeOff: { x: m.x - p.x, y: m.y - p.y, z: m.z - p.z } };
  };
  // The tagline's box on screen, for the camera to keep the plane clear of (48 px round it):
  // phones only (upright), measured again if the screen turns or resizes.
  const measure = () => {
    const r = g.canvas.getBoundingClientRect(), b = document.querySelector(".tagline button")?.getBoundingClientRect();
    return b && r.width < r.height ? { // (the game runs only with the canvas showing, so never 0 wide)
      x0: ((b.left - r.left) / r.width) * 2 - 1, x1: ((b.right - r.left) / r.width) * 2 - 1, y0: 1 - ((b.bottom - r.top) / r.height) * 2, y1: 1 - ((b.top - r.top) / r.height) * 2,
      mx: 96 / r.width, my: 96 / r.height, aspect: r.width / r.height, fov: (g.camera as unknown as { fov: number }).fov,
    } : null;
  };
  const avoid = measure(), remeasure = () => (s().view.avoid = measure());
  addEventListener("resize", remeasure);
  setTimeout(remeasure, 1200); // (again once "have a wander" has morphed into the wider "done wandering")
  const options = (garden: boolean) => ({ avoid, phone, reduce: g.reduce, night: g.night() > 0.5, enter: garden ? fromGarden() : cam });
  let sim = createSim(island, options(!g.testing));
  let queue: Command[] = [], acc = 0, stopped = false, said = false, flips = 0, poked: object | null = null;
  let frozen = !!(window as any).__gameFrozen || (g.testing && evals);
  const send = (c: Command) => { if (!stopped) queue.push(c); };
  const s = () => sim.state;

  function stepOnce() {
    g.island.updateMatrixWorld();
    sim.step(queue.splice(0), { clouds: g.clouds.map(({ mesh: { position: p } }) => ({ x: p.x, y: p.y, z: p.z })) });
    const st = s();
    lamp.gain = T.lampGain; lamp.reach = T.lampReach;
    g.setAngle(st.islandAngle);
    // What the sim asked of the garden: the time of day, a cloud's wobble, the way out.
    for (; flips < st.nightFlips; flips++) g.toggleTime();
    if (st.rescue && st.rescue !== poked) {
      poked = st.rescue;
      // The cloud lets the birds out: the same tug and spring as when a visitor pulls one.
      const c = g.clouds[st.rescue.cloud];
      if (c) { c.grab(c.mesh.worldToLocal(c.mesh.position.clone())); c.pull(c.mesh.position.clone().set(0, -0.5, 0.3)); setTimeout(() => c.release(), 180); }
    }
    if (st.leave && !said) { said = true; dispatchEvent(new CustomEvent("garden:stopped")); } // the tagline turns back as it eases out
    if (st.mode === "done") stop();
  }
  function frame(dt: number, manual = false) {
    if (stopped || (frozen && !manual) || document.hidden) return 0;
    // A frame within 0.15 of a whole number of steps counts as exactly that many: frame times
    // wobble (an iPhone at 30 Hz gave 33.0-34.0 ms, 1.98-2.04 steps), and without this the frames
    // took 1 step, then 2, then 1: uneven motion (spec 020, Decisions). (Under 2.5 ms, over 400 Hz, a frame is 0.)
    const a = Math.min(dt, 0.1) * 60, w = Math.round(a);
    acc += Math.abs(a - w) < 0.15 ? w : a;
    let n = 0;
    while (acc >= 1 - 1e-6 && !stopped) { stepOnce(); acc -= 1; n++; }
    if (!stopped) view.draw(s());
    return n;
  }
  const input = [pointer(g, view, send, () => sim), keys(g, view, send, () => sim)];
  const leave = () => send({ kind: "leave" });
  addEventListener("garden:leave", leave);
  function stop() {
    if (stopped) return;
    stopped = true;
    for (const off of input) off();
    removeEventListener("garden:leave", leave);
    removeEventListener("resize", remeasure);
    view.stop();
    tune?.then((t) => t.remove());
    if (!said) dispatchEvent(new CustomEvent("garden:stopped"));
    const st = s();
    g.exit({ planeTime: st.features.plane.gardenT, turning: !!st.leave && st.leave.rate > 0 });
  }
  view.draw(s());
  dispatchEvent(new CustomEvent("garden:playing"));
  // ?tune (the tuning panel) and ?fps (the joyride's frame times on a phone): chunks of their own,
  // fetched only with either (tune.ts loads ?fps's).
  const tune = params.has("tune") || params.has("fps") ? import("./tune.ts").then((m) => m.panel(s)) : null;

  // The ?eval hooks (window.__game), a chunk of their own.
  if (evals) import("./eval.ts").then((m) => m.hooks({
    sim: () => sim, island, view, started, send, step: stepOnce, frame: (dt: number) => frame(dt, true), draw: () => view.draw(s()),
    freeze: (on: boolean) => { frozen = on; }, stopped: () => stopped, setNight: g.setNight,
    reset: () => { sim = createSim(island, options(false)); queue = []; acc = 0; flips = 0; view.draw(s()); },
  }));
  return { frame: (dt: number) => void frame(dt), stop, get leaving() { return !!s().leave; } };
}
