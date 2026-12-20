// The loop: one frame at a time while anything moves. It runs only while the garden is on screen
// and the tab is visible. With Reduce Motion it keeps running for the slow turn and the clouds'
// drift, and nothing else moves (spec 014, option A); with ?eval&still it doesn't run: the scene
// draws once, and again only after a drag.
import type { Garden, Plant } from "./state";

export const TURN_SECONDS = 60; // one slow turn a minute

// follow: the pointer's (input.ts), for a plant the island turns under it.
export function loop(g: Garden, follow: () => void) {
  const { el, s, frozen, calm, plants, clouds, pullable, flock, nightTarget, applyNight, draw } = g;
  let onScreen = true, running = false, lastT = 0;
  const growing = (p: Plant) => Math.abs((p === s.hovered ? 1.1 : 1) - p.scale) > 0.001 || Math.abs(p.speed) > 0.01;
  let playing = false;
  const startTime = performance.now() / 1000; // birds count from when the garden appeared
  function moving() {
    return !!s.game || !frozen || s.dragging || playing || Math.abs(s.spin) > 0.001 || plants.some(growing) || s.tNight !== nightTarget();
  }
  function frame(t: number) {
    const raw = (t - (lastT || t)) / 1000, dt = Math.min(0.05, raw);
    lastT = t;
    if (!s.game && (!s.dragging || s.pressedSky)) {
      // After play the slow turn eases back up over a second (unless play already eased it up).
      s.turnRamp = Math.min(1, s.turnRamp + dt);
      if (!frozen && !s.hovered && !s.carded) s.angle += (dt * Math.PI * 2 * s.turnRamp * s.turnRamp * (3 - 2 * s.turnRamp)) / TURN_SECONDS;
      s.angle += s.spin * dt;
      s.spin *= Math.pow(0.04, dt); // the glide after a drag dies away
    }
    if (!frozen) {
      for (const cl of clouds) {
        cl.mesh.position.x += cl.speed * dt;
        if (cl.mesh.position.x > 12) cl.mesh.position.x = -12;
      }
    }
    if (!calm()) g.life(t / 1000 - startTime);
    playing = pullable.map((p) => p.step(dt, calm())).some(Boolean);
    playing = flock.update(dt) || playing;
    // Hovered plant grows to 110% on a springy curve; the others settle back.
    for (const p of plants) {
      if (!growing(p)) continue;
      p.speed += (320 * ((p === s.hovered ? 1.1 : 1) - p.scale) - 16 * p.speed) * dt;
      p.scale += p.speed * dt;
      p.mesh.scale.setScalar(p.scale);
    }
    if (s.tNight !== nightTarget()) {
      const goal = nightTarget();
      const fade = dt / 1.6; // seconds, the same as the sky box's CSS fade
      s.tNight = goal > s.tNight ? Math.min(goal, s.tNight + fade) : Math.max(goal, s.tNight - fade);
      applyNight(s.tNight);
    }
    if (s.game) s.game.frame(raw);
    else follow(); // the island may have turned a plant under the pointer
    draw();
    if (onScreen && !document.hidden && moving()) requestAnimationFrame(frame);
    else { running = false; lastT = 0; el.dataset.loop = "stopped"; }
  }
  function wake() {
    if (running || !onScreen || document.hidden) return;
    running = true;
    el.dataset.loop = "running"; // for the ?timing panel (spec 014)
    requestAnimationFrame(frame);
  }
  new IntersectionObserver((e) => { onScreen = e.some((x) => x.isIntersecting); wake(); }).observe(el);
  document.addEventListener("visibilitychange", wake);
  g.reduceMotion.addEventListener("change", wake);
  // The visitor's own setting changing ends the sun/moon easter egg.
  g.dark.addEventListener("change", () => {
    s.override = null;
    delete document.documentElement.dataset.theme;
    if (calm()) { s.tNight = nightTarget(); applyNight(s.tNight); draw(); }
    else wake();
  });
  new ResizeObserver(g.resize).observe(el);
  return { wake };
}
