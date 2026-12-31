// The keychain's physics: solid bodies held together by joints, solved in many small steps
// ("Detailed Rigid Body Simulation with Extended Position Based Dynamics", Müller et al. 2020).
//
// Distances are in the models' units: the 4s beside the clasp are 7.8 tall. Y is up, Z is towards the viewer.
export type Vec = [number, number, number];
export type Quat = [number, number, number, number];
type Ball = { at: Vec; r: number };

const STEP = 1 / 720; // seconds, or close to it
const GRAVITY = 300; // the size of a real keychain asks for more, but then it is too quick to play with
const DEPTH = 2.2; // how much harder a charm is kept in front of or behind the others than sideways
const NUDGE = 330; // the most a charm is pushed towards its place, so it swings back and isn't yanked
const BOUNCE = 0.2;
const FRICTION = 0.25;
const LEAN = 0.055; // radians the clasp tilts easily
const SETTLE = 7; // extra drag on slow things, so the last sway dies out
const GRIP = 11000; // the strongest pull of a hand, about eleven times the face's weight
const THROW = 130; // the fastest a charm can be thrown, so a wild flick can't push a chain through another
const RUB = 0.4; // steel on steel: how slanted a chain can pull before it slides along the ring
const SLIDE = 60; // the fastest it slides
const APART = 0.2; // the least room between two chains on the ring
const SLANT = 0.74; // how steeply the ring's wire fits through the eye: the sine of the angle
const FIRM = 0.3; // how much of the way to the hand a held charm goes in one step
const PINCH = 60; // how much fingers steady it
const FACING = 1600; // how hard they keep it facing the viewer
const UPRIGHT = 300; // and upright, which a tight chain easily beats
const AHEAD = 2.8; // how far in front a dropped charm stays
const GIVE = 0.1; // how far past the end of its chain a charm can be pulled
const SLIP = 9; // how fast a charm that lies on another one loses its balance
const PATIENCE = 1; // seconds a charm may be caught in another one's chain
const LIFT = 1.4; // times its weight, to help it out
const NEARBY = 0.5; // things this close are checked for touching, until the next look around

export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec) => Math.sqrt(dot(a, a)); // much faster than Math.hypot
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const turn = ([x, y, z, w]: Quat, v: Vec): Vec => {
  // Written out, as everything calls it: v + 2w(q × v) + 2q × (q × v).
  const a = 2 * (y * v[2] - z * v[1]);
  const b = 2 * (z * v[0] - x * v[2]);
  const c = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
};
export const unturn = ([x, y, z, w]: Quat, v: Vec) => turn([-x, -y, -z, w], v);

const apart = (a: Vec, b: Vec, reach: number) => Math.abs(a[0] - b[0]) > reach || Math.abs(a[1] - b[1]) > reach || Math.abs(a[2] - b[2]) > reach;

export class Body {
  at: Vec = [0, 0, 0];
  spin: Quat = [0, 0, 0, 1]; // which way it faces
  speed: Vec = [0, 0, 0];
  turning: Vec = [0, 0, 0]; // radians per second around each axis
  was: Vec = [0, 0, 0];
  wasSpin: Quat = [0, 0, 0, 1];
  light: number; // 1 / mass
  loose: Vec; // 1 / how hard it is to turn, around its own axes
  balls: Ball[]; // its shape, for crashes
  reach: number;
  centre: Vec; // of mass, from the point it hangs from
  home?: { x: number; z: number; yaw: number; pull: number; twist: number }; // where it tends to hang, and how hard it turns back

  constructor(mass: number, size: Vec = [0, 0, 0], centre: Vec = [0, 0, 0], balls: Ball[] = []) {
    this.light = 1 / mass;
    // As hard to turn as a box of this size.
    const box = (a: number, b: number) => (a || b ? 12 / (mass * (a * a + b * b)) : 0);
    this.loose = [box(size[1], size[2]), box(size[0], size[2]), box(size[0], size[1])];
    this.centre = centre;
    this.balls = balls.map(({ at, r }) => ({ at: sub(at, centre), r }));
    this.reach = Math.max(0, ...this.balls.map(({ at, r }) => length(at) + r));
  }

  // Where its balls are, measured from its centre. Only worked out again once it has turned.
  private arms: Vec[] = [];
  private armsFor?: Quat;
  ballArms() {
    if (this.armsFor !== this.spin) {
      this.armsFor = this.spin;
      this.arms = this.balls.map(({ at }) => turn(this.spin, at));
    }
    return this.arms;
  }

