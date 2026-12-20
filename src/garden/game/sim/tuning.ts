// TUNING: every feel number in the game, the values signed off on the prototype (804a90f, spec 020).
// Units: the island is 5 units in radius; Curly is 0.64 tall. ?tune (tune.ts) edits this
// object live. The reasons for each are in spec 020 and the prototype's notes.
export const TUNING = {
  walkSpeed: 1.7, // units/s: about 3 s to cross the island, a toddler's trot.
  turnRate: 14, // 1/s, how fast he swings round to face where he's going.
  hopTime: 0.5, // s in the air for a full-length hop (shorter hops take down to 60%).
  hopArc: 0.45, // units a hop rises above its higher end.
  hopMaxDist: 2.2, // units, the longest hop sideways.
  hopMaxUp: 1.3, // units, the highest hop up: a bush from the grass, a tree from a bush, never a tree from the grass.
  catchWindow: 1.8, // s in all: land within 0.9 s of the plane's closest pass and he's on (0.8, then 1.2, were too hard).
  catchReach: 1.5, // units past hopMaxDist he can still reach the plane (1.0 was too tight).
  planePeriod: 24, // s for one crossing in play (the garden's own plane takes 50 s).
  planeGap: 1.6, // units (at least) the plane's line passes beyond the hop tree, outside the rim.
  planeDrop: 0.35, // units the plane's seat sits below the tree top: a hop slightly down.
  planeScale: 1.5, // the garden's plane is toy-sized next to him; bigger in play so he fits.
  gravity: 14, // units/s², for falls (hops are fixed arcs, not physics).
  rescueDrop: 0.9, // units he falls before the birds come.
  birdSwoop: 0.75, // s for the birds to dive from the cloud to him.
  birdTime: 2.0, // s the birds take to carry him home.
  birdFlap: 20, // wingbeats' speed while carrying (the garden's flock flaps at 13).
  arriveDist: 0.3, // units over which he slows from walking pace onto the spot.
  gaitFade: 0.25, // s for the walk cycle to blend down to standing.
  holdDelay: 0.22, // s a press must last before he follows the pointer.
  repathEvery: 0.12, // s between path updates while following.
  camDist: 12.5, // units from him to the camera (9 felt too close).
  camPitch: 34, // degrees above him.
  camEase: 2.5, // 1/s, how quickly the camera catches up.
  turnStop: 1, // s for the island's slow turn to ease to a stop when play starts.
  introTime: 1.4, // s for the camera to ease from the garden's view to the play view.
  planeBlend: 2.5, // s for the plane to bend from the garden's loop onto the play line (and back).
  leaveTime: 2.5, // s from "done wandering" back to the garden's view.
  lampGain: 0.1, // lamplight's strength on him at a lamp's foot (0.24 lit him too much).
  lampReach: 1.8, // units a lamp's light reaches, fading gently to nothing.
  viewTurn: 40, // degrees the play view is turned, so the plane passes beside the tree.
  ringTime: 0.5, // s the tap ring takes to fade.
  swimCost: 3, // A* cost of a water cell against 1 for land: he goes round unless sent in.
  swimSpeed: 0.45, // of walkSpeed, once he's out of his depth.
  chestDepth: 0.2, // units below the surface his feet hang while swimming.
  paddleRate: 9, // 1/s, the paddle kick.
  rippleEvery: 0.35, // s between ripple rings while he moves in the water (3x longer idle).
  frogHop: 0.3, // s per frog hop.
  frogBack: 1.2, // s after he's out of the water before the frog hops back.
  cutFly: 5.8, // s for the joyride: climb, swoop through clouds or stars, bank back down low.
  cutJump: 0.55, // s for his jump off the plane.
  cutLow: 0.85, // units above the grass the plane passes when he jumps.
  cutExit: 1.6, // s for the plane to climb away after he's off.
  squashTime: 0.25, // s of landing squash.
  shiftMax: 1.5, // the most the picture slides to keep the plane off the tagline, in half screen-heights (a guard: the worst spot on #16's island needs 1.2-1.5).
  shiftEase: 8, // 1/s, how quickly it slides.
  treeZoom: 0.3, // how much farther the camera stands while he's up the hop tree (0.3: 30%).
  treeEase: 1.2, // s for it to ease out (and back).
  treeShift: 0.24, // on a phone up the hop tree, how far the picture slides down (of half the canvas's height).
  rideIn: 0.4, // s for the plane's bank and climb to ease in after the catch.
  rideSpring: 8, // 1/s, how stiffly the plane turns towards the joyride's pose (a critically damped spring).
  loopTime: 1.6, // s for the joyride's loop, from 1.2 s in (1.3 turned up to 10 degrees a step).
  wanderAmp: 4, // px each letter of "have a wander" rises (1.5 was almost impossible to notice).
  wanderHoverAmp: 6, // px on hover or keyboard focus.
  wanderPeriod: 2.8, // s for one bob.
  wanderStagger: 0.12, // s between one letter and the next: a wave along the words.
};
export type Tuning = typeof TUNING;
export const SIGNED_OFF: Readonly<Tuning> = { ...TUNING };
