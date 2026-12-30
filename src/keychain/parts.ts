// Reads the models that models/keychain.py wrote. Numbers are stored as steps from the one before,
// which gzip shrinks well, and the browser can unzip them by itself.
type Part = { name: string; vertices: number; triangles: number; scale: number };
export type Shape = { position: Float32Array; normal: Float32Array; surface: Float32Array; index: Uint16Array };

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
  const normals = stream((part) => part.vertices * 2, 2);
  const shades = stream((part) => part.vertices, 1);
  const materials = stream((part) => part.vertices, 1);

  const shapes: Record<string, Shape> = {};
  for (const { name, vertices, triangles, scale } of parts) {
    const xyz = [positions(vertices), positions(vertices), positions(vertices)];
    const [u, v] = [normals(vertices), normals(vertices)];
    const [shade, material] = [shades(vertices), materials(vertices)];
    const shape = { position: new Float32Array(vertices * 3), normal: new Float32Array(vertices * 3), surface: new Float32Array(vertices * 2), index: new Uint16Array(indices(triangles * 3)) };
    for (let i = 0; i < vertices; i++) {
      for (const k of [0, 1, 2]) shape.position[i * 3 + k] = (xyz[k][i] / 4095) * scale;
      // The direction was folded into a square.
      let [x, y] = [u[i] / 1023, v[i] / 1023];
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      const n = Math.hypot(x, y, z);
      shape.normal.set([x / n, y / n, z / n], i * 3);
      shape.surface.set([shade[i] / 63, material[i]], i * 2);
    }
    shapes[name] = shape;
  }
  return shapes;
}
