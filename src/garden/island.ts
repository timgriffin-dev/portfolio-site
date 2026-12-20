// The island's shape, built from code: a bumpy grass top with a pond, an earth cliff that
// tapers to a rocky point, roots, stepping stones, rocks and bushes. Static parts are merged
// into one geometry with a colour per face, so the whole island is a single draw call.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry,
  Matrix4, Quaternion, RingGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash, noise2, rng } from "./random";
import { LAND, POND, RADIUS, WATER_Y, edge, heightAt, landRings } from "./ground.ts";

// The ground itself (height, outline, pond, water level) is plain numbers in ground.ts, shared
// with the garden game.
export { POND, RADIUS, WATER_Y, edge, heightAt };
// The stepping-stone path: from where you'd arrive at the front-left edge, winding gently through
// the garden to the pond, where a bench looks over the water (the old path
// stopped halfway, going nowhere). Stones are evenly spaced along a smooth curve.
// An S-bend in from the edge, then round the near side of the pond to the bench on its far bank
// (windier, and arriving at the bench's front, not its back). Spec 016: it runs on round the
// bank and stops at the bench's end, instead of short of it.
const PATH_CURVE = new CatmullRomCurve3([
  new Vector3(-3.4, 0, 2.9), new Vector3(-2.3, 0, 2.35), new Vector3(-1.55, 0, 1.55),
  new Vector3(-1.85, 0, 0.6), new Vector3(-1.0, 0, -0.05), new Vector3(0.4, 0, -0.35),
  new Vector3(1.8, 0, -0.45), new Vector3(2.75, 0, 0.05), new Vector3(3.2, 0, 0.65), new Vector3(3.1, 0, 1.3),
]);
export const PATH = PATH_CURVE.getSpacedPoints(18).map((_, i, all) => {
  // Laid by hand, not plotted: uneven spacing along the curve, a little sideways give, and a
  // few sizes.
  const t = Math.min(1, Math.max(0, (i + noise2(i * 2.3, 1, 13) * 0.15) / (all.length - 1)));
  const p = PATH_CURVE.getPointAt(t);
  const j = noise2(i * 1.7, 3, 11) * 0.11;
  return { x: p.x + j, z: p.z - j, s: 0.22 + ((i * 7) % 5) * 0.025 };
});
// Path stones: warmer, mixed greys and tans, so they read as real stone.
const PATH_STONE = ["#a39c8e", "#b3ab9b", "#968f82", "#bcb19a", "#a8a091"];
// The bench at the end, on the pond's bank, facing the water.
export const BENCH = (() => {
  // On the far (east) bank, looking back across the water at the garden.
  const dx = 0.97, dz = 0.24, d = POND.r + 0.45;
  const x = POND.x + dx * d, z = POND.z + dz * d;
  return { x, z, rot: Math.atan2(POND.x - x, POND.z - z) };
})();

// The fixed lamp: beside the bench at the end of the path, off the stones (spec 016). Each
// plant gets its own lamp too, placed by gardenLayout(). Lit at night.
export const LAMPS = [{ x: 3.95, z: 1.25 }];
export const LAMP_HEIGHT = 0.8;

// The toy palette (spec 016): a bright, lush green, warm earth and white wildflowers.
export const PALETTE = {
  grass: ["#4fc24a", "#46b842", "#5acb52", "#3fae3c", "#66d15a"],
  grassEdge: "#36a03a",
  earth: ["#d9823e", "#e08f4a", "#c8732f"],
  tan: ["#f4c87a", "#eab866"],
  stone: ["#c9c4bb", "#d6d1c6", "#b9b4aa"],
  root: "#8a5a30",
  bush: ["#2f9e45", "#279640", "#38aa4e"],
  water: "#29b8f2",
  lily: "#3dbb4a",
  coral: "#ff5a5f",
  butter: "#ffd23f",
  white: "#ffffff",
};


const c = new Color();
export const pick = (list: string[], r: () => number) => list[Math.floor(r() * list.length)];

// Gives every triangle one colour (flat, low-poly look), with a little random variation.
export function paint(geo: BufferGeometry, colour: (centre: Vector3, r: () => number) => string, seed: number, jitter = 0.05) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute("uv");
  const pos = g.getAttribute("position");
  const cols = new Float32Array(pos.count * 3);
  const r = rng(seed);
  const centre = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    centre.set(
      (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
      (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
      (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
    );
    c.set(colour(centre, r)).offsetHSL(0, 0, (r() - 0.5) * 2 * jitter);
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

// Moves each vertex a little, so shapes look hand-cut rather than perfect.
export function wobble(geo: BufferGeometry, amount: number, seed: number) {
  const pos = geo.getAttribute("position");
  const r = rng(seed);
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    // Same offset for shared corners, so the shape doesn't crack open.
    if (!seen.has(key)) seen.set(key, [(r() - 0.5) * amount, (r() - 0.5) * amount, (r() - 0.5) * amount]);
    const [dx, dy, dz] = seen.get(key)!;
    pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i) + dy, pos.getZ(i) + dz);
  }
  return geo;
}

export const place = (geo: BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0) =>
  geo.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rotY), new Vector3(sx, sy, sz)));

