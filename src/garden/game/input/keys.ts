// Keyboard play: Tab and Shift+Tab move between the hop targets and the plane he can reach from
// where he stands (nearest first; the tap ring marks the one in focus), Enter sends him there, and
// Esc leaves. Focus stays on the tagline's button throughout, and it's back there when play ends.
import type { Garden } from "../index.ts";
import type { View } from "../render/view.ts";
import { plan, platformNamed } from "../sim/hop.ts";
import type { Sim } from "../sim/index.ts";
import type { Command, Target } from "../sim/state.ts";

export function keys(g: Garden, view: View, send: (c: Command) => void, sim: () => Sim) {
  void g; void view;
  function reachable() {
    const { state: s, ctx } = sim(), c = s.curly;
    const ts: [string, Target, number][] = ctx.platforms().filter((p) => p.name !== c.on).map((p) => [p.name, { kind: "platform", name: p.name }, Math.hypot(p.x - c.x, p.z - c.z)]);
    ts.push(["plane", { kind: "plane" }, Math.hypot(s.plane.x - c.x, s.plane.z - c.z)]);
    return ts.filter(([, t]) => (t.kind !== "plane" || platformNamed(ctx, c.on)?.kind === "tree") && plan(s, ctx, t).length).sort((a, b) => a[2] - b[2]);
  }
  const key = (e: KeyboardEvent) => {
    const s = sim().state;
    if (e.key === "Escape") { send({ kind: "leave" }); return; }
    if (s.locked) return;
    if (e.key === "Tab") {
      const list = reachable();
      if (!list.length) return;
      e.preventDefault();
      const i = list.findIndex(([n]) => n === s.focus);
      const next = list[(i < 0 ? (e.shiftKey ? list.length - 1 : 0) : i + (e.shiftKey ? -1 : 1) + list.length) % list.length];
      send({ kind: "focus", target: next[0] });
    } else if (e.key === "Enter" && s.focus) {
      e.preventDefault(); // (not the button's own click, which would leave)
      e.stopPropagation();
      send(s.focus === "plane" ? { kind: "plane" } : { kind: "hop", target: s.focus });
      send({ kind: "focus", target: null });
    }
  };
  addEventListener("keydown", key, true);
  return () => removeEventListener("keydown", key, true);
}
