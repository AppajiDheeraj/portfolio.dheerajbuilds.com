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
const BOUNCE = 0.2;
const FRICTION = 0.25;
const LEAN = 0.055; // radians the clasp tilts easily
const SETTLE = 7; // extra drag on slow things, so the last sway dies out
const GRIP = 11000; // the strongest pull of a hand, about eleven times the face's weight
const THROW = 130; // the fastest a charm can be thrown, so a wild flick can't tangle the chains
const RUB = 0.45; // how far sideways a chain can be pulled before it slides along the ring
const SLIDE = 16; // how fast it then slides
const RETURN = 1.2; // how fast it comes back
const APART = 0.26; // radians between two chains on the ring
const FARTHEST = 2.6; // radians from the bottom, where the eye is in the way
const FIRM = 0.3; // how much of the way to the hand a held charm goes in one step
const PINCH = 60; // how much fingers steady it
const FACING = 1600; // how hard they keep it facing the viewer
const PATIENCE = 0.35; // seconds a charm may lie on another one before it passes through
const GIVE = 0.1; // how far past the end of its chain a charm can be pulled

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

  kick(arm: Vec, push: Vec, k: number) {
    this.speed = add(this.speed, push, this.light * k);
    if (this.loose[0]) this.turning = add(this.turning, this.swivel(cross(arm, push)), k);
  }
}

type Joint = { a: Body; b: Body; onA: Vec; onB: Vec; max: number; min: number };
type Contact = { a: Body; b: Body; armA: Vec; armB: Vec; normal: Vec; speed: number };
type Slide = { r: number; y: number; angle: number }; // a place on a ring: its size, its middle, and how far round from the bottom
export type Rope = { slide: Slide; rest: number; length: number; nodes: Body[]; from: Body; fromAt: Vec; to: Body; bed?: Vec }; // bed: where the charm rests

const onRing = ({ r, y, angle }: Slide): Vec => [r * Math.sin(angle), y - r * Math.cos(angle), 0];

export class World {
  bodies: Body[] = [];
  joints: Joint[] = [];
  ropes: Rope[] = [];
  private pairs: [Body, Body][] = [];
  // Held `on` a point from its centre, by a hand moving from `at` to `to`. It looks the same anywhere `along` the line of sight.
  held?: { body: Body; on: Vec; at: Vec; to: Vec; along: Vec };
  anchor: Body; // the clasp: swings from a fixed point, but never far
  still = 0; // seconds since anything moved
  private stuck = 0; // seconds a charm has been lying on another one
  private free = false; // charms may pass through each other
  private through = new Set<[Body, Body]>(); // those that still do, until they are clear of each other
  private thick = 0; // extra drag, to settle quickly
  private loose = 0; // seconds since the hand let go

  constructor(anchor: Body, pin: Vec) {
    this.anchor = anchor;
    this.bodies.push(anchor);
    const hook = new Body(Infinity); // too heavy to move
    hook.at = anchor.point(pin);
    this.join(hook, [0, 0, 0], anchor, pin);
  }

  join(a: Body, onA: Vec, b: Body, onB: Vec, max = 0, min = 0) {
    this.joints.push({ a, b, onA, onB, max, min });
  }

  // Hangs `to` from a ring, `from`, on a chain of `count` links.
  // `to` starts where it is, with the chain in a straight line. `slack` is how close two links can get.
  hang(from: Body, slide: Slide, to: Body, count: number, link: number, slack: number, mass: number) {
    const fromAt = onRing(slide);
    const nodes: Body[] = [];
    let last = from;
    let on = fromAt;
    const top = from.point(fromAt);
    const whole = sub(to.point([0, 0, 0]), top);
    for (let i = 1; i < count; i++) {
      const node = new Body(mass, undefined, undefined, [{ at: [0, 0, 0], r: 0.3 }]);
      node.at = add(top, whole, i / count);
      this.join(last, on, node, [0, 0, 0], link, link * slack);
      nodes.push(node);
      last = node;
      on = [0, 0, 0];
    }
    this.join(last, on, to, [0, 0, 0], link, link * slack);
    this.bodies.push(...nodes, to);
    this.ropes.push({ slide, rest: slide.angle, length: count * link, nodes, from, fromAt, to });
  }

