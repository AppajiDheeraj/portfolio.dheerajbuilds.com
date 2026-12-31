// Reads the models that models/keychain.py wrote. Each triangle is stored as a step from the one
// before, and each point as how far it is from where its neighbours suggest, which gzip shrinks well.
import { cross } from "./physics";

type Part = { name: string; vertices: number; triangles: number };
const STEP = 0.0005; // the same number is in models/keychain.py
export type Shape = { position: Float32Array; normal: Float32Array; surface: Float32Array; index: Uint16Array; low: number[]; high: number[] }; // low, high: the corners of the box it fits in

const length3 = (a: Float32Array, b: Float32Array) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export async function loadParts(url: string) {
  const file = await fetch(url);
  if (!file.ok) throw new Error(`${url}: ${file.status}`);
  const data = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const start = 4 + new DataView(data.buffer).getUint32(0, true);
  const parts: Part[] = JSON.parse(new TextDecoder().decode(data.subarray(4, start)));

  // Two-byte numbers: all low bytes, then all high bytes. Odd ones are negative.
  const count = (data.length - start) / 2;
  const numbers = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const n = data[start + i] | (data[start + count + i] << 8);
    numbers[i] = n & 1 ? -(n + 1) / 2 : n / 2;
  }
  // First how to walk over the triangles, then which points they use, then five numbers for each new point.
  const total = parts.reduce((sum, part) => sum + part.vertices, 0);
  let way = 0;
  let used = parts.reduce((sum, part) => sum + part.triangles, 0);
  let next = count - total * 5;

  const shapes: Record<string, Shape> = {};
  for (const { name, vertices, triangles } of parts) {
    const shape = { position: new Float32Array(vertices * 3), normal: new Float32Array(vertices * 3), surface: new Float32Array(vertices * 2), index: new Uint16Array(triangles * 3), low: [0, 0, 0], high: [0, 0, 0] };
    const values = new Int32Array(vertices * 5); // x, y, z, shade, material
    let made = 0, known = 0;
    // A point used before, or a new one near p + q - r.
    const point = (p: number, q: number, r: number) => {
      const step = numbers[used++];
      if (step) return (known += step > 0 ? step - 1 : step);
      for (let k = 0; k < 5; k++) values[made * 5 + k] = values[p * 5 + k] + values[q * 5 + k] - values[r * 5 + k] + numbers[next + k * total];
      next++;
      return made++;
    };
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < triangles; i++) {
      const from = numbers[way++];
      if (from === 2) {
        a = point(c, c, c);
        b = point(a, a, a);
        c = point(b, b, b);
      } else {
        // It shares an edge with the last triangle, so the new point is likely across from the old one.
        const far = from ? a : b;
        if (from) a = c;
        else b = c;
        c = point(a, b, far);
      }
      shape.index.set([a, b, c], i * 3);
    }
    for (let i = 0; i < vertices; i++) {
      for (const k of [0, 1, 2]) {
        const place = values[i * 5 + k] * STEP;
        shape.position[i * 3 + k] = place;
        shape.low[k] = Math.min(shape.low[k], place);
        shape.high[k] = Math.max(shape.high[k], place);
      }
      shape.surface.set([values[i * 5 + 3] / 63, values[i * 5 + 4]], i * 2);
    }
    // Which way each point faces: the average of its triangles. Bigger ones and wider corners
    // count more, so it doesn't matter which way a square was cut in two and reflections stay smooth.
    const { position, normal, index } = shape;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => position.subarray(index[i + k] * 3, index[i + k] * 3 + 3));
      const out = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
      const sides = [length3(b, c), length3(c, a), length3(a, b)];
      for (const k of [0, 1, 2]) {
        const [far, one, two] = [sides[k], sides[(k + 1) % 3], sides[(k + 2) % 3]];
        const corner = Math.acos(Math.max(-1, Math.min(1, (one * one + two * two - far * far) / (2 * one * two || 1))));
        for (const axis of [0, 1, 2]) normal[index[i + k] * 3 + axis] += out[axis] * corner;
      }
    }
    shapes[name] = shape;
  }
  return shapes;
}
