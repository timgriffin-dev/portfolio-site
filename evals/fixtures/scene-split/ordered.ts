// Control for E241: everything is declared before it's read, so nothing is flagged.
import { Vector3 } from "three";
export function mount(time: number) {
  const flyer = { update(_: number) {} };
  let tNight = 0;
  const late = { wake: () => {} };
  function life(t: number) {
    flyer.update(t);
    if (tNight > 0) late.wake();
    for (const [i, v] of [[0, new Vector3()]] as const) void [i, v];
    try { run(); } catch (e) { void e; }
  }
  function run() { tNight = time; }
  const { a, b: [c] } = { a: 1, b: [2] };
  life(time);
  return { flyer, a, c, tNight };
}
