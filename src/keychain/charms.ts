// What hangs from the clasp, and how. The numbers were tuned by eye. The shapes come from models/keychain.py, in the same units.
// `balls` are a rough outline of each part, for touching other things. `shade` is a rougher one, for soft shadows.
import { add, Body, scale, type Solid, type Vec, World } from "./physics";

const ball = (x: number, y: number, r: number, z = 0) => ({ at: [x, y, z] as Vec, r });
const around = (count: number, radius: number, y: number, r: number) =>
  Array.from({ length: count }, (_, i) => ball(radius * Math.sin((i / count) * 2 * Math.PI), y + radius * Math.cos((i / count) * 2 * Math.PI), r));
const lid = Array.from({ length: 6 }, (_, i) => ball(1.1 * Math.sin((i / 3) * Math.PI), -1.06, 0.55, 1.1 * Math.cos((i / 3) * Math.PI)));

export const LINK = 0.92; // from one link to the next
export const FINE = 0.54; // the same, on the finer chain of the X
export const BEAD = 0.44; // and from bead to bead
export const RING = { r: 1.73, wire: 0.19 }; // the ring's size, and half its wire's thickness

export const charms = [
  {
    name: "github",
    body: new Body(1.8, [5.5, 5.5, 1], [-0.9, -3.02, 0], [...around(14, 2.25, -3.02, 0.48), ...around(5, 1, -3.02, 0.5)]),
    shade: [ball(-0.9, -3.02, 2.1)],
    angle: -62, links: 6, link: 0.6, first: 0.6, r: 0.27, kind: "cord",
    start: [-5, -13.1, -2.4] as Vec, // near where it settles
    home: { x: -6.6, z: -1.3, yaw: 0.1, pull: 114, twist: 260 },
  },
  {
    name: "cup",
    body: new Body(1.4, [3, 5, 3], [0, -2.7, 0], [...lid, ball(0, -1.06, 0.55), ball(0, -2.05, 1.4), ball(0, -2.9, 1.34), ball(0, -3.75, 1.26)]),
    shade: [ball(0, -0.95, 1.64), ball(0, -1.8, 1.45), ball(0, -2.7, 1.42), ball(0, -3.75, 1.28)],
    angle: -30, links: 32, link: BEAD, first: 0, r: 0.19, kind: "beads",
    start: [-3.65, -16.6, 2.5] as Vec, // near where it settles
    home: { x: -4.6, z: 2.1, yaw: 0, pull: 97, twist: 260 },
  },
  {
    name: "face",
    body: new Body(3.4, [7.6, 7.6, 1.6], [0, -3.7, 0], [...around(9, 2.75, -3.8, 1), ...around(6, 1.4, -3.8, 1), ball(0, -3.8, 1), ball(-3.05, -2.55, 0.77)]),
    shade: [ball(0, -3.7, 2.9)],
    angle: 0, links: 5, link: LINK, first: LINK - RING.wire, r: 0.3, kind: "chain",
    start: [0.3, -16.5, 0] as Vec, // near where it settles
    home: { x: 0.3, z: 0, yaw: 0, pull: 57, twist: 260 },
  },
  {
    name: "x",
    body: new Body(1, [3.8, 3.9, 0.8], [0.3, -2.36, 0], [ball(1.18, -2.36, 0.55), ball(0.2, -1, 0.5), ball(0.7, -1.7, 0.5), ball(1.7, -3.1, 0.5), ball(2.4, -3.9, 0.5), ball(2.3, -1.1, 0.42), ball(0.2, -3.7, 0.42)]),
    shade: [ball(0.3, -2.36, 2)],
    angle: 30, links: 7, link: FINE, first: FINE - RING.wire, r: 0.2, kind: "fine",
    start: [1.5, -13.8, 1.5] as Vec, // near where it settles
    home: { x: 0.8, z: 1.2, yaw: -0.1, pull: 86, twist: 700 },
  },
  {
    name: "strap",
    body: new Body(2, [2.2, 9.6, 1.6], [0, -4.6, 0], [ball(-0.8, -1, 0.62), ball(0.8, -1, 0.62), ...[-2.4, -3.8, -5.2, -6.6, -8, -9.2].map((y) => ball(0, y, 0.95))]),
    shade: [-1.2, -3.2, -5.2, -7.2, -9].map((y) => ball(0, y, 0.95)),
    angle: 60, links: 3, link: LINK, first: LINK - RING.wire, r: 0.3, kind: "chain",
    start: [5, -13.7, -1.1] as Vec, // near where it settles
    home: { x: 6.9, z: -0.5, yaw: 0.12, pull: 86, twist: 260 },
  },
];

