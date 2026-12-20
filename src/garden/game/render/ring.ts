// The ring where you tapped (white for ground, yellow for a hop target, coral for the plane), the
// ring on the target in keyboard focus, and his shadow straight down on whatever's under him.
import { Mesh, MeshBasicMaterial, RingGeometry, type Object3D } from "three";
import { groundY, inWater, onIsland, type IslandData } from "../island-data.ts";
import type { State } from "../sim/state.ts";
import { TUNING as T } from "../sim/tuning.ts";

export function ringView(parent: Object3D, island: IslandData) {
  const mat = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false });
  const ring = new Mesh(new RingGeometry(0.13, 0.19, 28).rotateX(-Math.PI / 2), mat);
  ring.renderOrder = 3; ring.visible = false; ring.name = "ring";
  const shadow = new Mesh(new RingGeometry(0, 0.17, 18).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: "#1d2a14", transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  shadow.renderOrder = 2; shadow.name = "shadow";
  parent.add(ring, shadow);
  let tap = { x: 0, y: 0, z: 0, colour: "#ffffff", at: -Infinity };
  return {
    // A tap at this spot (island space), at this sim time.
    tap(x: number, y: number, z: number, colour: string, at: number) { tap = { x, y, z, colour, at }; },
    draw(s: State) {
      const focus = s.focus ? [...island.platforms].find((p) => p.name === s.focus) ?? (s.focus === "plane" ? { x: s.plane.x, top: s.plane.y, z: s.plane.z } : null) : null;
      const k = Math.min(1, Math.max(0, (s.t - tap.at) / T.ringTime));
      if (focus) {
        ring.visible = true; ring.position.set(focus.x, focus.top + 0.03, focus.z); mat.color.set("#ffe08a"); mat.opacity = 0.9; ring.scale.setScalar(1.2);
      } else {
        ring.visible = k < 1;
        ring.position.set(tap.x, tap.y + 0.03, tap.z); mat.color.set(tap.colour); mat.opacity = 1 - k; ring.scale.setScalar(0.6 + k * 0.9);
      }
      // Shadow: straight down onto the highest thing below him.
      const c = s.curly;
      let below = onIsland(c.x, c.z, 0) ? groundY(island, c.x, c.z) : -Infinity;
      for (const p of island.platforms) if (Math.hypot(c.x - p.x, c.z - p.z) < p.r + 0.2 && p.top <= c.y + 0.05) below = Math.max(below, p.top);
      if (c.on === "plane") below = c.y - 0.005;
      shadow.visible = below > -Infinity && s.mode !== "rescue" && !inWater(island, c.x, c.z);
      if (shadow.visible) {
        const h = Math.max(0, c.y - below);
        shadow.position.set(c.x, below + 0.015, c.z);
        shadow.scale.setScalar(1 / (1 + h * 0.5));
        (shadow.material as MeshBasicMaterial).opacity = (0.35 / (1 + h * 0.6)) * (1 - c.sitK); // none sat down (the garden has none)
      }
    },
    stop() { ring.removeFromParent(); shadow.removeFromParent(); },
  };
}
