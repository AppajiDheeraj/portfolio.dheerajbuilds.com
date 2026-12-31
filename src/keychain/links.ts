// Works out where every link of a chain and every piece of the cord goes, from the few joints the physics moves.
import { ring, RING } from "./charms";
import { add, cross, dot, length, type Rope, scale, sub, turn, type Vec, type World } from "./physics";

export const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));

export const unit = (v: Vec) => scale(v, 1 / (length(v) || 1));

// The part of `v` that is square to `y`, one unit long.
export function across(v: Vec, y: Vec): Vec {
  const left = sub(v, scale(y, dot(v, y)));
  if (length(left) > 0.05) return unit(left);
  const other: Vec = Math.abs(y[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0];
  return unit(sub(other, scale(y, dot(other, y))));
}

// Where each link of a chain is, and which way it is turned. The first one goes through the ring, each next one is
// a quarter turn further, and the last one goes through the charm's eyelet. The links share what twist is left.
export type Frame = { at: Vec; x: Vec; y: Vec; z: Vec };
export function framesOf(world: World, rope: Rope, was: number): [Frame[], number] {
  const { place, nodes, to } = rope;
  const wire = world.along(place);
  // A hoop rests on the far side of the wire.
  const points = [add(ring.point(place.at), across(world.pull(rope), wire), -RING.wire), ...nodes.map((node) => node.at), to.point([0, 0, 0])];
  const count = points.length - 1;
  const ups = Array.from({ length: count }, (_, i) => unit(sub(points[i], points[i + 1])));
  // Each link's hole, before it is twisted.
  let hole = wire;
  const holes = ups.map((y, i) => (hole = i ? cross(y, across(hole, y)) : across(hole, y)));
  const goal = across(turn(to.spin, [1, 0, 0]), ups[count - 1]);
  const last = holes[count - 1];
  const left = Math.atan2(dot(cross(last, goal), ups[count - 1]), dot(last, goal));
  // A link looks the same after half a turn. The twist follows the charm as it spins, until it is too much.
  const near = Math.abs(was) > 2.8 ? 0 : was;
  const twist = left + Math.round((near - left) / Math.PI) * Math.PI;
  const frames = ups.map((y, i): Frame => {
    const angle = (twist * i) / (count - 1);
    const z = add(scale(holes[i], Math.cos(angle)), cross(y, holes[i]), Math.sin(angle));
    return { at: scale(add(points[i], points[i + 1]), 0.5), x: cross(y, z), y, z };
  });
  return [frames, twist];
}

// A smooth curve through the joints, t from 0 to 1.
export function curve(points: Vec[], t: number): Vec {
  const place = Math.min(0.99999, Math.max(0, t)) * (points.length - 1);
  const i = Math.floor(place);
  const f = place - i;
  const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
  return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f ** 3)) as Vec;
}

// The cord: its middle line, the way the ring's wire runs through its top, and the way through the eyelet at its end.
export type Cord = { points: Vec[]; wire: Vec; pull: Vec; eyelet: Vec };
const THICK = 0.155; // half the cord
export function cordOf(world: World, rope: Rope): Cord {
  const { place, nodes, to } = rope;
  const wire = world.along(place);
  const points = [ring.point(place.at), ...nodes.map((node) => node.at), to.point([0, 0, 0])];
  return { points, wire, pull: across(world.pull(rope), wire), eyelet: turn(to.spin, [0, 0, 1]) };
}

const smooth = (from: number, to: number, t: number) => {
  const f = clamp((t - from) / (to - from) - 0.5, 0.5) + 0.5;
  return f * f * (3 - 2 * f);
};

// One of its two strands, t from the ring (0) to the eyelet (1). They pass the wire on both sides, open up into a loop,
// meet in the crimp, and pass the eyelet on both sides.
export function strand({ points, wire, eyelet, pull }: Cord, t: number, side: number): Vec {
  const at = curve(points, t);
  if (!t) return add(at, cross(wire, pull), side * (RING.wire + THICK));
  const y = unit(sub(curve(points, t - 0.02), curve(points, t + 0.02)));
  const round = across(cross(wire, y), y); // off the wire
  const flat = across(wire, y); // the loops face the viewer
  const through = across(eyelet, y);
  const top = (RING.wire + THICK) * (1 - smooth(0.02, 0.22, t));
  const end = 0.2 * smooth(0.86, 1, t);
  const open = 0.13 + 0.16 * Math.sin(Math.PI * Math.min(1, t / 0.4)) + 0.1 * Math.sin(Math.PI * Math.max(0, (t - 0.72) / 0.28)); // tight in the crimp
  return add(add(add(at, round, -side * top), flat, side * open * smooth(0, 0.15, t) * (1 - 0.6 * smooth(0.9, 1, t))), through, side * end);
}

// The part of the cord that goes over the ring's wire, from one strand (0) to the other (π).
export function overRing({ points, wire, pull }: Cord, angle: number): Vec {
  const r = RING.wire + THICK;
  return add(add(points[0], cross(wire, pull), r * Math.cos(angle)), pull, -r * Math.sin(angle));
}