  // From its centre to a point given from where it hangs.
  arm(local: Vec): Vec {
    return this.loose[0] ? turn(this.spin, sub(local, this.centre)) : [0, 0, 0]; // a link is a single point
  }

  // The same point, in the world.
  point(local: Vec) {
    return add(this.at, this.arm(local));
  }

  speedAt(arm: Vec) {
    return add(this.speed, cross(this.turning, arm));
  }

  // How easily a push at `arm` moves it.
  ease(arm: Vec, along: Vec) {
    if (!this.loose[0]) return this.light;
    const c = unturn(this.spin, cross(arm, along));
    return this.light + c[0] * c[0] * this.loose[0] + c[1] * c[1] * this.loose[1] + c[2] * c[2] * this.loose[2];
  }

  swivel(torque: Vec) {
    const c = unturn(this.spin, torque);
    return turn(this.spin, [c[0] * this.loose[0], c[1] * this.loose[1], c[2] * this.loose[2]]);
  }

  rotate([x, y, z]: Vec, k = 0.5) {
    const [a, b, c, d] = this.spin;
    const p = a + k * (x * d + y * c - z * b);
    const q = b + k * (y * d + z * a - x * c);
    const r = c + k * (z * d + x * b - y * a);
    const s = d - k * (x * a + y * b + z * c);
    const n = 1 / Math.sqrt(p * p + q * q + r * r + s * s);
    this.spin = [p * n, q * n, r * n, s * n];
  }

  shift(arm: Vec, push: Vec, k: number) {
    this.at = add(this.at, push, this.light * k);
    if (this.loose[0]) this.rotate(this.swivel(cross(arm, push)), 0.5 * k);
  }

  // Turns it around a point on it, which stays where it is.
  turnBy(angle: Vec, local: Vec) {
    const before = this.point(local);
    this.rotate(angle);
    this.at = add(this.at, sub(before, this.point(local)));
  }

  kick(arm: Vec, push: Vec, k: number) {
    this.speed = add(this.speed, push, this.light * k);
    if (this.loose[0]) this.turning = add(this.turning, this.swivel(cross(arm, push)), k);
  }
}

type Joint = { a: Body; b: Body; onA: Vec; onB: Vec; max: number; min: number };
type Contact = { a: Grain; b: Grain; armA: Vec; armB: Vec; normal: Vec; speed: number };
// A ball that can touch things. It sits on a body, or halfway between two links.
type Grain = { body: Body; ball: number; next?: Body; r: number; at: Vec; rope?: Rope };
// A place on the ring's wire. `angle` is how far round from the bottom, and `at` the same place from the ring's middle.
type Place = { angle: number; at: Vec };
export type Rope = {
  place: Place;
  length: number;
  nodes: Body[]; // the joints between its links, or its beads
  to: Body;
  bed: Vec; // where the charm rests
  perched: number; // seconds it has been lying somewhere else, on another charm or caught in a chain
  freed: boolean; // it was caught for too long, so it may slip past chains, but never past charms
  front: boolean; // it was dropped in front of the others, and stays there until the way back is clear
  loop?: { r: number; ring: number; charm: number }; // a closed loop of beads: their size, and which bead is at the ring and at the charm
};
// The surface of something solid: how far `p` is from it, and which way is out.
export type Solid = (p: Vec) => { far: number; out: Vec };

const wrap = (i: number, count: number) => ((i % count) + count) % count;

export class World {
  bodies: Body[] = [];
  joints: Joint[] = [];
  ropes: Rope[] = [];
  // Held `on` a point from its centre, by a hand moving from `at` to `to`. It looks the same anywhere `along` the line of sight.
  held?: { body: Body; on: Vec; at: Vec; to: Vec; along: Vec };
  anchor: Body; // the clasp: swings from a fixed point, but never far
  ring: Body;
  size: { r: number; wire: number }; // of the ring: to the middle of its wire, and half the wire's thickness
  eye: Place; // where the ring goes through the clasp's eye
  still = 0; // seconds since anything moved
  private hole: Vec; // the middle of the eye, on the clasp
  private solid: Solid; // the clasp's shape
  private grains: Grain[] = [];
  private pairs: [Grain, Grain][] = []; // what may touch
  private near: [Grain, Grain][] = []; // what is close enough to
  private thick = 0; // extra drag, to settle quickly
  private loose = 0; // seconds since the hand let go

