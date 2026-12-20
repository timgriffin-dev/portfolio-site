// The notes' plants (spec 002), built from code like the island. One plant kind per stage:
//   seed      -> "mound":  a soil mound with a seed and a little wooden stake
//   sprout    -> "sprout": two leaves on a short stem
//   budding   -> "flower": a tall stem with a bud just opening
//   evergreen -> "tree":   a small fruit tree
// and for a project that isn't started yet (Some Lights On): "cloche", a seedling under glass
// with a little wooden sign.
// Each plant is one merged geometry (one draw call), with its base at y = 0 so it can grow
// from the ground when hovered.
import { BufferGeometry, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, BoxGeometry, Matrix4, Quaternion, SphereGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paint, pick, wobble } from "./island";
import { rng } from "./random";

export type Stage = "seed" | "sprout" | "budding" | "evergreen";
export const KIND: Record<Stage, string> = { seed: "mound", sprout: "sprout", budding: "flower", evergreen: "tree" };

const COLOURS = {
  soil: ["#6b4a32", "#5d3f2a", "#77533a"],
  seed: "#e2c48a",
  wood: "#9a7048",
  plank: "#c9a275",
  leaf: ["#b4e05a", "#a6d94c", "#c2e86a"], // yellower than the grass, so plants stand out
  stem: "#5e8f45",
  bud: "#e46a8e",
  petal: ["#ff9fbb", "#ffb6c9"],
  trunk: ["#7a5236", "#6b4730"],
  canopy: ["#3f7f3a", "#4a8f42", "#367234", "#559a49"],
  fruit: ["#e0483e", "#d63b33", "#ef6a3c"],
};

// Moves, turns and stretches a shape, then gives it its colours.
function part(
  geo: BufferGeometry,
  colour: string | string[],
  seed: number,
  { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] }: { at?: number[]; rot?: number[]; scale?: number[] } = {},
) {
  geo.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...(at as [number, number, number])),
      new Quaternion().setFromEuler(new Euler(...(rot as [number, number, number]))),
      new Vector3(...(scale as [number, number, number])),
    ),
  );
  return paint(geo, (_, r) => (Array.isArray(colour) ? pick(colour, r) : colour), seed, 0.06);
}

const mound = (r: number, seed: number) =>
  part(wobble(new IcosahedronGeometry(r, 1), r * 0.18, seed), COLOURS.soil, seed, { at: [0, 0.01, 0], scale: [1, 0.42, 1] });
const leaf = (len: number, seed: number, at: number[], rot: number[]) =>
  part(new IcosahedronGeometry(1, 0), COLOURS.leaf, seed, { at, rot, scale: [len, len * 0.16, len * 0.5] });

function seedMound() {
  return [
    mound(0.34, 1),
    part(new IcosahedronGeometry(0.075, 0), COLOURS.seed, 2, { at: [0.02, 0.15, 0.04], rot: [0.4, 0, 0.5], scale: [1, 1.4, 1] }),
    // A little stake with a blank plank, as gardeners mark a fresh seed.
    part(new CylinderGeometry(0.018, 0.022, 0.42, 5), COLOURS.wood, 3, { at: [-0.24, 0.21, -0.08] }),
    part(new BoxGeometry(0.17, 0.1, 0.02), COLOURS.plank, 4, { at: [-0.24, 0.38, -0.065] }),
  ];
}

function sprout() {
  return [
    mound(0.22, 5),
    part(new CylinderGeometry(0.022, 0.03, 0.34, 5), COLOURS.stem, 6, { at: [0, 0.17, 0] }),
    leaf(0.17, 7, [0.13, 0.36, 0], [0, 0, 0.45]),
    leaf(0.17, 8, [-0.13, 0.36, 0], [0, 0, -0.45]),
  ];
}

