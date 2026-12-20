// Curly, the curly-haired toddler from Some Lights On, part of the homepage garden: he sits on the
// bench with his legs swinging, and "have a wander" hands him to the game (game/). Cheap: every
// part is merged, vertex-coloured geometry on copies of the garden's own material (so no new
// shader), 7 draw calls in all (body, face, hair, two arms, two legs), arms and legs hung from
// shoulder and hip pivots so they can swing.
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, Material, Mesh, MeshLambertMaterial, SphereGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BENCH, heightAt, paint } from "./island";

// Skin "just a shade more tan", hair "a shade browner", then "darker" (spec 020).
export const LOOK = { skin: "#f1cba6", top: "#f2b84b", denim: "#4f7fb8", shoes: "#c8483a", eye: "#2a2a33", cheek: "#f4a9a0", hair: "#74472a" };
const at = (g: BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const coat = (g: BufferGeometry, colour: string, seed: number) => paint(g, () => colour, seed, 0.03);
const merge = (parts: BufferGeometry[]) => mergeGeometries(parts)!;
// A capsule (a tube with round ends) from shapes the garden already draws with: an open cylinder
// and two half spheres. (three's CapsuleGeometry would add its code to the 3D chunk.)
const capsule = (r: number, length: number, caps: number, round: number) => merge([
  new CylinderGeometry(r, r, length, round, 1, true),
  new SphereGeometry(r, round, caps, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, length / 2, 0),
  new SphereGeometry(r, round, caps, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, -length / 2, 0),
].map((g) => g.deleteAttribute("uv")));

// Where he sits: on the bench's seat, facing the pond. The seat top is 0.37 up in the bench's
// model, scaled 1.4 (island.ts); his hips (0.11 above his feet) sit on it.
export const SEAT = (() => {
  const top = heightAt(BENCH.x, BENCH.z) + 0.37 * 1.4;
  return { x: BENCH.x, y: top + 0.03 - 0.11, z: BENCH.z, facing: BENCH.rot, top };
})();
export const NECK = 0.32, HEAD_R = 0.135, HEAD_Y = 0.44;

export type Curly = ReturnType<typeof curly>;
export function curly(faceted: MeshLambertMaterial) {
  // His own copies of the garden's material (Lambert's emissive is a uniform: the same shader):
  // the lamplight on him at night, and the hair's faint night glow.
  const material = faceted.clone(), hairMaterial = faceted.clone();
  const L = LOOK, group = new Group();
  const mesh = (name: string, g: BufferGeometry, m: Material = material) => Object.assign(new Mesh(g, m), { name });
  // A yellow top under denim dungarees (bib and straps).
  const body = mesh("curly-body", merge([
    coat(at(capsule(0.1, 0.12, 3, 8), 0, 0.2, 0), L.top, 1),
    coat(at(new CylinderGeometry(0.108, 0.112, 0.12, 8), 0, 0.13, 0), L.denim, 2),
    coat(at(new BoxGeometry(0.1, 0.08, 0.03), 0, 0.22, 0.085), L.denim, 3),
    coat(at(new BoxGeometry(0.022, 0.12, 0.2), -0.045, 0.27, 0), L.denim, 4),
    coat(at(new BoxGeometry(0.022, 0.12, 0.2), 0.045, 0.27, 0), L.denim, 5),
  ]));
  // The head turns at the neck: face, eyes and cheeks in one mesh, the curls in another.
  const head = new Group();
  head.position.y = NECK;
  const face = mesh("curly-face", merge([
    coat(at(new IcosahedronGeometry(HEAD_R, 1), 0, HEAD_Y - NECK, 0), L.skin, 6),
    ...[-1, 1].map((s, i) => coat(at(new SphereGeometry(0.018, 6, 4), s * 0.048, 0.45 - NECK, 0.12), L.eye, 7 + i)),
    ...[-1, 1].map((s, i) => coat(at(new SphereGeometry(0.022, 6, 4), s * 0.075, 0.415 - NECK, 0.1), L.cheek, 9 + i)),
  ]));
  const curls: BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, up = i % 2 ? 0.075 : 0.04;
    curls.push(coat(at(new IcosahedronGeometry(0.058, 0), Math.cos(a) * 0.097, 0.48 + up - NECK, Math.sin(a) * 0.097 - 0.025), L.hair, 20 + i));
  }
  curls.push(coat(at(new IcosahedronGeometry(0.064, 0), 0, 0.57 - NECK, -0.01), L.hair, 40));
  // No bald spot: a hair-coloured cap under the curls (the top 75° of a sphere just bigger than
  // the head, tipped back to cover the back but stay above his eyes), and three more curls.
  curls.push(coat(at(new SphereGeometry(0.139, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).rotateX(-0.3), 0, 0.445 - NECK, -0.01), L.hair, 41));
  [[0.05, 0.55, -0.06], [-0.05, 0.55, -0.06], [0, 0.52, -0.105]].forEach(([x, y, z], i) => curls.push(coat(at(new IcosahedronGeometry(0.056, 0), x, y - NECK, z), L.hair, 42 + i)));
  const hair = mesh("curly-hair", merge(curls), hairMaterial);
  head.add(face, hair);
  // Arms from the shoulders (a short sleeve and a bare arm); legs from the hips (a little red shoe).
  const limb = (name: string, x: number, y: number, parts: BufferGeometry[]) => {
    const pivot = new Group();
    pivot.position.set(x, y, 0);
    pivot.add(mesh(name, merge(parts)));
    return pivot;
  };
  const arm = (side: number) => {
    const p = limb(side < 0 ? "curly-arm-l" : "curly-arm-r", side * 0.118, 0.275, [
      coat(at(capsule(0.036, 0.03, 2, 6), 0, -0.025, 0), L.top, 50 + side),
      coat(at(capsule(0.027, 0.08, 2, 6), 0, -0.085, 0), L.skin, 52 + side),
    ]);
    p.rotation.z = side * 0.12;
    return p;
  };
  const leg = (side: number) => limb(side < 0 ? "curly-leg-l" : "curly-leg-r", side * 0.05, 0.11, [
    coat(at(capsule(0.033, 0.07, 2, 6), 0, -0.05, 0), L.skin, 60 + side),
    coat(at(new BoxGeometry(0.06, 0.035, 0.09), 0, -0.11, 0.015), L.shoes, 62 + side),
  ]);
  const armL = arm(-1), armR = arm(1), legL = leg(-1), legR = leg(1);
  group.add(body, head, armL, armR, legL, legR);
  group.name = "curly";
  const meshes: Mesh[] = [];
  group.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh));
  return { group, head, face, hair, armL, armR, legL, legR, meshes, material, hairMaterial, updates: 0 };
}

