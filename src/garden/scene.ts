// The garden scene: renderer, camera, the island's meshes, the first frame and the game's start.
// Light, the pointer, the loop and the evals' hooks are modules in scene/ (spec 024). Loaded by
// Garden.astro with a dynamic import(), after the page is idle and the garden is on screen.
import {
  ACESFilmicToneMapping, Color, ConeGeometry, CylinderGeometry, MeshBasicMaterial, FogExp2, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshLambertMaterial, MeshPhongMaterial, PCFShadowMap, PerspectiveCamera, Quaternion, Raycaster, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer, BufferAttribute, BufferGeometry, Euler,
} from "three";
import {
  BENCH, BUSHES, BUSH_REACH, CHICKENS, CHICKEN_CLEAR, HOPS, LAMP_HEIGHT, PALETTE, PATH, POND, RADIUS, SHEEP, SHEEP_CLEAR,
  branchGeometry, chickenGeometry, cloudGeometry, detailGeometry, gardenLayout, grassSpots, heightAt, landGeometry, lanternGeometry,
  sheepGeometry, tuftGeometry, waterGeometry, waterSurface,
} from "./island";
import { bees, fireflies } from "./life";
import { rng } from "./random";
import { birds, plane, stretchy } from "./play";
import { KIND, clocheGeometry, plantGeometry, plantRadius, type Stage } from "./plants";
import { glowTexture, glows, lightPools, nightSky } from "./sky";
import { curly, lightCurly, sitOnBench } from "./curly";
import { LAND } from "./ground.ts";
import { cardOf } from "./scene/sign";
import { gameStart } from "./scene/game-start";
import { input } from "./scene/input";
import { lights, nightMix } from "./scene/lighting";
import { loop } from "./scene/loop";
import { pause, shaders } from "./scene/shaders";
import { sceneState, type Plant } from "./scene/state";

