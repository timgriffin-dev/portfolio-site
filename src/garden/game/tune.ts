// ?tune: a panel for every feel number (its own chunk, only fetched with ?tune). Six key sliders
// on top, the rest in closed groups, each with a plain-English line saying what it does; two
// whacky presets to play with; changed values turn green, Copy settings copies only what's
// changed, Reset goes back to the signed-off feel, and only changed values are saved, on this
// browser. A small secret for anyone who finds it.
import type { State } from "./sim/state.ts";
import { SIGNED_OFF, TUNING as T, type Tuning } from "./sim/tuning.ts";
import { SAVE_KEY } from "./index.ts";

type Key = keyof Tuning;
// [label, what it does, min, max, step]
const ROWS: Record<Key, [string, string, number, number, number]> = {
  walkSpeed: ["Walking speed", "How fast Curly trots about on the grass", 0.6, 4, 0.1],
  catchWindow: ["Time to catch the plane", "How much leeway you get when jumping for the plane", 0.2, 2.5, 0.05],
  camDist: ["Camera distance", "How far back the camera stands from Curly", 4, 22, 0.5],
  lampGain: ["Lamplight on Curly", "How brightly the lamp posts light him up at night", 0, 0.5, 0.01],
  hopArc: ["Hop height", "How high Curly jumps above where he lands", 0.1, 1.6, 0.05],
  cutFly: ["Plane ride length", "How long the joyride lasts before he jumps off", 3, 10, 0.1],
  turnRate: ["Turning speed", "How quickly he swings round to face the way he goes", 2, 40, 1],
  arriveDist: ["Slowing down", "How far from the spot he starts easing to a stop", 0.05, 1, 0.05],
  gaitFade: ["Settling legs", "How long his legs take to stop swinging once he stops", 0.05, 1, 0.05],
  holdDelay: ["Hold to follow", "How long to press before he follows your finger", 0.05, 0.6, 0.01],
  repathEvery: ["Following updates", "How often he looks again for a way to your finger", 0.05, 0.4, 0.01],
  swimSpeed: ["Swimming speed", "How fast he swims, as a share of his walking speed", 0.2, 1, 0.05],
  swimCost: ["Dislike of water", "How far out of his way he goes to stay dry", 1, 8, 0.5],
  chestDepth: ["Floating depth", "How deep he floats in the pond", 0.1, 0.4, 0.01],
  paddleRate: ["Paddling speed", "How fast his arms and legs paddle in the water", 2, 20, 0.5],
  hopTime: ["Hop time", "How long a full-length hop keeps him in the air", 0.25, 1.6, 0.05],
  hopMaxDist: ["Longest hop", "How far across he can jump in one go", 1, 3.5, 0.1],
  hopMaxUp: ["Highest hop", "How far up he can jump onto something", 0.5, 2.5, 0.05],
  squashTime: ["Landing squash", "How long he stays squashed after a landing", 0.05, 0.8, 0.05],
  shiftMax: ["Tagline dodge", "On a phone, how far the picture may slide to keep the plane off the tagline", 0, 2, 0.05],
  treeZoom: ["Zoom out up the tree", "How much farther the camera stands while he's up the hop tree, waiting for the plane", 0, 1, 0.05],
  rideSpring: ["Joyride steadiness", "How quickly the plane turns to follow the ride; lower is smoother but lazier", 4, 40, 1],
  loopTime: ["Loop length", "How long the plane's loop-the-loop takes; longer is gentler", 0.6, 2.5, 0.05],
  rideIn: ["Joyride ease-in", "How long the plane takes to tip into its climb and bank after he catches it", 0, 1.5, 0.05],
  treeShift: ["Tree framing (phone)", "On a phone up the hop tree, how far the picture slides down so the plane comes in below the tagline", 0, 0.6, 0.02],
  treeEase: ["Tree zoom speed", "How long the camera takes to ease out up the tree, and back", 0.2, 4, 0.1],
  shiftEase: ["Tagline dodge speed", "How quickly the picture slides out of the plane's way", 1, 20, 0.5],
  gravity: ["Gravity", "How fast he falls when he misses the plane", 2, 30, 1],
  rescueDrop: ["Fall before rescue", "How far he drops before the birds come for him", 0.3, 3, 0.1],
  birdSwoop: ["Bird swoop", "How long the birds take to dive down to him", 0.2, 2, 0.05],
  birdTime: ["Bird ride home", "How long the birds take to carry him home", 0.8, 5, 0.1],
  birdFlap: ["Bird flapping", "How fast the birds beat their wings as they carry him", 6, 30, 1],
  catchReach: ["Reach for the plane", "How much further than a hop he can stretch for the plane", 0, 2, 0.05],
  planePeriod: ["Plane crossing time", "How long the plane takes to fly past once", 10, 60, 1],
  planeGap: ["Plane distance", "How far out beyond the tree the plane flies", 0.8, 2.6, 0.1],
  planeDrop: ["Plane height", "How far below the tree top the plane passes", -0.5, 1, 0.05],
  planeScale: ["Plane size", "How much bigger the plane is while you play", 0.8, 3, 0.1],
  planeBlend: ["Plane joining", "How long the plane takes to swing onto its play path and back", 0.5, 6, 0.1],
  cutJump: ["Jump off the plane", "How long his leap from the plane to the path takes", 0.3, 1.2, 0.05],
  cutLow: ["Drop-off height", "How low the plane swoops when he jumps off", 0.4, 2, 0.05],
  cutExit: ["Plane fly away", "How long the plane takes to climb away after he jumps", 0.6, 3, 0.1],
  camPitch: ["Camera tilt", "How steeply the camera looks down at him", 10, 70, 1],
  camEase: ["Camera follow", "How tightly the camera keeps up with him", 0.5, 10, 0.1],
  viewTurn: ["Camera angle", "Which way round the island the camera looks", -90, 90, 1],
  introTime: ["Camera coming in", "How long the camera takes to swoop in when you start", 0.5, 4, 0.1],
  leaveTime: ["Camera going back", "How long the view takes to go back to the garden", 0.8, 6, 0.1],
  turnStop: ["Island stopping", "How long the island takes to stop turning when you start", 0.2, 3, 0.1],
  lampReach: ["Lamplight reach", "How far from a lamp post its light still reaches him", 0.5, 4, 0.1],
  ringTime: ["Tap ring", "How long the ring where you tapped takes to fade", 0.2, 1.5, 0.05],
  rippleEvery: ["Ripples", "How often a ripple spreads while he swims", 0.1, 1, 0.05],
  frogHop: ["Frog hops", "How long each of the frog's hops takes", 0.15, 0.8, 0.05],
  frogBack: ["Frog coming back", "How long the frog waits before hopping back to its pad", 0, 4, 0.1],
  wanderAmp: ["Letter bob", "How far the letters of have a wander bob up", 0, 6, 0.25],
  wanderHoverAmp: ["Letter bob on hover", "How far the letters bob when you point at them", 0, 8, 0.25],
  wanderPeriod: ["Letter bob speed", "How long one bob of the letters takes", 0.8, 6, 0.1],
  wanderStagger: ["Letter bob spacing", "How far apart in time each letter starts its bob", 0, 0.3, 0.01],
};
const TOP: Key[] = ["walkSpeed", "catchWindow", "camDist", "lampGain", "hopArc", "cutFly"];
const GROUPS: [string, Key[]][] = [
  ["Movement", ["turnRate", "arriveDist", "gaitFade", "holdDelay", "repathEvery", "swimSpeed", "swimCost", "chestDepth", "paddleRate"]],
  ["Hops", ["hopTime", "hopMaxDist", "hopMaxUp", "squashTime", "gravity", "rescueDrop", "birdSwoop", "birdTime", "birdFlap"]],
  ["Plane", ["catchReach", "planePeriod", "planeGap", "planeDrop", "planeScale", "planeBlend", "cutJump", "cutLow", "cutExit", "rideIn", "loopTime", "rideSpring"]],
  ["Camera", ["camPitch", "camEase", "viewTurn", "introTime", "leaveTime", "turnStop", "shiftMax", "shiftEase", "treeZoom", "treeEase", "treeShift"]],
  ["Look", ["lampReach", "ringTime", "rippleEvery", "frogHop", "frogBack", "wanderAmp", "wanderHoverAmp", "wanderPeriod", "wanderStagger"]],
];
// The presets (data: adding one is one entry). Each is a starting point to taste on the preview.
export const PRESETS: { id: string; name: string; help: string; values: Partial<Tuning> }[] = [
  { id: "floaty", name: "Floaty", help: "Moon hops: low gravity, long high hops, slow drifting birds", values: { gravity: 4, hopTime: 1.2, hopArc: 1.4, birdTime: 3.5, squashTime: 0.5 } },
  { id: "zoomies", name: "Zoomies", help: "Everything in a hurry: double speed, snappy hops, a quick plane", values: { walkSpeed: 3.6, turnRate: 30, hopTime: 0.3, planePeriod: 14, camEase: 5 } },
];