  constructor(anchor: Body, pin: Vec, solid: Solid, ring: Body, size: { r: number; wire: number }, hole: Vec, room: number) {
    this.anchor = anchor;
    this.solid = solid;
    this.ring = ring;
    this.size = size;
    this.hole = hole;
    this.eye = this.place(Math.PI);
    this.bodies.push(anchor, ring);
    const hook = new Body(Infinity); // too heavy to move
    hook.at = anchor.point(pin);
    this.join(hook, [0, 0, 0], anchor, pin);
    this.join(anchor, hole, ring, this.eye.at, room);
  }

  join(a: Body, onA: Vec, b: Body, onB: Vec, max = 0, min = 0) {
    this.joints.push({ a, b, onA, onB, max, min });
  }

  private place(angle: number): Place {
    return { angle, at: [this.size.r * Math.sin(angle), -this.size.r * Math.cos(angle), 0] };
  }

  // The way the ring's wire runs there.
  along({ angle }: Place) {
    return turn(this.ring.spin, [Math.cos(angle), Math.sin(angle), 0]);
  }

  // Hangs `to` from the ring on a chain of `count` stiff links, starting in a straight line.
  hang(angle: number, to: Body, count: number, link: number, first: number, r: number, mass: number) {
    const place = this.place(angle);
    const top = this.ring.point(place.at);
    const whole = sub(to.point([0, 0, 0]), top);
    const nodes = Array.from({ length: count - 1 }, (_, i) => {
      const node = new Body(mass, undefined, undefined, [{ at: [0, 0, 0], r }]);
      node.at = add(top, whole, (i + 1) / count);
      return node;
    });
    const all = [...nodes, to];
    this.join(this.ring, place.at, nodes[0], [0, 0, 0], first, first / 2);
    for (let i = 1; i < count; i++) this.join(all[i - 1], [0, 0, 0], all[i], [0, 0, 0], link, link * 0.97);
    // Two links can't fold flat onto each other.
    for (let i = 2; i < count; i++) this.join(all[i - 2], [0, 0, 0], all[i], [0, 0, 0], Infinity, link * 0.8);
    this.bodies.push(...nodes, to);
    this.ropes.push({ place, length: first + (count - 1) * link, nodes, to, bed: to.at, perched: 0, freed: false, front: false });
  }

  // Hangs `to` on a closed loop of beads, which runs through the ring and through the charm's own eyelet.
  loop(angle: number, to: Body, count: number, link: number, r: number, mass: number) {
    const place = this.place(angle);
    const top = add(this.ring.point(place.at), [0, this.size.wire + r, 0]);
    const whole = sub(to.point([0, 0, 0]), top);
    const nodes = Array.from({ length: count }, (_, i) => {
      const node = new Body(mass, undefined, undefined, [{ at: [0, 0, 0], r }]);
      const down = 1 - Math.abs(1 - (2 * i) / count);
      const side = Math.sin((i / count) * 2 * Math.PI) * 0.4; // one strand in front of the ring, one behind
      node.at = add(add(top, whole, down), [0, 0, side]);
      return node;
    });
    nodes.forEach((node, i) => {
      this.join(node, [0, 0, 0], nodes[(i + 1) % count], [0, 0, 0], link, link * 0.88);
      this.join(node, [0, 0, 0], nodes[(i + 2) % count], [0, 0, 0], Infinity, link * 1.4);
    });
    this.bodies.push(...nodes, to);
    this.ropes.push({ place, length: (count * link - Math.PI * (this.size.wire + r)) / 2, nodes, to, bed: to.at, perched: 0, freed: false, front: false, loop: { r, ring: 0, charm: count / 2 } });
  }

  // Moves a place along the ring when it is pulled more sideways than friction can hold.
  private slip(place: Place, pull: Vec, rub: number) {
    const local = unturn(this.ring.spin, pull);
    const [c, s] = [Math.cos(place.angle), Math.sin(place.angle)];
    const across = local[0] * c + local[1] * s;
    const straight = Math.sqrt(Math.max(0, dot(local, local) - across * across));
    const over = Math.max(0, Math.abs(across) - rub * straight);
    place.angle += (Math.sign(across) * Math.min(over, SLIDE * this.tick)) / this.size.r;
  }