// Cliff profile: [share of the island's radius, height], narrowing to the rocky point.
const CLIFF: [number, number][] = [[0.99, -0.45], [0.94, -1.3], [0.84, -2.3], [0.7, -3.4], [0.54, -4.5], [0.38, -5.5], [0.22, -6.4], [0.1, -7.1]];
function cliffShare(y: number) {
  for (let i = 1; i < CLIFF.length; i++) {
    const [s0, y0] = CLIFF[i - 1], [s1, y1] = CLIFF[i];
    if (y >= y1) return s0 + ((y - y0) / (y1 - y0)) * (s1 - s0);
  }
  return 0.1;
}

// The landmass: rings from the middle of the grass top out to the edge, then down the cliff
// to the rocky point.
function landmass(phone: boolean) {
  const land = phone ? LAND.phone : LAND.laptop;
  const S = land.segments; // segments round
  const rings: Vector3[][] = landRings(land).map((ring) => ring.map(([x, y, z]) => new Vector3(x, y, z)));
  // Cliff profile: [radius share, height], getting narrower and rockier towards the point.
  const r = rng(42);
  for (const [share, y] of CLIFF) {
    const ring: Vector3[] = [];
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2 + (rings.length % 2) * (Math.PI / S);
      const rr = edge(a) * share * (1 + (r() - 0.5) * 0.12);
      ring.push(new Vector3(Math.cos(a) * rr, y + (r() - 0.5) * 0.35, Math.sin(a) * rr));
    }
    rings.push(ring);
  }
  rings.push([new Vector3(0.25, -7.9, -0.1)]);

  const tris: number[] = [];
  const push = (...v: Vector3[]) => v.forEach((p) => tris.push(p.x, p.y, p.z));
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    const down = k >= land.rings; // on the cliff, faces point outwards the other way round
    if (A.length === 1 || B.length === 1) {
      const tip = A.length === 1 ? A[0] : B[0], ring = A.length === 1 ? B : A;
      for (let s = 0; s < S; s++) {
        const p = ring[s], q = ring[(s + 1) % S];
        if (A.length === 1) push(tip, q, p); else push(p, q, tip);
      }
      continue;
    }
    for (let s = 0; s < S; s++) {
      const a0 = A[s], a1 = A[(s + 1) % S], b0 = B[s], b1 = B[(s + 1) % S];
      if (down) { push(a0, a1, b0); push(a1, b1, b0); } else { push(a0, b1, b0); push(a0, a1, b1); }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(tris), 3));

  return paint(geo, (p, r) => {
    const dist = Math.hypot(p.x, p.z);
    if (p.y > -0.3) {
      const dp = Math.hypot(p.x - POND.x, p.z - POND.z) / POND.r;
      // The pond's bank: a narrow mossy edge by the water, not a wide sandy slope.
      if (dp < 0.92) return "#8f9a5e";
      if (dp < 1.05) return pick(["#93a865", "#86a05a"], r);
      return dist > RADIUS * 0.9 ? PALETTE.grassEdge : pick(PALETTE.grass, r);
    }
    // Earth in bands (strata), turning to stone near the point.
    if (p.y > -0.75) return PALETTE.grassEdge;
    if (p.y < -4.6 + noise2(p.x * 2, p.z * 2, 4) * 0.6) return pick(PALETTE.stone, r);
    const band = Math.floor((p.y + noise2(p.x, p.z, 9) * 0.3) / 0.55);
    return band % 3 === 0 ? pick(PALETTE.tan, r) : pick(PALETTE.earth, r);
  }, 1, 0.06);
}

// Bushes: [x, z, size]. Named, so plants and flowers keep clear of them. Exported for #51's
// garden game, which walks round them. Spec 016: no boulders (the path's stones are the only
// stone), the bush by the bench moved back behind it, and one of the southern pair gone (spread out).
export const BUSHES: [number, number, number][] = [[-1.2, -3.1, 0.62], [4.05, -0.55, 0.5], [1.4, -3.4, 0.38]];
// How far a bush reaches out, with its two side lobes.
export const BUSH_REACH = 1.3;

// Two sheep and a lamb grazing on the near side (spec 016). Drawn by one InstancedMesh in
// scene.ts, so #51 can move one by changing its matrix. rot: turn about y (the sheep faces +x).
export const SHEEP = [
  { x: -1.2, z: 2.9, s: 1, rot: 0.4 },
  { x: 0.15, z: 2.75, s: 1, rot: 2.6 },
  { x: -0.65, z: 3.4, s: 0.7, rot: 1.2 },
];
// A sheep's footprint, for plants, grass and flowers: the same for the lamb.
export const SHEEP_CLEAR = 0.45;

// Two chickens near the sheep (spec 016: "add a couple chickens"): one white, one warm
// brown (an instance colour). Drawn by one InstancedMesh of 2, like the sheep; rot as for sheep.
export const CHICKENS = [
  { x: 0.95, z: 3.45, s: 0.8, rot: 2.2, colour: "#ffffff" },
  { x: 1.7, z: 3.25, s: 0.8, rot: 4.0, colour: "#c98a55" },
];
export const CHICKEN_CLEAR = 0.25;

