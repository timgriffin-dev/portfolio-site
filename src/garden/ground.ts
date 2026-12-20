// The island's ground as plain numbers (no three.js), so the drawn island (island.ts) and the
// garden game's simulation (game/, which runs in Node too) read one source: the grass height,
// the outline, the pond and its water level, and the land mesh's own top surface.
import { noise2 } from "./random.ts";

export const RADIUS = 5;
export const POND = { x: 1.7, z: 1.3, r: 1.3 }; // a touch bigger

// Height of the grass top at (x, z): gentle bumps and a slight dome, levelled round the pond so
// the water reaches its rim all the way round (a pond sits level; before, the water filled only
// the low side of a sloping bowl), with a basin under the water.
const natural = (x: number, z: number) => {
  const r = Math.hypot(x, z) / RADIUS;
  return 0.3 * noise2(x * 0.45, z * 0.45, 7) + 0.08 * noise2(x * 1.6, z * 1.6, 11) + 0.3 * (1 - r * r);
};
const smooth = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const POND_LEVEL = natural(POND.x, POND.z) - 0.05;
export function heightAt(x: number, z: number) {
  let h = natural(x, z);
  const dp = Math.hypot(x - POND.x, z - POND.z) / POND.r;
  if (dp < 1.7) h = POND_LEVEL + (h - POND_LEVEL) * smooth((dp - 1.05) / 0.65); // level ground round it
  if (dp < 0.95) h -= 0.45 * (1 - smooth((dp - 0.5) / 0.45)); // the basin under the water
  return h;
}

// The island's outline wobbles a little, so it isn't a perfect circle.
export const edge = (a: number) => RADIUS * (1 + 0.07 * noise2(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 3));

// The water sits a little below the lowest point of the pond's rim.
export const WATER_Y = POND_LEVEL - 0.035; // just below the level rim, all the way round

// The land mesh's grass top: a centre point and `top` staggered rings of `segments` points, each
// on heightAt (the outer ring a touch lower). island.ts builds its mesh from these, and the game
// stands Curly on the same triangles (surfaceAt), so his feet meet the grass as drawn.
export type Land = { segments: number; rings: number };
export const LAND = { laptop: { segments: 48, rings: 12 }, phone: { segments: 36, rings: 9 } };
export function landRings({ segments: S, rings: TOP }: Land) {
  const rings: [number, number, number][][] = [[[0, heightAt(0, 0), 0]]];
  for (let i = 1; i <= TOP; i++) {
    const ring: [number, number, number][] = [];
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2 + (i % 2) * (Math.PI / S); // staggered rings make nicer triangles
      const rr = edge(a) * (i / TOP);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      ring.push([x, i === TOP ? heightAt(x, z) - 0.05 : heightAt(x, z), z]);
    }
    rings.push(ring);
  }
  return rings;
}

