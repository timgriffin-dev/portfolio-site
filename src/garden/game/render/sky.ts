// The joyride's sky: puffs of cloud on its path by day (each fading as the camera comes close),
// twinkling stars and shooting stars by night. And the garden's own clouds fade while the camera
// is among them, on a copy of their material, handed back afterwards.
import { BoxGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3, type Camera, type Material, type Object3D } from "three";
import { cloudGeometry } from "../../island";
import { JOYRIDE } from "../cutscenes/joyride.ts";
import { skyFor } from "../sim/joyride.ts";
import type { State } from "../sim/state.ts";
import { TUNING as T } from "../sim/tuning.ts";

const smooth = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
export function skyView(parent: Object3D, camera: Camera, clouds: Mesh[]) {
  const sky = new Group();
  sky.name = "sky";
  parent.add(sky);
  const puffMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: "#ffffff", emissiveIntensity: 0.25, transparent: true });
  const starMat = new MeshBasicMaterial({ color: "#fff6d6", transparent: true });
  const streakMat = new MeshBasicMaterial({ color: "#fffbe8", transparent: true, depthWrite: false });
  let built: object | null = null, layout: ReturnType<typeof skyFor> | null = null;
  const puffs: Mesh[] = [], stars: Mesh[] = [], streaks: Mesh[] = [];
  const cam = new Vector3(), at = new Vector3(), ws = new Vector3();
  const fade = new Map<Mesh, { own: Material; copy: MeshLambertMaterial }>();
  // (Every mesh drawn has its bounding sphere: three's culling makes it, and the puffs' is made below.)
  const edge = (m: Mesh) => m.getWorldPosition(at).distanceTo(cam) - m.geometry.boundingSphere!.radius * m.getWorldScale(ws).x;
  // Built once, up front, and drawn once at nothing (see-through, shrunk to a point) on play's
  // first frame, so the ride's first frames neither build them nor compile the puffs' shader.
  const star = new IcosahedronGeometry(1, 0), streak = new BoxGeometry(0.025, 0.025, 1);
  JOYRIDE.puffTimes.forEach((_, i) => { const g = cloudGeometry(60 + i); g.computeBoundingSphere(); puffs.push(new Mesh(g, puffMat.clone())); });
  for (let i = 0; i < JOYRIDE.stars; i++) stars.push(new Mesh(star, starMat));
  for (let i = 0; i < JOYRIDE.shootingStars; i++) streaks.push(new Mesh(streak, streakMat.clone()));
  let warm = true;
  for (const m of [...puffs, ...stars, ...streaks]) { m.frustumCulled = false; m.scale.setScalar(1e-6); (m.material as Material).opacity = 0; sky.add(m); }
  function build(s: State) {
    const cut = s.cutscene!;
    built = cut; layout = skyFor(cut);
    for (const m of sky.children) m.frustumCulled = true;
    show(puffs, layout.puffs, (m, p) => { m.position.set(p.x, p.y, p.z); m.scale.setScalar(p.r / m.geometry.boundingSphere!.radius); m.rotation.y = p.spin; });
    show(stars, layout.stars, (m, p) => m.position.set(p.x, p.y, p.z));
    show(streaks, layout.streaks, (m, p) => m.lookAt(p.dir.x, p.dir.y, p.dir.z));
  }
  // Each mesh shown only if the layout has its place.
  const show = <L>(ms: Mesh[], ls: L[], f: (m: Mesh, l: L) => void) => ms.forEach((m, i) => (m.visible = !!ls[i]) && f(m, ls[i]));
  return {
    draw(s: State) {
      const cut = s.cutscene?.name === "joyride" ? s.cutscene : null;
      if (warm) return void (warm = false);
      if (cut && built !== cut) build(s);
      camera.getWorldPosition(cam);
      const t = cut ? cut.t : Infinity, k = Math.max(0, Math.min(1, t / 0.6, (T.cutFly + 0.4 - t) / 0.8));
      sky.visible = !!cut && k > 0;
      if (sky.visible && layout) {
        for (const m of puffs) (m.material as MeshLambertMaterial).opacity = k * smooth((edge(m) - 0.5) / 3);
        starMat.opacity = k;
        layout.stars.forEach((st, i) => stars[i].scale.setScalar(st.size * (0.65 + 0.35 * Math.sin(s.t * st.rate + st.phase))));
        layout.streaks.forEach((st, i) => {
          const m = streaks[i], q = (t - st.at) / 0.7;
          m.visible = q > 0 && q < 1;
          if (m.visible) {
            m.position.set(st.from.x + st.dir.x * q * 3, st.from.y + st.dir.y * q * 3, st.from.z + st.dir.z * q * 3);
            m.scale.set(1, 1, 0.3 + Math.sin(q * Math.PI) * 1.2);
            (m.material as MeshBasicMaterial).opacity = Math.sin(q * Math.PI) * k;
          }
        });
      }
      // The garden's clouds near the camera during the ride (one in front filled the frame).
      const on = !!cut && cut.t < T.cutFly + 0.5;
      for (const c of clouds) {
        const f0 = fade.get(c), w = on ? smooth((edge(c) - 0.5) / 3) : 1;
        if (w >= 1) { if (f0) { c.material = f0.own; fade.delete(c); } continue; }
        const f = f0 ?? { own: c.material as Material, copy: Object.assign((c.material as MeshLambertMaterial).clone(), { transparent: true, depthWrite: false }) };
        if (!f0) { fade.set(c, f); c.material = f.copy; }
        f.copy.opacity = w;
      }
    },
    stop() { for (const [c, f] of fade) c.material = f.own; fade.clear(); sky.removeFromParent(); },
  };
}
