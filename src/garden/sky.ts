// Day and night (spec 002). Night is the same island under a moon and stars, with warm lamps
// along the path. Everything that changes between the two is listed in `blend`, so switching
// is one number (t: 0 = day, 1 = night) faded over about a second.
//
// Glow is soft additive points, not a post-processing pass: one draw call for all of them, no
// extra full-screen redraw (see Decisions in the spec).
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, Group, IcosahedronGeometry, LinearFilter,
  LinearMipmapLinearFilter, Mesh, RGBAFormat, Texture,
  MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, Sprite, SpriteMaterial,
} from "three";
import { rng } from "./random";

// A soft round spot, white in the middle and fading to nothing, used for every glow.
// Built from numbers, not painted on a canvas: iPhone browsers dither canvas gradients, and in
// the glow's faint edge that noise turned into coloured speckles round the sun.
// White everywhere; only the transparency fades.
export function glowTexture() {
  const N = 64, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.min(1, Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2));
    const a = r < 0.25 ? 1 - (r / 0.25) * 0.45 : 0.55 * (1 - (r - 0.25) / 0.75) ** 1.6;
    data.set([255, 255, 255, Math.round(a * 255)], (y * N + x) * 4);
  }
  const t = new DataTexture(data, N, N, RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Warm glows round the lamps (and anything else that's lit at night), in island space so
// they turn with it.
export function glows(spots: { x: number; y: number; z: number }[], map: Texture) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(spots.flatMap((s) => [s.x, s.y, s.z])), 3));
  const mat = new PointsMaterial({
    map, color: "#ffc46b", size: 1.5, transparent: true, opacity: 0, depthWrite: false,
    blending: AdditiveBlending, fog: false,
  });
  const points = new Points(geo, mat);
  points.renderOrder = 2;
  return points;
}

// Warm pools of lamplight on the ground: flat glowing discs, not real lights. Real point
// lights would make every surface's shader bigger, which cost a 194 ms freeze compiling on a
// slow phone without parallel compiling (eval E16).
export function lightPools(spots: { x: number; y: number; z: number }[], map: Texture, size = 2.4, colour = "#ffb45a") {
  const geo = new BufferGeometry();
  const quads = spots.map((s) => {
    const g = new PlaneGeometry(size, size);
    g.rotateX(-Math.PI / 2);
    g.translate(s.x, s.y + 0.08, s.z);
    return g;
  });
  // Merge by hand (positions and uvs only).
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  quads.forEach((g, k) => {
    pos.push(...g.getAttribute("position").array);
    uv.push(...g.getAttribute("uv").array);
    index.push(...Array.from(g.getIndex()!.array, (i) => i + k * 4));
  });
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(index);
  const mat = new MeshBasicMaterial({
    map, color: colour, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.renderOrder = 1;
  return mesh;
}

// Sun by day; moon and stars by night. Fixed to the camera (the sky doesn't turn with the
// island). Clicking the sun or moon is the easter egg that switches the garden (scene.ts).
const SKY_Z = -60;
export function nightSky(map: Texture) {
  const group = new Group();
  const r = rng(404);
  const n = 110; // fewer, for a calmer night (spec 016)
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set([(r() * 2 - 1) * 45, (r() * 2 - 1) * 18, SKY_Z - 8 - r() * 4], i * 3);
    const b = 0.45 + r() * 0.55;
    col.set([b, b, b * (0.9 + r() * 0.1)], i * 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("color", new BufferAttribute(col, 3));
  const stars = new Points(geo, new PointsMaterial({
    size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  const moon = new Mesh(new IcosahedronGeometry(1.9, 1), new MeshBasicMaterial({ color: "#fff4d8", transparent: true, opacity: 0, fog: false, toneMapped: false }));
  const halo = new Sprite(new SpriteMaterial({ map, color: "#c9d6ff", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false }));
  halo.scale.setScalar(11);
  const sun = new Mesh(new IcosahedronGeometry(2.1, 1), new MeshBasicMaterial({ color: "#ffe27a", transparent: true, opacity: 0, fog: false, toneMapped: false }));
  const sunHalo = new Sprite(new SpriteMaterial({ map, color: "#ffc95c", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false }));
  sunHalo.scale.setScalar(14);
  group.add(stars, halo, moon, sunHalo, sun);

  // Keep the moon in the upper right whatever the box's shape.
  function place(fovDeg: number, aspect: number) {
    const halfH = Math.tan((fovDeg * Math.PI) / 360) * -SKY_Z;
    // The moon has its own place, not the sun's: high over the middle of the
    // sky on a wide box; on a tall phone box (the title fills the top) low on the left, rising
    // beneath the island.
    const x = halfH * aspect * (aspect < 1 ? -0.55 : 0.08), y = halfH * (aspect < 1 ? -0.72 : 0.78);
    moon.position.set(x, y, SKY_Z);
    halo.position.set(x, y, SKY_Z - 1);
    // The sun sits upper right, where the daylight comes from (the upper left is the title's).
    const sx = halfH * aspect * (aspect < 1 ? 0.5 : 0.62), sy = halfH * (aspect < 1 ? 0.72 : 0.58);
    sun.position.set(sx, sy, SKY_Z);
    sunHalo.position.set(sx, sy, SKY_Z - 1);
  }
  const night = [stars.material, moon.material, halo.material] as { opacity: number }[];
  const day = [sun.material, sunHalo.material] as { opacity: number }[];
  function show(t: number) {
    night.forEach((m, i) => (m.opacity = t * [1, 1, 0.55][i]));
    day.forEach((m, i) => (m.opacity = (1 - t) * [1, 0.7][i]));
    sun.visible = sunHalo.visible = t < 1;
    stars.visible = moon.visible = halo.visible = t > 0;
  }
  return { group, place, show, sun, moon, stars };
}

// Colours and strengths by day and by night.
// Spec 016: a brighter toy day, and a calmer night at about half the light, so the lamps, pond,
// cloche glow and fireflies carry it.
export const DAY_NIGHT = {
  hemiSky: ["#e4f6ff", "#3a4690"],
  hemiGround: ["#8a7150", "#6a5f86"], // a lighter night ground colour, so the cliff isn't black
  hemi: [1.45, 0.7],
  sunColour: ["#fff6e0", "#b4c4ff"],
  sun: [2.9, 0.55],
  sunAt: [[7, 11, 6], [1, 12, 3]], // daylight from the upper right (the sun); moonlight from overhead
  rimColour: ["#cfe4ff", "#8196ff"],
  rim: [0.7, 0.6],
  fog: ["#e6f7ff", "#141d4e"],
  cloudGlow: [0.18, 0],
  lantern: [0, 2.2],
  pool: [0, 0.75],
  notes: [0.32, 0.6], // the glow under each note's plant: subtle by day, warmer at night
  glow: [0, 0.9],
  cloche: [0, 0.7],
};

const ca = new Color(), cb = new Color();
export const mixColour = (pair: string[], t: number, out: Color) => out.copy(ca.set(pair[0])).lerp(cb.set(pair[1]), t);
export const mix = (pair: number[], t: number) => pair[0] + (pair[1] - pair[0]) * t;
