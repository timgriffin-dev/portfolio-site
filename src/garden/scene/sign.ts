// A plant's sign as drawn (E131): the white card's triangles in its mesh (flat shading: one colour
// per triangle), through the mesh's world matrix into island space: their centre and face normals.
import { Matrix4, Vector3, type Mesh, type Object3D } from "three";

export function cardOf(mesh: Mesh, island: Object3D) {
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
}
