// The sim's state (plain JSON: no classes, no functions, so it clones and compares) and the
// shape of a feature. Island space throughout: x, z before the island's turn, y up; a yaw
// faces (sin yaw, cos yaw).
import type { IslandData, Platform, Spot } from "../island-data.ts";
import type { Sequence } from "./sequence.ts";
import type { V3 } from "./math.ts";

export type Mode = "intro" | "idle" | "walk" | "hop" | "sit" | "cutscene" | "fall" | "rescue" | "leaving" | "done";
export type Command = { kind: string; [k: string]: any };
// Where he's been sent: a spot on the ground, a platform (by name) or the plane.
export type Target = { kind: "ground"; x: number; z: number } | { kind: "platform"; name: string } | { kind: "plane" };
export type Act = { kind: "walk"; x: number; z: number } | { kind: "hop"; t: Target; arc?: number } | { kind: "plan"; t: Target };

// What the page tells the sim about the garden as play starts (a new sim with none starts from
// a fixed garden: the layout's angle, the plane's clock at 0, the island still).
export type Enter = { angle: number; turn: number; clock: number; camera: V3; look: V3; planeOff: V3 };
// The tagline's box on screen (normalised device coordinates, y up) with a margin, and the
// camera's lens, so the play camera can keep the plane clear of it.
export type Avoid = { x0: number; x1: number; y0: number; y1: number; mx: number; my: number; aspect: number; fov: number };
export type Options = { features?: Feature[]; night?: boolean; state?: State; enter?: Partial<Enter>; phone?: boolean; reduce?: boolean; avoid?: Avoid | null };

export type State = {
  step: number; t: number; mode: Mode; locked: boolean; focus: string | null; readout: string;
  curly: {
    x: number; y: number; z: number; yaw: number; speed: number; on: string; sitK: number; sitWhere: "bench" | "cockpit";
    gait: { phase: number; weight: number }; scale: [number, number, number]; swimming: boolean; deep: boolean; squash: number; carried: boolean;
  };
  plane: { x: number; y: number; z: number; q: [number, number, number, number]; yaw: number; roll: number; pitch: number; scale: number; t: number };
  camera: V3;
  follow: { on: boolean; repaths: number; held: boolean; x: number; z: number; at: number; last: number };
  frog: { place: "pad" | "bank"; x: number; y: number; z: number; hops: number; heading: number; queue: V3[]; from: V3; k: number; wait: number; away: number };
  birds: V3[]; ripples: number; rippleList: { x: number; z: number; age: number }[];
  rescue: null | { phase: "swoop" | "carry" | "set" | "away"; cloud: number; t: number; from: V3; to: V3; on: string; heading: number; cloudAt: V3 };
  cutscene: null | { name: string; by: string; n: number; t: number; seq: Sequence; seated: boolean; pathYaw?: number; [k: string]: any };
  islandAngle: number; islandTurn: number; night: boolean; nightFlips: number; actors: { name: string; x: number; y: number; z: number }[];
  features: Record<string, any>;
  // How he's getting where he was sent.
  queue: Act[]; path: Spot[]; pending: Target | null; last: { x: number; z: number; on: string };
  hop: null | { from: V3; to: V3; dur: number; t: number; target: Target; miss: boolean; h: number; sit: boolean };
  vel: V3; fallFrom: number;
  ring: { x: number; y: number; z: number; colour: string; t: number };
  // Coming in and leaving.
  enter: Enter; intro: number; hoppedOff: boolean; offHop: boolean; strolled: boolean;
  leave: null | { t: number; rate: number; turn: number; ref: number; returning: boolean; p: V3; v: V3; roll: number; pitch: number; scale: number; look: V3; ydp: [number, number, number] };
  view: { phone: boolean; reduce: boolean; look: V3; world: V3; benchView: number; treeView: number; turnRun: number; turnExtra: number; ydp: [number, number, number]; shift: number; avoid: Avoid | null };
};

export type Ctx = {
  island: IslandData;
  play(seq: Sequence): void;
  platforms(): Platform[];
  blockers(): { x: number; z: number; r: number }[];
  env: { clouds?: V3[] };
};
export interface Feature {
  id: string;
  init?(ctx: { island: IslandData; state: State; rng: () => number }): void;
  command?(state: State, cmd: Command, ctx: Ctx): boolean;
  step(state: State, ctx: Ctx): void;
  event?(state: State, name: string, ctx: Ctx): void;
  platforms?(state: State): Platform[];
  blockers?(state: State): { x: number; z: number; r: number }[];
  targets?(state: State): { name: string; x: number; y: number; z: number; r: number }[];
  actors?(state: State): { name: string; x: number; y: number; z: number }[];
}

export const STEP = 1 / 60;
