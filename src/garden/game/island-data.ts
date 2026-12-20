// The island as the game needs it, worked out from the layout object scene.ts builds (the same
// data as __garden.layout()) and ground.ts: what he can hop onto, the walk grid, the bench and its
// hop spot, the stone the plane drops him on, the lamps and the pond. Nothing is placed here:
// every position comes from the garden (spec 020: the two "need to understand each other").
import { LAND, WATER_Y, edge, heightAt, type Land } from "../ground.ts";
import { surfaceAt } from "../surface.ts";

export type Spot = { x: number; z: number };
export type Platform = { name: string; kind: string; x: number; z: number; top: number; r: number };
export type IslandData = {
  radius: number; angle: number; land: Land;
  platforms: Platform[];
  grid: { cell: number; n: number; x0: number; z0: number; rows: string[] };
  bench: { x: number; z: number; top: number; facing: number; seat: { x: number; y: number; z: number } };
  benchHop: Spot; stroll: Spot; pathEnd: Spot;
  planeLine: { rot: number; tree: { x: number; z: number; top: number } };
  dropSpot: { x: number; y: number; z: number };
  lamps: Spot[]; pond: { x: number; z: number; r: number; surface: number }; pad: { x: number; y: number; z: number };
  path: Spot[]; stones: Spot[];
};

type Layout = {
  radius: number; angle: number; pond: { x: number; z: number; r: number }; path: Spot[]; branches?: Spot[];
  bench: { x: number; z: number; rot: number }; lamps: Spot[]; bushes: [number, number, number][];
  sheep: (Spot & { s: number })[]; sheepClear: number; chickens: (Spot & { s: number })[]; chickenClear: number;
  hops: { name: string; x: number; z: number; top: number; ground: number; r: number }[];
  plants: (Spot & { slug: string; r: number; stand: Spot; lamp?: Spot | null })[];
  tops?: Record<string, number>; land?: Land;
};

const CELL = 0.2, HALF = 5.6, N = Math.round((HALF * 2) / CELL);
// The bench seat: 0.37 up in the bench's model, scaled 1.4 (island.ts); his hips sit on it.
const SEAT_UP = 0.37 * 1.4, HIP = 0.11;

export const groundY = (I: IslandData, x: number, z: number) => surfaceAt(x, z, I.land);
export const onIsland = (x: number, z: number, margin = 0.35) => Math.hypot(x, z) < edge(Math.atan2(z, x)) - margin;
export const inPond = (I: IslandData, x: number, z: number) => Math.hypot(x - I.pond.x, z - I.pond.z) < I.pond.r;
// In the water: inside the pond where the ground is below its surface (its rim is dry bank).
export const inWater = (I: IslandData, x: number, z: number) => inPond(I, x, z) && heightAt(x, z) < I.pond.surface;
// 0 on land, rising to 1 once the water reaches his chest.
export const wetness = (I: IslandData, x: number, z: number, chest: number) =>
  inPond(I, x, z) ? Math.max(0, Math.min(1, (I.pond.surface - heightAt(x, z)) / chest)) : 0;
// His feet: on the grass as drawn, or hanging chest-deep under the surface once out of his depth.
export const bodyY = (I: IslandData, x: number, z: number, chest: number) =>
  inPond(I, x, z) ? Math.max(Math.min(groundY(I, x, z), heightAt(x, z)), I.pond.surface - chest) : groundY(I, x, z);

export function cellOf(I: IslandData, x: number, z: number) {
  const g = I.grid;
  return [Math.floor((x - g.x0) / g.cell), Math.floor((z - g.z0) / g.cell)];
}
export function cellAt(I: IslandData, x: number, z: number) {
  const [i, j] = cellOf(I, x, z);
  return I.grid.rows[j]?.[i] ?? "#";
}
export const cellCentre = (I: IslandData, i: number, j: number) => ({ x: I.grid.x0 + (i + 0.5) * I.grid.cell, z: I.grid.z0 + (j + 0.5) * I.grid.cell });
// The land cell nearest (x, z), optionally only those `ok` allows.
export function nearestLand(I: IslandData, x: number, z: number, ok?: (x: number, z: number) => boolean) {
  let best: Spot | null = null, bd = Infinity;
  I.grid.rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== ".") continue;
      const c = cellCentre(I, i, j), d = (c.x - x) ** 2 + (c.z - z) ** 2;
      if (d < bd && (!ok || ok(c.x, c.z))) { bd = d; best = c; }
    }
  });
  return best as Spot | null;
}