// Sat on the bench: legs out over the edge, swinging slowly in turn; hands in his lap; now and
// then a look round. A pure function of time, so the garden and the game pose him alike.
// k: how far into the pose (1 sat, 0 standing), so the game can blend him on and off.
export function sitPose(t: Curly, time: number, k = 1) {
  const swing = (side: number) => -1.35 + Math.sin(time * 1.3 + side * 1.6) * 0.2;
  const look = Math.pow(Math.max(0, Math.sin(time * 0.31)), 6) * 0.65 * Math.sign(Math.sin(time * 0.11) + 0.3);
  const to = (r: { x: number; y: number; z: number }, axis: "x" | "y" | "z", v: number) => (r[axis] = k >= 1 ? v : r[axis] + (v - r[axis]) * k);
  to(t.legL.rotation, "x", swing(-1)); to(t.legR.rotation, "x", swing(1));
  to(t.armL.rotation, "x", -0.55); to(t.armR.rotation, "x", -0.55);
  to(t.armL.rotation, "z", -0.25); to(t.armR.rotation, "z", 0.25);
  to(t.head.rotation, "y", look);
}
// The whole seated pose in the garden (the island's frame).
export function sitOnBench(t: Curly, time: number) {
  t.group.position.set(SEAT.x, SEAT.y, SEAT.z);
  t.group.rotation.set(0, SEAT.facing, 0);
  t.group.scale.setScalar(1);
  sitPose(t, time);
  t.updates++;
}

// Lamplight on him at night (spec 020: "when curly walks past the light posts, he doesnt get lit up";
// then "a little too much"; then "orange-y"). The lamps are glows, not lights (a PointLight would
// cost every lit pixel and new shaders), so it's faked: a pale light from every lamp within
// reach, falling off as (1 - d/reach)², times the night blend, as his emissive. The hair has its
// own faint warm glow at night, so it stays brown, and half the lamplight.
const LAMP = [0xff / 255, 0xf0 / 255, 0xdc / 255], HAIR_GLOW = new Color("#3a2010");
export const lamp = { gain: 0.1, reach: 1.8 };
export function lightCurly(t: Curly, lamps: { x: number; z: number }[], night: number) {
  const p = t.group.position;
  let k = 0;
  for (const l of lamps) {
    const d = Math.hypot(p.x - l.x, p.z - l.z);
    if (d < lamp.reach) k += (1 - d / lamp.reach) ** 2;
  }
  const w = Math.min(1, k) * night, g = w * lamp.gain;
  t.material.emissive.setRGB(LAMP[0] * g, LAMP[1] * g, LAMP[2] * g);
  // (The hair: its night glow, plus the lamplight at half strength, as the prototype; more went ginger.)
  const h = t.hairMaterial.emissive.copy(HAIR_GLOW).multiplyScalar(night);
  h.r += (LAMP[0] * g) / 2; h.g += (LAMP[1] * g) / 2; h.b += (LAMP[2] * g) / 2;
  return w;
}
