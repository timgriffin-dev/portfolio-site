// The garden plane's loop as a pure function of time (world space, no three.js): where it is and
// its little wing-rock. The garden flies it (play.ts) and the game blends into and out of it, so
// the two agree to the frame.
export const PLANE_LOOP = { PERIOD: 50, FROM: 12, TO: -12, SCALE: 1.15 };

export function gardenPlaneAt(time: number) {
  const { PERIOD, FROM, TO } = PLANE_LOOP;
  const t = ((((time + 18) % PERIOD) + PERIOD) % PERIOD) / PERIOD; // starts already in view
  return { x: FROM + (TO - FROM) * t, y: -1.15 + Math.sin(time * 0.6) * 0.15, z: -10, roll: Math.sin(time * 0.6) * 0.05 };
}
