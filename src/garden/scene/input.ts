// The pointer on the garden: hover a plant to grow it and show its label (a mouse), tap it for its
// card (a phone), drag to turn the island, tug a cloud, tap the plane or the sun or moon.
import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { toScreen } from "./screen";
import type { Garden, Plant } from "./state";

// Spec 008 (#18): a short pull lets birds out 1 time in 5; a press held this long always does.
const BIRD_ODDS = 1 / 5, LONG_HOLD = 1250;
// The card sits in the hero (outside the garden box's soft-edge mask), at least 8 px from
// every edge of the screen.
const GUTTER = 8;

// luck: a number from 0 to 1, random unless the evals seeded it.
export function input(g: Garden, luck: () => number) {
  const { el, canvas, camera, s, plants, clouds, pullable, flock, flyer, sky, land, details, calm, nightTarget, draw, wake } = g;
  // Hover: find the plant under the pointer (if the island isn't in front of it), grow it
  // with a little bounce, show its label, and pause the slow turn so it's easy to click.
  const raycaster = new Raycaster(), ndc = new Vector2();
  const label = el.querySelector<HTMLElement>("#garden-label")!;
  const card = document.getElementById("garden-card")!;
  const icons = document.getElementById("garden-icons") as HTMLTemplateElement;
  const read = card.querySelector<HTMLAnchorElement>(".card-read")!;
  let lastX = 0, downX = 0, downY = 0;
  let mouse = true; // the last press was a mouse: phones get the card, not the label
  let onOrb = false; // the pointer is over the sun (by day) or the moon (by night)
  let onPlane = false; // ... or over the little plane
  let pointer: { x: number; y: number } | null = null;
  let launches = 0, pulls = 0; // birds let out of clouds, and clouds let go (for the evals)
  // A drag that starts on a cloud pulls the cloud (on a plane facing the camera) instead of
  // turning the island.
  let held: { cloud: (typeof pullable)[number]; plane: Plane; from: Vector3; at: number } | null = null;
  const hitPoint = new Vector3(), camDir = new Vector3();

  function showCard(p: Plant | null) {
    if (p === s.carded) return;
    s.carded = p;
    card.hidden = !p;
    if (p) {
      const icon = icons.content.querySelector(`[data-stage="${p.covered ? "seed" : p.stage}"]`);
      card.querySelector(".card-icon")!.replaceChildren(...(icon ? [icon.cloneNode(true)] : []));
      card.querySelector(".card-title")!.textContent = p.title;
      card.querySelector(".card-stage")!.textContent = p.covered ? "Coming soon" : `${p.stage} · ${p.notes} ${p.notes === 1 ? "note" : "notes"}`;
      card.querySelector(".card-desc")!.textContent = p.covered ? "" : p.description;
      // The covered seedling's card has no link at all, not just a hidden one.
      if (p.href) { read.href = p.href; card.append(read); }
      else read.remove();
    }
    draw();
    wake();
  }
  // The sun/moon easter egg: the garden and the whole page fade to the other time (spec 004), for
  // this visit only. Play uses it too. Nothing is stored; the visitor's own setting changing ends it.
  function setNight(on: boolean) {
    s.override = on ? 1 : 0;
    document.documentElement.dataset.theme = on ? "dark" : "light";
    if (calm()) { s.tNight = s.override; g.applyNight(s.tNight); draw(); }
    else wake();
  }
  const toggleTime = () => setNight(nightTarget() < 0.5);
  function aim(x: number, y: number) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }
  function pickPlant() {
    onOrb = onPlane = false;
    if (!pointer) { setHover(null); return cursor(); }
    aim(pointer.x, pointer.y);
    onOrb = raycaster.intersectObject(nightTarget() < 0.5 ? sky.sun : sky.moon, false).length > 0;
    onPlane = !onOrb && !calm() && raycaster.intersectObject(flyer.hit, false).length > 0;
    if (onPlane) {
      setHover(null);
      return cursor();
    }
    if (onOrb) {
      setHover(null);
      return cursor();
    }
    // A plant's own shape wins over another's invisible hit area: the hit areas are wider than
    // the plants, and a big one (a tree, spec 015) would otherwise hide a small plant beside it.
    const seen = raycaster.intersectObjects([land, details, ...plants.flatMap((p) => [p.mesh, ...p.mesh.children.filter((c) => c !== p.hit)])], false)[0];
    const shown = plants.find((p) => seen && (p.mesh === seen.object || p.mesh === seen.object.parent));
    const first = shown ? null : raycaster.intersectObjects([land, details, ...plants.map((p) => p.hit)], false)[0];
    setHover(shown ?? plants.find((p) => p.hit === first?.object) ?? null);
    cursor();
  }
  // The cursor, decided in one place: a hand over anything clickable (a plant with a note, the
  // sun or moon), an arrow over the covered seedling, otherwise the canvas's own grab hand.
  // (Before, leaving the sun or moon didn't reset it, so the pointing hand stuck.)
  function cursor() {
    canvas.style.cursor = onOrb || onPlane || s.hovered?.href ? "pointer" : s.hovered ? "default" : "";
  }
  function setHover(p: Plant | null) {
    if (p === s.hovered) return;
    s.hovered = p;
    cursor();
    if (p) {
      const title = document.createElement("strong");
      title.textContent = p.title;
      const stage = document.createElement("span");
      stage.className = "stage";
      stage.textContent = p.covered ? "coming soon" : p.stage;
      const count = document.createElement("span");
      count.className = "count";
      count.textContent = p.covered ? "" : ` · ${p.notes} ${p.notes === 1 ? "note" : "notes"}`;
      label.replaceChildren(title, " ", stage, count);
    }
    label.hidden = !p || !mouse;
    if (calm()) plants.forEach((q) => q.mesh.scale.setScalar((q.scale = q === p ? 1.1 : 1)));
    draw();
    wake();
  }
  // Where a point on the island is, in CSS pixels from the garden box's top left.
  const pv = new Vector3();
  function onScreen2D(p: Plant, y: number) {
    pv.set(0, y, 0);
    p.mesh.localToWorld(pv).project(camera);
    return toScreen(pv, el.clientWidth, el.clientHeight);
  }
  function placeCard() {
    const box = el.getBoundingClientRect(), host = (card.offsetParent ?? document.body).getBoundingClientRect();
    const left = Math.max(box.left, 0) + GUTTER, right = Math.min(box.right, innerWidth) - GUTTER;
    // A slim sheet along the bottom of the garden: fits every width and stays off the plants,
    // which grow higher up the island (the maps pattern).
    const bottom = Math.min(box.bottom, innerHeight) - GUTTER;
    Object.assign(card.style, { left: `${left - host.left}px`, top: `${bottom - card.offsetHeight - host.top}px`, width: `${right - left}px` });
  }
  // Each frame: the hovered plant's label follows it, and an open card keeps its place.
  function overlay() {
    if (s.hovered && mouse) {
      const at = onScreen2D(s.hovered, s.hovered.height * 1.05 + 0.05);
      label.style.left = `${at.x}px`;
      label.style.top = `${at.y}px`;
    }
    if (s.carded) placeCard();
  }

  // Turning: slow and steady, plus drag (mouse or a sideways finger) with a little glide.
  // Only a press on the island itself holds its turn (to turn it by hand). Pulling a cloud or
  // pressing the plane or the sun used to freeze the island too (#17).
  canvas.addEventListener("pointerdown", (e) => {
    if (s.game) return; // in play a tap moves him (game/input/pointer.ts)
    mouse = e.pointerType === "mouse";
    s.dragging = true; lastX = downX = e.clientX; downY = e.clientY; s.spin = 0;
    pointer = { x: e.clientX, y: e.clientY };
    pickPlant(); // a tap on a phone has no hover before it
    if (!s.hovered && !onOrb && !onPlane) {
      // Only a cloud that's actually in front: the island (and its plants) block the clouds that
      // drift behind it. Before, a drag on the island grabbed a hidden cloud, and birds came
      // "from nowhere" (E20).
      const first = raycaster.intersectObjects([land, details, ...plants.map((p) => p.mesh), ...clouds.map((c) => c.mesh)], false)[0];
      const hit = first && clouds.some((c) => c.mesh === first.object) ? first : undefined;
      if (hit) {
        const cloud = pullable[clouds.findIndex((c) => c.mesh === hit.object)];
        camera.getWorldDirection(camDir);
        held = { cloud, plane: new Plane().setFromNormalAndCoplanarPoint(camDir, hit.point), from: hit.point.clone(), at: e.timeStamp };
        cloud.grab(cloud.mesh.worldToLocal(hit.point.clone()));
      }
    }
    s.pressedSky = !!held || onOrb || onPlane;
    canvas.setPointerCapture(e.pointerId); canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (s.game) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!s.dragging) return pickPlant();
    if (held) {
      aim(e.clientX, e.clientY);
      if (raycaster.ray.intersectPlane(held.plane, hitPoint)) {
        held.cloud.pull(hitPoint.sub(held.from).divideScalar(held.cloud.mesh.scale.x));
        wake();
      }
      return;
    }
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) { setHover(null); s.pressedSky = false; } // it became a turn
    const dx = (e.clientX - lastX) / el.clientWidth;
    lastX = e.clientX;
    s.angle += dx * Math.PI * 1.4;
    s.spin = dx * Math.PI * 1.4 * 60;
    wake();
  });
  const end = () => { s.dragging = s.pressedSky = false; canvas.classList.remove("dragging"); wake(); };
  canvas.addEventListener("pointerup", (e) => {
    if (s.game) return;
    // A click (not a drag) on a plant opens its note.
    const click = Math.hypot(e.clientX - downX, e.clientY - downY) <= 6;
    end();
    if (held) {
      // Letting go of a cloud (tugged or tapped): now and then (1 in 5) a flock of birds bursts out
      // where it was grabbed; after a press of 1.25 s or more, always (timed by the events' own
      // clock, still or pulled). Never with reduce motion.
      pulls++;
      if (!calm()) {
        const long = e.timeStamp - held.at >= LONG_HOLD;
        if (long || luck() < BIRD_ODDS) { flock.launch(held.from); launches++; }
      }
      held.cloud.release();
      held = null;
      wake();
      return;
    }
    // With a mouse, hovering already showed which plant it is, so a click goes straight there.
    // A tap has no hover: it opens the plant's card instead, and "Read" on the card opens the
    // note (spec 006, #19). Any other tap, or the same plant again, closes the card.
    if (e.pointerType !== "mouse") {
      const tapped = click ? s.hovered : null;
      const was = s.carded;
      showCard(tapped && tapped !== was ? tapped : null);
      if (was || s.carded) { pointer = null; setHover(s.carded); return; }
    } else if (click && s.hovered?.href) { location.href = s.hovered.href; return; }
    if (click && onPlane) { flyer.doTrick(); wake(); }
    if (click && onOrb) {
      toggleTime();
      onOrb = false;
      cursor();
    }
    if (e.pointerType !== "mouse") { pointer = null; setHover(null); }
  });
  canvas.addEventListener("pointercancel", () => {
    if (s.game) return;
    held?.cloud.release();
    held = null;
    pointer = null; showCard(null); setHover(null); end();
  }); // a vertical swipe became a page scroll
  // (A finger lifting also "leaves"; keep the plant with a card open grown.)
  canvas.addEventListener("pointerleave", () => { if (!s.game && !s.dragging) { pointer = null; setHover(s.carded); } });
  // A tap anywhere else on the page closes the card too.
  document.addEventListener("pointerdown", (e) => {
    if (s.carded && e.target !== canvas && !card.contains(e.target as Node)) { showCard(null); setHover(null); }
  });
  // Leaving the page closes the card (issue #31): the back-forward cache keeps the page as it
  // was left, so after "Read" and Back the card was still open and the island still paused.
  // On the way out, so the kept snapshot has no card; and on a restore, as the backstop.
  const closeCard = () => { pointer = null; showCard(null); setHover(null); };
  addEventListener("pagehide", closeCard);
  addEventListener("pageshow", (e) => { if (e.persisted) closeCard(); });

  return {
    pickPlant, showCard, setHover, setNight, toggleTime, onScreen2D, overlay,
    counts: () => ({ launches, pulls }),
    // Each frame the loop isn't playing: the island may have turned a plant under a still pointer.
    follow() {
      if (pointer && !s.dragging && !s.hovered) pickPlant();
    },
    // Play takes over the pointer: drop the card, the label and any held cloud.
    hand() {
      showCard(null); setHover(null); pointer = null; label.hidden = true; held?.cloud.release(); held = null; s.dragging = false;
    },
  };
}