  // The ring slides through the eye, and the chains along the ring. None can get past another.
  private slide() {
    const { ropes, eye, ring } = this;
    this.slip(eye, sub(this.anchor.point(this.hole), ring.point(eye.at)), 0.1);
    for (const { place, nodes, loop } of ropes) {
      const from = ring.point(place.at);
      const [a, b] = loop ? [this.bead(nodes, loop.ring - 2), this.bead(nodes, loop.ring + 2)] : [nodes[0].at, nodes[0].at];
      this.slip(place, sub(scale(add(a, b), 0.5), from), RUB);
    }
    const gap = APART / this.size.r;
    const beside = 0.6 / this.size.r; // the eye is wider
    for (let i = 1; i < ropes.length; i++) {
      const [a, b] = [ropes[i - 1].place, ropes[i].place];
      const close = (gap * (ropes[i - 1].loop || ropes[i].loop ? 1.6 : 1.3) - (b.angle - a.angle)) / 2;
      if (close > 0) [a.angle, b.angle] = [a.angle - close, b.angle + close];
    }
    ropes.forEach(({ place }, i) => (place.angle = Math.max(place.angle, eye.angle - 2 * Math.PI + beside + i * gap)));
    ropes.forEach(({ place }, i) => (place.angle = Math.min(place.angle, eye.angle - beside - (ropes.length - 1 - i) * gap)));
    for (const place of [eye, ...ropes.map((rope) => rope.place)]) [place.at[0], place.at[1]] = this.place(place.angle).at;
  }

  // Where a loop is, `at` beads along it.
  bead(nodes: Body[], at: number) {
    const i = Math.floor(at);
    return add(scale(nodes[wrap(i, nodes.length)].at, 1 - (at - i)), nodes[wrap(i + 1, nodes.length)].at, at - i);
  }

  // Keeps a loop going through a point of `body`, but lets it run through freely. Returns which bead is there now.
  private thread(nodes: Body[], was: number, body: Body, arm: Vec, room: number) {
    const goal = add(body.at, arm);
    let best = was;
    let nearest = Infinity;
    const middle = Math.floor(was);
    for (let i = middle - 1; i <= middle + 1; i++) {
      const a = nodes[wrap(i, nodes.length)].at;
      const line = sub(nodes[wrap(i + 1, nodes.length)].at, a);
      const f = Math.max(0, Math.min(1, dot(sub(goal, a), line) / dot(line, line)));
      const gap = sub(add(a, line, f), goal);
      const far = dot(gap, gap);
      if (far < nearest) [nearest, best] = [far, i + f];
    }
    const distance = Math.sqrt(nearest);
    if (distance > room) {
      const i = Math.floor(best);
      const f = best - i;
      const [a, b] = [nodes[wrap(i, nodes.length)], nodes[wrap(i + 1, nodes.length)]];
      const way = scale(sub(goal, this.bead(nodes, best)), 1 / distance);
      const push = (distance - room) / ((1 - f) * (1 - f) * a.light + f * f * b.light + body.ease(arm, way));
      a.at = add(a.at, way, push * (1 - f) * a.light);
      b.at = add(b.at, way, push * f * b.light);
      body.shift(arm, way, -push);
    }
    return wrap(best, nodes.length);
  }

  private loops() {
    const { ring, size } = this;
    for (const { place, nodes, to, loop } of this.ropes) {
      if (!loop) continue;
      // The beads lie on the side of the wire that faces away from the pull.
      const from = turn(ring.spin, place.at);
      const wire = this.along(place);
      let pull = sub(scale(add(this.bead(nodes, loop.ring - 2), this.bead(nodes, loop.ring + 2)), 0.5), add(ring.at, from));
      pull = sub(pull, scale(wire, dot(pull, wire)));
      const far = length(pull);
      if (far > 1e-6) loop.ring = this.thread(nodes, loop.ring, ring, add(from, pull, -(size.wire + loop.r) / far), 0.02);
      loop.charm = this.thread(nodes, loop.charm, to, to.arm([0, 0, 0]), 0.06);
    }
  }

  private hold({ a, b, onA, onB, max, min }: Joint) {
    const armA = a.arm(onA);
    const armB = b.arm(onB);
    const gap = sub(add(b.at, armB), add(a.at, armA));
    const distance = length(gap);
    const wrong = distance > max ? distance - max : distance < min ? distance - min : 0;
    if (!wrong || distance < 1e-9) return;
    const along = scale(gap, 1 / distance);
    const push = wrong / (a.ease(armA, along) + b.ease(armB, along));
    a.shift(armA, along, push);
    b.shift(armB, along, -push);
  }

