// The garden's own plane, flown by the game: posed from the sim each frame (island space turned
// into the world), bigger in play, with a little wheel in the cockpit while Curly flies it.
import { CylinderGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import { PLANE_LOOP } from "../../plane-path.ts";
import type { State } from "../sim/state.ts";

export function planeView(plane: { mesh: Mesh }) {
  const mesh = plane.mesh, order = mesh.rotation.order, scale = mesh.scale.x;
  const prop = mesh.children[0];
  // The wheel on a short column at his shoulder height, an arm's reach ahead, tilted towards him.
  const dark = new MeshLambertMaterial({ color: "#3a3a44", flatShading: true });
  const wheel = new Mesh(new CylinderGeometry(0.045, 0.045, 0.012, 12).rotateZ(Math.PI / 2), dark);
  wheel.position.set(-0.15, 0.175, 0); wheel.rotation.z = -0.35; wheel.name = "plane-wheel";
  const column = new Mesh(new CylinderGeometry(0.008, 0.01, 0.1, 5), dark);
  column.position.set(-0.165, 0.13, 0); column.rotation.z = -0.35;
  const controls = new Group();
  controls.add(wheel, column);
  // Never culled, and shown on play's first frame (step 0) wherever the plane is, so the
  // joyride's first frames needn't upload them (a speck at the garden's plane, for one frame).
  wheel.frustumCulled = column.frustumCulled = false;
  mesh.add(controls);
  mesh.rotation.order = "YZX"; // roll about its nose, then climb, then heading
  return {
    wheel, controls,
    draw(s: State) {
      const p = s.plane, a = s.islandAngle, ca = Math.cos(a), sa = Math.sin(a);
      mesh.position.set(p.x * ca + p.z * sa, p.y, -p.x * sa + p.z * ca);
      mesh.rotation.set(p.roll, p.yaw + a, p.pitch);
      mesh.scale.setScalar(PLANE_LOOP.SCALE * p.scale);
      if (prop) prop.rotation.x = s.t * 40;
      controls.visible = !!s.cutscene?.seated || !s.step;
      mesh.updateMatrixWorld();
    },
    stop() { mesh.remove(controls); mesh.rotation.order = order; mesh.scale.setScalar(scale); dark.dispose(); },
  };
}
