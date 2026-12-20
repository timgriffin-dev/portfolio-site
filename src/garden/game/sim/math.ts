// Small pure maths for the sim (no three.js): points, easing, angles, a seeded random, the
// plane's orientation, and the curves the joyride flies (the same formulas as three's centripetal
// Catmull-Rom and cubic Bézier, walked by arc length).
export type V3 = { x: number; y: number; z: number };
export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const add = (a: V3, b: V3, k = 1): V3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const lerp = (a: V3, b: V3, k: number): V3 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

export const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
export const smooth = (k: number) => { k = clamp01(k); return k * k * (3 - 2 * k); };
export const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// Turns `from` towards `to` by `rate`·dt of the way (the shortest way round).
export const turnTo = (from: number, to: number, k: number) => from + wrap(to - from) * Math.min(1, k);

// mulberry32, seeded: the same numbers every run.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The quaternion [x, y, z, w] of an Euler turn in "YZX" order (heading, then climb, then roll),
// as three's Quaternion.setFromEuler: the plane's orientation.
export function quatYZX(x: number, y: number, z: number): [number, number, number, number] {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 + s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
export function rotate(v: V3, q: [number, number, number, number]): V3 {
  const [qx, qy, qz, qw] = q;
  const tx = 2 * (qy * v.z - qz * v.y), ty = 2 * (qz * v.x - qx * v.z), tz = 2 * (qx * v.y - qy * v.x);
  return { x: v.x + qw * tx + qy * tz - qz * ty, y: v.y + qw * ty + qz * tx - qx * tz, z: v.z + qw * tz + qx * ty - qy * tx };
}

// A curve walked by arc length (200 divisions, as three's Curve).
export type Curve = { point(t: number): V3; lengths: number[] };
function lengthsOf(point: (t: number) => V3) {
  const out = [0];
  let last = point(0), sum = 0;
  for (let d = 1; d <= 200; d++) { const p = point(d / 200); sum += len(sub(p, last)); out.push(sum); last = p; }
  return out;
}
function uToT(c: Curve, u: number) {
  const L = c.lengths, il = L.length, target = u * L[il - 1];
  let low = 0, high = il - 1, i = 0;
  while (low <= high) {
    i = Math.floor(low + (high - low) / 2);
    const cmp = L[i] - target;
    if (cmp < 0) low = i + 1; else if (cmp > 0) high = i - 1; else { high = i; break; }
  }
  i = high;
  if (L[i] === target) return i / (il - 1);
  return (i + (target - L[i]) / (L[i + 1] - L[i])) / (il - 1);
}
export const pointAt = (c: Curve, u: number) => c.point(uToT(c, u));
export function tangentAt(c: Curve, u: number) {
  const t = uToT(c, u), d = 0.0001;
  return norm(sub(c.point(Math.min(1, t + d)), c.point(Math.max(0, t - d))));
}
const cubic = (x0: number, x1: number, t0: number, t1: number, t: number) =>
  x0 + t0 * t + (-3 * x0 + 3 * x1 - 2 * t0 - t1) * t * t + (2 * x0 - 2 * x1 + t0 + t1) * t * t * t;
function nonUniform(x0: number, x1: number, x2: number, x3: number, d0: number, d1: number, d2: number, t: number) {
  const t1 = ((x1 - x0) / d0 - (x2 - x0) / (d0 + d1) + (x2 - x1) / d1) * d1;
  const t2 = ((x2 - x1) / d1 - (x3 - x1) / (d1 + d2) + (x3 - x2) / d2) * d1;
  return cubic(x1, x2, t1, t2, t);
}
// three's CatmullRomCurve3(points, false, "centripetal").
export function catmullRom(points: V3[]): Curve {
  const l = points.length;
  const point = (t: number) => {
    const p = (l - 1) * t;
    let i = Math.floor(p), w = p - i;
    if (w === 0 && i === l - 1) { i = l - 2; w = 1; }
    const p1 = points[i], p2 = points[i + 1];
    const p0 = i > 0 ? points[i - 1] : add(points[0], sub(points[0], points[1]));
    const p3 = i + 2 < l ? points[i + 2] : add(points[l - 1], sub(points[l - 1], points[l - 2]));
    const sq = (a: V3, b: V3) => ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2) ** 0.25;
    let d0 = sq(p0, p1), d1 = sq(p1, p2), d2 = sq(p2, p3);
    if (d1 < 1e-4) d1 = 1;
    if (d0 < 1e-4) d0 = d1;
    if (d2 < 1e-4) d2 = d1;
    return { x: nonUniform(p0.x, p1.x, p2.x, p3.x, d0, d1, d2, w), y: nonUniform(p0.y, p1.y, p2.y, p3.y, d0, d1, d2, w), z: nonUniform(p0.z, p1.z, p2.z, p3.z, d0, d1, d2, w) };
  };
  return { point, lengths: lengthsOf(point) };
}
export function bezier(a: V3, b: V3, c: V3, d: V3): Curve {
  const f = (t: number, p0: number, p1: number, p2: number, p3: number) => { const k = 1 - t; return k * k * k * p0 + 3 * k * k * t * p1 + 3 * k * t * t * p2 + t * t * t * p3; };
  const point = (t: number) => ({ x: f(t, a.x, b.x, c.x, d.x), y: f(t, a.y, b.y, c.y, d.y), z: f(t, a.z, b.z, c.z, d.z) });
  return { point, lengths: lengthsOf(point) };
}

// The island turns about y by its angle (three's rotation.y): island space <-> world space.
export const toWorld = (p: V3, a: number): V3 => ({ x: p.x * Math.cos(a) + p.z * Math.sin(a), y: p.y, z: -p.x * Math.sin(a) + p.z * Math.cos(a) });
export const toIsland = (p: V3, a: number): V3 => toWorld(p, -a);
