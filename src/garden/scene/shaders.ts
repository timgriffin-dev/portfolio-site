// Compiling the scene's shaders one object at a time with breaks in between, and without blocking
// where the browser can compile in parallel. Only what the first frame draws is compiled before
// it: on an iPhone each shader takes about 80 ms, one after another (spec 007). The rest (the
// other sky's moon, stars, fireflies, bees and glows, and the birds) follow straight after the
// island shows, so a later switch doesn't freeze.
import type { Camera, Mesh, Object3D, Scene, WebGLRenderer } from "three";

// How long the first frame waits for the GPU to report its shaders compiled. Some GPUs never do;
// past this, three compiles what's left when it draws (spec 014).
const SHADER_CAP_MS = 3000;

// Hand control back to the browser between steps, so building the scene never blocks
// taps and scrolling for long (Lighthouse's Total Blocking Time, eval E5).
export const pause = () =>
  new Promise<void>((r) => {
    const s = (globalThis as any).scheduler;
    if (s?.yield) s.yield().then(r);
    else setTimeout(r, 0);
  });

// skip: meshes on shaders the rest already share (Curly's), compiled with them.
export function shaders(renderer: WebGLRenderer, scene: Scene, camera: Camera, gl: WebGL2RenderingContext, skip: Mesh[]) {
  // (Stars, glows and the moon's halo too, which aren't meshes; the invisible hit cylinders not.)
  const objects: Object3D[] = [];
  scene.traverse((o) => {
    const x = o as any;
    if ((x.isMesh || x.isPoints || x.isSprite) && !o.userData.hit && !skip.includes(o as Mesh)) objects.push(o);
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
  // Capped: a GPU that never reports a shader compiled mustn't hold the garden back. Each resolves
  // false if the cap ran out first.
  const capped = (list: Object3D[]) =>
    Promise.race([compile(list).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), SHADER_CAP_MS))]);
  return {
    first: () => capped(objects.filter((o) => drawn(o))),
    rest: () => capped(objects.filter((o) => !drawn(o))),
  };
}