  // The chains slide along the ring towards where they are pulled, push each other along, and slowly come back.
  private slide() {
    const { ropes } = this;
    for (const { slide, rest, nodes, from, fromAt } of ropes) {
      const pull = unturn(from.spin, sub(nodes[0].at, from.point(fromAt)));
      const across = (pull[0] * Math.cos(slide.angle) + pull[1] * Math.sin(slide.angle)) / (length(pull) || 1);
      const loose = Math.sign(across) * Math.max(0, Math.abs(across) - RUB);
      slide.angle += (loose * SLIDE + (rest - slide.angle) * RETURN) * this.tick;
      slide.angle = Math.max(-FARTHEST, Math.min(FARTHEST, slide.angle));
    }
    for (let i = 1; i < ropes.length; i++) {
      const [a, b] = [ropes[i - 1].slide, ropes[i].slide];
      const close = (APART - (b.angle - a.angle)) / 2;
      if (close > 0) [a.angle, b.angle] = [a.angle - close, b.angle + close];
    }
    for (const { slide, fromAt } of ropes) [fromAt[0], fromAt[1]] = onRing(slide);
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

  private grip() {
    const { body, on, at, along } = this.held;
    const arm = turn(body.spin, on);
    let goal = at;
    const rope = this.ropes.find(({ to }) => to === body);
    if (rope) {
      const top = rope.from.point(rope.fromAt);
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

  private collide(contacts: Contact[]) {
    for (const pair of this.pairs) {
      const [a, b] = pair;
      const passing = this.through.has(pair);
      let clear = !this.free;
      if (!passing && apart(a.at, b.at, a.reach + b.reach)) continue;
      for (let i = 0; i < a.balls.length; i++) {
        const middleA = add(a.at, a.ballArms()[i]);
        const { r } = a.balls[i];
        if (apart(middleA, b.at, r + b.reach)) continue;
        for (let j = 0; j < b.balls.length; j++) {
          const armB = b.ballArms()[j];
          const room = r + b.balls[j].r;
          const x = b.at[0] + armB[0] - middleA[0];
          const y = b.at[1] + armB[1] - middleA[1];
          const z = b.at[2] + armB[2] - middleA[2];
          const far = x * x + y * y + z * z;
          if (far >= room * room || far < 1e-9) continue;
          const distance = Math.sqrt(far);
          if (passing) {
            if (room - distance > 0.1) clear = false;
            continue;
          }
          const normal = scale([x, y, z], 1 / distance);
          const armA = add(sub(middleA, a.at), normal, r);
          const touchB = add(armB, normal, -b.balls[j].r);
          const push = ((room - distance) * 0.6) / (a.ease(armA, normal) + b.ease(touchB, normal));
          const speed = dot(sub(b.speedAt(touchB), a.speedAt(armA)), normal);
          a.shift(armA, normal, -push);
          b.shift(touchB, normal, push);
          contacts.push({ a, b, armA, armB: touchB, normal, speed });
        }
      }
      if (passing && clear) this.through.delete(pair);
    }
  }

  // Lists what can crash into what. Call once everything is hung.
  ready() {
    // Joined pieces overlap by design, like links in a chain. So do a chain and what it hangs from.
    const joined = this.joints.map(({ a, b }) => [a, b]);
    for (const { nodes, from, to } of this.ropes) joined.push(...nodes.slice(0, 2).map((node) => [node, from]), ...nodes.slice(-2).map((node) => [node, to]));
    this.pairs = this.bodies.flatMap((a, i) =>
      this.bodies
        .slice(i + 1)
        .filter((b) => (a.loose[0] || b.loose[0]) && !joined.some((pair) => pair.includes(a) && pair.includes(b))) // links ignore each other
        .map((b): [Body, Body] => [a, b]),
    );
    // No chain gets longer than all its links together.
    for (const { from, fromAt, to, length } of this.ropes) this.join(from, fromAt, to, [0, 0, 0], length);
  }

  private step() {
    const { bodies, anchor } = this;
    for (const body of bodies) {
      body.speed[1] -= GRAVITY * this.tick;
      if (body.home) {
        const { x, z, yaw, pull, twist } = body.home;
        body.speed[0] += (x - body.at[0]) * pull * this.tick;
        body.speed[2] += (z - body.at[2]) * pull * (DEPTH + this.stuck * 20) * this.tick;
        // The chain untwists, so it ends up facing forward again.
        const front = turn(body.spin, [0, 0, 1]);
        const off = Math.sin((Math.atan2(front[0], front[2]) - yaw) / 2);
        body.turning[1] += (-twist * off - 0.3 * Math.sqrt(twist) * body.turning[1]) * this.tick;
      }
      if (body === this.held?.body) body.turning = add(body.turning, cross(turn(body.spin, [0, 0, 1]), [0, 0, 1]), FACING * this.tick);
      if (body === anchor) {
        // The further it tilts, the harder it resists, so it never reaches the 4s beside it.
        const tilt = 2 * Math.hypot(body.spin[0], body.spin[1], body.spin[2]);
        const spring = 1200 * (1 + (tilt / LEAN) ** 4);
        for (const i of [0, 1, 2]) body.turning[i] += (-spring * 2 * body.spin[i] * Math.sign(body.spin[3] || 1) - 40 * body.turning[i]) * this.tick;
      }
      const drag = this.thick + Math.min(30, Math.max(0, this.loose - 6) * 5) + SETTLE / (1 + dot(body.speed, body.speed)) + (body === this.held?.body ? PINCH : 0);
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
    this.collide(contacts);
    // Down the chains, then back up: they stretch far less this way.
    for (const joint of this.joints) this.hold(joint);
    for (let i = this.joints.length - 1; i >= 0; i--) this.hold(this.joints[i]);
    if (this.held) this.grip();

    for (const body of bodies) {
      body.speed = scale(sub(body.at, body.was), 1 / this.tick);
      if (!body.loose[0]) continue;
      const [a, b, c, d] = body.spin;
      const [x, y, z, w] = body.wasSpin;
      const k = (2 / this.tick) * (a * x + b * y + c * z + d * w < 0 ? -1 : 1);
      body.turning = [(-d * x + a * w - b * z + c * y) * k, (-d * y + a * z + b * w - c * x) * k, (-d * z - a * y + b * x + c * w) * k];
    }

    for (const { a, b, armA, armB, normal, speed } of contacts) {
      const slip = sub(b.speedAt(armB), a.speedAt(armA));
      const now = dot(slip, normal);
      // Pushing two charms apart must not send them flying, or they'd tremble where they touch.
      const target = speed < -4 ? -BOUNCE * speed : Math.max(0, speed);
      const ease = a.ease(armA, normal) + b.ease(armB, normal);
      const push = (target - now) / ease;
      if (push) {
        a.kick(armA, normal, -push);
        b.kick(armB, normal, push);
      }
      const across = add(slip, normal, -now);
      const sliding = length(across);
      if (sliding > 1e-4) {
        const along = scale(across, 1 / sliding);
        const rub = Math.min(sliding * FRICTION, 6) / (a.ease(armA, along) + b.ease(armB, along));
        a.kick(armA, along, rub);
        b.kick(armB, along, -rub);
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
      this.step();
    }
    const quick = this.bodies.some((body) => body.loose[0] && length(body.speed) + length(body.turning) * 1.5 > 0.4);
    // A charm that came to lie on another one is drawn to its own depth until it slides off.
    // If that takes too long, it may pass through until all are back. Any sooner, and it would get stuck again.
    const off = Math.max(...this.ropes.map(({ to, bed }) => (bed && to !== this.held?.body ? length(sub(to.at, bed)) : 0)));
    const lying = this.ropes.some(({ to, bed }) => bed && to !== this.held?.body && length(sub(to.at, bed)) > 1 && length(to.speed) < 4);
    this.stuck = Math.max(0, Math.min(this.held ? PATIENCE / 2 : PATIENCE, this.stuck + (lying ? seconds : -2 * seconds)));
    if (this.stuck === PATIENCE) this.through = new Set(this.pairs);
    this.free = this.stuck === PATIENCE || (this.free && off > 1);
    // Whatever still trembles after a while is brought to rest, so the page can stop drawing.
    this.loose = this.held ? 0 : this.loose + seconds;
    this.still = this.held || (this.loose < 10 && (quick || lying || this.free)) ? 0 : this.still + seconds;
  }

  // Where everything is, as one list of numbers: every body's place and spin, then every chain's angle on the ring.
  pose() {
    return [...this.bodies.flatMap(({ at, spin }) => [...at, ...spin]), ...this.ropes.map(({ slide }) => slide.angle)].map((n) => +n.toFixed(4));
  }

  // Puts everything there, at rest.
  take(pose: number[]) {
    this.bodies.forEach((body, i) => {
      const [x, y, z, ...spin] = pose.slice(i * 7, i * 7 + 7);
      body.at = [x, y, z];
      body.spin = spin as Quat;
    });
    this.ropes.forEach((rope, i) => {
      rope.slide.angle = pose[this.bodies.length * 7 + i];
      [rope.fromAt[0], rope.fromAt[1]] = onRing(rope.slide);
      rope.bed = rope.to.at;
    });
  }

  // Straight to where everything comes to rest.
  settle() {
    this.held = undefined;
    this.loose = 0;
    this.thick = 8;
    this.still = 0;
    for (let i = 0; i < 240 && this.still < 0.1; i++) this.run(1 / 60);
    this.thick = 0;
    for (const rope of this.ropes) rope.bed ??= rope.to.at;
  }
}
