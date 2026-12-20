// Sky play (spec 002, phase 6): stretchy clouds that sometimes let a flock of birds
// out when let go, and a little plane that does tricks. All moved on the CPU, a few
// draw calls in all.
import {
  BufferAttribute, BufferGeometry, BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry,
  InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paint } from "./island";
import { PLANE_LOOP, gardenPlaneAt } from "./plane-path.ts";

// A cloud that can be pulled. While held, the part near where it was grabbed follows the
// pointer (fading off with distance, so it stretches rather than moves); let go and a spring
// wobbles it back.
export function stretchy(mesh: Mesh) {
  const pos = mesh.geometry.getAttribute("position") as BufferAttribute;
  const base = Float32Array.from(pos.array as Float32Array);
  mesh.frustumCulled = false; // its shape changes; the stored bounds would go stale
  const grabAt = new Vector3(), pull = new Vector3(), off = new Vector3(), vel = new Vector3();
  let held = false, moving = false;
  const SPREAD = 2 * 1.35 * 1.35; // how far along the cloud the pull reaches
  function apply() {
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      const d2 = (x - grabAt.x) ** 2 + (y - grabAt.y) ** 2 + (z - grabAt.z) ** 2;
      const w = Math.exp(-d2 / SPREAD);
      pos.setXYZ(i, x + off.x * w, y + off.y * w, z + off.z * w);
    }
    pos.needsUpdate = true;
  }
  return {
    mesh,
    grab(local: Vector3) { held = moving = true; grabAt.copy(local); pull.set(0, 0, 0); vel.set(0, 0, 0); },
    pull(localDelta: Vector3) { pull.copy(localDelta).clampLength(0, 3); },
    release() { held = false; },
    // Returns whether it's still moving. With reduce motion it follows at once and snaps back.
    step(dt: number, still: boolean) {
      if (!moving) return false;
      if (held) {
        if (still) off.copy(pull);
        else off.lerp(pull, Math.min(1, dt * 20));
      } else if (still) {
        off.set(0, 0, 0); vel.set(0, 0, 0);
      } else {
        vel.addScaledVector(off, -110 * dt).multiplyScalar(Math.max(0, 1 - 5 * dt));
        off.addScaledVector(vel, dt);
      }
      if (!held && off.lengthSq() < 1e-6 && vel.lengthSq() < 1e-6) { off.set(0, 0, 0); moving = false; }
      apply();
      return moving;
    },
  };
}

