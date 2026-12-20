// Curly as the sim has him: walking (legs and arms swinging with the walk cycle, a little bounce),
// in the air (arms up), paddling, carried by the birds, sat on the bench (blending into the
// garden's own seated pose, on the same clock) or flying the plane (turned with it, leaning back,
// hands on the wheel).
import { Euler, Quaternion, Vector3 } from "three";
import { SEAT, sitPose, type Curly } from "../../curly";
import type { State } from "../sim/state.ts";
import { TUNING as T } from "../sim/tuning.ts";

const smooth = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
export function curlyView(kid: Curly) {
  const e = new Euler(0, 0, 0, "YZX"), attach = new Quaternion();
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.15); // (his head tipped back, clear of the wheel)
  const seat = new Vector3(SEAT.x, SEAT.y, SEAT.z);
  return {
    draw(s: State) {
      const c = s.curly, t = s.t, g = kid.group, w = c.gait.weight;
      const cut = s.cutscene?.name === "joyride" ? s.cutscene : null;
      const air = s.mode === "hop" || s.mode === "fall", carried = c.carried;
      const swimming = c.deep, paddling = swimming && s.mode === "walk";
      g.position.set(c.x, c.y + Math.abs(Math.sin(c.gait.phase)) * 0.04 * w + (swimming ? Math.sin(t * 3) * 0.012 : 0), c.z);
      g.rotation.set(air ? -0.15 : carried ? Math.sin(t * 3) * 0.12 : paddling ? 0.45 : 0, c.yaw, carried ? Math.sin(t * 2.3) * 0.1 : swimming ? Math.sin(t * 2) * 0.06 : 0);
      const swing = Math.sin(c.gait.phase) * 0.5 * w, kick = Math.sin(t * T.paddleRate) * (paddling ? 0.8 : 0.35);
      kid.legL.rotation.x = air ? -0.5 : carried ? Math.sin(t * 6) * 0.5 : swimming ? kick : swing;
      kid.legR.rotation.x = air ? 0.4 : carried ? -Math.sin(t * 6) * 0.5 : swimming ? -kick : -swing;
      // Arms: against the legs walking, up for a jump (and held by the birds), a paddle in the water.
      const riding = !!cut && cut.t < T.cutFly, jumping = air || (!!cut && cut.t >= T.cutFly && !cut.landed), stroke = t * T.paddleRate;
      kid.armL.rotation.x = jumping ? -2.6 : carried ? -2.9 : riding ? -2.3 + Math.sin(t * 7) * 0.35 : swimming ? -1.5 + Math.sin(stroke) * (paddling ? 0.7 : 0.3) : -swing * 0.9;
      kid.armR.rotation.x = jumping ? -2.6 : carried ? -2.9 : riding ? -2.3 + Math.sin(t * 7 + 2) * 0.35 : swimming ? -1.5 - Math.sin(stroke) * (paddling ? 0.7 : 0.3) : swing * 0.9;
      kid.armL.rotation.z = -(jumping || riding ? 0.35 : 0.12); kid.armR.rotation.z = jumping || riding ? 0.35 : 0.12;
      g.scale.set(c.scale[0], c.scale[1], c.scale[2]);
      const clock = s.features.plane?.gardenT ?? t;
      if (c.sitK > 0) {
        const k = smooth(c.sitK);
        g.rotation.x *= 1 - k; g.rotation.z *= 1 - k;
        sitPose(kid, clock, k);
        if (c.sitWhere === "bench") g.position.lerp(seat, k);
        else {
          // In the cockpit: both hands forward on the wheel, eyes ahead.
          const steer = Math.sin(t * 2.2) * 0.1;
          kid.armL.rotation.x += (-1.45 + steer - kid.armL.rotation.x) * k; kid.armR.rotation.x += (-1.45 - steer - kid.armR.rotation.x) * k;
          kid.armL.rotation.z += (0.18 - kid.armL.rotation.z) * k; kid.armR.rotation.z += (-0.18 - kid.armR.rotation.z) * k;
          kid.head.rotation.y *= 1 - k;
        }
      } else kid.head.rotation.y *= 0.85;
      // Flying, he turns with the plane (upside down through the loop); for the jump he rights
      // himself over 0.2 s.
      if (cut && !cut.landed) {
        const att = cut.t < T.cutFly ? 1 : 1 - smooth((cut.t - T.cutFly) / 0.2);
        if (att > 0) g.quaternion.slerp(attach.setFromEuler(e.set(s.plane.roll, s.plane.yaw, s.plane.pitch)).multiply(turn).multiply(lean), att);
      }
    },
  };
}