const CSS = `
[data-tune]{position:fixed;z-index:60;right:10px;bottom:10px;font:13px/1.35 Jost,system-ui,sans-serif;color:#1d2a24}
[data-tune] .t-panel{background:#fffdf6;box-shadow:0 4px 18px rgba(0,0,0,.18);border-radius:12px;padding:8px 14px 12px;width:320px;max-height:72vh;overflow:auto}
@media (max-width:639px){[data-tune]{left:8px;right:8px;bottom:8px}[data-tune] .t-panel{width:auto;max-height:40vh;font-size:14px}}
[data-tune] .t-head{display:flex;gap:6px;align-items:center;padding:4px 0 6px}
[data-tune] .t-head strong{flex:1;font-weight:500;letter-spacing:.04em}
[data-tune] button{font:inherit;border:1px solid rgba(61,90,52,.3);background:#fff;color:#3d5a34;border-radius:999px;cursor:pointer;padding:3px 10px}
[data-tune] [data-tune-presets]{display:grid;gap:4px;margin:4px 0 8px}
[data-tune] [data-tune-presets] small,[data-tune] [data-tune-help]{display:block;font-size:.85em;color:#6d6a62}
[data-tune] [data-key]{display:block;margin:8px 0}
[data-tune] [data-key] .t-top{display:flex;justify-content:space-between;gap:8px}
[data-tune] input{width:100%;margin:3px 0 1px;accent-color:#5b7f3a}
[data-tune] [data-changed],[data-tune] [data-changed] [data-tune-help]{color:#3f6212}
[data-tune] details{border-top:1px solid rgba(0,0,0,.08);padding:2px 0}
[data-tune] summary{cursor:pointer;padding:6px 0;font-weight:500;color:#3d5a34}
[data-tune] .t-pill{font-weight:500;padding:6px 14px;box-shadow:0 2px 10px rgba(0,0,0,.15)}
[data-tune] [data-tune-readout]{min-height:1.2em;margin-top:6px;color:#555;font-size:.9em}`;