function flower() {
  const parts = [
    mound(0.24, 9),
    part(new CylinderGeometry(0.025, 0.035, 0.74, 5), COLOURS.stem, 10, { at: [0, 0.37, 0] }),
    leaf(0.16, 11, [0.12, 0.3, 0], [0, 0, 0.5]),
    leaf(0.14, 12, [-0.11, 0.46, 0.02], [0, 0.4, -0.5]),
    part(new ConeGeometry(0.07, 0.1, 6), COLOURS.stem, 13, { at: [0, 0.77, 0], rot: [Math.PI, 0, 0] }),
    part(new ConeGeometry(0.1, 0.24, 6), COLOURS.bud, 14, { at: [0, 0.9, 0] }),
  ];
  // Petals just starting to open round the bud.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const g = new IcosahedronGeometry(1, 0);
    g.applyMatrix4(new Matrix4().makeScale(0.09, 0.025, 0.06));
    g.applyMatrix4(new Matrix4().makeTranslation(0.08, 0, 0));
    g.applyMatrix4(new Matrix4().makeRotationZ(0.75));
    g.applyMatrix4(new Matrix4().makeRotationY(a));
    parts.push(part(g, COLOURS.petal, 15 + i, { at: [0, 0.82, 0] }));
  }
  return parts;
}

function tree() {
  const parts = [
    mound(0.3, 20),
    part(new CylinderGeometry(0.07, 0.11, 0.66, 6), COLOURS.trunk, 21, { at: [0, 0.33, 0] }),
    part(wobble(new IcosahedronGeometry(0.44, 1), 0.08, 22), COLOURS.canopy, 22, { at: [0, 0.92, 0] }),
    part(wobble(new IcosahedronGeometry(0.3, 1), 0.06, 23), COLOURS.canopy, 23, { at: [0.24, 1.12, -0.08] }),
    part(wobble(new IcosahedronGeometry(0.28, 1), 0.06, 24), COLOURS.canopy, 24, { at: [-0.2, 1.08, 0.14] }),
  ];
  // Fruit dotted over the canopy.
  const r = rng(25);
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, y = 0.75 + r() * 0.45;
    const d = 0.44 * Math.sqrt(1 - Math.min(0.85, ((y - 0.92) / 0.5) ** 2));
    parts.push(part(new IcosahedronGeometry(0.055, 0), COLOURS.fruit, 26 + i, { at: [Math.cos(a) * d, y, Math.sin(a) * d] }));
  }
  return parts;
}

// A plant's bed radius (its footprint, and where its sign stands: at (r, r) turned with it),
// without building it, for the layout (island.ts gardenLayout).
export function plantRadius(stage: Stage, covered: boolean) {
  if (covered) return 0.36 * 2.3;
  const size = { seed: 0.4, sprout: 0.32, budding: 0.32, evergreen: 0.5 }[stage];
  const k = { seed: 2.3, sprout: 2.6, budding: 1.95, evergreen: 1.6 }[stage];
  return Math.max(0.62, size * k);
}

// Height (for the label and the hit area) and hit radius for each kind.
// A plant's sign, in the plant's own frame: where its post stands (x, z) and its turn about y
// (yaw; the card faces +z turned by it). gardenLayout places it at the bed's edge beside the
// plant's path, facing the path (spec 016). The defaults are the old spots.
export type Sign = { x: number; z: number; yaw: number };
// Turns a sign part: tilted in its own frame first, then turned by yaw, then moved into place.
function signPart(geo: BufferGeometry, colour: string, seed: number, sign: Sign, y: number, tilt: [number, number]) {
  geo.rotateX(tilt[0]);
  geo.rotateZ(tilt[1]);
  geo.rotateY(sign.yaw);
  geo.translate(sign.x, y, sign.z);
  return part(geo, colour, seed);
}

