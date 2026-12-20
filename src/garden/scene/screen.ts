// From the camera's -1..1 space to CSS pixels: a point already run through .project(camera), placed
// in a box this wide and tall whose top left is at (left, top). The one copy of this maths (spec 024).
export const toScreen = (p: { x: number; y: number }, width: number, height: number, left = 0, top = 0) => ({
  x: left + ((p.x + 1) / 2) * width,
  y: top + ((1 - p.y) / 2) * height,
});
