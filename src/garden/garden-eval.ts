// Spec 020's eval hooks on window.__garden, loaded only with ?eval (a chunk of its own, so the
// 3D chunk carries none of it): Curly as drawn, the shader programs in use, world positions, the
// garden plane's clock, the scene's lights, and a check for a bald spot on his crown.
import {
  Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, NoToneMapping, Object3D, PerspectiveCamera, Points, Scene, Vector3, WebGLRenderTarget, type Camera, type Material, type WebGLRenderer,
} from "three";
import { HEAD_R, HEAD_Y, LOOK, NECK, SEAT, sitPose, type Curly } from "./curly";

// His pose as numbers (the evals compare them).
const poseOf = (t: Curly) => [t.legL.rotation.x, t.legR.rotation.x, t.armL.rotation.x, t.armR.rotation.x, t.armL.rotation.z, t.armR.rotation.z, t.head.rotation.y];
import { PLANE_LOOP } from "./plane-path.ts";
import { CHICKENS, PALETTE } from "./island";
import { DAY_NIGHT } from "./sky";

type Api = {
  renderer: WebGLRenderer; scene: Scene; camera: Camera; island: Object3D; kid: Curly; flyer: { mesh: Mesh };
  lamps: { x: number; z: number }[]; draw(): void; night(): number; lamp(): number;
  setPlaneClock(t: number): void; planeClock(): number;
  layout(): object; stars: Mesh | Points; flies: Points; sheep: InstancedMesh; chickens: InstancedMesh; details: Mesh;
};