  // The wire is too thick to stand upright in the eye. Past that, the ring has to tip over instead.
  private slant() {
    const { ring, eye } = this;
    const wire = this.along(eye);
    const up = turn(this.anchor.spin, [0, 1, 0]);
    const steep = dot(wire, up);
    if (Math.abs(steep) <= SLANT) return;
    const axis = cross(wire, up);
    const over = Math.sign(steep) * (Math.asin(Math.min(1, Math.abs(steep))) - Math.asin(SLANT));
    ring.turnBy(scale(axis, -over / (length(axis) || 1)), eye.at);
  }

  private grip() {
    const { body, on, at, along } = this.held;
    const arm = turn(body.spin, on);
    let goal = at;
    const rope = this.ropes.find(({ to }) => to === body);
    if (rope) {
      const top = this.ring.point(rope.place.at);
      const reach = rope.length + length(add(on, body.centre)) + GIVE;
      const line = sub(at, top);
      if (length(line) > reach) {
        // Out of reach: move it towards the viewer first, as that keeps it under the cursor.
        const side = add(line, along, -dot(line, along));
        const far = length(side);
        goal = far < reach ? add(add(top, side), along, -Math.sqrt(reach * reach - far * far)) : add(top, side, reach / far);
      }
    }
    const gap = sub(goal, add(body.at, arm));
    const distance = length(gap);
    if (distance < 1e-6) return;
    const way = scale(gap, 1 / distance);
    body.shift(arm, way, Math.min((distance * FIRM) / body.ease(arm, way), GRIP * this.tick * this.tick));
  }

  private locate() {
    for (const grain of this.grains) {
      const { body, next } = grain;
      grain.at = next ? scale(add(body.at, next.at), 0.5) : body.loose[0] ? add(body.at, body.ballArms()[grain.ball]) : body.at;
    }
  }

  // Pushes two things out of each other. `normal` points from a to b, and `touch` is where they meet.
  private part(a: Grain, b: Grain, normal: Vec, touch: Vec, deep: number, contacts: Contact[]) {
    const armA = sub(touch, a.body.at);
    const armB = sub(touch, b.body.at);
    const push = (deep * (a.body.loose[0] && b.body.loose[0] ? 0.6 : 0.9)) / (ease(a, armA, normal) + ease(b, armB, normal));
    const speed = dot(sub(speedAt(b, armB), speedAt(a, armA)), normal);
    shift(a, armA, normal, -push);
    shift(b, armB, normal, push);
    contacts.push({ a, b, armA, armB, normal, speed });
  }

  private collide(contacts: Contact[]) {
    const { ring, anchor, size } = this;
    this.locate();
    for (const [a, b] of this.near) {
      const x = b.at[0] - a.at[0], y = b.at[1] - a.at[1], z = b.at[2] - a.at[2];
      const room = a.r + b.r;
      const far = x * x + y * y + z * z;
      if (far >= room * room || far < 1e-9) continue;
      const distance = Math.sqrt(far);
      const normal: Vec = [x / distance, y / distance, z / distance];
      this.part(a, b, normal, add(a.at, normal, a.r - (room - distance) / 2), room - distance, contacts);
    }
    // Everything against the ring's wire.
    const reach = size.r + size.wire;
    for (const grain of this.grains) {
      if (this.onRing.has(grain) || apart(grain.at, ring.at, reach + grain.r)) continue;
      const local = unturn(ring.spin, sub(grain.at, ring.at));
      const flat = Math.hypot(local[0], local[1]) || 1;
      const wire: Vec = [(local[0] / flat) * size.r, (local[1] / flat) * size.r, 0];
      const gap = sub(local, wire);
      const distance = length(gap);
      const deep = grain.r + size.wire - distance;
      if (deep <= 0 || distance < 1e-6) continue;
      const normal = turn(ring.spin, scale(gap, 1 / distance));
      this.part(this.ringGrain, grain, normal, add(grain.at, normal, -grain.r), deep, contacts);
    }
    // Everything against the clasp, and the ring too.
    const lowest = anchor.at[1] + this.hole[1] - anchor.centre[1];
    const block = (grain: Grain, at: Vec, r: number) => {
      if (at[1] - r < lowest) return;
      const { far, out } = this.solid(add(unturn(anchor.spin, sub(at, anchor.at)), anchor.centre));
      if (far >= r) return;
      const normal = turn(anchor.spin, out);
      this.part(this.claspGrain, grain, normal, add(at, normal, -r), r - far, contacts);
    };
    for (const grain of this.grains) block(grain, grain.at, grain.r);
    for (const spot of this.ringSpots) block(this.ringGrain, add(ring.at, turn(ring.spin, spot)), size.wire);
  }
  private onRing = new Set<Grain>(); // the first link of each chain, which holds on to the ring
  private ringGrain!: Grain;
  private claspGrain!: Grain;
  private ringSpots: Vec[] = [];

