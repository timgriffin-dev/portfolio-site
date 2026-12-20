// What the scene's modules share and change: the turn, the pointer, the time of day, the plane's
// clock and the game. One object, made before anything reads it (spec 024).
import type { Group, InstancedMesh, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { Curly } from "../curly";
import type { birds, plane, stretchy } from "../play";
import type { Stage } from "../plants";
import type { nightSky } from "../sky";

// A note's plant on the island (scene.ts builds them).
export type Plant = {
  slug: string; title: string; description: string; stage: Stage; notes: number; covered: boolean;
  kind: string; href: string | null; mesh: Mesh; hit: Mesh; height: number; scale: number; speed: number;
};

// The garden game (#51, game/) while it plays: it owns the pointer, the camera, the plane and Curly.
export type Game = { frame(dt: number): void; stop(): void; leaving: boolean };

export function sceneState() {
  return {
    // The island's turn (radians), the glide after a drag, and the ease back up after play.
    angle: 0, spin: 0, turnRamp: 1,
    // A press on the canvas; pressedSky: it was on a cloud, the plane or the sun (the island keeps turning).
    dragging: false, pressedSky: false,
    hovered: null as Plant | null,
    carded: null as Plant | null, // the plant whose card is open (phones)
    // Day and night: 0 is day, 1 is night. override: the sun/moon easter egg's choice, if any.
    tNight: 0, override: null as number | null, nightEase: 0, kidLamp: 0,
    // The life clock, and how far the garden plane's clock is from it (the game hands its own back
    // when play ends; resume: frames left to pick it up gently).
    lifeTime: 0, lastLife: 0, planeClock: 0, resume: 0,
    game: null as Game | null,
  };
}
export type SceneState = ReturnType<typeof sceneState>;

// The garden as the modules see it: the shared state, what scene.ts built, and how to draw, wake
// the loop and move between day and night. Made once in mount(), after the camera.
export type Garden = {
  s: SceneState; el: HTMLElement; canvas: HTMLCanvasElement;
  renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; island: Group;
  plants: Plant[]; land: Mesh; details: Mesh; sheep: InstancedMesh; chickens: InstancedMesh; lamps: { x: number; z: number }[];
  clouds: { mesh: Mesh; speed: number }[]; pullable: ReturnType<typeof stretchy>[];
  flock: ReturnType<typeof birds>; flyer: ReturnType<typeof plane>; sky: ReturnType<typeof nightSky>; kid: Curly;
  frozen: boolean; reduceMotion: MediaQueryList; dark: MediaQueryList;
  calm(): boolean; nightTarget(): number; applyNight(t: number): void; life(time: number): void;
  draw(): void; wake(): void; resize(): void;
};
