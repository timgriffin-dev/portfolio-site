// Tap to go, hold to follow ("kind of like diablo", spec 020). A tap on the ground walks him there, on a
// bush, the bench or a tree hops him there, on the plane hops for it; a press held on the ground
// follows the pointer. The sun or moon switches the time of day. Turns events into commands only.
import type { Garden } from "../index.ts";
import type { View } from "../render/view.ts";
import type { Command } from "../sim/state.ts";
import type { Sim } from "../sim/index.ts";

export function pointer(g: Garden, view: View, send: (c: Command) => void, sim: () => Sim) {
  const canvas = g.canvas;
  let held = false, lastHover = -Infinity;
  const groundAt = (x: number, y: number) => { const t = view.target(x, y); return t?.kind === "ground" ? t : null; };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture?.(e.pointerId);
    // The sun (by day) or moon (by night): a secret, so no hint.
    if (view.overOrb(e.clientX, e.clientY)) return send({ kind: "sun" });
    const s = sim().state;
    if (s.locked) return;
    const t = view.target(e.clientX, e.clientY);
    if (!t) return;
    view.tap(t.at.x, t.at.y, t.at.z, t.kind === "ground" ? "#ffffff" : t.kind === "plane" ? "#ffb0a0" : "#ffe08a", s.t);
    if (t.kind === "ground") { send({ kind: "move", x: t.x, z: t.z }); send({ kind: "hold", x: t.x, z: t.z }); held = true; }
    else if (t.kind === "plane") send({ kind: "plane" });
    else send({ kind: "hop", target: t.name });
  };
  // The cursor: a hand over something to hop to, the plane, or the sun or moon (checked at most
  // every 50 ms).
  const move = (e: PointerEvent) => {
    if (held) { const p = groundAt(e.clientX, e.clientY); if (p) send({ kind: "hold", x: p.x, z: p.z }); return; }
    if (e.pointerType !== "mouse" || e.timeStamp - lastHover < 50) return;
    lastHover = e.timeStamp;
    canvas.style.cursor = view.overOrb(e.clientX, e.clientY) || view.overTarget(e.clientX, e.clientY) ? "pointer" : "default";
  };
  const up = () => { if (held) send({ kind: "release" }); held = false; };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  // In play a drag follows; it doesn't scroll the page.
  const touch = canvas.style.touchAction, elTouch = g.el.style.touchAction;
  canvas.style.touchAction = g.el.style.touchAction = "none";
  canvas.style.cursor = "default";
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.style.touchAction = touch; g.el.style.touchAction = elTouch; canvas.style.cursor = "";
  };
}