  // Lists what can touch what. Call once everything is hung.
  ready() {
    const grain = (body: Body, r: number, ball = 0, next?: Body, rope?: Rope): Grain => ({ body, r, ball, next, rope, at: body.at });
    this.ringGrain = grain(this.ring, this.size.wire);
    this.claspGrain = grain(this.anchor, 0);
    this.ringSpots = Array.from({ length: 32 }, (_, i) => this.place((i / 32) * 2 * Math.PI).at);
    const groups: Grain[][] = [];
    for (const rope of this.ropes) {
      const { nodes, to, loop } = rope;
      groups.push(to.balls.map(({ r }, i) => grain(to, r, i, undefined, rope)));
      const chain = nodes.map((node) => grain(node, node.balls[0].r, 0, undefined, rope));
      if (!loop) {
        this.onRing.add(chain[0]);
        // The middle of each link, so nothing slips between two joints.
        for (let i = 1; i < nodes.length; i++) chain.push(grain(nodes[i - 1], nodes[0].balls[0].r, 0, nodes[i], rope));
      }
      groups.push(chain);
      if (loop) // the loop's two sides can touch each other
        chain.forEach((a, i) => chain.slice(i + 3, i + chain.length - 2).forEach((b) => this.pairs.push([a, b])));
    }
    this.grains = groups.flat();
    groups.forEach((group, i) => {
      for (const other of groups.slice(i + 1)) for (const a of group) for (const b of other) this.pairs.push([a, b]);
    });
    // No chain gets longer than all its links together.
    for (const { place, to, length } of this.ropes) this.join(this.ring, place.at, to, [0, 0, 0], length);
  }

  private look() {
    this.locate();
    this.near = this.pairs.filter(([a, b]) => !apart(a.at, b.at, a.r + b.r + NEARBY) && !this.slips(a, b));
  }

  private slips(a: Grain, b: Grain) {
    return a.rope !== b.rope && (a.rope.freed || b.rope.freed) && !(a.body.loose[0] && b.body.loose[0]);
  }

