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
    body: new Body(1.8, [5.5, 5.5, 1], [-0.9, -3.02, 0], [...around(8, 2.15, -3.02, 0.62), ball(0, -3.02, 0.6)], true),
    angle: -62, links: 6, link: 0.6, kind: "cord",
    start: [-5, -15.7, -1.5] as Vec, // near where it settles
    home: { x: -6.6, z: -1.8, yaw: 0.1, pull: 40 },
  },
  {
    name: "cup",
    body: new Body(1.4, [3, 5, 3], [0, -2.7, 0], [ball(0, -1.55, 1.45), ball(0, -2.7, 1.42), ball(0, -3.75, 1.28)]),
    angle: -30, links: 11, link: 0.6, kind: "beads",
    start: [-3.65, -19.3, 2.25] as Vec, // near where it settles
    home: { x: -4.6, z: 2.5, yaw: 0, pull: 34 },
  },
  {
    name: "face",
    body: new Body(3.4, [7.6, 7.6, 1.6], [0, -3.7, 0], [...around(9, 2.75, -3.8, 1), ball(0, -3.7, 1), ball(1.2, -4.2, 1), ball(-1.2, -4.2, 1)]),
    angle: 0, links: 5, link: LINK, kind: "chain",
    start: [0.3, -19.24, 0] as Vec, // near where it settles
    home: { x: 0.3, z: 0, yaw: 0, pull: 20 },
  },
  {
    name: "x",
    body: new Body(1, [3.8, 3.9, 0.8], [0.3, -2.36, 0], [ball(1.18, -2.36, 0.55), ball(0.2, -1, 0.5), ball(0.7, -1.7, 0.5), ball(1.7, -3.1, 0.5), ball(2.4, -3.9, 0.5), ball(2.3, -1.1, 0.42), ball(0.2, -3.7, 0.42)], true),
    angle: 30, links: 3, link: LINK, kind: "chain",
    start: [1.5, -15.5, 1.9] as Vec, // near where it settles
    home: { x: 1.5, z: 2.4, yaw: -0.1, pull: 30 },
  },
  {
    name: "strap",
    body: new Body(1.2, [2.2, 9.6, 1.6], [0, -4.6, 0], [ball(-0.8, -1, 0.62), ball(0.8, -1, 0.62), ...[-2.4, -3.8, -5.2, -6.6, -8, -9.2].map((y) => ball(0, y, 0.95))], true),
    angle: 60, links: 3, link: LINK, kind: "chain",
    start: [5, -16.4, -1.1] as Vec, // near where it settles
    home: { x: 6.9, z: -1.4, yaw: 0.12, pull: 30 },
  },
];

export const clasp = new Body(9, [5, 9, 1.4], [0, -3, 0], [ball(-1.7, -6, 0.8), ball(0, -6, 0.8), ball(1.7, -6, 0.8), ball(-2.13, -3.6, 0.42), ball(2.13, -3.6, 0.42)], true);
export const ring = new Body(1.6, [4, 4, 0.8], [0, -2.03, 0], around(8, 1.73, -2.03, 0.3), true);

export function hang() {
  clasp.at = [...clasp.centre];
  const world = new World(clasp, [0, 2.1, 0]); // the top of its loop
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
