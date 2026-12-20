// The frog on the lily pad (a brighter green than the grass, so it reads), hopping where the sim says.
import { BoxGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, SphereGeometry, type Object3D } from "three";
import type { State } from "../sim/state.ts";

export function frogView(parent: Object3D) {
  const lam = (c: string) => new MeshLambertMaterial({ color: c, flatShading: true });
  const skin = lam("#8cc63f"), dark = lam("#4e8a2e"), eye = lam("#2a2a33"), belly = lam("#e9e3a8");
  const frog = new Group();
  frog.name = "frog";
  const body = new Mesh(new IcosahedronGeometry(0.05, 0), skin);
  body.scale.set(1, 0.62, 1.25); body.position.y = 0.032;
  for (const sx of [-1, 1]) {
    const e = new Mesh(new IcosahedronGeometry(0.016, 0), skin);
    e.position.set(sx * 0.024, 0.066, 0.036);
    const pupil = new Mesh(new SphereGeometry(0.008, 5, 3), eye);
    pupil.position.set(sx * 0.026, 0.07, 0.048);
    const leg = new Mesh(new BoxGeometry(0.028, 0.022, 0.06), dark);
    leg.position.set(sx * 0.045, 0.014, -0.03); leg.rotation.y = sx * 0.4;
    frog.add(e, pupil, leg);
  }
  const b = new Mesh(new IcosahedronGeometry(0.04, 0), belly);
  b.scale.set(1, 0.4, 1.15); b.position.set(0, 0.02, 0.008);
  frog.add(body, b);
  frog.scale.setScalar(2);
  parent.add(frog);
  return {
    draw(s: State) { frog.position.set(s.frog.x, s.frog.y, s.frog.z); frog.rotation.y = s.frog.heading; },
    stop() { frog.removeFromParent(); },
  };
}
