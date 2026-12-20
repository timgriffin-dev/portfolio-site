// The rescue birds: the garden's own bird, three of them in one InstancedMesh on the garden's
// material (with instance colours, so it shares the garden's instanced shader).
import { Color, InstancedMesh, Matrix4, Quaternion, Vector3, type Material, type Object3D } from "three";
import { birdGeometry } from "../../play";
import type { State } from "../sim/state.ts";
import { TUNING as T } from "../sim/tuning.ts";

export function birdsView(parent: Object3D, material: Material) {
  const flock = new InstancedMesh(birdGeometry(), material, 3);
  for (let i = 0; i < 3; i++) flock.setColorAt(i, new Color(1, 1, 1));
  flock.frustumCulled = false; flock.visible = false; flock.name = "rescue-birds";
  parent.add(flock);
  const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), sc = new Vector3(), up = new Vector3(0, 1, 0);
  return {
    draw(s: State) {
      flock.visible = s.birds.length > 0;
      if (!flock.visible) return;
      const r = s.rescue, flap = r?.phase === "swoop" || r?.phase === "away" ? 13 : T.birdFlap;
      q.setFromAxisAngle(up, r?.phase === "away" ? Math.PI : r?.heading ?? 0);
      s.birds.forEach((b, i) => flock.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q, sc.set(1.3, 1.3 * Math.sin(s.t * flap + i * 1.9), 1.3))));
      flock.instanceMatrix.needsUpdate = true;
    },
    stop() { flock.removeFromParent(); },
  };
}
