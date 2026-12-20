// Hooks for the evals on window.__garden, only with ?eval in the URL. Spec 020's hooks (Curly,
// shader programs, world positions, the plane's clock) are a chunk of their own (garden-eval.ts),
// so they cost the 3D chunk nothing.
import { Raycaster, Vector3, type Object3D, type Points } from "three";
import { toScreen } from "./screen";
import type { Garden, Plant } from "./state";

// What only scene.ts and input.ts know: the fireflies, a plant's place on screen, the pointer's
// counts, the layout and the ground's height.
export type HookExtras = {
  flies: Points; onScreen2D(p: Plant, y: number): { x: number; y: number }; counts(): { launches: number; pulls: number };
  layout(): object; groundAt(x: number, z: number): number | null;
};

export function evalHooks(g: Garden, h: HookExtras) {
  const { s, canvas, camera, island, clouds, plants, draw } = g;
  const pv = new Vector3();
  // A world point in viewport CSS px, this frame.
  const at = (o: Object3D) => {
    const r = canvas.getBoundingClientRect();
    o.getWorldPosition(pv).project(camera);
    return toScreen(pv, r.width, r.height, r.left, r.top);
  };
  (window as any).__garden = {
    // Park a cloud somewhere (evals only), e.g. behind the island.
    placeCloud: (i: number, x: number, y: number, z: number) => { clouds[i].mesh.position.set(x, y, z); draw(); },
    clouds: () => {
      draw();
      return clouds.map((c) => at(c.mesh));
    },
    state: () => ({
      angle: s.angle, birds: g.flock.flying, tricks: g.flyer.tricks, ...h.counts(),
      plane: at(g.flyer.mesh),
    }),
    sky: () => {
      draw();
      return { sun: at(g.sky.sun), moon: at(g.sky.moon) };
    },
    plants: () => {
      draw();
      const r = canvas.getBoundingClientRect();
      return plants.map((p) => {
        const on = h.onScreen2D(p, p.height / 2);
        return { slug: p.slug, stage: p.stage, kind: p.kind, covered: p.covered, href: p.href, notes: p.notes, x: r.left + on.x, y: r.top + on.y };
      });
    },
    stats: () => {
      draw();
      return { calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles };
    },
    // Spec 016: the island's layout in island space (x, z before the turn; y up).
    layout: h.layout,
    // True if nothing of the island hides an island-space point from the camera this frame.
    seen: (x: number, y: number, z: number) => {
      draw();
      island.updateMatrixWorld();
      const to = island.localToWorld(new Vector3(x, y, z));
      const dir = to.clone().sub(camera.position), far = dir.length();
      const ray = new Raycaster(camera.position.clone(), dir.normalize(), 0, far - 0.08);
      return ray.intersectObjects([g.land, g.details, g.sheep, g.chickens, ...plants.map((p) => p.mesh)], false).length === 0;
    },
    // The y of the highest surface of the island's own meshes at (x, z), island space, by a ray
    // straight down; null if it misses.
    groundAt: h.groundAt,
    // An island-space point in viewport CSS px, this frame.
    project: (x: number, y: number, z: number) => {
      draw();
      const r = canvas.getBoundingClientRect();
      island.localToWorld(pv.set(x, y, z)).project(camera);
      return { ...toScreen(pv, r.width, r.height, r.left, r.top), d: pv.z }; // d: depth, nearer is less
    },
  };
  // (Spec 020's hooks read the garden's renderer, scene, camera, island, Curly, plane, lamps, sheep,
  // chickens, details and draw by the same names.)
  import("../garden-eval.ts").then((m) => Object.assign((window as any).__garden, m.hooks({
    ...g, layout: h.layout, stars: g.sky.stars, flies: h.flies,
    night: () => s.nightEase, lamp: () => s.kidLamp,
    setPlaneClock: (t: number) => { s.planeClock = t - s.lastLife; draw(); },
    planeClock: () => s.lastLife + s.planeClock,
  })));
}
