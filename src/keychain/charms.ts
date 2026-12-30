// What hangs from the clasp, and how. The numbers were tuned by eye. The shapes come from models/keychain.py, in the same units.
// `balls` are a rough outline of each part, used for crashes and soft shadows.
import { add, Body, World, type Vec } from "./physics";

const ball = (x: number, y: number, r: number, z = 0) => ({ at: [x, y, z] as Vec, r });
const around = (count: number, radius: number, y: number, r: number) =>
  Array.from({ length: count }, (_, i) => ball(radius * Math.sin((i / count) * 2 * Math.PI), y + radius * Math.cos((i / count) * 2 * Math.PI), r));

export const LINK = 0.92; // from one link to the next

export const charms = [
  {
    name: "github",
    body: new Body(1.8, [5.5, 5.5, 1], [0, -3.02, 0], [...around(8, 2.15, -3.02, 0.62), ball(0, -3.02, 0.6)], true),
    angle: -62, links: 6, link: 0.6, kind: "cord",
    start: [-2.5, -16.47, -1.25] as Vec, // near where it settles
    home: { x: -3.7, z: -1.7, yaw: 0.16, pull: 15 },
  },
  {
    name: "cup",
    body: new Body(1.4, [3, 5, 3], [0, -2.7, 0], [ball(0, -1.55, 1.45), ball(0, -2.7, 1.42), ball(0, -3.75, 1.28)]),
    angle: -30, links: 9, link: 0.6, kind: "beads",
    start: [-2.95, -18.3, 1.87] as Vec, // near where it settles
    home: { x: -4.3, z: 2.1, yaw: 0, pull: 15 },
  },
  {
    name: "face",
    body: new Body(3.4, [7.6, 7.6, 1.6], [0, -3.7, 0], [...around(9, 2.75, -3.8, 1), ball(0, -3.7, 1), ball(1.2, -4.2, 1), ball(-1.2, -4.2, 1)]),
    angle: 0, links: 5, link: LINK, kind: "chain",
    start: [0.13, -19.25, 0.1] as Vec, // near where it settles
    home: { x: 0.2, z: 0.2, yaw: -0.05, pull: 15 },
  },
  {
    name: "x",
    body: new Body(1, [3.8, 3.9, 0.8], [1.18, -2.36, 0], [ball(1.18, -2.36, 0.55), ball(0.2, -1, 0.5), ball(0.7, -1.7, 0.5), ball(1.7, -3.1, 0.5), ball(2.4, -3.9, 0.5), ball(2.3, -1.1, 0.42), ball(0.2, -3.7, 0.42)], true),
    angle: 30, links: 3, link: LINK, kind: "chain",
    start: [2.25, -15.84, 0.5] as Vec, // near where it settles
    home: { x: 2.5, z: 1.1, yaw: -0.12, pull: 15 },
  },
  {
    name: "strap",
    body: new Body(1.2, [2.2, 9.6, 1.6], [0, -4.6, 0], [ball(-0.8, -1, 0.62), ball(0.8, -1, 0.62), ...[-2.4, -3.8, -5.2, -6.6, -8, -9.2].map((y) => ball(0, y, 0.95))], true),
    angle: 60, links: 3, link: LINK, kind: "chain",
    start: [3.65, -17, -1.05] as Vec, // near where it settles
    home: { x: 5.4, z: -1.5, yaw: 0.42, pull: 15 },
  },
];

export const clasp = new Body(9, [5, 9, 1.4], [0, -3, 0], [ball(-1.7, -6, 0.8), ball(0, -6, 0.8), ball(1.7, -6, 0.8), ball(-2.13, -3.6, 0.42), ball(2.13, -3.6, 0.42)], true);
export const ring = new Body(1.6, [4, 4, 0.8], [0, -2.03, 0], around(8, 1.73, -2.03, 0.3), true);

export function hang() {
  const world = new World(clasp);
  clasp.at = [...clasp.centre];
  ring.at = add([0, -7.15, 0], ring.centre);
  ring.home = { x: 0, z: 0, yaw: 0, pull: 0 };
  world.bodies.push(ring);
  world.join(clasp, [0, -7.15, 0], ring, [0, 0, 0]);
  for (const { body, angle, links, link, home, start } of charms) {
    const a = (angle * Math.PI) / 180;
    body.at = start;
    body.home = home;
    body.rotate([0, home.yaw, 0]);
    world.hang(ring, [1.73 * Math.sin(a), -2.03 - 1.73 * Math.cos(a), 0], body, links, link, 0.05);
  }
  world.ready();
  return world;
}
