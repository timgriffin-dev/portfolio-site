// The registry: every part of the game, in the order they step. A new feature (the #67 cat, the
// #77 animals, cloud rides) is a new module here plus one line, and a drawing in render/.
import { bench } from "./bench.ts";
import { frog } from "./frog.ts";
import { hop } from "./hop.ts";
import { joyride } from "./joyride.ts";
import { plane } from "./plane.ts";
import { rescue } from "./rescue.ts";
import type { Feature } from "./state.ts";
import { sun } from "./sun.ts";
import { swim } from "./swim.ts";
import { walk } from "./walk.ts";

export const FEATURES: Feature[] = [
  walk,
  hop,
  bench,
  plane,
  joyride,
  swim,
  frog,
  rescue,
  sun,
];
