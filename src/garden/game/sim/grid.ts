// The walk grid (0.2-unit cells over the island top, from island-data.ts): A* round everything,
// pulled tight, with water costing more. Moving blockers that features add (the #77 animals) are
// blocked for the one search they're in.
import { cellAt, cellCentre, nearestLand, type IslandData, type Spot } from "../island-data.ts";
import { TUNING as T } from "./tuning.ts";

type Blocker = { x: number; z: number; r: number };
const LAND = 1, WATER = 2;
const decoded = new WeakMap<IslandData, Uint8Array>();
function cells(I: IslandData) {
  let w = decoded.get(I);
  if (!w) {
    const n = I.grid.n;
    w = new Uint8Array(n * n);
    I.grid.rows.forEach((row, j) => { for (let i = 0; i < n; i++) w![j * n + i] = row[i] === "." ? LAND : row[i] === "~" ? WATER : 0; });
    decoded.set(I, w);
  }
  return w;
}
// The grid with this search's moving blockers closed (a margin round each, as they move on).
function withBlockers(I: IslandData, blockers: Blocker[]) {
  const base = cells(I);
  if (!blockers.length) return base;
  const w = base.slice(), n = I.grid.n;
  for (const b of blockers) {
    const r = b.r + 0.3;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = cellCentre(I, i, j);
      if (Math.hypot(c.x - b.x, c.z - b.z) < r) w[j * n + i] = 0;
    }
  }
  return w;
}

export const passable = (I: IslandData, x: number, z: number) => cellAt(I, x, z) !== "#";

// A*: 8 neighbours, no corner cutting, octile distance; then pulled tight wherever the straight
// line crosses no blocked cell and costs no more than the route it replaces.
export function findPath(I: IslandData, fx: number, fz: number, tx: number, tz: number, blockers: Blocker[] = []): Spot[] | null {
  const n = I.grid.n, cell = I.grid.cell, w = withBlockers(I, blockers);
  const idx = (x: number, z: number) => { const i = Math.floor((x - I.grid.x0) / cell), j = Math.floor((z - I.grid.z0) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; };
  const open = (x: number, z: number) => { const k = idx(x, z); return k >= 0 && w[k] !== 0; };
  const nearest = (x: number, z: number) => nearestLand(I, x, z, (cx, cz) => open(cx, cz));
  // Off the grid (a fall left him on the rim)? Start from the nearest open cell.
  const start = open(fx, fz) ? { x: fx, z: fz } : nearest(fx, fz);
  const goal = open(tx, tz) ? { x: tx, z: tz } : nearest(tx, tz);
  if (!start || !goal) return null;
  if (start.x !== fx || start.z !== fz) {
    const rest = findPath(I, start.x, start.z, goal.x, goal.z, blockers);
    return rest && [start, ...rest];
  }
  const s = idx(start.x, start.z), g = idx(goal.x, goal.z);
  const cost = new Float64Array(n * n).fill(Infinity), from = new Int32Array(n * n).fill(-1), closed = new Uint8Array(n * n);
  const heap: [number, number][] = [];
  const push = (f: number, k: number) => {
    heap.push([f, k]);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  const gi = g % n, gj = Math.floor(g / n);
  const h = (k: number) => { const dx = Math.abs((k % n) - gi), dz = Math.abs(Math.floor(k / n) - gj); return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
  cost[s] = 0; push(h(s), s);
  while (heap.length) {
    const [, k] = pop();
    if (k === g) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const i = k % n, j = Math.floor(k / n);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
      const nk = nj * n + ni;
      if (!w[nk]) continue;
      if (di && dj && (!w[j * n + ni] || !w[nj * n + i])) continue;
      const c = cost[k] + (di && dj ? Math.SQRT2 : 1) * (w[nk] === WATER ? T.swimCost : 1);
      if (c < cost[nk]) { cost[nk] = c; from[nk] = k; push(c + h(nk), nk); }
    }
  }
  if (g !== s && from[g] < 0) return null;
  const route: { x: number; z: number; c: number }[] = [];
  for (let k = g; k !== s && k >= 0; k = from[k]) { const c = cellCentre(I, k % n, Math.floor(k / n)); route.push({ ...c, c: cost[k] * cell }); }
  route.reverse();
  if (route.length) route[route.length - 1] = { x: goal.x, z: goal.z, c: route[route.length - 1].c };
  // The straight line's cost, or Infinity if it crosses a blocked cell (every cell it touches).
  const lineCost = (a: Spot, b: Spot) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(L / (cell * 0.1)));
    let sum = 0;
    for (let q = 1; q <= steps; q++) {
      const k = idx(a.x + ((b.x - a.x) * q) / steps, a.z + ((b.z - a.z) * q) / steps);
      if (k < 0 || !w[k]) return Infinity;
      sum += (L / steps) * (w[k] === WATER ? T.swimCost : 1);
    }
    return sum;
  };
  const out: Spot[] = [];
  let at = { x: fx, z: fz, c: 0 };
  for (let q = 0; q < route.length;) {
    let far = q;
    for (let r = route.length - 1; r > q; r--) if (lineCost(at, route[r]) <= route[r].c - at.c + cell * 0.5) { far = r; break; }
    out.push({ x: route[far].x, z: route[far].z }); at = route[far]; q = far + 1;
  }
  return out;
}