export const clasp = new Body(9, [5, 6.5, 1.4], [0, -1.5, 0], [ball(-1.7, -3.1, 0.7), ball(0, -3.1, 0.7), ball(1.7, -3.1, 0.7), ball(-2.13, -1.4, 0.42), ball(2.13, -1.4, 0.42)]);
export const EYE: Vec = [0, -4.735, 0]; // the middle of the hole under the clasp
const HOLE = 0.37;
export const ring = new Body(1.6, [4, 4, 0.8], [0, 0, 0], around(8, RING.r, 0, 0.3));

// The clasp's real shape, so the ring and the chains stop at its steel: the bar, the arch above it and the swivel below.
const steel: Solid = ([x, y, z]) => {
  // The bar, with its edges rounded.
  const from: Vec = [x, y + 3.1, z];
  const inner: Vec = [2.55 - 0.18, 0.64 - 0.18, 0.68 - 0.18];
  const over = from.map((v, i) => Math.sign(v) * Math.max(0, Math.abs(v) - inner[i])) as Vec;
  const off = Math.hypot(...over);
  let best: ReturnType<Solid>;
  if (off > 0) best = { far: off - 0.18, out: scale(over, 1 / off) };
  else {
    const depth = from.map((v, i) => Math.abs(v) - inner[i]);
    const side = depth.indexOf(Math.max(...depth));
    best = { far: depth[side] - 0.18, out: [0, 1, 2].map((i) => (i === side ? Math.sign(from[i]) || 1 : 0)) as Vec };
  }
  // A round bar around the line through `on`.
  const round = (on: Vec, r: number) => {
    const gap: Vec = [x - on[0], y - on[1], z - on[2]];
    const far = Math.hypot(...gap);
    if (far > 1e-6 && far - r < best.far) best = { far: far - r, out: scale(gap, 1 / far) };
  };
  const across = Math.hypot(x, y) || 1;
  round(y > 0 ? [(x / across) * 2.135, (y / across) * 2.135, 0] : [Math.sign(x || 1) * 2.135, Math.max(-2.5, y), 0], 0.39);
  round([0, Math.max(-3.75, Math.min(-3.6, y)), 0], 0.62);
  return best;
};

// `pose` is what rest.ts worked out. Without it, the keychain has to come to rest here, which takes a while.
export function hang(pose?: number[]) {
  clasp.at = [...clasp.centre];
  ring.at = add(EYE, [0, RING.wire - HOLE - RING.r, 0]);
  ring.home = { x: 0, z: 0, yaw: 0, pull: 0, twist: 1700 };
  const world = new World(clasp, [0, 2.1, 0], steel, ring, RING, EYE, HOLE - RING.wire); // pinned at the top of its loop
  for (const { body, kind, angle, links, link, first, r, home, start } of charms) {
    body.at = start;
    body.home = home;
    body.rotate([0, home.yaw, 0]);
    const from = (angle * Math.PI) / 180;
    if (kind === "beads") world.loop(from, body, links, link, r, 0.01);
    else world.hang(from, body, links, link, first, r, kind === "fine" ? 0.02 : 0.05);
  }
  world.ready();
  if (pose) world.take(pose);
  else world.settle();
  return world;
}
