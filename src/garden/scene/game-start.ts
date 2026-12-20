// The game (#51): "have a wander" in the tagline fires garden:play (or sets a flag if the garden
// wasn't built yet); ?play starts it for testing, from a fixed garden. Its code is a chunk of its
// own (game/), fetched on the tap or once the garden is ready and idle. While it plays it owns the
// pointer, the camera, the plane and Curly.
import type { Material } from "three";
import { sitOnBench } from "../curly";
import { TURN_SECONDS } from "./loop";
import type { Garden } from "./state";

// What only scene.ts and input.ts know: the island's material, the layout, and the pointer's hand-
// over and sun/moon switch. (The game takes material, layout, setNight and toggleTime by these names.)
export type GameExtras = {
  material: Material; layout(): object;
  hand(): void; setNight(on: boolean): void; toggleTime(): void;
};

export function gameStart(g: Garden, x: GameExtras) {
  const { s, kid, wake } = g;
  let gameCode: Promise<any> | null = null, starting = false, again = false;
  const loadGame = () => (gameCode ??= import("../game.ts"));
  async function play(testing = false) {
    if (s.game) { if (s.game.leaving) again = true; return; } // a tap while leaving: play again after
    if (starting) return;
    starting = true;
    const m = await loadGame().finally(() => (starting = false));
    if (s.game) return;
    x.hand();
    // (The game reads the garden's scene, island, camera, canvas, el, land, details, sheep and
    // chickens, and the extras, by the same names; the rest it takes as below.)
    s.game = m.start({
      ...g, ...x, render: g.draw, plants: g.plants.map((p) => p.mesh), plane: g.flyer,
      clouds: g.pullable, curly: kid, testing,
      reduce: g.reduceMotion.matches, night: () => s.nightEase,
      orb: () => (g.nightTarget() < 0.5 ? g.sky.sun : g.sky.moon),
      getAngle: () => s.angle, setAngle: (a: number) => { s.angle = a; s.spin = 0; },
      // How fast the island turns now (rad/s), so play can ease it to a stop.
      turnSpeed: () => (g.frozen || s.hovered || s.carded ? 0 : (Math.PI * 2) / TURN_SECONDS) + s.spin,
      gardenPlaneTime: () => s.lastLife + s.planeClock,
      // The plane's clock where the game left it; turning: play already eased the turn back up.
      exit: (o: { planeTime: number; turning: boolean }) => {
        s.game = null;
        s.planeClock = o.planeTime - s.lastLife; s.resume = 30;
        s.turnRamp = o.turning ? 1 : 0;
        sitOnBench(kid, o.planeTime);
        g.resize(); wake();
        if (again) { again = false; play(); }
      },
    });
    wake();
  }
  return { loadGame, play };
}