// Flocks of birds that burst out of a cloud where it was tugged (1 time in 5, or always after a long hold), and
// flap across the sky over the island. Up to three flocks can be in the air at once, so a tug
// is never ignored because birds are already flying.
const FLOCK = 5, MAX_FLOCKS = 3;
// One bird: two flat wings and a body, nose along +z. Flapping is a y-scale through zero. The
// garden game's rescue birds are the same bird.
export function birdGeometry() {
  const wing = (side: number) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0.06, 0, 0, -0.06, side * 0.32, 0.12, -0.02]), 3));
    return paint(g, () => "#34394a", 50, 0.02);
  };
  const body = paint(new IcosahedronGeometry(0.05, 0).scale(1, 0.8, 1.8), () => "#2c3140", 51, 0.02);
  return mergeGeometries([wing(1), wing(-1), body]);
}
export function birds(material: Material) {
  const mesh = new InstancedMesh(birdGeometry(), material, FLOCK * MAX_FLOCKS);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), up = new Vector3(0, 1, 0);
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const V = [[0, 0], [-0.45, -0.4], [0.45, -0.4], [-0.9, -0.8], [0.9, -0.8]]; // a loose V
  const FLIGHT = 9;
  const flocks = Array.from({ length: MAX_FLOCKS }, () => ({ from: new Vector3(), t: FLIGHT }));
  return {
    mesh,
    get flying() { return flocks.filter((f) => f.t < FLIGHT).length * FLOCK; },
    // Start a flock at this point (where the cloud was grabbed); reuses the oldest if all are out.
    launch(at: Vector3) {
      const f = flocks.find((f) => f.t >= FLIGHT) ?? flocks.reduce((a, b) => (a.t > b.t ? a : b));
      f.from.copy(at);
      f.t = 0;
      mesh.visible = true;
    },
    // Returns whether any flock is still in the air.
    update(dt: number) {
      let any = false;
      flocks.forEach((f, k) => {
        const live = f.t < FLIGHT;
        if (live) f.t += dt;
        const t = f.t, dir = f.from.x > 0 ? -1 : 1; // across the sky, over the island and on
        q.setFromAxisAngle(up, Math.atan2(dir, -0.35));
        V.forEach(([sx, sz], i) => {
          const n = k * FLOCK + i;
          if (!live) return mesh.setMatrixAt(n, hidden);
          any = true;
          p.set(f.from.x + dir * (t * 2.1 - sz * 0.6) + sx * 0.3, f.from.y + t * 0.12 + Math.sin(t * 2 + i) * 0.08, f.from.z + 1.2 + sx * 0.5 + t * 0.25);
          mesh.setMatrixAt(n, m.compose(p, q, s.set(1.3, 1.3 * Math.sin(t * 13 + i * 1.3), 1.3)));
        });
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = any;
      return any;
    },
  };
}

// A little plane crossing the sky behind the island, nose first, with a spinning propeller.
// Click it and it does a trick, picked at random: a barrel roll or a loop-the-loop, half and half.
export function plane(material: Material) {
  // Built facing -x (the way it flies).
  const red = "#d9483b", cream = "#f4ead6", dark = "#3a3a44";
  const body = new CylinderGeometry(0.09, 0.05, 0.9, 6).rotateZ(Math.PI / 2);
  const parts = [
    paint(body, () => red, 70, 0.04),
    paint(new ConeGeometry(0.09, 0.14, 6).rotateZ(Math.PI / 2).translate(-0.52, 0, 0), () => cream, 71, 0.03),
    paint(new BoxGeometry(0.26, 0.025, 1.05).translate(-0.12, 0.02, 0), () => cream, 72, 0.04), // wings
    paint(new BoxGeometry(0.16, 0.02, 0.4).translate(0.38, 0.03, 0), () => red, 73, 0.04), // tailplane
    paint(new BoxGeometry(0.16, 0.18, 0.02).translate(0.4, 0.11, 0), () => red, 74, 0.04), // fin
    paint(new BoxGeometry(0.12, 0.07, 0.1).translate(-0.18, 0.1, 0), () => "#9fd2ee", 75, 0.02), // cockpit
  ];
  const mesh = new Mesh(mergeGeometries(parts), material);
  mesh.castShadow = false;
  const prop = new Mesh(paint(new BoxGeometry(0.015, 0.34, 0.04), () => dark, 76, 0), material);
  prop.position.x = -0.6;
  mesh.add(prop);
  // A bigger invisible target, so the little plane is easy to click.
  const hit = new Mesh(new IcosahedronGeometry(0.75, 0), new MeshBasicMaterial());
  hit.visible = false;
  hit.userData.hit = true;
  mesh.add(hit);
  mesh.scale.setScalar(PLANE_LOOP.SCALE);

  const R = 0.72;
  let trick = 0, trickT = 1, kind = 0;
  return {
    mesh,
    hit,
    get tricks() { return trick; },
    doTrick() { if (trickT < 1) return; trick++; kind = Math.random() < 0.5 ? 0 : 1; trickT = 0; }, // 0 = barrel roll, 1 = loop
    get busy() { return trickT < 1; },
    update(time: number, dt: number) {
      const p = gardenPlaneAt(time); // its loop, shared with the garden game (plane-path.ts)
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.set(0, 0, p.roll);
      prop.rotation.x = time * 40;
      if (trickT < 1) {
        trickT = Math.min(1, trickT + dt / 1.6);
        const e = trickT < 0.5 ? 2 * trickT * trickT : 1 - (-2 * trickT + 2) ** 2 / 2; // ease in and out
        const a = e * Math.PI * 2;
        if (kind === 1) {
          // Loop-the-loop: up and over, ending where it would have been.
          mesh.position.x += -R * Math.sin(a);
          mesh.position.y += R * (1 - Math.cos(a));
          mesh.rotation.z = -a;
        } else {
          // Barrel roll: a full turn about its nose, with a little corkscrew.
          mesh.position.y += 0.25 * (1 - Math.cos(a));
          mesh.position.z += 0.25 * Math.sin(a);
          mesh.rotation.x = a;
        }
      }
    },
  };
}