  private step() {
    const { bodies, anchor } = this;
    for (const { to, perched, front, freed } of this.ropes) {
      if (to === this.held?.body) continue;
      const { x, z, pull } = to.home;
      const nudge = (off: number, most: number) => Math.max(-most, Math.min(most, off)) * this.tick;
      to.speed[0] += nudge((x - to.at[0]) * pull, NUDGE);
      // A charm that lies on another one leans further and further, until it slides off.
      const lean = 1 + Math.min(3, perched * SLIP);
      const out = freed && perched > 0; // all the way out first, clear of the others
      const depth = (front || (out && z > 0) ? AHEAD : out ? -AHEAD : z) - to.at[2];
      to.speed[2] += nudge(depth * pull * DEPTH * lean, NUDGE * lean);
      if (out) {
        // Lifted off what it lies on, and turned until it hangs straight again.
        if (Math.abs(depth) > 0.8) to.speed[1] += GRAVITY * LIFT * this.tick;
        to.turning = add(to.turning, cross(turn(to.spin, [0, 1, 0]), [0, 1, 0]), 4 * UPRIGHT * this.tick);
      }
    }
    for (const body of bodies) {
      body.speed[1] -= GRAVITY * this.tick;
      const holding = body === this.held?.body;
      if (body.home) {
        const { yaw, twist } = body.home;
        // The chain untwists, so it ends up facing forward again.
        const front = turn(body.spin, [0, 0, 1]);
        const off = Math.sin((Math.atan2(front[0], front[2]) - yaw) / 2) * Math.min(1, 2 * Math.hypot(front[0], front[2]));
        body.turning[1] += (-twist * off - 0.3 * Math.sqrt(twist) * body.turning[1]) * this.tick;
      }
      if (holding) {
        body.turning = add(body.turning, cross(turn(body.spin, [0, 0, 1]), [0, 0, 1]), FACING * this.tick);
        body.turning = add(body.turning, cross(turn(body.spin, [0, 1, 0]), [0, 1, 0]), UPRIGHT * this.tick);
      }
      if (body === anchor) {
        // The further it tilts, the harder it resists, so it never reaches the 4s beside it.
        const tilt = 2 * Math.hypot(body.spin[0], body.spin[1], body.spin[2]);
        const spring = 1200 * (1 + (tilt / LEAN) ** 4);
        for (const i of [0, 1, 2]) body.turning[i] += (-spring * 2 * body.spin[i] * Math.sign(body.spin[3] || 1) - 40 * body.turning[i]) * this.tick;
      }
      const drag = this.thick + Math.min(30, Math.max(0, this.loose - 6) * 5) + SETTLE / (1 + dot(body.speed, body.speed)) + (holding ? PINCH : 0);
      body.speed = scale(body.speed, 1 - (1.5 + drag) * this.tick);
      body.turning = scale(body.turning, 1 - (2.8 + drag) * this.tick);
      body.was = body.at;
      body.wasSpin = body.spin;
      body.at = add(body.at, body.speed, this.tick);
      if (body.loose[0]) body.rotate(body.turning, 0.5 * this.tick);
    }

    const contacts: Contact[] = [];
    this.slide();
    if (this.held) this.grip();
    // Down the chains, then back up: they stretch far less this way.
    for (const joint of this.joints) this.hold(joint);
    this.loops();
    for (let i = this.joints.length - 1; i >= 0; i--) this.hold(this.joints[i]);
    this.slant();
    if (this.held) this.grip();
    this.collide(contacts); // last, as nothing may end up inside something else

    for (const body of bodies) {
      body.speed = scale(sub(body.at, body.was), 1 / this.tick);
      if (!body.loose[0]) continue;
      const [a, b, c, d] = body.spin;
      const [x, y, z, w] = body.wasSpin;
      const k = (2 / this.tick) * (a * x + b * y + c * z + d * w < 0 ? -1 : 1);
      body.turning = [(-d * x + a * w - b * z + c * y) * k, (-d * y + a * z + b * w - c * x) * k, (-d * z - a * y + b * x + c * w) * k];
    }

    for (const { a, b, armA, armB, normal, speed } of contacts) {
      const slip = sub(speedAt(b, armB), speedAt(a, armA));
      const now = dot(slip, normal);
      // Pushing two charms apart must not send them flying, or they'd tremble where they touch.
      const target = speed < -4 ? -BOUNCE * speed : Math.max(0, speed);
      const push = (target - now) / (ease(a, armA, normal) + ease(b, armB, normal));
      if (push) {
        kick(a, armA, normal, -push);
        kick(b, armB, normal, push);
      }
      const across = add(slip, normal, -now);
      const sliding = length(across);
      if (sliding > 1e-4) {
        const along = scale(across, 1 / sliding);
        const rub = Math.min(sliding * FRICTION, 6) / (ease(a, armA, along) + ease(b, armB, along));
        kick(a, armA, along, rub);
        kick(b, armB, along, -rub);
      }
    }
  }

  // Lets go of what is held, which flies on as fast as the hand was going.
  drop(speed?: Vec) {
    const { body, on } = this.held;
    this.held = undefined;
    if (!speed) return;
    const arm = turn(body.spin, on);
    const change = sub(scale(speed, Math.min(1, THROW / (length(speed) || 1))), body.speedAt(arm));
    const size = length(change);
    if (size > 1e-6) body.kick(arm, scale(change, 1 / size), size / body.ease(arm, scale(change, 1 / size)));
  }