// The hop-up for #51's game (spec 016: "flat trees look weird, we dont need them, just a
// bush by a tree that curly can hop to to get into the plane"): one ordinary rounded bush beside
// one round tree. Curly hops ground -> bush -> tree crown -> the plane, whose line passes beside
// the tree as the island turns. One source for the game: `top` is the y of each top, `ground`
// the grass under its centre (island space), `r` its reach.
const HOP_SPOTS: [string, number, number, number, number][] = [
  // name, x, z, height above the grass, radius
  ["bush", -2.8, -1.1, 0.7, 0.5],
  ["tree", -2.8, -2.2, 1.5, 0.55],
];
export const HOPS = HOP_SPOTS.map(([name, x, z, h, r]) => {
  const ground = heightAt(x, z);
  return { name, x, z, top: ground + h, ground, r };
});

// The bench's seat, for #51 (Curly can sit on it): its height (island y) and which way it faces.
export const BENCH_SEAT = {
  y: heightAt(BENCH.x, BENCH.z) + 0.37 * 1.4,
  facing: { x: Math.sin(BENCH.rot), z: Math.cos(BENCH.rot) },
  halfWidth: 0.39 * 1.4,
};

// Everything a plant, its path, its lamp, a tuft or a flower keeps clear of, besides the path,
// pond and bench: [x, z, reach].
export const PROPS: { x: number; z: number; r: number; kind: string }[] = [
  ...BUSHES.map(([x, z, s]) => ({ x, z, r: s * BUSH_REACH, kind: "bush" })),
  ...HOPS.map((h) => ({ x: h.x, z: h.z, r: h.r, kind: h.name === "tree" ? "tree" : "bush" })),
  ...SHEEP.map((q) => ({ x: q.x, z: q.z, r: SHEEP_CLEAR, kind: "sheep" })),
  ...CHICKENS.map((c) => ({ x: c.x, z: c.z, r: CHICKEN_CLEAR * c.s, kind: "chicken" })),
  ...LAMPS.map((l) => ({ x: l.x, z: l.z, r: 0.07, kind: "lamp" })),
  { x: BENCH.x, z: BENCH.z, r: 0.55, kind: "bench" },
];

function stones() {
  const parts: BufferGeometry[] = [];
  PATH.forEach((p, i) => {
    // Flat, slightly irregular stepping stones of a few sizes.
    // Flat and set into the grass, just proud of it.
    const g = wobble(new CylinderGeometry(p.s, p.s * 1.08, 0.06, 7), 0.035, 120 + i);
    place(g, p.x, heightAt(p.x, p.z) + 0.005, p.z, 1.15 - (i % 3) * 0.1, 1, 0.9, i * 1.3);
    parts.push(paint(g, (_, r) => pick(PATH_STONE, r), 100 + i, 0.06));
  });
  // (No ring of pebbles round the pond, and no boulders: spec 016.)
  return parts;
}

function roots() {
  const parts: BufferGeometry[] = [];
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.4;
    const y = -1.4 - r() * 3.4;
    const share = cliffShare(y) * 0.93; // start just inside the cliff face
    const len = 0.5 + r() * 0.8;
    const g = new ConeGeometry(0.05 + r() * 0.04, len, 4, 2);
    // Hang it from the cliff: thick end at the cliff, point down.
    g.applyMatrix4(new Matrix4().makeRotationX(Math.PI));
    g.translate(0, -len / 2, 0);
    // Lean outwards, away from the cliff.
    g.applyMatrix4(new Matrix4().makeRotationZ(0.35 + r() * 0.25));
    g.applyMatrix4(new Matrix4().makeRotationY(-a));
    place(g, Math.cos(a) * edge(a) * share, y, Math.sin(a) * edge(a) * share);
    parts.push(paint(g, () => PALETTE.root, 600 + i, 0.08));
  }
  return parts;
}

