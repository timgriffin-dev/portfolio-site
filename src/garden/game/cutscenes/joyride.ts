// The joyride after a catch (data only; sim/joyride.ts flies it). Curly scrambles into the
// cockpit and flies it himself: on along the plane's line, a loop side-on in clear sky, a big
// rising turn through the clouds (day) or stars (night) with a barrel roll and a wing wave, then
// down low over the island, where he jumps off onto a path stone and the plane climbs away.
// Times in seconds from the catch, at the signed-off cutFly (5.8 s).
export const JOYRIDE = {
  name: "joyride",
  duration: 7.4, // cutFly + cutExit as signed off (startJoyride sets it from TUNING, so ?tune moves it)
  tracks: [
    // How far along the ride's path: brisk off the mark (the plane's own speed), easing in.
    { key: "u", keys: [[0, 0], [5.8, 1]], ease: "glide" },
    // The scramble forward along the fuselage into the cockpit.
    { key: "scramble", keys: [[0, 0], [0.45, 1]], ease: "smooth" },
    // How far he's sat down in the cockpit.
    { key: "sit", keys: [[0.4, 0], [0.65, 1]], ease: "smooth" },
    // The camera comes in closer and lower through the middle of the ride, and back out.
    { key: "ride", keys: [[0, 0], [5.8, 1]], ease: "arch" },
  ],
  events: [], // (none: sim/joyride.ts seats him at 0.45 s and jumps him off at cutFly itself)
  // The tricks, each a whole turn eased in and out, so nothing snaps.
  tricks: [{ kind: "loop", from: 1.2, to: 2.8 }, // (to: from + loopTime in TUNING, as signed off)
    { kind: "roll", from: 2.9, to: 3.8 }, { kind: "wave", from: 4.1, to: 5.0 }],
  loopRadius: 0.9,
  rollCorkscrew: 0.22,
  waveRoll: 0.5,
  waveWaggles: 3,
  // The path. From where it's caught: on along its line (fwd, up), so the loop shows side-on.
  run: [[2.2, 0.5], [4.5, 1.4]],
  // The big turn's points (island space); any behind the plane as it climbs away are skipped,
  // so the turn starts the way it's already flying.
  ahead: [[-5, 3, -3], [-4, 5.4, 1.5]],
  over: [[-0.5, 6.4, 4.4], [3.2, 5.2, 5.4], [3.0, 3.6, 7.4], [1.0, 2.4, 6.6]],
  // Down to the low pass: from the jump point (above the drop stone), and his jump off.
  approach: [0, 0.35, 2.6],
  jumpAhead: 0.55,
  jumpArc: 0.35,
  // Then up and away.
  exit: [[0, 0.25, -1.6], [-1.6, 1.8, -3.6], [-3.6, 3.8, -5.8]],
  // The sky round the ride: puffs on the path between the tricks by day; stars round it at night.
  puffTimes: [2.85, 3.95, 5.3],
  stars: 46,
  shootingStars: 4,
  skySeed: 51,
};
