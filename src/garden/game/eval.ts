// The game's ?eval hooks (spec 020, "Eval hooks"), on window.__game: step it, read its state,
// send it commands, measure Curly. A chunk of its own, fetched only with ?eval.
import { Box3, Vector3 } from "three";
import { HEAD_R, HEAD_Y, NECK, lightCurly } from "../curly";
import type { IslandData } from "./island-data.ts";
import { COCKPIT, skyFor } from "./sim/joyride.ts";
import type { View } from "./render/view.ts";
import type { Sim } from "./sim/index.ts";
import { catchIn } from "./sim/plane.ts";
import type { Command, State } from "./sim/state.ts";
import { SIGNED_OFF, TUNING } from "./sim/tuning.ts";

type Api = {
  sim(): Sim; island: IslandData; view: View; started: unknown; send(c: Command): void; step(): void; frame(dt: number): number; draw(): void;
  freeze(on: boolean): void; stopped(): boolean; setNight(on: boolean): void; reset(): void;
};
// Curly measured from the drawn meshes.
function measureCurly(view: View, s: State) {
  const { g, island, parts, ground, ray, world, nightEase } = view.peek, kid = g.curly, parent = g.island;
  // His size in his own frame (turn and place stripped), as he is or at rest (scale 1, standing).
  const measure = (rest: boolean) => {
    const o = kid.group, limbs = [kid.legL, kid.legR, kid.armL, kid.armR, kid.head];
    const keep = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), r: limbs.map((l) => l.rotation.clone()) };
    o.position.set(0, 0, 0); o.quaternion.identity();
    if (rest) { o.scale.set(1, 1, 1); limbs.forEach((l) => l.rotation.set(0, 0, 0)); kid.armL.rotation.z = -0.12; kid.armR.rotation.z = 0.12; }
    o.updateMatrixWorld(true);
    const size = new Box3().setFromObject(o).applyMatrix4(parent.matrixWorld.clone().invert()).getSize(new Vector3());
    o.position.copy(keep.p); o.quaternion.copy(keep.q); o.scale.copy(keep.s); limbs.forEach((l, i) => l.rotation.copy(keep.r[i]));
    o.updateMatrixWorld(true);
    return { height: size.y, width: size.x, depth: size.z };
  };
  parent.updateMatrixWorld(); g.plane.mesh.updateMatrixWorld();
  const c = s.curly, feet = world(c.x, c.y, c.z), on = island.platforms.find((p) => p.name === c.on);
  // What's under him as drawn: the grass, or the top of what he stands on.
  ray.set(feet.clone().add(new Vector3(0, on ? 0.3 : 2, 0)), new Vector3(0, -1, 0));
  const hit = ray.intersectObjects(on ? [g.details, ...g.plants] : c.on === "ground" || c.on === "water" ? [g.land] : ground, false)[0];
  return {
    ...measure(false), rest: measure(true), head: { r: HEAD_R, c: kid.head.localToWorld(new Vector3(0, HEAD_Y - NECK, 0)).toArray() },
    feet: [c.x, c.y, c.z], worldFeet: feet.toArray(), worldGround: hit ? hit.point.y : null,
    wheel: parts.plane.controls.visible ? parts.plane.wheel.getWorldPosition(new Vector3()).toArray() : null,
    cockpit: kid.group.getWorldPosition(new Vector3()).toArray(), cockpitFromMesh: g.plane.mesh.localToWorld(new Vector3(COCKPIT.x, COCKPIT.y, COCKPIT.z)).toArray(),
    lampWeight: lightCurly(kid, island.lamps, nightEase(s)), emissive: kid.material.emissive.toArray(),
  };
}

export function hooks(a: Api) {
  const { parts, ground, ray, aim, local } = a.view.peek;
  const json = <X>(x: X): X => JSON.parse(JSON.stringify(x));
  const s = () => a.sim().state;
  (window as any).__game = {
    freeze: a.freeze,
    ticks: (n: number) => { for (let i = 0; i < n && !a.stopped(); i++) a.step(); if (!a.stopped()) a.draw(); },
    frame: (ms: number) => a.frame(ms / 1000),
    reset: a.reset,
    state: () => json(s()),
    command: a.send,
    island: () => json(a.island),
    catchIn: () => catchIn(s(), a.sim().ctx),
    curly: () => measureCurly(a.view, s()),
    world: () => a.view.world(),
    started: a.started,
    set: (o: { islandTurn?: number; night?: boolean }) => {
      if (o.islandTurn !== undefined) s().view.turnRun = o.islandTurn;
      if (o.night !== undefined) { a.setNight(o.night); a.send({ kind: "night", on: o.night }); }
    },
    // The island-space point a tap there lands on.
    pick: (x: number, y: number) => { aim(x, y); const h = ray.intersectObjects(ground, false)[0]; return h ? local(h.point) : null; },
    // Everything the game draws, and whether it shows.
    drawn: () => [{ name: "curly", visible: a.view.peek.g.curly.group.visible }, { name: "plane", visible: a.view.peek.g.plane.mesh.visible }, { name: "plane-wheel", visible: parts.plane.controls.visible },
      // (Play's own meshes on the island, by name: the frog, ripples, rescue birds, tap ring, his shadow, the ride's sky.)
      ...a.view.peek.g.island.children.filter((o) => /^(frog|rescue-birds|ring|shadow|sky|ripple-\d+)$/.test(o.name)).map((o) => ({ name: o.name, visible: o.visible }))],
    // The joyride's sky as laid out (puffs and the number of stars), worked out here: evals only.
    sky: () => {
      const cut = s().cutscene?.name === "joyride" ? s().cutscene : null;
      if (!cut) return { puffs: [], stars: 0 };
      const l = skyFor(cut);
      return { puffs: l.puffs.map((p) => ({ x: p.x, y: p.y, z: p.z, r: p.r })), stars: l.stars.length };
    },
    tuning: () => TUNING,
    signedOff: () => ({ ...SIGNED_OFF }),
    features: () => a.sim().features.map((f) => f.id),
    get stopped() { return a.stopped(); },
  };
}