// Lamp posts: a dark post with a little roof. The glass is separate (it glows at night).
function lampPosts(lamps: { x: number; z: number }[]) {
  return lamps.flatMap((l, i) => {
    const y = heightAt(l.x, l.z);
    const post = new CylinderGeometry(0.04, 0.055, LAMP_HEIGHT, 5);
    post.translate(l.x, y + LAMP_HEIGHT / 2, l.z);
    const roof = new ConeGeometry(0.13, 0.1, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(l.x, y + LAMP_HEIGHT + 0.17, l.z);
    // Weathered wood, not black metal.
    return [paint(post, () => "#7a5a3e", 1000 + i, 0.06), paint(roof, () => "#5b4330", 1010 + i, 0.05)];
  });
}
export function lanternGeometry(lamps: { x: number; z: number }[]) {
  return mergeGeometries(lamps.map((l, i) => {
    const g = new BoxGeometry(0.13, 0.17, 0.13);
    g.translate(l.x, heightAt(l.x, l.z) + LAMP_HEIGHT + 0.04, l.z);
    return paint(g, () => "#f3e3b8", 1020 + i, 0.02);
  }));
}

// A small wooden bench: seat, back and four legs, facing +z, then turned to face the pond.
function bench() {
  const wood = ["#9a6a43", "#8b5e3c", "#a8774d"];
  const parts = [
    [new BoxGeometry(0.78, 0.06, 0.26), 0, 0.34, 0],
    [new BoxGeometry(0.78, 0.22, 0.05), 0, 0.55, -0.12],
    ...[[-0.33, -0.09], [0.33, -0.09], [-0.33, 0.09], [0.33, 0.09]].map(([x, z]) => [new BoxGeometry(0.05, 0.34, 0.05), x, 0.17, z]),
    [new BoxGeometry(0.05, 0.26, 0.05), -0.33, 0.47, -0.12],
    [new BoxGeometry(0.05, 0.26, 0.05), 0.33, 0.47, -0.12],
  ] as [BufferGeometry, number, number, number][];
  return parts.map(([g, x, y, z], i) => {
    g.translate(x, y, z);
    place(g, BENCH.x, heightAt(BENCH.x, BENCH.z), BENCH.z, 1.4, 1.4, 1.4, BENCH.rot);
    return paint(g, (_, r) => pick(wood, r), 1100 + i, 0.05);
  });
}

function bushes() {
  const parts: BufferGeometry[] = [];
  const hopBush = HOPS.find((h) => h.name === "bush")!;
  // The hop bush is an ordinary bush, sized so its top is where HOPS says.
  [...BUSHES, [hopBush.x, hopBush.z, (hopBush.top - hopBush.ground) / 1.4] as [number, number, number]].forEach(([x, z, s], i) => {
    const g = wobble(new IcosahedronGeometry(s, 1), s * 0.18, 700 + i);
    place(g, x, heightAt(x, z) + s * 0.55, z, 1, 0.85, 1);
    parts.push(paint(g, (_, r) => pick(PALETTE.bush, r), 800 + i, 0.07));
    // Two smaller rounded lobes at its sides, so it reads chunky, like a toy.
    [[0.55, 0.2], [-0.5, 0.3]].forEach(([dx, dz], k) => {
      const b = new IcosahedronGeometry(s * 0.65, 1);
      place(b, x + dx * s, heightAt(x, z) + s * 0.35, z + dz * s, 1, 0.85, 1);
      parts.push(paint(b, (_, r) => pick(PALETTE.bush, r), 850 + i * 2 + k, 0.07));
    });
  });
  return parts;
}

// The hop tree: a straight trunk and one round crown whose top is where HOPS says.
function hopTree() {
  const t = HOPS.find((h) => h.name === "tree")!;
  const h = t.top - t.ground, cr = t.r, cy = h - cr * 0.85;
  const trunk = new CylinderGeometry(0.08, 0.11, cy, 6);
  trunk.translate(t.x, t.ground + cy / 2 - 0.03, t.z);
  const crown = wobble(new IcosahedronGeometry(cr, 1), cr * 0.08, 3850);
  // Squashed a little; the very top kept at its height (wobble can't lift it past).
  crown.scale(1, 0.85, 1);
  const pos = crown.getAttribute("position");
  for (let k = 0; k < pos.count; k++) pos.setY(k, Math.min(pos.getY(k), cr * 0.85));
  crown.translate(t.x, t.ground + cy, t.z);
  return [paint(trunk, () => "#6b4a30", 3849, 0.05), paint(crown, (_, rr) => pick(PALETTE.bush, rr), 3850, 0.06)];
}

// One sheep, standing at the origin facing +x: a woolly body of puffs, a dark face and four dark
// legs. scene.ts draws the three with one InstancedMesh.
export function sheepGeometry() {
  const parts: BufferGeometry[] = [];
  // The body and its top puff round (more faces), the side puffs plain: one sheep's triangles
  // are drawn three times, and again for the shadows (E97's budget).
  const wool: [number, number, number, number][] = [[0, 0.3, 0, 0.17], [0.02, 0.4, 0, 0.12], [0.13, 0.32, 0.04, 0.13], [-0.13, 0.3, -0.03, 0.14], [0, 0.31, 0.11, 0.11], [0, 0.3, -0.11, 0.11]];
  wool.forEach(([wx, wy, wz, ws], k) => {
    const g = new IcosahedronGeometry(ws, k < 2 ? 1 : 0);
    g.translate(wx, wy, wz);
    parts.push(paint(g, (_, r) => pick(["#f7f4ec", "#eeeae0", "#ffffff"], r), 4300 + k, 0.03));
  });
  const head = new IcosahedronGeometry(0.08, 0);
  head.applyMatrix4(new Matrix4().makeScale(1.25, 1, 0.9));
  head.translate(0.25, 0.36, 0);
  parts.push(paint(head, () => "#3a3330", 4310, 0.03));
  [[0.1, 0.07], [0.1, -0.07], [-0.1, 0.07], [-0.1, -0.07]].forEach(([lx, lz], k) => {
    const g = new CylinderGeometry(0.025, 0.025, 0.2, 4, 1, true); // open ends: hidden anyway
    g.translate(lx, 0.1, lz);
    parts.push(paint(g, () => "#3a3330", 4315 + k, 0.03));
  });
  return mergeGeometries(parts);
}

// One chicken at the origin facing +x, about half a sheep's height: a plump white body (tinted
// per chicken by its instance colour), a red comb and wattle, a yellow beak and little legs.
export function chickenGeometry() {
  const parts: BufferGeometry[] = [];
  const body = new IcosahedronGeometry(0.11, 1);
  body.applyMatrix4(new Matrix4().makeScale(1.25, 1, 0.95));
  body.translate(-0.01, 0.15, 0);
  parts.push(paint(body, (_, r) => pick(["#ffffff", "#f6f3ec"], r), 4400, 0.03));
  const tail = new ConeGeometry(0.05, 0.1, 4);
  tail.rotateZ(0.7);
  tail.translate(-0.13, 0.22, 0);
  parts.push(paint(tail, () => "#f6f3ec", 4401, 0.03));
  const head = new IcosahedronGeometry(0.06, 0);
  head.translate(0.11, 0.26, 0);
  parts.push(paint(head, () => "#ffffff", 4402, 0.02));
  const comb = new BoxGeometry(0.06, 0.04, 0.015);
  comb.translate(0.11, 0.32, 0);
  parts.push(paint(comb, () => "#e0322b", 4403, 0.02));
  const wattle = new IcosahedronGeometry(0.018, 0);
  wattle.translate(0.15, 0.22, 0);
  parts.push(paint(wattle, () => "#e0322b", 4404, 0.02));
  const beak = new ConeGeometry(0.022, 0.05, 4);
  beak.rotateZ(-Math.PI / 2);
  beak.translate(0.18, 0.26, 0);
  parts.push(paint(beak, () => "#ffc21a", 4405, 0.02));
  [0.035, -0.035].forEach((lz, k) => {
    const leg = new CylinderGeometry(0.01, 0.01, 0.07, 3, 1, true);
    leg.translate(0, 0.035, lz);
    parts.push(paint(leg, () => "#f0a020", 4406 + k, 0.02));
  });
  return mergeGeometries(parts);
}

// Lily pad with a notch, and a little coral flower.
function lily() {
  // A few lily pads of different sizes, one in flower.
  const pads: [number, number, number, number][] = [[-0.3, 0.15, 0.28, 0.4], [0.45, -0.35, 0.2, 2.1], [0.2, 0.55, 0.16, 4.0]];
  const parts = pads.map(([dx, dz, r, rot], i) => {
    const pad = new CylinderGeometry(r, r, 0.03, 9, 1, false, 0.4, Math.PI * 2 - 0.4);
    place(pad, POND.x + dx, WATER_Y + 0.02, POND.z + dz, 1, 1, 1, rot);
    return paint(pad, () => PALETTE.lily, 900 + i);
  });
  const flower = new IcosahedronGeometry(0.08, 0);
  place(flower, POND.x - 0.25, WATER_Y + 0.08, POND.z + 0.1, 1, 0.7, 1);
  return [...parts, paint(flower, () => PALETTE.coral, 901)];
}

// Clumps of reeds round the pond's bank (skipping where the path and bench come close), so the
// pond looks like it grew there.
function reeds() {
  const parts: BufferGeometry[] = [];
  const r = rng(61);
  [0.4, 1.3, 2.3, 3.4, 4.6, 5.5].forEach((a, c) => {
    const bx = POND.x + Math.cos(a) * POND.r * 1.0, bz = POND.z + Math.sin(a) * POND.r * 1.0;
    if (Math.hypot(bx - BENCH.x, bz - BENCH.z) < 0.8 || PATH.some((p) => Math.hypot(bx - p.x, bz - p.z) < 0.55)) return;
    for (let k = 0; k < 5; k++) {
      const h = 0.35 + r() * 0.3;
      const g = new ConeGeometry(0.025, h, 3);
      g.translate(0, h / 2, 0);
      g.applyMatrix4(new Matrix4().makeRotationZ((r() - 0.5) * 0.35));
      const x = bx + (r() - 0.5) * 0.28, z = bz + (r() - 0.5) * 0.28;
      place(g, x, heightAt(x, z) - 0.02, z, 1, 1, 1, r() * Math.PI);
      parts.push(paint(g, (_, rr) => pick(["#6f8f45", "#7d9a4c", "#8a8f4a"], rr), 1400 + c * 10 + k, 0.05));
    }
    // A cattail or two.
    const top = new CylinderGeometry(0.04, 0.04, 0.14, 5);
    place(top, bx, heightAt(bx, bz) + 0.55, bz);
    parts.push(paint(top, () => "#6b4a30", 1490 + c, 0.04));
  });
  return parts;
}

// Built in two halves, so the browser gets a break in between (eval E16).
export const landGeometry = (phone: boolean) => landmass(phone);
export const detailGeometry = (lamps: { x: number; z: number }[]) =>
  mergeGeometries([...stones(), ...roots(), ...bushes(), ...lily(), ...reeds(), ...lampPosts(lamps), ...bench(), ...hopTree()]);

// Grass tufts and wildflowers spots: on the grass, away from the pond and the path.
// `avoid`: spots to keep clear, such as the plants.
export type Spot = { x: number; z: number; r: number };
export function grassSpots(count: number, seed: number, minR = 0, maxR = 0.95, avoid: Spot[] = []) {
  const r = rng(seed);
  const spots: { x: number; z: number; y: number; s: number; rot: number }[] = [];
  let tries = 0;
  while (spots.length < count && tries++ < count * 30) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(minR * minR + r() * (maxR * maxR - minR * minR)) * edge(a);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r * 1.3) continue;
    if (PATH.some((p) => Math.hypot(x - p.x, z - p.z) < 0.5)) continue;
    if (avoid.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) continue;
    if (PROPS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.15)) continue;
    spots.push({ x, z, y: heightAt(x, z), s: 0.7 + r() * 0.6, rot: r() * Math.PI * 2 });
  }
  return spots;
}