export function plantGeometry(stage: Stage, sign?: Sign) {
  const build = { seed: seedMound, sprout, budding: flower, evergreen: tree }[stage];
  const size = { seed: [0.46, 0.4], sprout: [0.45, 0.32], budding: [1.0, 0.32], evergreen: [1.4, 0.5] }[stage];
  // Built at life size, then enlarged so each reads at a glance (small ones the most).
  const k = { seed: 2.3, sprout: 2.6, budding: 1.95, evergreen: 1.6 }[stage];
  const plant = mergeGeometries(build());
  plant.scale(k, k, k);
  const radius = Math.max(0.62, size[1] * k);
  return { geometry: mergeGeometries([plant, ...bed(radius, sign ?? { x: radius, z: radius, yaw: 0.6 })]), height: size[0] * k, radius };
}

// What marks a note's plant out from the wild grass and flowers, the way a gardener marks what
// they planted: a white marker on a stake. (A ring of pale stones was tried and dropped: too fussy.)
function bed(radius: number, sign: Sign) {
  const parts: BufferGeometry[] = [];
  parts.push(part(new CylinderGeometry(0.028, 0.034, 0.95, 5), COLOURS.wood, 90, { at: [sign.x, 0.47, sign.z] }));
  // The board, leaning back a little, just in front of its post.
  parts.push(signPart(new BoxGeometry(0.42, 0.26, 0.035).translate(0, 0, 0.035), "#e6d6b4", 91, sign, 0.9, [-0.15, 0]));
  // A white card pinned to the sign, like a seed label, on both faces.
  for (const side of [1, -1]) {
    parts.push(signPart(new BoxGeometry(0.32, 0.17, 0.008).translate(0, 0, 0.035 + side * 0.021), "#fbfaf6", 92, sign, 0.9, [-0.15, 0]));
  }
  return parts;
}

// A seedling under a glass cloche, with a sign beside it (spec 002: Some Lights On, "coming
// soon"). The glass is a separate geometry, drawn see-through, and glows a little at night.
export function clocheGeometry(sign?: Sign) {
  // (Its parts are built at a third of life size and scaled by k below.)
  const sg = sign ? { x: sign.x / 2.3, z: sign.z / 2.3, yaw: sign.yaw } : { x: 0.34, z: 0.135, yaw: -0.3 };
  const k = 2.3;
  const geometry = mergeGeometries([
    mound(0.3, 40),
    part(new CylinderGeometry(0.014, 0.018, 0.16, 5), COLOURS.stem, 41, { at: [0, 0.1, 0] }),
    leaf(0.08, 42, [0.06, 0.18, 0], [0, 0, 0.5]),
    leaf(0.08, 43, [-0.06, 0.18, 0], [0, 0, -0.5]),
    part(new CylinderGeometry(0.016, 0.02, 0.36, 5), COLOURS.wood, 44, { at: [sg.x, 0.18, sg.z] }),
    signPart(new BoxGeometry(0.2, 0.11, 0.02).translate(0, 0, 0.015), COLOURS.plank, 45, sg, 0.33, [0, 0.12]),
    signPart(new BoxGeometry(0.15, 0.07, 0.006).translate(0, 0, 0.028), "#fbfaf6", 47, sg, 0.33, [0, 0.12]),
    signPart(new BoxGeometry(0.15, 0.07, 0.006).translate(0, 0, 0.002), "#fbfaf6", 48, sg, 0.33, [0, 0.12]),
    // The glass's rim, opaque, so the cloche reads in bright daylight.
    part(new CylinderGeometry(0.262, 0.262, 0.035, 12, 1, true), "#e2eef4", 46, { at: [0, 0.05, 0] }),
  ]);
  geometry.scale(k, k, k);
  const dome = new SphereGeometry(0.25, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  dome.scale(1, 1.35, 1);
  dome.translate(0, 0.03, 0);
  const knob = new IcosahedronGeometry(0.035, 0);
  knob.translate(0, 0.03 + 0.25 * 1.35 + 0.02, 0);
  for (const g of [dome, knob]) g.deleteAttribute("uv");
  const glass = mergeGeometries([dome, knob]);
  glass.computeVertexNormals();
  glass.scale(k, k, k);
  return { geometry, glass, height: 0.42 * k, radius: 0.36 * k };
}
