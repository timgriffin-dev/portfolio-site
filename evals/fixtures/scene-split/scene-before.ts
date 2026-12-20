// The garden scene: renderer, light, camera, motion and the loop. Loaded by Garden.astro
// with a dynamic import(), after the page is idle and the garden is on screen.
import {
  ACESFilmicToneMapping, Color, ConeGeometry, CylinderGeometry, MeshBasicMaterial, Raycaster, Vector2, DirectionalLight, FogExp2, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshLambertMaterial, Object3D, MeshPhongMaterial, PCFShadowMap, PerspectiveCamera, Quaternion, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer, BufferAttribute, BufferGeometry, Euler, Plane,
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
import { DAY_NIGHT, glowTexture, glows, lightPools, mix, mixColour, nightSky } from "./sky";
import { curly, lightCurly, sitOnBench } from "./curly";
import { LAND } from "./ground.ts";

const TURN_SECONDS = 60; // one slow turn a minute

// Hand control back to the browser between steps, so building the scene never blocks
// taps and scrolling for long (Lighthouse's Total Blocking Time, eval E5).
const pause = () =>
  new Promise<void>((r) => {
    const s = (globalThis as any).scheduler;
    if (s?.yield) s.yield().then(r);
    else setTimeout(r, 0);
  });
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
// How long the first frame waits for the GPU to report its shaders compiled. Some GPUs never do;
// past this, three compiles what's left when it draws (spec 014).
const SHADER_CAP_MS = 3000;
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

  // Light: a warm sun from the upper left, and a sky-coloured fill so shade isn't black.
  const hemi = new HemisphereLight("#e4f6ff", "#8a7150", 1.45);
  scene.add(hemi);
  const sun = new DirectionalLight("#fff6e0", 2.9);
  sun.position.set(-7, 11, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun);
  // A cool light from behind on the right picks out the island's edge.
  const rim = new DirectionalLight("#cfe4ff", 0.7);
  rim.position.set(8, 4, -9);
  scene.add(rim);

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
  SHEEP.forEach((s, i) => sheep.setMatrixAt(i, m.compose(v.set(s.x, heightAt(s.x, s.z) - 0.02, s.z), q.setFromAxisAngle(up, s.rot), sc.setScalar(s.s))));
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
  const plants = notes.map((n, i) => {
    const built = n.covered ? clocheGeometry(spots[i].sign) : { ...plantGeometry(n.stage, spots[i].sign), glass: null };
    const { geometry, height, radius } = built;
    const mesh = new Mesh(geometry, faceted);
    if (built.glass) {
      const glass = new Mesh(built.glass, glassMat);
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
  type Plant = (typeof plants)[number];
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

  // Everything that moves besides the turn: wind, ripples, twinkling stars, bees, fireflies.
  const starCol = sky.stars.geometry.getAttribute("color") as BufferAttribute;
  const starBase = Float32Array.from(starCol.array as Float32Array);
  let lifeTime = 0, lastLife = 0;
  // The garden game (#51, game/): loaded on "have a wander", or once the garden's ready and idle.
  // While it plays it owns the pointer, the camera, the plane and Curly. planeClock: how far the
  // garden plane's clock is from the page's (the game hands its own back when play ends).
  let game: { frame(dt: number): void; stop(): void; leaving: boolean } | null = null;
  let planeClock = 0, resume = 0, turnRamp = 1;
  function life(time: number) {
    lifeTime = time;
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
    if (tNight > 0) {
      for (let i = 0; i < starCol.count; i++) {
        const k = 0.7 + 0.3 * Math.sin(time * (1 + (i % 7) * 0.37) + i);
        starCol.setXYZ(i, starBase[i * 3] * k, starBase[i * 3 + 1] * k, starBase[i * 3 + 2] * k);
      }
      starCol.needsUpdate = true;
    }
    buzz.update(time, 1 - tNight);
    flies.update(time, tNight);
    // After play, the plane's clock picks up from the game's, a frame at a time at first, so it
    // doesn't jump on a slow frame.
    if (resume > 0) { planeClock -= Math.max(0, time - lastLife - 1 / 60); resume--; }
    if (!game) {
      flyer.update(time + planeClock, Math.max(0, time - lastLife));
      sitOnBench(kid, time + planeClock); // his swinging legs (the loop only runs on screen)
    }
    lastLife = time;
  }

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
  let nightEase = 0, kidLamp = 0;

  // Day and night: t = 0 is day, 1 is night. Follows the visitor's setting, and fades over a
  // 1.6 seconds when it changes (at once with reduce motion).
  let tNight = dark.matches ? 1 : 0;
  const D = DAY_NIGHT, tmp = new Vector3();
  function applyNight(linear: number) {
    const t = linear * linear * (3 - 2 * linear); // ease in and out
    nightEase = t; // (Curly's night glow and lamplight: lightCurly)
    mixColour(D.hemiSky, t, hemi.color);
    mixColour(D.hemiGround, t, hemi.groundColor);
    hemi.intensity = mix(D.hemi, t);
    mixColour(D.sunColour, t, sun.color);
    sun.intensity = mix(D.sun, t);
    sun.position.fromArray(D.sunAt[0]).lerp(tmp.fromArray(D.sunAt[1]), t);
    mixColour(D.rimColour, t, rim.color);
    rim.intensity = mix(D.rim, t);
    mixColour(D.fog, t, (scene.fog as FogExp2).color);
    cloudMat.emissiveIntensity = mix(D.cloudGlow, t);
    lanternMat.emissiveIntensity = mix(D.lantern, t);
    pools.material.opacity = mix(D.pool, t);
    // Hidden while fully see-through, so the day's first frame needn't compile them (spec 007).
    pools.visible = pools.material.opacity > 0.001;
    noteGlow.material.opacity = mix(D.notes, t);
    glow.material.opacity = mix(D.glow, t);
    glow.visible = glow.material.opacity > 0.001;
    glassMat.emissiveIntensity = mix(D.cloche, t);
    sky.show(t);
    buzz.update(lifeTime, 1 - t);
    flies.update(lifeTime, t);
  }
  life(0);
  applyNight(tNight);
  // The easter egg: clicking the sun or moon overrides the visitor's setting, for the garden
  // only, until the setting itself changes. Nothing is stored.
  let override: number | null = null;
  const nightTarget = () => override ?? (dark.matches ? 1 : 0);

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
    if (!game) {
      camera.position.set(0, target.y + d * Math.sin(el30), d * Math.cos(el30));
      camera.lookAt(target);
    }
    camera.updateProjectionMatrix();
    sky.place(camera.fov, camera.aspect);
    draw();
  }

  // Turning: slow and steady, plus drag (mouse or a sideways finger) with a little glide.
  // Start turned so the newest plant faces the visitor (a little off centre). Spec 015: off to
  // the other side than before (-0.6, was +0.35): with This site newest, +0.35 put Battleship
  // Lite's tree right in front of the covered seedling (E12). Every offset from -1.2 to +0.2
  // keeps all three plants clear; -0.6 is the middle.
  // (gardenLayout works it out, since the signs and lamps are placed for this view.)
  let angle = layout.angle, spin = 0, dragging = false, lastX = 0, lastT = 0;
  let downX = 0, downY = 0;
  // Only a press on the island itself holds its turn (to turn it by hand). Pulling a cloud or
  // pressing the plane or the sun used to freeze the island too (#17).
  let pressedSky = false;
  // A drag that starts on a cloud pulls the cloud (on a plane facing the camera) instead of
  // turning the island.
  // Truly random (not seeded), so every visit plays out differently. Evals pin it with
  // ?eval&seed=N so the bird-odds check (E37) gives the same answer on every run.
  const params = new URLSearchParams(location.search);
  const seed = params.has("eval") && params.get("seed") ? Number(params.get("seed")) : NaN;
  const luck = Number.isFinite(seed) ? rng(seed) : Math.random;
  // Spec 008 (#18): a short pull lets birds out 1 time in 5; a press held this long always does.
  const BIRD_ODDS = 1 / 5, LONG_HOLD = 1250;
  let launches = 0, pulls = 0;
  let held: { cloud: (typeof pullable)[number]; plane: Plane; from: Vector3; at: number } | null = null;
  const hitPoint = new Vector3(), camDir = new Vector3();
  canvas.addEventListener("pointerdown", (e) => {
    if (game) return; // in play a tap moves him (game/input/pointer.ts)
    mouse = e.pointerType === "mouse";
    dragging = true; lastX = downX = e.clientX; downY = e.clientY; spin = 0;
    pointer = { x: e.clientX, y: e.clientY };
    pickPlant(); // a tap on a phone has no hover before it
    if (!hovered && !onOrb && !onPlane) {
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
    pressedSky = !!held || onOrb || onPlane;
    canvas.setPointerCapture(e.pointerId); canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (game) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!dragging) return pickPlant();
    if (held) {
      aim(e.clientX, e.clientY);
      if (raycaster.ray.intersectPlane(held.plane, hitPoint)) {
        held.cloud.pull(hitPoint.sub(held.from).divideScalar(held.cloud.mesh.scale.x));
        wake();
      }
      return;
    }
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) { setHover(null); pressedSky = false; } // it became a turn
    const dx = (e.clientX - lastX) / el.clientWidth;
    lastX = e.clientX;
    angle += dx * Math.PI * 1.4;
    spin = dx * Math.PI * 1.4 * 60;
    wake();
  });
  const end = () => { dragging = pressedSky = false; canvas.classList.remove("dragging"); wake(); };
  canvas.addEventListener("pointerup", (e) => {
    if (game) return;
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
      const tapped = click ? hovered : null;
      const was = carded;
      showCard(tapped && tapped !== was ? tapped : null);
      if (was || carded) { pointer = null; setHover(carded); return; }
    } else if (click && hovered?.href) { location.href = hovered.href; return; }
    if (click && onPlane) { flyer.doTrick(); wake(); }
    if (click && onOrb) {
      toggleTime();
      onOrb = false;
      cursor();
    }
    if (e.pointerType !== "mouse") { pointer = null; setHover(null); }
  });
  canvas.addEventListener("pointercancel", () => {
    if (game) return;
    held?.cloud.release();
    held = null;
    pointer = null; showCard(null); setHover(null); end();
  }); // a vertical swipe became a page scroll
  // (A finger lifting also "leaves"; keep the plant with a card open grown.)
  canvas.addEventListener("pointerleave", () => { if (!game && !dragging) { pointer = null; setHover(carded); } });
  // A tap anywhere else on the page closes the card too.
  document.addEventListener("pointerdown", (e) => {
    if (carded && e.target !== canvas && !card.contains(e.target as Node)) { showCard(null); setHover(null); }
  });
  // Leaving the page closes the card (issue #31): the back-forward cache keeps the page as it
  // was left, so after "Read" and Back the card was still open and the island still paused.
  // On the way out, so the kept snapshot has no card; and on a restore, as the backstop.
  const closeCard = () => { pointer = null; showCard(null); setHover(null); };
  addEventListener("pagehide", closeCard);
  addEventListener("pageshow", (e) => { if (e.persisted) closeCard(); });

  // Hover: find the plant under the pointer (if the island isn't in front of it), grow it
  // with a little bounce, show its label, and pause the slow turn so it's easy to click.
  const raycaster = new Raycaster(), ndc = new Vector2();
  const label = el.querySelector<HTMLElement>("#garden-label")!;
  const card = document.getElementById("garden-card")!;
  const icons = document.getElementById("garden-icons") as HTMLTemplateElement;
  const read = card.querySelector<HTMLAnchorElement>(".card-read")!;
  let carded: Plant | null = null; // the plant whose card is open (phones)
  let mouse = true; // the last press was a mouse: phones get the card, not the label
  function showCard(p: Plant | null) {
    if (p === carded) return;
    carded = p;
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
  let pointer: { x: number; y: number } | null = null;
  let hovered: Plant | null = null;
  let onOrb = false; // the pointer is over the sun (by day) or the moon (by night)
  let onPlane = false; // ... or over the little plane
  // The sun/moon easter egg: the garden and the whole page fade to the other time (spec 004), for
  // this visit only. Play uses it too.
  function setNight(on: boolean) {
    override = on ? 1 : 0;
    document.documentElement.dataset.theme = on ? "dark" : "light";
    if (calm()) { tNight = override; applyNight(tNight); draw(); }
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
    canvas.style.cursor = onOrb || onPlane || hovered?.href ? "pointer" : hovered ? "default" : "";
  }
  function setHover(p: Plant | null) {
    if (p === hovered) return;
    hovered = p;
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
    return { x: ((pv.x + 1) / 2) * el.clientWidth, y: ((1 - pv.y) / 2) * el.clientHeight };
  }

  // The card sits in the hero (outside the garden box's soft-edge mask), at least 8 px from
  // every edge of the screen.
  const GUTTER = 8;
  function placeCard() {
    const box = el.getBoundingClientRect(), host = (card.offsetParent ?? document.body).getBoundingClientRect();
    const left = Math.max(box.left, 0) + GUTTER, right = Math.min(box.right, innerWidth) - GUTTER;
    // A slim sheet along the bottom of the garden: fits every width and stays off the plants,
    // which grow higher up the island (the maps pattern).
    const bottom = Math.min(box.bottom, innerHeight) - GUTTER;
    Object.assign(card.style, { left: `${left - host.left}px`, top: `${bottom - card.offsetHeight - host.top}px`, width: `${right - left}px` });
  }

  // Nothing is drawn until every shader has been compiled in small steps (below). The resize
  // watcher fires as soon as it's set up, and drawing then compiled everything in one go: a
  // 180 ms freeze on a slow phone (eval E16).
  let built = false;
  function draw() {
    if (!built) return;
    kidLamp = lightCurly(kid, lamps, nightEase);
    island.rotation.y = angle;
    island.updateMatrixWorld();
    if (hovered && mouse) {
      const at = onScreen2D(hovered, hovered.height * 1.05 + 0.05);
      label.style.left = `${at.x}px`;
      label.style.top = `${at.y}px`;
    }
    if (carded) placeCard();
    renderer.render(scene, camera);
  }

  // The loop runs only while the garden is on screen and the tab is visible. With Reduce Motion
  // it keeps running for the slow turn and the clouds' drift, and nothing else moves (spec 014,
  // option A); with ?eval&still it doesn't run: the scene draws once, and again only after a drag.
  let onScreen = true, running = false;
  const growing = (p: Plant) => Math.abs((p === hovered ? 1.1 : 1) - p.scale) > 0.001 || Math.abs(p.speed) > 0.01;
  let playing = false;
  const startTime = performance.now() / 1000; // birds count from when the garden appeared
  function moving() {
    return !!game || !frozen || dragging || playing || Math.abs(spin) > 0.001 || plants.some(growing) || tNight !== nightTarget();
  }
  function frame(t: number) {
    const raw = (t - (lastT || t)) / 1000, dt = Math.min(0.05, raw);
    lastT = t;
    if (!game && (!dragging || pressedSky)) {
      // After play the slow turn eases back up over a second (unless play already eased it up).
      turnRamp = Math.min(1, turnRamp + dt);
      if (!frozen && !hovered && !carded) angle += (dt * Math.PI * 2 * turnRamp * turnRamp * (3 - 2 * turnRamp)) / TURN_SECONDS;
      angle += spin * dt;
      spin *= Math.pow(0.04, dt); // the glide after a drag dies away
    }
    if (!frozen) {
      for (const c of clouds) {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 12) c.mesh.position.x = -12;
      }
    }
    if (!calm()) life(t / 1000 - startTime);
    playing = pullable.map((c) => c.step(dt, calm())).some(Boolean);
    playing = flock.update(dt) || playing;
    // Hovered plant grows to 110% on a springy curve; the others settle back.
    for (const p of plants) {
      if (!growing(p)) continue;
      p.speed += (320 * ((p === hovered ? 1.1 : 1) - p.scale) - 16 * p.speed) * dt;
      p.scale += p.speed * dt;
      p.mesh.scale.setScalar(p.scale);
    }
    if (tNight !== nightTarget()) {
      const goal = nightTarget();
      const fade = dt / 1.6; // seconds, the same as the sky box's CSS fade
      tNight = goal > tNight ? Math.min(goal, tNight + fade) : Math.max(goal, tNight - fade);
      applyNight(tNight);
    }
    if (game) game.frame(raw);
    else if (pointer && !dragging && !hovered) pickPlant(); // the island turned a plant under the pointer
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
  reduceMotion.addEventListener("change", wake);
  dark.addEventListener("change", () => {
    override = null;
    delete document.documentElement.dataset.theme;
    if (calm()) { tNight = nightTarget(); applyNight(tNight); draw(); }
    else wake();
  });
  new ResizeObserver(resize).observe(el);

  await step("clouds");
  // Compile the shaders one object at a time with breaks in between, and without blocking
  // where the browser can compile in parallel.
  // (Stars, glows and the moon's halo too, which aren't meshes; the invisible hit cylinders not.)
  // Only what the first frame draws is compiled before it: on an iPhone each shader takes about
  // 80 ms, one after another (spec 007). The rest (the other sky's moon, stars, fireflies, bees and
  // glows, and the birds) follow straight after the island shows, so a later switch doesn't freeze.
  const objects: Object3D[] = [];
  scene.traverse((o) => {
    const x = o as any;
    // (Not Curly's meshes: they're on the garden's own shaders, compiled with the rest.)
    if ((x.isMesh || x.isPoints || x.isSprite) && !o.userData.hit && !kid.meshes.includes(o as Mesh)) objects.push(o);
  });
  const drawn = (o: Object3D | null): boolean => !o || (o.visible && drawn(o.parent));
  // Where the browser compiles in parallel, start them all and wait once (one at a time, each
  // waited on, costs a 10 ms poll apiece); elsewhere (Safari, it seems) one at a time with breaks,
  // as each blocks while it compiles.
  const parallel = !!gl.getExtension("KHR_parallel_shader_compile");
  const compile = async (list: Object3D[]) => {
    if (parallel) return void (await Promise.all(list.map((o) => renderer.compileAsync(o, camera, scene))));
    for (const o of list) {
      const had = renderer.info.programs?.length;
      await renderer.compileAsync(o, camera, scene);
      if (renderer.info.programs?.length !== had) await pause(); // a break only after a new shader
    }
  };
  // Capped: a GPU that never reports a shader compiled mustn't hold the garden back.
  const capped = (list: Object3D[]) =>
    Promise.race([compile(list).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), SHADER_CAP_MS))]);
  if (!(await capped(objects.filter((o) => drawn(o))))) performance.mark("garden: shaders capped");
  performance.mark("garden: shader count", { detail: renderer.info.programs?.length ?? 0 });
  await step("shaders");

  canvas.removeEventListener("webglcontextlost", onLost);
  // Lost after this, three rebuilds what it needs on restore; the loop just has to draw again.
  canvas.addEventListener("webglcontextrestored", () => { draw(); wake(); });
  built = true;
  // Show it: fade in over the CSS sky, then tell the page (and the evals) it's ready.
  el.prepend(canvas);
  resize();
  await step("first frame");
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
      capped(objects.filter((o) => !drawn(o)));
      // The game's code, ahead of a tap, once the page is idle (never with Save-Data or on 2G).
      const net = (navigator as any).connection;
      if (!net?.saveData && !/2g/.test(net?.effectiveType ?? "")) idle(() => loadGame().catch(() => {}));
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
      plants: spots.map((p, i) => ({ slug: p.slug, x: p.x, z: p.z, r: p.r, covered: p.covered, stand: p.stand, sign: cardOf(plants[i].mesh), lamp: p.lamp, branch: p.branch })),
      branches: layout.branches, angle: layout.angle,
      // (The fields only the evals read, palette to chickenMesh, are added by garden-eval.ts.)
      tops, land: phone ? LAND.phone : LAND.laptop,
    };
  }

  // The game (#51): "have a wander" in the tagline fires garden:play (or sets a flag if the garden
  // wasn't built yet); ?play starts it for testing, from a fixed garden. Its code is a chunk of its
  // own (game/), fetched on the tap or once the garden is ready and idle.
  let gameCode: Promise<any> | null = null, starting = false, again = false;
  const loadGame = () => (gameCode ??= import("./game.ts"));
  async function play(testing = false) {
    if (game) { if (game.leaving) again = true; return; } // a tap while leaving: play again after
    if (starting) return;
    starting = true;
    const m = await loadGame().finally(() => (starting = false));
    if (game) return;
    showCard(null); setHover(null); pointer = null; label.hidden = true; held?.cloud.release(); held = null; dragging = false;
    game = m.start({
      scene, island, camera, canvas, el, render: draw, land, details, sheep, chickens, plants: plants.map((p) => p.mesh), plane: flyer, material: faceted,
      clouds: pullable, curly: kid, testing,
      reduce: reduceMotion.matches, night: () => nightEase, setNight, toggleTime, orb: () => (nightTarget() < 0.5 ? sky.sun : sky.moon), layout: layoutData,
      getAngle: () => angle, setAngle: (a: number) => { angle = a; spin = 0; },
      // How fast the island turns now (rad/s), so play can ease it to a stop.
      turnSpeed: () => (frozen || hovered || carded ? 0 : (Math.PI * 2) / TURN_SECONDS) + spin,
      gardenPlaneTime: () => lastLife + planeClock,
      // The plane's clock where the game left it; turning: play already eased the turn back up.
      exit: (o: { planeTime: number; turning: boolean }) => {
        game = null;
        planeClock = o.planeTime - lastLife; resume = 30;
        turnRamp = o.turning ? 1 : 0;
        sitOnBench(kid, o.planeTime);
        resize(); wake();
        if (again) { again = false; play(); }
      },
    });
    wake();
  }
  addEventListener("garden:play", () => play());
  if (params.has("play") || (window as any).__wantPlay) play(params.has("play"));

  // Hooks for the evals, only with ?eval in the URL.
  // A plant's sign as drawn (E131): the white card's triangles in its mesh (flat shading: one
  // colour per triangle), through the mesh's world matrix: their centre and face normals.
  const cardOf = (mesh: Mesh) => {
    const P = mesh.geometry.getAttribute("position"), C = mesh.geometry.getAttribute("color");
    const M = new Matrix4().copy(island.matrixWorld).invert().multiply(mesh.matrixWorld), v = [0, 1, 2].map(() => new Vector3());
    const faces: { nx: number; nz: number; area: number }[] = [], c = new Vector3();
    let w = 0;
    for (let t = 0; t < P.count; t += 3) {
      const lo = Math.min(C.getX(t), C.getY(t), C.getZ(t));
      if (lo < 0.82 || Math.max(C.getX(t), C.getY(t), C.getZ(t)) - lo > 0.08) continue; // the white card only
      v.forEach((q, k) => q.fromBufferAttribute(P, t + k).applyMatrix4(M));
      const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), a = n.length() / 2;
      n.normalize();
      if (!a || Math.abs(n.y) > 0.6) continue; // its faces, not its edges
      faces.push({ nx: n.x, nz: n.z, area: a });
      c.addScaledVector(v[0].clone().add(v[1]).add(v[2]), a / 3);
      w += a;
    }
    return w ? { x: c.x / w, z: c.z / w, faces } : null;
  };
  if (new URLSearchParams(location.search).has("eval")) {
    (window as any).__garden = {
      // Park a cloud somewhere (evals only), e.g. behind the island.
      placeCloud: (i: number, x: number, y: number, z: number) => { clouds[i].mesh.position.set(x, y, z); draw(); },
      clouds: () => {
        draw();
        const r = canvas.getBoundingClientRect();
        return clouds.map((c) => {
          c.mesh.getWorldPosition(pv).project(camera);
          return { x: r.left + ((pv.x + 1) / 2) * r.width, y: r.top + ((1 - pv.y) / 2) * r.height };
        });
      },
      state: () => {
        const r = canvas.getBoundingClientRect();
        flyer.mesh.getWorldPosition(pv).project(camera);
        return {
          angle, birds: flock.flying, tricks: flyer.tricks, launches, pulls,
          plane: { x: r.left + ((pv.x + 1) / 2) * r.width, y: r.top + ((1 - pv.y) / 2) * r.height },
        };
      },
      sky: () => {
        draw();
        const r = canvas.getBoundingClientRect();
        const at = (o: Object3D) => {
          o.getWorldPosition(pv).project(camera);
          return { x: r.left + ((pv.x + 1) / 2) * r.width, y: r.top + ((1 - pv.y) / 2) * r.height };
        };
        return { sun: at(sky.sun), moon: at(sky.moon) };
      },
      plants: () => {
        draw();
        const r = canvas.getBoundingClientRect();
        return plants.map((p) => {
          const at = onScreen2D(p, p.height / 2);
          return { slug: p.slug, stage: p.stage, kind: p.kind, covered: p.covered, href: p.href, notes: p.notes, x: r.left + at.x, y: r.top + at.y };
        });
      },
      stats: () => {
        draw();
        return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      },
      // Spec 016: the island's layout in island space (x, z before the turn; y up).
      layout: layoutData,
      // True if nothing of the island hides an island-space point from the camera this frame.
      seen: (x: number, y: number, z: number) => {
        draw();
        island.updateMatrixWorld();
        const to = island.localToWorld(new Vector3(x, y, z));
        const dir = to.clone().sub(camera.position), far = dir.length();
        const ray = new Raycaster(camera.position.clone(), dir.normalize(), 0, far - 0.08);
        return ray.intersectObjects([land, details, sheep, chickens, ...plants.map((p) => p.mesh)], false).length === 0;
      },
      // The y of the highest surface of the island's own meshes at (x, z), island space, by a ray
      // straight down; null if it misses.
      groundAt,
      // An island-space point in viewport CSS px, this frame.
      project: (x: number, y: number, z: number) => {
        draw();
        const r = canvas.getBoundingClientRect();
        island.localToWorld(pv.set(x, y, z)).project(camera);
        return { x: r.left + ((pv.x + 1) / 2) * r.width, y: r.top + ((1 - pv.y) / 2) * r.height, d: pv.z }; // d: depth, nearer is less
      },
    };
    // Spec 020's hooks (Curly, shader programs, world positions, the plane's clock) are a chunk
    // of their own, so they cost the 3D chunk nothing.
    import("./garden-eval.ts").then((m) => Object.assign((window as any).__garden, m.hooks({
      renderer, scene, camera, island, kid, flyer, lamps, draw, layout: layoutData, stars: sky.stars, flies: flies.points, sheep, chickens, details,
      night: () => nightEase, lamp: () => kidLamp,
      setPlaneClock: (t: number) => { planeClock = t - lastLife; draw(); },
      planeClock: () => lastLife + planeClock,
    })));
  }
}