export function tuftGeometry() {
  const blades = [0, 1, 2, 3].map((i) => {
    const g = new ConeGeometry(0.04, 0.26 + (i % 2) * 0.08, 3);
    g.translate(0, 0.13, 0);
    g.applyMatrix4(new Matrix4().makeRotationZ((i - 1.5) * 0.28));
    g.applyMatrix4(new Matrix4().makeRotationY(i * 1.7));
    return paint(g, (p) => (p.y > 0.12 ? "#a8d672" : "#7aad5c"), 1000 + i, 0.04);
  });
  return mergeGeometries(blades);
}

export function waterGeometry() {
  const g = new CylinderGeometry(POND.r * 0.97, POND.r * 0.7, 0.3, 16);
  place(g, POND.x, WATER_Y - 0.15, POND.z);
  return g;
}

// The pond's surface: a disc in rings, so its corners can ripple (scene.ts moves them).
export function waterSurface() {
  const g = new RingGeometry(0.001, POND.r * 0.96, 18, 4);
  g.rotateX(-Math.PI / 2);
  g.translate(POND.x, WATER_Y + 0.004, POND.z);
  g.deleteAttribute("uv");
  return g;
}

export function cloudGeometry(seed: number) {
  const r = rng(seed);
  const n = 4 + Math.floor(r() * 2);
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const s = 0.55 + r() * 0.55 - Math.abs(i - (n - 1) / 2) * 0.12;
    const g = wobble(new IcosahedronGeometry(s, 1), s * 0.12, seed * 10 + i);
    place(g, (i - (n - 1) / 2) * 0.75, r() * 0.25, (r() - 0.5) * 0.5, 1, 0.75, 1);
    parts.push(paint(g, (p) => (p.y < -0.15 ? "#e8eef5" : "#ffffff"), seed * 20 + i, 0.02));
  }
  return mergeGeometries(parts);
}