export function hooks(a: Api) {
  const { renderer, scene, camera, kid } = a;
  const triangles = (m: Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute("position").count) / 3;
  // Every mesh's shader program: draw once with everything shown, noting each object's program.
  function programsUsed() {
    const shown: Object3D[] = [], hooked: [Object3D, Object3D["onAfterRender"]][] = [], of = new Map<Object3D, string>();
    scene.traverse((o) => {
      if (!o.visible) { shown.push(o); o.visible = true; }
      const x = o as any;
      if (x.isMesh || x.isPoints || x.isSprite) {
        hooked.push([o, o.onAfterRender]);
        o.onAfterRender = (_r, _s, _c, _g, m: Material) => {
          const p = (renderer.properties.get(m) as any).currentProgram;
          if (p) of.set(o, String(p.cacheKey ?? p.id));
        };
      }
    });
    renderer.render(scene, camera);
    for (const o of shown) o.visible = false;
    for (const [o, f] of hooked) o.onAfterRender = f;
    a.draw();
    return of;
  }
  const nameOf = (o: Object3D) => o.name || o.type;
  const count = (o: Mesh | Points) => o.geometry.getAttribute("position").count;
  const height = (o: InstancedMesh) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox!.max.y - o.geometry.boundingBox!.min.y; };
  const herd = (o: InstancedMesh, s = 1) => ({ instanced: o.isInstancedMesh === true, count: o.count, sharedMaterial: o.material === a.details.material, height: height(o) * s });
  return {
    // (For E198's control: turn the island group by hand, as a stale frame would.)
    nudgeIsland: (by: number) => { a.island.rotation.y += by; a.island.updateMatrixWorld(true); },
    // Spec 016's layout, plus what only the evals read (kept out of the 3D chunk).
    layout: () => ({
      ...a.layout(), palette: PALETTE,
      night: { hemi: DAY_NIGHT.hemi[1], rim: DAY_NIGHT.rim[1], sun: DAY_NIGHT.sun[1], hemiSky: DAY_NIGHT.hemiSky[1], fog: DAY_NIGHT.fog[1] },
      stars: count(a.stars), fireflies: count(a.flies), sheepMesh: herd(a.sheep), chickenMesh: herd(a.chickens, CHICKENS[0].s),
    }),
    curly(t?: number) {
      if (t !== undefined) sitPose(kid, t);
      const of = programsUsed();
      const p = kid.group.position;
      const hair = kid.hairMaterial.emissive.clone().convertLinearToSRGB();
      return {
        meshes: kid.meshes.map((m) => ({ name: m.name, triangles: triangles(m), program: of.get(m) ?? null })),
        pose: poseOf(kid), updates: kid.updates, seatOff: Math.hypot(p.x - SEAT.x, p.y - SEAT.y, p.z - SEAT.z),
        colours: Object.values(LOOK), parts: ["top", "denim", "shoes"], hairEmissive: hair.toArray(), emissive: kid.material.emissive.toArray(),
      };
    },
    programs() {
      const by = new Map<string, string[]>();
      for (const [o, key] of programsUsed()) by.set(key, [...(by.get(key) ?? []), nameOf(o)]);
      return [...by].map(([key, users]) => ({ key, users }));
    },
    world() {
      a.island.updateMatrixWorld();
      return {
        camera: camera.position.toArray(), plane: a.flyer.mesh.position.toArray(),
        curly: kid.group.getWorldPosition(new Vector3()).toArray(), curlyLocal: kid.group.position.toArray(), night: a.night(),
      };
    },
    setPlaneClock: a.setPlaneClock,
    // The next clock value at which the garden plane's loop wraps.
    planeWrapAt: () => (Math.floor((a.planeClock() + 18) / PLANE_LOOP.PERIOD) + 1) * PLANE_LOOP.PERIOD - 18,
    lightTypes() {
      const out: string[] = [];
      scene.traverse((o) => (o as any).isLight && out.push(o.type));
      return out;
    },
    // His head rendered alone (flat vertex colours) from above at four angles and low behind,
    // counting skin-coloured pixels round the crown (the top, or the back from behind).
    // (bald: without the hair, a control: skin should show.)
    crownCheck(bald = false) {
      const S = 96, rt = new WebGLRenderTarget(S, S), sc = new Scene(), basic = new MeshBasicMaterial({ vertexColors: true });
      const head = new Group();
      head.add(new Mesh(kid.face.geometry, basic));
      if (!bald) head.add(new Mesh(kid.hair.geometry, basic));
      sc.add(head);
      const c = new Vector3(0, HEAD_Y - NECK, 0), cam = new PerspectiveCamera(25, 1, 0.01, 10);
      const skin = new Color(LOOK.skin).toArray().map((v) => v * 255), px = new Uint8Array(S * S * 4);
      const views = [0, 1, 2, 3].map((i) => ({ from: `above, ${i * 90}°`, el: 1.15, az: (i * Math.PI) / 2, spot: new Vector3(0, HEAD_R * 0.9, -0.01) }));
      views.push({ from: "low behind", el: 0.2, az: Math.PI, spot: new Vector3(0, 0.06, -HEAD_R * 0.9) });
      const tone = renderer.toneMapping, was = renderer.getRenderTarget();
      renderer.toneMapping = NoToneMapping;
      const out = views.map((v) => {
        cam.position.copy(c).add(new Vector3(Math.sin(v.az) * Math.cos(v.el), Math.sin(v.el), Math.cos(v.az) * Math.cos(v.el)).multiplyScalar(0.9));
        cam.lookAt(c);
        cam.updateMatrixWorld();
        renderer.setRenderTarget(rt);
        renderer.render(sc, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
        const centre = c.clone().add(v.spot), sp = centre.clone().project(cam);
        const edge = centre.clone().add(new Vector3(0.045, 0, 0).applyQuaternion(cam.quaternion)).project(cam);
        const cx = ((sp.x + 1) / 2) * S, cy = ((sp.y + 1) / 2) * S, r = Math.hypot(edge.x - sp.x, edge.y - sp.y) * (S / 2);
        let n = 0;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) continue;
          const k = (y * S + x) * 4;
          if (px[k + 3] > 0 && [0, 1, 2].every((j) => Math.abs(px[k + j] - skin[j]) < 26)) n++;
        }
        return { from: v.from, skin: n };
      });
      renderer.setRenderTarget(was);
      renderer.toneMapping = tone;
      rt.dispose(); basic.dispose();
      a.draw();
      return out;
    },
  };
}