let mark = performance.now();
// Set when the WebGL context is lost while the scene builds: the next step gives up, and the page
// waits for the context to come back and builds again (spec 014).
let lost = false;
let giveUp = () => {};
const step = async (name: string) => {
  performance.measure(`garden: ${name}`, { start: mark, end: performance.now() });
  mark = performance.now();
  await pause();
  if (lost) {
    giveUp();
    throw new Error("WebGL context lost");
  }
};
// Once the page is idle (Safari has none: a moment after a frame).
const idle = (cb: () => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(cb, { timeout: 2000 }) : requestAnimationFrame(() => setTimeout(cb, 200));
// The fade is 0.3 s; if neither transitionend nor transitioncancel comes, it's ready anyway.
const FADE_BACKSTOP_MS = 1000;

export async function mount(el: HTMLElement, canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  mark = performance.now();
  lost = gl.isContextLost();
  if (lost) throw new Error("WebGL context lost");
  const onLost = () => (lost = true);
  canvas.addEventListener("webglcontextlost", onLost);
  const phone = Math.min(innerWidth, el.clientWidth) < 640;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  // ?eval&still (evals only) freezes everything, for the evals and the poster script that need
  // still frames; Reduce Motion keeps the slow turn and the clouds' drift (spec 014).
  const query = new URLSearchParams(location.search);
  const frozen = query.has("eval") && query.has("still");
  const calm = () => frozen || reduceMotion.matches;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  // The evals' hooks (scene/eval-hooks.ts): a chunk of their own, only with ?eval, fetched now so
  // they're in hand long before the end of mount() installs them.
  const evalCode = query.has("eval") ? import("./scene/eval-hooks") : null;
  // What the modules share (scene/state.ts), and the time of day the garden heads for: the
  // sun/moon easter egg's choice if there is one, else the visitor's setting.
  const s = sceneState();
  const nightTarget = () => s.override ?? (dark.matches ? 1 : 0);
  // Nothing is drawn until every shader has been compiled in small steps (below). The resize
  // watcher fires as soon as it's set up, and drawing then compiled everything in one go: a
  // 180 ms freeze on a slow phone (eval E16).
  let built = false;

  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0x000000, 0); // see-through: the CSS sky shows behind

  const scene = new Scene();
  scene.fog = new FogExp2(new Color("#e6f7ff"), 0.011); // a little haze for depth

  const light = lights(scene, phone);

  // If a step gives up, drop this renderer's context listeners, so a second try starts clean.
  giveUp = () => (canvas.removeEventListener("webglcontextlost", onLost), renderer.dispose());

  await step("renderer");
  const island = new Group();
  scene.add(island);
  // Lambert (matte) lighting: all a flat-shaded low-poly look needs, and much cheaper than
  // physically based materials to compile and to draw on a phone.
  const faceted = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

  const land = new Mesh(landGeometry(phone), faceted);
  land.castShadow = true;
  land.receiveShadow = true;
  island.add(land);
  await step("land");
  // The plants (spec 015: projects or topics, each holding notes), and the layout round them
  // (spec 016): each plant's spot, its path, sign and lamp, and the opening angle.
  // (Projects not started yet come first, covered.)
  const notes: { slug: string; title: string; description: string; stage: Stage; notes: number; covered: boolean }[] = JSON.parse(el.dataset.notes || "[]");
  const layout = gardenLayout(notes.map((n) => ({ slug: n.slug, r: plantRadius(n.stage, n.covered), covered: n.covered })));
  const spots = layout.plants, lamps = layout.lamps;
  const details = new Mesh(detailGeometry(lamps), faceted);
  details.castShadow = true;
  details.receiveShadow = true;
  island.add(details);
  await step("stones, roots, bushes");

  const waterMat = new MeshPhongMaterial({ color: PALETTE.water, flatShading: true, shininess: 90, specular: "#ffffff", transparent: true, opacity: 0.88 });
  const water = new Mesh(waterGeometry(), waterMat);
  water.receiveShadow = true;
  island.add(water);
  // The surface ripples: its inner corners bob, and flat shading turns that into glints.
  const surface = new Mesh(waterSurface(), waterMat);
  surface.receiveShadow = true;
  island.add(surface);
  const ripplePos = surface.geometry.getAttribute("position") as BufferAttribute;
  const rippleBase = Float32Array.from(ripplePos.array as Float32Array);

  // Grass tufts: one instanced mesh, one draw call for all of them.
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), v = new Vector3(), sc = new Vector3();
  // Each plant's path from the main path; grass and flowers keep off them too.
  const branchGeo = branchGeometry(layout.branches);
  if (branchGeo) {
    const branchMesh = new Mesh(branchGeo, faceted);
    branchMesh.receiveShadow = true;
    island.add(branchMesh);
  }
  const clearOf = (r: number) => [
    ...spots.map((p) => ({ x: p.x, z: p.z, r: Math.max(r, p.r + 0.1) })),
    ...spots.map((p) => ({ x: p.stand.x, z: p.stand.z, r: 0.3 })),
    ...layout.branches.map((st) => ({ x: st.x, z: st.z, r: 0.32 })),
    ...lamps.map((l) => ({ x: l.x, z: l.z, r: 0.25 })),
  ];
  // Fewer tufts, and none right in the middle, so the notes' plants have open grass round them.
  const tufts = grassSpots(phone ? 65 : 120, 5, 0.22, 0.95, clearOf(0.6));
  // Every instanced mesh (grass, flowers, bees, birds) has vertex and instance colours, white where
  // it doesn't need one, so they all share one shader: each costs about 80 ms to compile on an
  // iPhone (spec 007).
  const tint = (mesh: InstancedMesh, c = new Color(1, 1, 1)) => {
    for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, c);
    return mesh;
  };
  const whiteVertices = <G extends BufferGeometry>(g: G) => {
    g.setAttribute("color", new BufferAttribute(new Float32Array(g.getAttribute("position").count * 3).fill(1), 3));
    return g;
  };
  const grass = tint(new InstancedMesh(tuftGeometry(), faceted, tufts.length));
  grass.receiveShadow = true;
  island.add(grass);
  // Two sheep and a lamb (spec 016): one sheep drawn three times, on the same material and shader
  // as the grass, so no new shader to compile and one draw call. #51 can move one by its matrix.
  const sheep = tint(new InstancedMesh(sheepGeometry(), faceted, SHEEP.length));
  SHEEP.forEach((sh, i) => sheep.setMatrixAt(i, m.compose(v.set(sh.x, heightAt(sh.x, sh.z) - 0.02, sh.z), q.setFromAxisAngle(up, sh.rot), sc.setScalar(sh.s))));
  sheep.castShadow = true;
  sheep.receiveShadow = true;
  island.add(sheep);
  // Two chickens (spec 016), the same way: one chicken drawn twice, white and warm brown by
  // instance colour. No shadow of their own (a draw call less; they're small). Still (a peck
  // didn't fit E95's budget once the signs were measured).
  const chickens = new InstancedMesh(chickenGeometry(), faceted, CHICKENS.length);
  CHICKENS.forEach((c, i) => {
    chickens.setColorAt(i, new Color(c.colour));
    chickens.setMatrixAt(i, m.compose(v.set(c.x, heightAt(c.x, c.z) - 0.01, c.z), q.setFromAxisAngle(up, c.rot), sc.setScalar(c.s)));
  });
  chickens.receiveShadow = true;
  island.add(chickens);
  await step("grass");

  // Wildflowers round the edge: stems and heads, each one instanced mesh.
  // Wildflowers as a border round the edge, not confetti across the top: bright dots in the
  // middle competed with the notes' plants.
  const blooms = grassSpots(phone ? 14 : 28, 9, 0.8, 0.97, clearOf(0.85));
  const stemGeo = new ConeGeometry(0.018, 0.34, 3);
  stemGeo.translate(0, 0.17, 0);
  const stems = new InstancedMesh(whiteVertices(stemGeo), faceted, blooms.length);
  const heads = new InstancedMesh(whiteVertices(new IcosahedronGeometry(0.085, 0)), faceted, blooms.length);
  const flowerColours = [PALETTE.coral, PALETTE.butter, PALETTE.white].map((h) => new Color(h));
  const stemColour = new Color("#5e8f45");
  blooms.forEach((b, i) => {
    heads.setColorAt(i, flowerColours[i % flowerColours.length]);
    stems.setColorAt(i, stemColour);
  });

  // The wind: grass and flowers lean and spring back, each a little out of step, gusting now
  // and then. Placing them is the same as swaying them at time 0.
  const e = new Euler(), lean = new Quaternion(), top = new Vector3();
  function sway(time: number) {
    const gust = 0.6 + 0.4 * Math.sin(time * 0.31);
    tufts.forEach((t, i) => {
      const a = Math.sin(time * 1.8 + t.x * 0.9 + t.z * 0.7) * 0.12 * gust;
      e.set(a, t.rot, a * 0.6);
      grass.setMatrixAt(i, m.compose(v.set(t.x, t.y - 0.02, t.z), q.setFromEuler(e), sc.setScalar(t.s)));
    });
    blooms.forEach((b, i) => {
      const h = 0.75 + (b.s - 0.7) * 0.6;
      const a = Math.sin(time * 1.5 + b.x * 0.8 + b.z * 0.6) * 0.1 * gust;
      lean.setFromEuler(e.set(a, 0, a * 0.6));
      q.setFromAxisAngle(up, b.rot).premultiply(lean);
      stems.setMatrixAt(i, m.compose(v.set(b.x, b.y, b.z), q, sc.set(1, h, 1)));
      top.set(0, 0.34 * h, 0).applyQuaternion(lean);
      heads.setMatrixAt(i, m.compose(v.set(b.x + top.x, b.y + top.y, b.z + top.z), q, sc.setScalar(b.s)));
    });
    grass.instanceMatrix.needsUpdate = stems.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  }
  sway(0);
  island.add(stems, heads);
  await step("flowers");

  // The notes' plants: one mesh each (so each can grow on hover), plus an invisible, slightly
  // bigger cylinder to point at, so small plants are easy to hit.
  const hitMat = new MeshBasicMaterial();
  const glassMat = new MeshPhongMaterial({
    color: "#d4ecfa", flatShading: true, shininess: 120, specular: "#ffffff", transparent: true, opacity: 0.45,
    depthWrite: false, emissive: "#ffc46b", emissiveIntensity: 0,
  });
  const plants: Plant[] = notes.map((n, i) => {
    const shape = n.covered ? clocheGeometry(spots[i].sign) : { ...plantGeometry(n.stage, spots[i].sign), glass: null };
    const { geometry, height, radius } = shape;
    const mesh = new Mesh(geometry, faceted);
    if (shape.glass) {
      const glass = new Mesh(shape.glass, glassMat);
      glass.renderOrder = 1;
      mesh.add(glass);
    }
    mesh.position.set(spots[i].x, spots[i].y - 0.02, spots[i].z);
    mesh.rotation.y = spots[i].rot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const hit = new Mesh(new CylinderGeometry(radius, radius, height + 0.1, 8), hitMat);
    hit.position.y = (height + 0.1) / 2;
    hit.visible = false; // never drawn; the raycaster still finds it
    hit.userData.hit = true;
    mesh.add(hit);
    island.add(mesh);
    return {
      ...n, kind: n.covered ? "cloche" : KIND[n.stage], href: n.covered ? null : `/plants/${n.slug}/`,
      mesh, hit, height, scale: 1, speed: 0,
    };
  });
  await step("plants");

  // Night: lanterns on the path posts with a warm pool of light under each, soft glows round
  // them (and inside any cloche), and a moon and stars fixed to the sky. All off by day.
  const lanternMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: "#ffc46b", emissiveIntensity: 0 });
  island.add(new Mesh(lanternGeometry(lamps), lanternMat));
  const glowMap = glowTexture();
  const pools = lightPools(lamps.map((l) => ({ x: l.x, y: heightAt(l.x, l.z), z: l.z })), glowMap);
  island.add(pools);
  const glowSpots = [
    ...lamps.map((l) => ({ x: l.x, y: heightAt(l.x, l.z) + LAMP_HEIGHT + 0.04, z: l.z })),
    ...plants.filter((p) => p.covered).map((p) => ({ x: p.mesh.position.x, y: p.mesh.position.y + 0.3, z: p.mesh.position.z })),
  ];
  const glow = glows(glowSpots, glowMap);
  island.add(glow);
  const sky = nightSky(glowMap);
  const flies = fireflies(glowMap, phone ? 18 : 30);
  island.add(flies.points);
  const buzz = bees(faceted);
  tint(buzz.mesh);
  island.add(buzz.mesh);
  // A soft glow on the ground under each note's plant, so the notes catch the eye.
  // By day too, unlike the lamps.
  const noteGlow = lightPools(plants.filter((p) => !p.covered).map((p) => ({ x: p.mesh.position.x, y: p.mesh.position.y, z: p.mesh.position.z })), glowMap, 2.6, "#ffe39a");
  island.add(noteGlow);
  await step("night");

  // Clouds drift past, outside the turning island.
  const cloudMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: "#ffffff", emissiveIntensity: 0.18 });
  const clouds = [
    { x: -8.5, y: -6.2, z: -6, s: 1.1, speed: 0.22 }, // low on the left: the top left is the title's
    { x: 6.5, y: 0.6, z: -8, s: 1.4, speed: 0.15 },
    { x: 8.5, y: -3.5, z: -4, s: 0.9, speed: 0.28 },
  ].map((c, i) => {
    const mesh = new Mesh(cloudGeometry(31 + i), cloudMat);
    mesh.position.set(c.x, c.y, c.z);
    mesh.scale.setScalar(c.s);
    scene.add(mesh);
    return { mesh, ...c };
  });
  // Sky play: clouds that stretch when tugged (and sometimes let birds out), a plane.
  const pullable = clouds.map((c) => stretchy(c.mesh));
  const flock = birds(faceted);
  tint(flock.mesh);
  scene.add(flock.mesh);
  const flyer = plane(faceted);
  scene.add(flyer.mesh);
  // Curly sits on the bench, facing the pond (curly.ts). No shadow of his own: draw calls.
  const kid = curly(faceted);
  island.add(kid.group);
  sitOnBench(kid, 0);
  // Everything that moves besides the turn: wind, ripples, twinkling stars, bees, fireflies, the
  // plane and Curly's legs. (While the game plays, it moves the plane and Curly itself.)
  const starCol = sky.stars.geometry.getAttribute("color") as BufferAttribute;
  const starBase = Float32Array.from(starCol.array as Float32Array);
  function life(time: number) {
    s.lifeTime = time;
    sway(time);
    plants.forEach((p, i) => {
      if (p.covered) return; // a cloche doesn't sway
      const a = Math.sin(time * 1.3 + i * 1.7) * (p.stage === "evergreen" ? 0.015 : 0.05);
      p.mesh.rotation.set(a, spots[i].rot, a * 0.6);
    });
    for (let i = 0; i < ripplePos.count; i++) {
      const x = rippleBase[i * 3], z = rippleBase[i * 3 + 2];
      const rim = Math.hypot(x - POND.x, z - POND.z) > POND.r * 0.9;
      ripplePos.setY(i, rippleBase[i * 3 + 1] + (rim ? 0 : Math.sin(time * 2.1 + x * 5 + z * 4) * 0.018));
    }
    ripplePos.needsUpdate = true;
    if (s.tNight > 0) {
      for (let i = 0; i < starCol.count; i++) {
        const k = 0.7 + 0.3 * Math.sin(time * (1 + (i % 7) * 0.37) + i);
        starCol.setXYZ(i, starBase[i * 3] * k, starBase[i * 3 + 1] * k, starBase[i * 3 + 2] * k);
      }
      starCol.needsUpdate = true;
    }
    buzz.update(time, 1 - s.tNight);
    flies.update(time, s.tNight);
    // After play, the plane's clock picks up from the game's, a frame at a time at first, so it
    // doesn't jump on a slow frame.
    if (s.resume > 0) { s.planeClock -= Math.max(0, time - s.lastLife - 1 / 60); s.resume--; }
    if (!s.game) {
      flyer.update(time + s.planeClock, Math.max(0, time - s.lastLife));
      sitOnBench(kid, time + s.planeClock); // his swinging legs (the loop only runs on screen)
    }
    s.lastLife = time;
  }

  // Day and night: t = 0 is day, 1 is night. Follows the visitor's setting, and fades over a
  // 1.6 seconds when it changes (at once with reduce motion). Lighting: scene/lighting.ts.
  s.tNight = dark.matches ? 1 : 0;
  const applyNight = nightMix(light, { scene, cloudMat, lanternMat, glassMat, pools, noteGlow, glow, sky, buzz, flies }, s);
  life(0);
  applyNight(s.tNight);

  // Camera: a diorama on a shelf, seen from about 30 degrees above.
  const camera = new PerspectiveCamera(30, 1, 0.5, 120);
  const target = new Vector3(0, -2.1, 0); // a little above the middle, so the island sits low with sky above it
  camera.add(sky.group);
  scene.add(camera);
  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // On a tall phone box the title takes the top, so the island sits lower (spec 003).
    target.y = camera.aspect < 1 ? -1.2 : -1.82; // (laptops: about 20 px lower than before)
    // Fit the island (grass top to rocky point) whether the box is wide or tall.
    const r = camera.aspect < 1 ? 6.2 : 6.1;
    const vf = (camera.fov * Math.PI) / 360;
    const hf = Math.atan(Math.tan(vf) * camera.aspect);
    const d = Math.max(r / Math.sin(vf), r / Math.sin(hf));
    const el30 = (30 * Math.PI) / 180;
    if (!s.game) {
      camera.position.set(0, target.y + d * Math.sin(el30), d * Math.cos(el30));
      camera.lookAt(target);
    }
    camera.updateProjectionMatrix();
    sky.place(camera.fov, camera.aspect);
    draw();
  }

  // Start turned so the newest plant faces the visitor (a little off centre). Spec 015: off to
  // the other side than before (-0.6, was +0.35): with This site newest, +0.35 put Battleship
  // Lite's tree right in front of the covered seedling (E12). Every offset from -1.2 to +0.2
  // keeps all three plants clear; -0.6 is the middle.
  // (gardenLayout works it out, since the signs and lamps are placed for this view.)
  s.angle = layout.angle;
  // Truly random (not seeded), so every visit plays out differently. Evals pin it with
  // ?eval&seed=N so the bird-odds check (E37) gives the same answer on every run.
  const seed = query.has("eval") && query.get("seed") ? Number(query.get("seed")) : NaN;
  const luck = Number.isFinite(seed) ? rng(seed) : Math.random;
  // The garden as the modules see it (scene/state.ts). The pointer (scene/input.ts), then the loop
  // (scene/loop.ts), which picks plants as the island turns under the pointer. All of them draw
  // and wake the loop through the two functions below.
  const g = {
    s, el, canvas, renderer, scene, camera, island, plants, land, details, sheep, chickens, lamps, clouds, pullable, flock, flyer, sky, kid,
    frozen, reduceMotion, dark, calm, nightTarget, applyNight, life, draw, wake, resize,
  };
  const controls = input(g, luck);
  function draw() {
    if (!built) return;
    s.kidLamp = lightCurly(kid, lamps, s.nightEase);
    island.rotation.y = s.angle;
    island.updateMatrixWorld();
    controls.overlay();
    renderer.render(scene, camera);
  }
  const frames = loop(g, controls.follow);
  function wake() {
    frames.wake();
  }

  await step("clouds");
  // The shaders, in small steps, what the first frame draws first (scene/shaders.ts). Not Curly's
  // meshes: they're on the garden's own shaders, compiled with the rest.
  const compiling = shaders(renderer, scene, camera, gl, kid.meshes);
  if (!(await compiling.first())) performance.mark("garden: shaders capped");
  performance.mark("garden: shader count", { detail: renderer.info.programs?.length ?? 0 });
  await step("shaders");
  const hooks = evalCode && (await evalCode);

  canvas.removeEventListener("webglcontextlost", onLost);
  // Lost after this, three rebuilds what it needs on restore; the loop just has to draw again.
  canvas.addEventListener("webglcontextrestored", () => { draw(); wake(); });
  built = true;
  // Show it: fade in over the CSS sky, then tell the page (and the evals) it's ready.
  el.prepend(canvas);
  resize();
  await step("first frame");
  // The game (#51, scene/game-start.ts): its code loads on "have a wander", or once the garden's
  // ready and idle.
  const game = gameStart(g, { material: faceted, layout: layoutData, hand: controls.hand, setNight: controls.setNight, toggleTime: controls.toggleTime });
  requestAnimationFrame(() => {
    canvas.classList.add("shown");
    performance.mark("garden: fade start");
    // Once it's shown, the shaders the first frame didn't need (not during the fade, which they'd slow).
    // Ready on whichever comes first: the fade ending, the fade cancelled, or a backstop timer, so
    // a fade that never runs (or never reports) can't leave the poster up (spec 014).
    let done = false;
    const ready = () => {
      if (done) return;
      done = true;
      canvas.removeEventListener("transitionend", ready);
      canvas.removeEventListener("transitioncancel", ready);
      performance.mark("garden: ready");
      el.dataset.state = "ready";
      compiling.rest();
      // The game's code, ahead of a tap, once the page is idle (never with Save-Data or on 2G).
      const net = (navigator as any).connection;
      if (!net?.saveData && !/2g/.test(net?.effectiveType ?? "")) idle(() => game.loadGame().catch(() => {}));
    };
    if (reduceMotion.matches) ready(); // no fade with Reduce Motion (the CSS turns it off)
    else {
      canvas.addEventListener("transitionend", ready);
      canvas.addEventListener("transitioncancel", ready);
      setTimeout(ready, FADE_BACKSTOP_MS);
    }
    wake();
  });

  // The island's layout in island space (x, z before the turn; y up), for the game and the evals:
  // everything spec 016 places, plus the tops of what Curly can hop onto as drawn.
  const ray = new Raycaster(), down = new Vector3(0, -1, 0);
  function groundAt(x: number, z: number) {
    island.updateMatrixWorld();
    ray.set(island.localToWorld(new Vector3(x, 30, z)), down);
    const hit = ray.intersectObjects([land, details, sheep, chickens, ...plants.map((p) => p.mesh)], false)[0];
    return hit ? island.worldToLocal(hit.point.clone()).y : null;
  }
  let tops: Record<string, number> | null = null;
  function layoutData() {
    // (The tops once: they're the island's own meshes, which don't move in island space.)
    if (!tops) {
      tops = {};
      // (To a micron: the same on every visit, whatever angle the island had turned to.)
      const at = (name: string, x: number, z: number) => { const y = groundAt(x, z); if (y !== null) tops![name] = Math.round(y * 1e6) / 1e6; };
      BUSHES.forEach(([x, z], i) => at(`bush ${i + 1}`, x, z));
      HOPS.forEach((h) => at(`hop ${h.name}`, h.x, h.z));
      at("bench", BENCH.x, BENCH.z);
      plants.forEach((p, i) => p.kind === "tree" && !p.covered && at(p.slug, spots[i].x, spots[i].z));
    }
    return {
      radius: RADIUS, pond: POND, path: PATH, bench: BENCH, lamps, rocks: [],
      bushes: BUSHES, bushReach: BUSH_REACH, sheep: SHEEP, sheepClear: SHEEP_CLEAR, chickens: CHICKENS, chickenClear: CHICKEN_CLEAR, hops: HOPS,
      plants: spots.map((p, i) => ({ slug: p.slug, x: p.x, z: p.z, r: p.r, covered: p.covered, stand: p.stand, sign: cardOf(plants[i].mesh, island), lamp: p.lamp, branch: p.branch })),
      branches: layout.branches, angle: layout.angle,
      // (The fields only the evals read, palette to chickenMesh, are added by garden-eval.ts.)
      tops, land: phone ? LAND.phone : LAND.laptop,
    };
  }

  addEventListener("garden:play", () => game.play());
  if (query.has("play") || (window as any).__wantPlay) game.play(query.has("play"));

  hooks?.evalHooks(g, { flies: flies.points, onScreen2D: controls.onScreen2D, counts: controls.counts, layout: layoutData, groundAt });
}
