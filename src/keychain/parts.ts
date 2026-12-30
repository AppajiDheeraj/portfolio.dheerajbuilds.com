// Reads the models that models/keychain.py wrote. Numbers are stored as steps from the one before,
// which gzip shrinks well, and the browser can unzip them by itself.
import { cross } from "./physics";

type Part = { name: string; vertices: number; triangles: number; scale: number };
export type Shape = { position: Float32Array; normal: Float32Array; surface: Float32Array; index: Uint16Array; low: number[]; high: number[] }; // low, high: the corners of the box it fits in

const length3 = (a: Float32Array, b: Float32Array) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export async function loadParts(url: string) {
  const file = await fetch(url);
  if (!file.ok) throw new Error(`${url}: ${file.status}`);
  const data = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const headerSize = new DataView(data.buffer).getUint32(0, true);
  const parts: Part[] = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + headerSize)));

  let at = 4 + headerSize;
  // One stream holds a kind of number for every part. Two-byte numbers are split: all low bytes, then all high bytes.
  const stream = (perPart: (part: Part) => number, bytes: 1 | 2) => {
    const count = parts.reduce((sum, part) => sum + perPart(part), 0);
    const numbers = bytes === 2 ? new Int16Array(count) : new Int8Array(count); // steps that are too big wrap round
    for (let i = 0; i < count; i++) numbers[i] = bytes === 2 ? data[at + i] | (data[at + count + i] << 8) : data[at + i];
    at += count * bytes;
    let next = 0;
    return (length: number) => {
      const run = numbers.slice(next, (next += length));
      for (let i = 1; i < length; i++) run[i] += run[i - 1];
      return run;
    };
  };
  const positions = stream((part) => part.vertices * 3, 2);
  const indices = stream((part) => part.triangles * 3, 2);
  const shades = stream((part) => part.vertices, 1);
  const materials = stream((part) => part.vertices, 1);

  const shapes: Record<string, Shape> = {};
  for (const { name, vertices, triangles, scale } of parts) {
    const xyz = [positions(vertices), positions(vertices), positions(vertices)];
    const [shade, material] = [shades(vertices), materials(vertices)];
    const shape = { position: new Float32Array(vertices * 3), normal: new Float32Array(vertices * 3), surface: new Float32Array(vertices * 2), index: new Uint16Array(indices(triangles * 3)), low: [0, 0, 0], high: [0, 0, 0] };
    for (let i = 0; i < vertices; i++) {
      for (const k of [0, 1, 2]) {
        const place = (xyz[k][i] / 16383) * scale;
        shape.position[i * 3 + k] = place;
        shape.low[k] = Math.min(shape.low[k], place);
        shape.high[k] = Math.max(shape.high[k], place);
      }
      shape.surface.set([shade[i] / 63, material[i]], i * 2);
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