// The sim's readout codes (a word and maybe a number), worded here so the game chunk carries none.
const SAY: Record<string, string> = {
  caught: "Caught it! (# s from closest)", high: "Too high from here: climb the tree", far: "Too far (# units)",
  early: "Too early", late: "Too late", nopath: "Can't get there", offfar: "Too far to hop off from here",
};
const say = (r: string) => { const [c, n = ""] = r.split(" "); return (SAY[c] ?? r).replace("#", c === "caught" && n[0] !== "-" ? "+" + n : n); };
export function panel(state: () => State) {
  const q = new URLSearchParams(location.search);
  if (q.has("fps")) import("./fps.ts").then((m) => m.meter(state)); // (it stops itself when play ends)
  if (!q.has("tune")) return { remove() {} };
  const readout = () => state().readout;
  const fmt = (v: number) => String(+v.toFixed(3));
  const wander = () => {
    const b = document.querySelector<HTMLElement>(".wander");
    b?.style.setProperty("--wander-amp", T.wanderAmp + "px"); b?.style.setProperty("--wander-hover-amp", T.wanderHoverAmp + "px");
    b?.style.setProperty("--wander-period", T.wanderPeriod + "s"); b?.style.setProperty("--wander-stagger", T.wanderStagger + "s");
  };
  const changed = () => (Object.keys(SIGNED_OFF) as Key[]).filter((k) => T[k] !== SIGNED_OFF[k]);
  const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(Object.fromEntries(changed().map((k) => [k, T[k]])))); } catch { /* fine */ } };
  const row = (k: Key) => {
    const [label, help, min, max, step] = ROWS[k];
    return `<div data-key="${k}"><span class="t-top"><label for="t-${k}">${label}</label><b data-v></b></span>
      <input id="t-${k}" type="range" min="${min}" max="${max}" step="${step}" value="${T[k]}"><span data-tune-help>${help} (normally ${fmt(SIGNED_OFF[k])})</span></div>`;
  };
  const style = document.createElement("style");
  style.textContent = CSS;
  const root = document.createElement("div");
  root.dataset.tune = "";
  root.innerHTML = `<div class="t-panel"><div class="t-head"><strong>Tune</strong><button data-copy>Copy settings</button><button data-reset>Reset</button><button data-hide>Hide</button></div>
    <div data-tune-presets>${PRESETS.map((p) => `<button data-tune-preset="${p.id}">${p.name}<small data-tune-help>${p.help}</small></button>`).join("")}</div>
    <div data-tune-top>${TOP.map(row).join("")}</div>
    ${GROUPS.map(([name, ks]) => `<details><summary>${name}</summary>${ks.map(row).join("")}</details>`).join("")}
    <div data-tune-readout></div></div><button class="t-pill" hidden>Tune</button>`;
  const box = root.querySelector<HTMLElement>(".t-panel")!, pill = root.querySelector<HTMLElement>(".t-pill")!, out = root.querySelector<HTMLElement>("[data-tune-readout]")!;
  const inputs = [...root.querySelectorAll<HTMLInputElement>("[data-key] input")];
  const mark = () => inputs.forEach((inp) => {
    const r = inp.closest<HTMLElement>("[data-key]")!, k = r.dataset.key as Key;
    inp.value = String(T[k]);
    r.querySelector("[data-v]")!.textContent = fmt(T[k]);
    r.toggleAttribute("data-changed", T[k] !== SIGNED_OFF[k]);
  });
  for (const inp of inputs) inp.addEventListener("input", () => {
    T[inp.closest<HTMLElement>("[data-key]")!.dataset.key as Key] = Number(inp.value);
    mark(); wander(); save();
  });
  root.querySelectorAll<HTMLElement>("[data-tune-preset]").forEach((b) => b.addEventListener("click", () => {
    Object.assign(T, SIGNED_OFF, PRESETS.find((p) => p.id === b.dataset.tunePreset)!.values);
    mark(); wander(); save();
  }));
  root.querySelector<HTMLElement>("[data-copy]")!.onclick = () => {
    const text = changed().map((k) => `${k}: ${T[k]}`).join("\n") || "No changes from the signed-off feel";
    navigator.clipboard?.writeText(text).then(() => (out.textContent = "Copied"), () => prompt("Settings", text));
  };
  root.querySelector<HTMLElement>("[data-reset]")!.onclick = () => {
    Object.assign(T, SIGNED_OFF); mark(); wander();
    try { localStorage.removeItem(SAVE_KEY); } catch { /* fine */ }
  };
  const show = (on: boolean) => { box.hidden = !on; pill.hidden = on; };
  root.querySelector<HTMLElement>("[data-hide]")!.onclick = () => show(false);
  pill.onclick = () => show(true);
  mark(); wander();
  const tick = setInterval(() => { const r = say(readout()); if (r && out.textContent !== r) out.textContent = r; }, 250);
  document.head.append(style);
  document.body.append(root);
  return { remove() { clearInterval(tick); root.remove(); style.remove(); } };
}
