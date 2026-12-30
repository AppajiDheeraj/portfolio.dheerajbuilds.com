// Finds what is really under the pointer: the first triangle of a shape that a line of sight goes through.
import { type Body, sub, unturn, type Vec } from "./physics";
import type { Shape } from "./parts";

// How far along the line the shape is, or Infinity if the line misses it.
export function hit(body: Body, { position: p, index, low, high }: Shape, from: Vec, along: Vec) {
  const [ox, oy, oz] = unturn(body.spin, sub(from, body.point([0, 0, 0])));
  const [dx, dy, dz] = unturn(body.spin, along);
  // Most lines miss the whole box around the shape, which is far quicker to find out.
  let enter = 0, leave = Infinity;
  for (const [k, o, d] of [[0, ox, dx], [1, oy, dy], [2, oz, dz]]) {
    const [a, b] = [(low[k] - o) / d, (high[k] - o) / d];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  if (enter > leave) return Infinity;

  let nearest = Infinity;
  // Möller–Trumbore, written out as it runs for thousands of triangles.
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx;
    const det = ux * hx + uy * hy + uz * hz;
    if (Math.abs(det) < 1e-9) continue;
    const sx = ox - p[a], sy = oy - p[a + 1], sz = oz - p[a + 2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux;
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det;
    if (t > 0 && t < nearest) nearest = t;
  }
  return nearest;
}