// The garden's layout from its plants (spec 016): where each plant grows, its stepping-stone
// path from the main path, its sign, its lamp, and the angle the island opens at. Pure, so the
// scene draws it, the evals check it and #51's game reads the same numbers.
//
// Plants: picked from a hash of the slug, so each stays put between builds. Plants come oldest
// first, so a new one only has to dodge the older ones and never moves them. A spot keeps clear
// of the pond, every path stone, the props and the other plants (spec 016: "i want things
// spread out more"); if the island gets crowded only the spacing between plants relaxes.
export type PlantIn = { slug: string; r: number; covered: boolean };
type Stone = { x: number; z: number; s: number };
const GAP = 0.3; // nothing comes nearer a path stone's edge than this (E126)
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const edgeGap = (a: { x: number; z: number }, ar: number, b: { x: number; z: number }, br: number) => dist(a, b) - ar - br;

// A plant's own path: from a main path stone towards it, small stones about 0.45 apart, the last
// at the edge of its bed.
function branchTo(p: { x: number; z: number; r: number }, from: Stone, seed: number) {
  const dx = p.x - from.x, dz = p.z - from.z, d = Math.hypot(dx, dz);
  // The first stone just off the main stone, the last at the bed's edge, at most 0.5 apart.
  const a = from.s + 0.32, b = Math.max(a, d - p.r - 0.1);
  const n = b - a < 0.05 ? 1 : Math.ceil((b - a) / 0.5) + 1;
  const out: Stone[] = [];
  for (let k = 0; k < n; k++) {
    const t = (n === 1 ? (a + b) / 2 : a + ((b - a) * k) / (n - 1)) / d, jit = noise2(seed * 3.1, k * 1.7, 21) * 0.04;
    out.push({ x: from.x + dx * t - (dz / d) * jit, z: from.z + dz * t + (dx / d) * jit, s: 0.16 + (k % 2) * 0.03 });
  }
  return out;
}

