// Draws the sim's latest state into the garden's scene (never changes the state): the camera,
// Curly, the plane and everything play adds, all children of the island (island space), so they
// turn with it. Also what's under a tap, and his measurements for the evals.
import { CylinderGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3, type Object3D, type PerspectiveCamera } from "three";
import { lightCurly } from "../../curly";
import type { Garden } from "../index.ts";
import { onIsland, type IslandData } from "../island-data.ts";
import type { State, Target } from "../sim/state.ts";
import { birdsView } from "./birds.ts";
import { curlyView } from "./curly.ts";
import { frogView } from "./frog.ts";
import { planeView } from "./plane.ts";
import { ringView } from "./ring.ts";
import { ripplesView } from "./ripples.ts";
import { skyView } from "./sky.ts";

export type View = ReturnType<typeof createView>;
// The sim's night blend, eased in and out as the garden's is.
const nightEase = (s: State) => { const k = s.features.sun?.k ?? 0; return k * k * (3 - 2 * k); };
export function createView(g: Garden, island: IslandData) {
  const { camera, canvas, curly: kid } = g, parent = g.island;
  // What a tap can hop him onto: an invisible cylinder over each platform's top. The bench's
  // takes in all of it, ends and backrest too (a tap there, seen from behind, was a walk).
  const hitMat = new MeshBasicMaterial();
  const hits = island.platforms.map((p) => {
    const b = p.kind === "bench" ? 0.45 : 0, r = Math.max(p.r * 1.6, 0.5) + b / 3, m = new Mesh(new CylinderGeometry(r, r, 1 + b, 10), hitMat);
    m.position.set(p.x, p.top - 0.45 + b / 2, p.z); m.visible = false; m.userData = { hit: true, platform: p.name }; m.name = `hit-${p.name}`;
    parent.add(m);
    return m;
  });
  const parts = {
    curly: curlyView(kid), plane: planeView(g.plane), frog: frogView(parent), ripples: ripplesView(parent, island.pond.surface),
    birds: birdsView(parent, g.material), ring: ringView(parent, island), sky: skyView(parent, camera, g.clouds.map((c) => c.mesh)),
  };
  const ground = [g.land, g.details, g.sheep, g.chickens, ...g.plants];
  const ray = new Raycaster(), ndc = new Vector2();
  const aim = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };
  const local = (p: Vector3) => { parent.updateMatrixWorld(); return parent.worldToLocal(p.clone()); };
  const world = (x: number, y: number, z: number) => { parent.updateMatrixWorld(); return parent.localToWorld(new Vector3(x, y, z)); };
  const v = new Vector3();
  return {
    draw(s: State) {
      // The island's turn first, from the sim (the plane is placed from it too): left to the garden's
      // own frame, a step drawn before that frame had Curly on an island turned a little the other way.
      parent.rotation.y = s.islandAngle; parent.updateMatrixWorld();
      parts.plane.draw(s);
      parts.curly.draw(s);
      lightCurly(kid, island.lamps, nightEase(s));
      parts.frog.draw(s); parts.ripples.draw(s); parts.birds.draw(s); parts.ring.draw(s);
      camera.position.set(s.view.world.x, s.view.world.y, s.view.world.z);
      camera.lookAt(s.view.look.x, s.view.look.y, s.view.look.z);
      // (The lens shift that keeps the plane clear of the tagline: the picture slides by `shift`.)
      const cam = camera as unknown as PerspectiveCamera;
      // (setViewOffset sets the aspect from the full size, so the full size keeps it.)
      if (Math.abs(s.view.shift) > 1e-4) cam.setViewOffset(2 * cam.aspect, 2, 0, -s.view.shift, 2 * cam.aspect, 2); else cam.clearViewOffset();
      camera.updateMatrixWorld();
      parts.sky.draw(s);
    },
    // The garden camera as it is (and what it looks at, on its line where z = 0).
    cameraNow() {
      const p = camera.position, d = camera.getWorldDirection(new Vector3());
      const look = Math.abs(d.z) > 1e-6 ? p.clone().addScaledVector(d, -p.z / d.z) : new Vector3(0, -1.8, 0);
      return { camera: { x: p.x, y: p.y, z: p.z }, look: { x: look.x, y: look.y, z: look.z } };
    },
    world: () => ({ plane: g.plane.mesh.position.toArray(), camera: camera.position.toArray(), curly: kid.group.getWorldPosition(v).toArray() }),
    // What a tap at this point on screen means.
    target(x: number, y: number): (Target & { at: Vector3 }) | null {
      aim(x, y);
      const h = ray.intersectObjects([g.plane.hit, ...hits, ...ground], false)[0];
      if (!h) return null;
      if (h.object === g.plane.hit) return { kind: "plane", at: local(g.plane.mesh.position) };
      if (h.object.userData.platform) { const p = island.platforms.find((q) => q.name === h.object.userData.platform)!; return { kind: "platform", name: p.name, at: new Vector3(p.x, p.top, p.z) }; }
      const at = local(h.point);
      return onIsland(at.x, at.z, 0) ? { kind: "ground", x: at.x, z: at.z, at } : null;
    },
    // Over the sun (by day) or moon (by night)? Its own shape, or within 44 px (easy on a phone).
    overOrb(x: number, y: number) {
      const orb = g.orb(), r = canvas.getBoundingClientRect();
      aim(x, y);
      if (ray.intersectObject(orb, false).length) return true;
      orb.getWorldPosition(v).project(camera);
      return v.z < 1 && Math.hypot(x - (r.left + ((v.x + 1) / 2) * r.width), y - (r.top + ((1 - v.y) / 2) * r.height)) < 44;
    },
    overTarget(x: number, y: number) { const t = this.target(x, y); return !!t && t.kind !== "ground"; },
    tap: parts.ring.tap,
    // For the ?eval hooks (game/eval.ts).
    peek: { g, island, parts, ground, ray, aim, local, world, nightEase },
    stop() {
      (camera as unknown as PerspectiveCamera).clearViewOffset();
      for (const p of Object.values(parts)) (p as { stop?: () => void }).stop?.();
      for (const h of hits) h.removeFromParent();
      hitMat.dispose();
    },
  };
}
export type { Object3D };
