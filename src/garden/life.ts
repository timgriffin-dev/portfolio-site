// Life in the garden (spec 002, phase 5): bees by day, fireflies by night. Each is one draw
// call (an instanced mesh, and one set of glowing points), moved a little every frame.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Texture, Color, Euler, IcosahedronGeometry,
  InstancedMesh, Material, Matrix4, Points, PointsMaterial, Quaternion, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { POND, RADIUS, heightAt, paint } from "./island";
import { rng } from "./random";

// A low-poly bee: a striped body and two pale wings, about 0.2 long.
function beeGeometry() {
  const body = new IcosahedronGeometry(0.07, 1);
  body.scale(1, 0.9, 1.45);
  const stripes = paint(body, (c) => (Math.floor((c.z + 0.2) / 0.045) % 2 ? "#2b2622" : "#f5c542"), 1, 0.03);
  const wing = (side: number) => {
    const g = new IcosahedronGeometry(1, 0);
    g.scale(0.07, 0.012, 0.045);
    g.rotateZ(side * 0.5);
    g.translate(side * 0.06, 0.07, -0.01);
    return paint(g, () => "#f2f7ff", 2, 0.02);
  };
  return mergeGeometries([stripes, wing(1), wing(-1)]);
}

export function bees(material: Material) {
  const mesh = new InstancedMesh(beeGeometry(), material, 2);
  mesh.castShadow = true;
  // Each bee loops a figure of eight over the flowers, at its own pace.
  const loops = [
    { cx: -2.2, cz: 0.3, r: 0.9, speed: 0.55, phase: 0 },
    { cx: 1.4, cz: -2.0, r: 0.7, speed: 0.7, phase: 2 },
  ];
  const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();
  function update(time: number, day: number) {
    loops.forEach((l, i) => {
      const a = time * l.speed + l.phase;
      const x = l.cx + Math.sin(a) * l.r, z = l.cz + (Math.sin(2 * a) / 2) * l.r;
      // Face the way it's flying (the derivative of the loop).
      const dx = Math.cos(a) * l.r, dz = Math.cos(2 * a) * l.r;
      const y = heightAt(x, z) + 0.6 + Math.sin(a * 3) * 0.08 + Math.sin(time * 40 + i) * 0.006; // a little buzz
      e.set(0, Math.atan2(dx, dz), Math.sin(a * 2) * 0.2);
      mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e), s.setScalar(day * 1.7)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = day > 0.01;
  }
  return { mesh, update };
}

// Fireflies: soft yellow-green points drifting low over the grass, each blinking on its own.
export function fireflies(map: Texture, count: number) {
  const r = rng(77);
  const base = Array.from({ length: count }, () => {
    let x = 0, z = 0;
    do {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * RADIUS * 0.85;
      x = Math.cos(a) * d; z = Math.sin(a) * d;
    } while (Math.hypot(x - POND.x, z - POND.z) < POND.r * 0.8);
    return { x, z, y: heightAt(x, z) + 0.3 + r() * 0.8, ph: r() * 10, rate: 0.6 + r() * 0.9 };
  });
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("color", new BufferAttribute(col, 3));
  const material = new PointsMaterial({
    map, size: 0.55, vertexColors: true, transparent: true, opacity: 0, depthWrite: false,
    blending: AdditiveBlending, fog: false,
  });
  const points = new Points(geo, material);
  points.renderOrder = 2;
  const glow = new Color("#e8ff8a").multiplyScalar(1.4);
  function update(time: number, night: number) {
    base.forEach((f, i) => {
      const t = time * 0.4 + f.ph;
      pos.set([f.x + Math.sin(t) * 0.3, f.y + Math.sin(t * 1.7) * 0.15, f.z + Math.cos(t * 0.8) * 0.3], i * 3);
      const blink = 0.15 + 0.85 * Math.max(0, Math.sin(time * f.rate + f.ph)) ** 2;
      col.set([glow.r * blink, glow.g * blink, glow.b * blink], i * 3);
    });
    geo.getAttribute("position").needsUpdate = true;
    geo.getAttribute("color").needsUpdate = true;
    material.opacity = night;
    points.visible = night > 0.01;
  }
  return { points, update };
}
