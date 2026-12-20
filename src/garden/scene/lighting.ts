// Light and the time of day: a warm sun, a sky-coloured fill and a cool rim, and the mix from day
// (t = 0) to night (t = 1) of them and of everything that glows (spec 004).
import { DirectionalLight, FogExp2, HemisphereLight, Vector3, type Scene } from "three";
import { DAY_NIGHT, mix, mixColour } from "../sky";
import type { SceneState } from "./state";

export function lights(scene: Scene, phone: boolean) {
  // A warm sun from the upper right, and a sky-coloured fill so shade isn't black. Their colours
  // and strengths, and the sun's place, come from DAY_NIGHT (nightMix), before the first frame.
  const hemi = new HemisphereLight();
  scene.add(hemi);
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun);
  // A cool light from behind on the right picks out the island's edge (its colour and strength:
  // DAY_NIGHT, like the others).
  const rim = new DirectionalLight();
  rim.position.set(8, 4, -9);
  scene.add(rim);
  return { hemi, sun, rim };
}

type Glowing = { emissiveIntensity: number };
type Fading = { visible: boolean; material: { opacity: number } };
// Everything the mix moves besides the lights.
export type NightParts = {
  scene: Scene;
  cloudMat: Glowing; lanternMat: Glowing; glassMat: Glowing;
  pools: Fading; noteGlow: Fading; glow: Fading;
  sky: { show(t: number): void };
  buzz: { update(time: number, day: number): void };
  flies: { update(time: number, night: number): void };
};

// applyNight(linear): sets the scene to that point between day and night, eased in and out.
export function nightMix(l: ReturnType<typeof lights>, p: NightParts, s: SceneState) {
  const D = DAY_NIGHT, tmp = new Vector3();
  const { hemi, sun, rim } = l;
  const { scene, cloudMat, lanternMat, glassMat, pools, noteGlow, glow, sky, buzz, flies } = p;
  return function applyNight(linear: number) {
    const t = linear * linear * (3 - 2 * linear); // ease in and out
    s.nightEase = t; // (Curly's night glow and lamplight: lightCurly)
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
    buzz.update(s.lifeTime, 1 - t);
    flies.update(s.lifeTime, t);
  };
}
