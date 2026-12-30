// What hangs from the clasp, and how. The numbers were tuned by eye. The shapes come from models/keychain.py, in the same units.
// `balls` are a rough outline of each part, used for crashes and soft shadows.
import { add, Body, World, type Vec } from "./physics";

const ball = (x: number, y: number, r: number, z = 0) => ({ at: [x, y, z] as Vec, r });
const around = (count: number, radius: number, y: number, r: number) =>
  Array.from({ length: count }, (_, i) => ball(radius * Math.sin((i / count) * 2 * Math.PI), y + radius * Math.cos((i / count) * 2 * Math.PI), r));

export const LINK = 0.92; // from one link to the next
const FINE = 0.62; // the same, on the finer chain of the X

export const charms = [
  {
    name: "github",
    body: new Body(1.8, [5.5, 5.5, 1], [-0.9, -3.02, 0], [...around(8, 2.15, -3.02, 0.62), ball(0, -3.02, 0.6)]),
    angle: -62, links: 6, link: 0.6, kind: "cord",
    start: [-5, -12.97, -1.5] as Vec, // near where it settles
    home: { x: -6.6, z: -1.3, yaw: 0.1, pull: 114, twist: 260 },
  },
  {
    name: "cup",
    body: new Body(1.4, [3, 5, 3], [0, -2.7, 0], [ball(0, -0.95, 1.64), ball(0, -1.8, 1.45), ball(0, -2.7, 1.42), ball(0, -3.75, 1.28)]),
    angle: -30, links: 11, link: 0.6, kind: "beads",
    start: [-3.65, -16.57, 2.25] as Vec, // near where it settles
    home: { x: -4.6, z: 2.1, yaw: 0, pull: 97, twist: 260 },
  },
  {
    name: "face",
    body: new Body(3.4, [7.6, 7.6, 1.6], [0, -3.7, 0], [...around(9, 2.75, -3.8, 1), ...around(6, 1.4, -3.8, 1), ball(0, -3.8, 1), ball(-3.05, -2.55, 0.77)]),
    angle: 0, links: 5, link: LINK, kind: "chain",
    start: [0.3, -16.51, 0] as Vec, // near where it settles
    home: { x: 0.3, z: 0, yaw: 0, pull: 57, twist: 260 },
  },
  {
    name: "x",
    body: new Body(1, [3.8, 3.9, 0.8], [0.3, -2.36, 0], [ball(1.18, -2.36, 0.55), ball(0.2, -1, 0.5), ball(0.7, -1.7, 0.5), ball(1.7, -3.1, 0.5), ball(2.4, -3.9, 0.5), ball(2.3, -1.1, 0.42), ball(0.2, -3.7, 0.42)]),
    angle: 30, links: 6, link: FINE, kind: "fine",
    start: [1.5, -13.7, 1.5] as Vec, // near where it settles
    home: { x: 0.8, z: 1.2, yaw: -0.1, pull: 86, twist: 700 },
  },
  {
    name: "strap",
    body: new Body(2, [2.2, 9.6, 1.6], [0, -4.6, 0], [ball(-0.8, -1, 0.62), ball(0.8, -1, 0.62), ...[-2.4, -3.8, -5.2, -6.6, -8, -9.2].map((y) => ball(0, y, 0.95))]),
    angle: 60, links: 3, link: LINK, kind: "chain",
    start: [5, -13.67, -1.1] as Vec, // near where it settles
    home: { x: 6.9, z: -0.5, yaw: 0.12, pull: 86, twist: 260 },
  },
];

export const clasp = new Body(9, [5, 6.5, 1.4], [0, -1.5, 0], [ball(-1.7, -3.1, 0.7), ball(0, -3.1, 0.7), ball(1.7, -3.1, 0.7), ball(-2.13, -1.4, 0.42), ball(2.13, -1.4, 0.42)]);
export const EYE: Vec = [0, -4.955, 0]; // where the ring rests, under the clasp
const WIRE = 0.235; // half the ring's thickness
const RING = { r: 1.73, y: WIRE - 1.73 }; // its size, and its middle below the eye
export const ring = new Body(1.6, [4, 4, 0.8], [0, RING.y, 0], around(8, RING.r, RING.y, 0.3));

// `pose` is what rest.ts worked out. Without it, the keychain has to come to rest here, which takes a while.
export function hang(pose?: number[]) {
  clasp.at = [...clasp.centre];
  const world = new World(clasp, [0, 2.1, 0]); // the top of its loop
  ring.at = add(EYE, ring.centre);
  ring.home = { x: 0, z: 0, yaw: 0, pull: 0, twist: 1700 };
  world.bodies.push(ring);
  world.join(clasp, EYE, ring, [0, 0, 0]);
  for (const { body, kind, angle, links, link, home, start } of charms) {
    body.at = start;
    body.home = home;
    body.rotate([0, home.yaw, 0]);
    // A link rests on the inside of the ring's wire. A cord goes round it.
    const metal = kind === "chain" || kind === "fine";
    const r = metal ? RING.r - WIRE : RING.r;
    const slack = metal ? 0.55 : 0.9; // beads can't slide into each other
    world.hang(ring, { r, y: RING.y, angle: (angle * Math.PI) / 180 }, body, links, link, slack, kind === "fine" ? 0.02 : 0.05);
  }
  world.ready();
  if (pose) world.take(pose);
  else world.settle();
  return world;
}
