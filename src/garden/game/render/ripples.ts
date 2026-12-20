// Ripple rings on the pond round him as he swims (and where the frog splashes).
import { Mesh, MeshBasicMaterial, RingGeometry, type Object3D } from "three";
import type { State } from "../sim/state.ts";

export function ripplesView(parent: Object3D, surface: number) {
  const geo = new RingGeometry(0.1, 0.13, 24).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 8 }, (_, i) => {
    const m = new Mesh(geo, new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
    m.renderOrder = 3; m.visible = false; m.name = `ripple-${i}`;
    parent.add(m);
    return m;
  });
  return {
    draw(s: State) {
      rings.forEach((m, i) => {
        const r = s.rippleList[i];
        m.visible = !!r;
        if (!r) return;
        m.position.set(r.x, surface + 0.006, r.z);
        m.scale.setScalar(0.6 + r.age * 2.2);
        (m.material as MeshBasicMaterial).opacity = 0.55 * (1 - r.age);
      });
    },
    stop() { for (const m of rings) m.removeFromParent(); },
  };
}
