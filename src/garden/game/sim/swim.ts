// Swimming: in the pond he's chest-deep (walk.ts slows him to swimSpeed and hangs his feet
// chestDepth under the surface); ripple rings spread round him as he goes (and slower as he
// floats), and where the frog splashes.
import { STEP, type Feature, type State } from "./state.ts";
import { TUNING as T } from "./tuning.ts";

const RING_LIFE = 1.4, MAX = 8;
export function ripple(s: State, x: number, z: number) {
  s.rippleList.push({ x, z, age: 0 });
  if (s.rippleList.length > MAX) s.rippleList.shift();
}
export const swim: Feature = {
  id: "swim",
  init({ state }) { state.features.swim = { next: 0 }; },
  step(s) {
    const f = s.features.swim, c = s.curly;
    if (c.swimming) {
      f.next -= STEP;
      if (f.next <= 1e-9) { ripple(s, c.x, c.z); f.next = T.rippleEvery * (c.speed > 0 ? 1 : 3); }
    } else f.next = 0;
    for (const r of s.rippleList) r.age = Math.min(1, r.age + STEP / RING_LIFE);
    s.rippleList = s.rippleList.filter((r) => r.age < 1);
    s.ripples = s.rippleList.length;
  },
};