export function gardenLayout(plants: PlantIn[]) {
  type Placed = PlantIn & { x: number; z: number; y: number; rot: number; sign: { x: number; z: number; yaw: number }; branch: Stone[]; stand: { x: number; z: number }; lamp: { x: number; z: number } };
  const placed: Placed[] = [];
  const stones = () => [...PATH, ...placed.flatMap((p) => p.branch)];
  const clearOfAll = (o: { x: number; z: number }, r: number, gap: number, skip?: Placed) =>
    dist(o, POND) > POND.r + r + 0.3 &&
    PROPS.every((q) => edgeGap(o, r, q, q.r) >= gap) &&
    placed.every((q) => q === skip || (edgeGap(o, r, q, q.r) >= gap && dist(o, q.stand) > r + 0.25 && dist(o, q.lamp) > r + 0.15));
  // The newest uncovered plant sets the opening view (below), so its spot must also keep the hop
  // bush and tree in sight from there: no plant in front of them, and the tree in front of none.
  const newestSlug = [...plants].reverse().find((p) => !p.covered)?.slug;
  const keepsHopsInSight = (cand: { x: number; z: number; r: number }) => {
    const a = Math.atan2(-cand.x, cand.z) - 0.6, c = Math.cos(a), sn = Math.sin(a);
    const v = (o: { x: number; z: number }) => ({ x: o.x * c + o.z * sn, z: -o.x * sn + o.z * c });
    return [...placed, cand].every((o) => {
      const ov = v(o);
      return HOPS.every((h) => {
        const hv = v(h);
        const plantInFront = ov.z > hv.z && Math.abs(ov.x - hv.x) < o.r + h.r * 0.6;
        const hopInFront = h.name === "tree" && hv.z > ov.z && Math.abs(ov.x - hv.x) < o.r * 0.6 + h.r;
        return !plantInFront && !hopInFront;
      });
    });
  };
  for (const pl of plants) {
    const rand = rng(hash(pl.slug));
    let spot: Placed | null = null;
    // Strict first; if the island is crowded, the rules relax in steps rather than fail: first the
    // spacing between plants, then room round the hop pair and the view rule, then the gaps.
    for (let tries = 0; !spot && tries < 4000; tries++) {
      const level = tries < 1500 ? 0 : tries < 2500 ? 1 : tries < 3500 ? 2 : 3;
      const spread = level ? 0 : tries < 300 ? 0.9 : tries < 700 ? 0.6 : tries < 1100 ? 0.35 : 0.15;
      const gap = [GAP, GAP, 0.1, -9][level], room = [0.35, 0.2, 0.05, -9][level];
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(0.04 + rand() * 0.62) * edge(a) * 0.95;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const at = { x, z, r: pl.r };
      if (Math.hypot(x, z) + pl.r * 1.45 > edge(a) * 0.95 && level < 3) continue;
      if (!stones().every((st) => edgeGap(at, pl.r, st, st.s) >= gap)) continue;
      if (level < 3 && (!clearOfAll(at, pl.r, room) || !placed.every((q) => edgeGap(at, pl.r, q, q.r) >= spread))) continue;
      // Curly's corner: room round the hop bush and tree for #51's game.
      if (!HOPS.every((h) => edgeGap(at, pl.r, h, h.r) >= [0.9, 0.4, 0.1, -9][level])) continue;
      if (pl.slug === newestSlug && level === 0 && tries < 1400 && !keepsHopsInSight(at)) continue;
      // Its path, from one of the three nearest main stones, clear of everything else.
      const near = [...PATH].sort((p, q) => dist(p, at) - dist(q, at)).slice(0, 3);
      let branch: Stone[] | null = null;
      for (const from of near) {
        const b = branchTo(at, from, placed.length + 1);
        const ok = level >= 2 || b.every((st) =>
          dist(st, POND) > POND.r + st.s + 0.15 &&
          PROPS.every((q) => edgeGap(st, st.s, q, q.r) >= gap) &&
          placed.every((q) => edgeGap(st, st.s, q, q.r) >= gap && dist(st, q.stand) > st.s + gap + 0.05 && dist(st, q.lamp) > st.s + gap + 0.07) &&
          // not along the main path: only the first stone may come near it
          PATH.every((m) => m === from || edgeGap(st, st.s, m, m.s) >= 0.12));
        if (ok) { branch = b; break; }
      }
      if (!branch) continue;
      spot = { ...pl, x, z, y: heightAt(x, z), rot: 0, sign: { x: 0, z: 0, yaw: 0 }, branch, stand: { x, z }, lamp: { x, z } };
    }
    if (!spot) throw new Error(`no room on the island for ${pl.slug}`); // (level 3 takes any spot, so never)
    placed.push(spot);
  }

  // The island opens turned so the newest note's plant faces the visitor, a little off centre
  // (spec 015: -0.6).
  const newest = [...placed].reverse().find((p) => !p.covered);
  const angle = newest ? Math.atan2(-newest.x, newest.z) - 0.6 : -0.5;
  const c = Math.cos(angle), sn = Math.sin(angle);
  const view = (o: { x: number; z: number }) => ({ x: o.x * c + o.z * sn, z: -o.x * sn + o.z * c }); // x' across, z' towards the camera

  // Each plant's sign and lamp, once the angle is known. The sign stands to one side of the
  // plant, turned to the visitor; the lamp on the other side (spec 016: "a lightpost by
  // each note too. just not directly in front"): never between the plant and its path, and
  // never in front of the plant or its sign from the opening view.
  const angleOff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const toPath = (p: Placed) => Math.atan2(p.branch[p.branch.length - 1].z - p.z, p.branch[p.branch.length - 1].x - p.x);
  const room = (p: Placed, o: { x: number; z: number }, r: number) =>
    stones().every((st) => edgeGap(o, r, st, st.s) >= GAP) && clearOfAll(o, r, GAP, p) && Math.hypot(o.x, o.z) < 4.6;
  // Signs first (spec 016: "the signs should be facing teh walking path"): at the edge of the bed,
  // just beside the end of the plant's own path, so a visitor at its last stone has the sign in
  // front and the plant behind it; its card turned to face that stone. Worked out from the
  // generated path, so a new plant's sign does the same.
  for (const p of placed) {
    const last = p.branch[p.branch.length - 1], pv = view(p);
    // The plant turned to its path: its own +x towards the path's end (a turn by rot about y
    // takes +x to the direction -rot).
    p.rot = -toPath(p);
    const signRoom = (o: { x: number; z: number }) =>
      placed.every((q) => q === p || (edgeGap(o, 0.15, q, q.r) >= GAP && dist(o, q.stand) > 0.5)) &&
      PROPS.every((q) => edgeGap(o, 0.15, q, q.r) >= GAP) &&
      stones().every((st) => edgeGap(o, 0.15, st, st.s) >= (p.branch.includes(st) ? 0.03 : GAP));
    let best: { phi: number; score: number } | null = null;
    for (const d of [0.5, -0.5, 0.65, -0.65, 0.8, -0.8, 0.95, -0.95]) {
      const phi = toPath(p) + d, at = { x: p.x + Math.cos(phi) * (p.r + 0.05), z: p.z + Math.sin(phi) * (p.r + 0.05) };
      if (!signRoom(at)) continue;
      const score = -Math.abs(d) + Math.min(0.3, (view(at).z - pv.z) * 0.3); // nearest the path, then towards the visitor
      if (!best || score > best.score) best = { phi, score };
    }
    if (!best) best = { phi: toPath(p) + 0.6, score: 0 }; // crowded: beside the path's end anyway
    p.stand = { x: p.x + Math.cos(best.phi) * (p.r + 0.05), z: p.z + Math.sin(best.phi) * (p.r + 0.05) };
    // Into the plant's own frame (undoing its turn by rot about y).
    const c0 = Math.cos(p.rot), s0 = Math.sin(p.rot);
    const local = (wx: number, wz: number) => ({ x: wx * c0 - wz * s0, z: wx * s0 + wz * c0 });
    const at = local(p.stand.x - p.x, p.stand.z - p.z), to = local(last.x - p.stand.x, last.z - p.stand.z);
    p.sign = { x: at.x, z: at.z, yaw: Math.atan2(to.x, to.z) };
  }
  // Then lamps: beside each plant, never between it and its path, and never in front of any plant
  // or sign from the opening view (nearer the camera and overlapping it across the view).
  const inFront = (lv: { x: number; z: number }) =>
    HOPS.some((h) => { const hv = view(h); return lv.z > hv.z && Math.abs(lv.x - hv.x) < h.r * 0.7; }) ||
    placed.some((o) => {
      const ov = view(o), sv = view(o.stand);
      return (lv.z > ov.z - 0.05 && Math.abs(lv.x - ov.x) < o.r + 0.2) || (lv.z > sv.z - 0.05 && Math.abs(lv.x - sv.x) < 0.35);
    });
  for (const p of placed) {
    const pv = view(p), sv = view(p.stand), phi = Math.atan2(p.stand.z - p.z, p.stand.x - p.x);
    let best: { lamp: { x: number; z: number }; score: number } | null = null;
    for (let j = 0; j < 36 * 3; j++) {
      const psi = ((j % 36) / 36) * Math.PI * 2, out = p.r + 0.25 + Math.floor(j / 36) * 0.12;
      const lamp = { x: p.x + Math.cos(psi) * out, z: p.z + Math.sin(psi) * out };
      if (angleOff(psi, toPath(p)) < 1.0 || angleOff(psi, phi) < 0.8 || !room(p, lamp, 0.07)) continue;
      if (placed.some((o) => o !== p && dist(lamp, o.lamp) < 0.6 && o.lamp.x !== o.x)) continue;
      const lv = view(lamp);
      if (inFront(lv)) continue;
      // Beside: level with the plant across the view, away from its sign.
      const score = -Math.abs(lv.z - pv.z) + Math.min(1, Math.abs(lv.x - sv.x)) * 0.3 - (out - p.r) * 0.5;
      if (!best || score > best.score) best = { lamp, score };
    }
    // Crowded: anywhere beside it, off its path and its sign, even if it then stands in front.
    if (!best) {
      const psi = toPath(p) + Math.PI + 1.2;
      best = { lamp: { x: p.x + Math.cos(psi) * (p.r + 0.25), z: p.z + Math.sin(psi) * (p.r + 0.25) }, score: 0 };
    }
    p.lamp = best.lamp;
  }
  const branches = placed.flatMap((p) => p.branch);
  const lamps = [...LAMPS, ...placed.map((p) => p.lamp)];
  return { plants: placed, branches, lamps, angle };
}

// Side paths' stones: drawn as one mesh.
export function branchGeometry(stones: Stone[]) {
  if (!stones.length) return null;
  return mergeGeometries(stones.map((st, i) => {
    const g = wobble(new CylinderGeometry(st.s, st.s * 1.08, 0.08, 7), 0.02, 1300 + i);
    place(g, st.x, heightAt(st.x, st.z) + 0.025, st.z, 1.1, 1, 0.92, i * 0.9);
    return paint(g, (_, r) => pick(PATH_STONE, r), 1300 + i, 0.07);
  }));
}