export function fromLayout(L: Layout): IslandData {
  const land = L.land ?? LAND.laptop;
  const top = (name: string, formula: number) => L.tops?.[name] ?? formula;
  const hopBush = L.hops.find((h) => /bush/.test(h.name))!, hopTree = L.hops.find((h) => /tree/.test(h.name))!;
  // A bush is a ball of size s centred s·0.55 up, squashed to 0.85 (island.ts): its top is s·1.4
  // above the grass, with two lobes at its sides. The hop bush is sized from its hop the same way.
  const bushes: [string, number, number, number][] = [
    ...L.bushes.map(([x, z, s], i) => [`bush ${i + 1}`, x, z, s] as [string, number, number, number]),
    ["hop bush", hopBush.x, hopBush.z, (hopBush.top - hopBush.ground) / 1.4],
  ];
  const benchTop = top("bench", heightAt(L.bench.x, L.bench.z) + SEAT_UP);
  const platforms: Platform[] = [
    ...bushes.map(([name, x, z, s]) => ({ name, kind: "bush", x, z, top: top(name, heightAt(x, z) + s * 1.4), r: s * 0.55 })),
    { name: "bench", kind: "bench", x: L.bench.x, z: L.bench.z, top: benchTop, r: 0.3 },
    { name: "hop tree", kind: "tree", x: hopTree.x, z: hopTree.z, top: top("hop tree", hopTree.top), r: hopTree.r * 0.7 },
    // Each note's fruit tree (an evergreen note grows one): its canopy top as drawn (scene.ts
    // measures the trees' tops only).
    ...L.plants.filter((p) => L.tops?.[p.slug] !== undefined).map((p) => ({ name: p.slug, kind: "tree", x: p.x, z: p.z, top: L.tops![p.slug], r: 0.35 })),
  ];
  const facing = { x: Math.sin(L.bench.rot), z: Math.cos(L.bench.rot) };
  // What he walks round: [x, z, reach]. Each bush with its two lobes, the hop tree's crown, the
  // bench (two circles along its seat, so the path's last stone stays open), every lamp, plant
  // bed and sign, and the sheep and chickens.
  const blockers: [number, number, number][] = [
    ...bushes.flatMap(([, x, z, s]) => [[x, z, s + 0.1], [x + 0.55 * s, z + 0.2 * s, s * 0.65 + 0.1], [x - 0.5 * s, z + 0.3 * s, s * 0.65 + 0.1]] as [number, number, number][]),
    [hopTree.x, hopTree.z, hopTree.r * 0.8],
    ...[-1, 1].map((k) => [L.bench.x + facing.z * k * 0.28, L.bench.z - facing.x * k * 0.28, 0.32] as [number, number, number]),
    ...L.lamps.map((l) => [l.x, l.z, 0.16] as [number, number, number]),
    ...L.plants.flatMap((p) => [[p.x, p.z, p.r - 0.05], [p.stand.x, p.stand.z, 0.15]] as [number, number, number][]),
    ...L.sheep.map((q) => [q.x, q.z, L.sheepClear * q.s + 0.1] as [number, number, number]),
    ...L.chickens.map((c) => [c.x, c.z, L.chickenClear * c.s + 0.1] as [number, number, number]),
  ];
  const pond = { ...L.pond, surface: WATER_Y };
  const rows: string[] = [];
  for (let j = 0; j < N; j++) {
    let row = "";
    for (let i = 0; i < N; i++) {
      const x = -HALF + (i + 0.5) * CELL, z = -HALF + (j + 0.5) * CELL;
      const open = onIsland(x, z) && blockers.every(([bx, bz, r]) => Math.hypot(x - bx, z - bz) > r);
      row += !open ? "#" : Math.hypot(x - pond.x, z - pond.z) < pond.r ? "~" : ".";
    }
    rows.push(row);
  }
  const I = {
    radius: L.radius, angle: L.angle, land, platforms, grid: { cell: CELL, n: N, x0: -HALF, z0: -HALF, rows },
    bench: { x: L.bench.x, z: L.bench.z, top: benchTop, facing: L.bench.rot, seat: { x: L.bench.x, y: heightAt(L.bench.x, L.bench.z) + SEAT_UP + 0.03 - HIP, z: L.bench.z } },
    planeLine: { rot: Math.atan2(-hopTree.x, -hopTree.z), tree: { x: hopTree.x, z: hopTree.z, top: top("hop tree", hopTree.top) } },
    lamps: L.lamps, pond, pad: { x: pond.x - 0.3, y: WATER_Y + 0.035, z: pond.z + 0.15 },
    path: L.path.map((p) => ({ x: p.x, z: p.z })), stones: [...L.path, ...(L.branches ?? [])].map((p) => ({ x: p.x, z: p.z })),
  } as IslandData;
  // Off the bench towards the walking path: the open land nearest the path stone closest to the
  // bench, within a hop of the bench, never behind its back, on the path's side of its middle.
  const pathEnd = L.path.reduce((a, b) => (Math.hypot(b.x - L.bench.x, b.z - L.bench.z) < Math.hypot(a.x - L.bench.x, a.z - L.bench.z) ? b : a));
  const along = (x: number, z: number) => (x - L.bench.x) * facing.z - (z - L.bench.z) * facing.x;
  const across = (x: number, z: number) => (x - L.bench.x) * facing.x + (z - L.bench.z) * facing.z;
  const sign = Math.sign(along(pathEnd.x, pathEnd.z)) || 1;
  I.pathEnd = { x: pathEnd.x, z: pathEnd.z };
  I.benchHop = nearestLand(I, pathEnd.x, pathEnd.z, (x, z) => {
    const d = Math.hypot(x - L.bench.x, z - L.bench.z);
    return !inPond(I, x, z) && d > 0.6 && d < 1.3 && across(x, z) > -0.1 && along(x, z) * sign > 0;
  }) ?? nearestLand(I, L.bench.x, L.bench.z)!;
  // Then a little stroll along the path: to the stone three back from the bench's.
  const st = L.path[Math.max(0, L.path.indexOf(pathEnd) - 3)];
  I.stroll = nearestLand(I, st.x, st.z) ?? I.benchHop;
  // The plane drops him by the sheep and chickens, where he's easy to see (spec 020, Decisions): the
  // open grass nearest the middle of the flock that's clear of every animal (0.35 past
  // its own room), 1.2 from any plant's sign, 0.8 past its bed and 0.6 from a lamp, off the pond.
  const herd = [...L.sheep.map((q) => ({ ...q, r: L.sheepClear * q.s })), ...L.chickens.map((q) => ({ ...q, r: L.chickenClear * q.s }))];
  const mid = { x: herd.reduce((a, q) => a + q.x, 0) / herd.length, z: herd.reduce((a, q) => a + q.z, 0) / herd.length };
  const far = (x: number, z: number, q: Spot | null | undefined, r: number) => !q || Math.hypot(x - q.x, z - q.z) >= r;
  const best = nearestLand(I, mid.x, mid.z, (x, z) => !inPond(I, x, z) && herd.every((q) => far(x, z, q, q.r + 0.35)) &&
    L.plants.every((q) => far(x, z, q.stand, 1.2) && far(x, z, q, q.r + 0.8) && far(x, z, q.lamp, 0.6)) && L.lamps.every((q) => far(x, z, q, 0.6))) ?? nearestLand(I, mid.x, mid.z)!;
  I.dropSpot = { x: best.x, y: groundY(I, best.x, best.z), z: best.z };
  return I;
}
