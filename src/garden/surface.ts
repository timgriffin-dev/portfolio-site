// The land mesh's grass top as numbers (ground.ts's rings, triangulated as island.ts draws them),
// so the garden game stands Curly on the grass as drawn. Only the game imports this.
import { LAND, heightAt, landRings, type Land } from "./ground.ts";

// The top's triangles, bucketed on a 0.5-unit grid so a lookup tests only a few.
type Tri = number[]; // x0 y0 z0 x1 y1 z1 x2 y2 z2
const B = 0.5, BN = 24, BO = 6; // buckets over [-6, 6]
const meshes = new Map<string, Tri[][]>();
function buckets(land: Land) {
  const key = `${land.segments}/${land.rings}`;
  let out = meshes.get(key);
  if (out) return out;
  const rings = landRings(land), S = land.segments, tris: Tri[] = [];
  for (let s = 0; s < S; s++) tris.push([...rings[0][0], ...rings[1][(s + 1) % S], ...rings[1][s]]);
  for (let k = 1; k < rings.length - 1; k++) {
    const A = rings[k], C = rings[k + 1];
    for (let s = 0; s < S; s++) {
      const a0 = A[s], a1 = A[(s + 1) % S], b0 = C[s], b1 = C[(s + 1) % S];
      tris.push([...a0, ...b1, ...b0], [...a0, ...a1, ...b1]);
    }
  }
  out = Array.from({ length: BN * BN }, () => []);
  for (const t of tris) {
    const xs = [t[0], t[3], t[6]], zs = [t[2], t[5], t[8]];
    const i0 = Math.floor((Math.min(...xs) + BO) / B), i1 = Math.floor((Math.max(...xs) + BO) / B);
    const j0 = Math.floor((Math.min(...zs) + BO) / B), j1 = Math.floor((Math.max(...zs) + BO) / B);
    for (let j = Math.max(0, j0); j <= Math.min(BN - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(BN - 1, i1); i++) out[j * BN + i].push(t);
  }
  meshes.set(key, out);
  return out;
}
// The drawn grass top's height at (x, z) (heightAt off the mesh).
export function surfaceAt(x: number, z: number, land: Land = LAND.laptop) {
  const i = Math.floor((x + BO) / B), j = Math.floor((z + BO) / B);
  if (i >= 0 && j >= 0 && i < BN && j < BN) {
    for (const t of buckets(land)[j * BN + i]) {
      const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d;
      const v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d;
      const w = 1 - u - v;
      if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) return u * t[1] + v * t[4] + w * t[7];
    }
  }
  return heightAt(x, z);
}