  private tick = STEP;
  run(seconds: number) {
    // Whole steps that fill the frame exactly. With time left over, some frames would move further than others.
    const steps = Math.round(seconds / STEP);
    if (!steps) return;
    this.tick = seconds / steps;
    // The hand moves evenly through the steps. In one jump, it would jerk the charm on every frame.
    const { held } = this;
    const move = held && scale(sub(held.to, held.at), 1 / steps);
    for (let i = 0; i < steps; i++) {
      if (held) held.at = add(held.at, move);
      if (i % 3 === 0) this.look();
      this.step();
    }
    const quick = this.bodies.some((body) => length(body.speed) + length(body.turning) * 1.5 > (body.loose[0] ? 0.4 : 1.5));
    for (const rope of this.ropes) {
      const { to, bed } = rope;
      const held = to === this.held?.body;
      const lost = to.at[1] - bed[1] > 0.8 || Math.abs(to.at[0] - bed[0]) > 2.5;
      const lying = !held && !this.thick && lost && length(to.speed) < 5; // while it settles, its place isn't known yet
      rope.perched = Math.max(0, Math.min(PATIENCE, rope.perched + (lying ? seconds : -2 * seconds)));
      if (rope.perched === PATIENCE) rope.freed = true;
      // Solid again once it is out, but not inside a chain.
      else if (rope.freed && (held || !lost))
        rope.freed = this.pairs.some(([a, b]) => (a.rope === rope || b.rope === rope) && this.slips(a, b) && length(sub(a.at, b.at)) < a.r + b.r);
      if (held) rope.front = to.at[2] > to.home.z + 1;
      else if (rope.front && length([to.at[0] - bed[0], to.at[1] - bed[1], 0]) < 1.5)
        rope.front = this.ropes.some((other) => other !== rope && covers(to, other.to));
    }
    // Whatever still trembles after a while is brought to rest, so the page can stop drawing.
    this.loose = this.held ? 0 : this.loose + seconds;
    this.still = this.held || (this.loose < 10 && (quick || this.ropes.some((rope) => rope.freed))) ? 0 : this.still + seconds;
  }

  // Where everything is, as one list of numbers: every body's place and spin, then where the chains and the eye hold the ring.
  pose() {
    const bodies = this.bodies.flatMap(({ at, spin, loose }) => (loose[0] ? [...at, ...spin] : at)); // a link has no spin
    const places = this.ropes.flatMap(({ place, loop }) => (loop ? [place.angle, loop.ring, loop.charm] : [place.angle]));
    return [...bodies, ...places, this.eye.angle].map((n) => +n.toFixed(4));
  }

  // Puts everything there, at rest.
  take(pose: number[]) {
    let i = 0;
    const next = () => pose[i++];
    for (const body of this.bodies) {
      body.at = [next(), next(), next()];
      if (body.loose[0]) body.spin = [next(), next(), next(), next()];
    }
    for (const rope of this.ropes) {
      const { place, loop, to } = rope;
      rope.bed = to.at;
      Object.assign(place.at, this.place((place.angle = next())).at);
      if (loop) [loop.ring, loop.charm] = [next(), next()];
    }
    Object.assign(this.eye.at, this.place((this.eye.angle = next())).at);
  }

  // Straight to where everything comes to rest.
  settle() {
    this.held = undefined;
    this.loose = 0;
    this.thick = 8;
    this.still = 0;
    for (const rope of this.ropes) [rope.perched, rope.front, rope.freed] = [0, false, false];
    for (let i = 0; i < 300 && this.still < 0.1; i++) this.run(1 / 60);
    this.thick = 0;
    for (const rope of this.ropes) rope.bed = rope.to.at;
  }
}

// Whether one is in front of the other, or behind it.
const covers = (a: Body, b: Body) =>
  a.balls.some((one, i) => {
    const at = add(a.at, a.ballArms()[i]);
    return b.balls.some((other, j) => {
      const gap = sub(add(b.at, b.ballArms()[j]), at);
      return Math.hypot(gap[0], gap[1]) < (one.r + other.r) * 0.8;
    });
  });

// The middle of a link moves with the joints at both its ends.
const speedAt = ({ body, next }: Grain, arm: Vec) => (next ? scale(add(body.speed, next.speed), 0.5) : body.speedAt(arm));
const ease = ({ body, next }: Grain, arm: Vec, along: Vec) => (next ? (body.light + next.light) / 4 : body.ease(arm, along));
function shift({ body, next }: Grain, arm: Vec, push: Vec, k: number) {
  if (!next) return body.shift(arm, push, k);
  body.at = add(body.at, push, (body.light * k) / 2);
  next.at = add(next.at, push, (next.light * k) / 2);
}
function kick({ body, next }: Grain, arm: Vec, push: Vec, k: number) {
  if (!next) return body.kick(arm, push, k);
  body.speed = add(body.speed, push, (body.light * k) / 2);
  next.speed = add(next.speed, push, (next.light * k) / 2);
}
