// ?fps: frame times through the joyride, measured on the device itself (a chunk of its own,
// fetched only with ?fps, like ?tune). Every animation frame from the catch to the end of the ride
// is timed; when the ride ends a small card shows the summary, to screenshot. Idle frames before
// the ride give the screen's refresh rate.
import type { State } from "./sim/state.ts";

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

// (The sim's step count shows how evenly its 60 Hz steps fell on the frames.)
export function meter(state: () => State) {
  const idle: number[] = [];
  let frames: { dt: number; t: number; n: number }[] = [], lastStep = 0, last = 0, raf = 0, riding = false, rides = 0;
  document.querySelector("[data-fps]")?.remove(); // (a card from the last play)
  const card = document.createElement("div");
  card.setAttribute("data-fps", "");
  card.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:30;max-width:420px;margin:auto;padding:10px 12px;border-radius:10px;" +
    "background:rgb(255 255 255/.94);color:#13243a;font:12px/1.45 ui-monospace,Menlo,monospace;box-shadow:0 2px 12px rgb(0 0 0/.2);white-space:pre-wrap";
  card.textContent = "?fps: catch the plane; the joyride's frame times show here when it ends.";
  document.body.append(card);

  function summary() {
    const dts = frames.map((f) => f.dt), worst = frames.reduce((a, f) => (f.dt > a.dt ? f : a), frames[0]);
    const hz = 1000 / pct(idle.slice(-120), 0.5), p50 = pct(dts, 0.5);
    const canvas = document.querySelector<HTMLCanvasElement>("#garden canvas");
    const capped = p50 > 30 && p50 < 37 && hz < 40;
    card.textContent = [
      `joyride ${rides}: ${frames.length} frames over ${(dts.reduce((a, b) => a + b, 0) / 1000).toFixed(2)} s`,
      `longest ${worst.dt.toFixed(1)} ms at ride t=${worst.t.toFixed(2)} s`,
      `over 33 ms: ${dts.filter((d) => d > 33.4).length}   over 50 ms: ${dts.filter((d) => d > 50).length}`,
      `p50 ${p50.toFixed(1)} ms   p95 ${pct(dts, 0.95).toFixed(1)} ms   p99 ${pct(dts, 0.99).toFixed(1)} ms`,
      `worst 5 (ms@t): ${[...frames].sort((a, b) => b.dt - a.dt).slice(0, 5).map((f) => `${f.dt.toFixed(0)}@${f.t.toFixed(2)}`).join(" ")}`,
      `sim steps per frame: 0 on ${frames.filter((f) => f.n === 0).length}, 1 on ${frames.filter((f) => f.n === 1).length}, 2+ on ${frames.filter((f) => f.n > 1).length}`,
      `screen ~${hz.toFixed(0)} Hz${capped ? " (looks capped at 30: Low Power Mode?)" : ""}   dpr ${devicePixelRatio}`,
      `canvas ${canvas?.width}x${canvas?.height} px (${canvas?.clientWidth}x${canvas?.clientHeight} css)`,
      navigator.userAgent.replace(/^Mozilla\/5\.0 /, ""),
    ].join("\n");
  }
  const tick = (now: number) => {
    const s = state(), r = s.cutscene?.name === "joyride" ? s.cutscene : null;
    const dt = last ? now - last : 0, st = s.step, n = st - lastStep;
    lastStep = st;
    last = now;
    if (r) {
      if (!riding) { riding = true; rides++; frames = []; card.textContent = `joyride ${rides}: recording…`; }
      else frames.push({ dt, t: r.t, n });
    } else {
      if (riding) { riding = false; if (frames.length) summary(); }
      if (dt) idle.push(dt);
      if (idle.length > 600) idle.splice(0, 300);
    }
    // Play over: stop, leaving the card up to screenshot.
    if (s.mode !== "done") raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return { remove() { cancelAnimationFrame(raf); card.remove(); } }; // (for the evals)
}
