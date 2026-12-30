// The keychain's physics: solid bodies held together by joints, solved in many small steps
// ("Detailed Rigid Body Simulation with Extended Position Based Dynamics", Müller et al. 2020).
//
// Distances are in the models' units: the clasp's loop is 7.8 tall. Y is up, Z is towards the viewer.
export type Vec = [number, number, number];
export type Quat = [number, number, number, number];
type Ball = { at: Vec; r: number };

const STEP = 1 / 720; // seconds
const GRAVITY = 105;
const BOUNCE = 0.3;
const FRICTION = 0.25;
const GRIP = 2600; // the strongest pull of a hand, about eight times the face's weight

export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const turn = ([x, y, z, w]: Quat, v: Vec): Vec => {
  const t = scale(cross([x, y, z], v), 2);
  return add(add(v, t, w), cross([x, y, z], t));
};
const unturn = ([x, y, z, w]: Quat, v: Vec) => turn([-x, -y, -z, w], v);

export class Body {
  at: Vec = [0, 0, 0];
  spin: Quat = [0, 0, 0, 1]; // which way it faces
  speed: Vec = [0, 0, 0];
  turning: Vec = [0, 0, 0]; // radians per second around each axis
  was: Vec = [0, 0, 0];
  wasSpin: Quat = [0, 0, 0, 1];
  light: number; // 1 / mass
  loose: Vec; // 1 / how hard it is to turn, around its own axes
  weight = 1; // 0 floats
  balls: Ball[]; // its shape, for crashes
  reach: number;
  centre: Vec; // of mass, from the point it hangs from
  metal: boolean;
  home?: { x: number; z: number; yaw: number; pull: number };

  constructor(mass: number, size: Vec = [0, 0, 0], centre: Vec = [0, 0, 0], balls: Ball[] = [], metal = false) {
    this.light = 1 / mass;
    // As hard to turn as a box of this size.
    const box = (a: number, b: number) => (a || b ? 12 / (mass * (a * a + b * b)) : 0);
    this.loose = [box(size[1], size[2]), box(size[0], size[2]), box(size[0], size[1])];
    this.centre = centre;
    this.balls = balls.map(({ at, r }) => ({ at: sub(at, centre), r }));
    this.reach = Math.max(0, ...this.balls.map(({ at, r }) => length(at) + r));
    this.metal = metal;
  }

  // A point given from where it hangs, in the world.
  point(local: Vec) {
    return add(this.at, turn(this.spin, sub(local, this.centre)));
  }

  speedAt(arm: Vec) {
    return add(this.speed, cross(this.turning, arm));
  }

  ease(arm: Vec, along: Vec) {
    const c = unturn(this.spin, cross(arm, along));
    return this.light + c[0] * c[0] * this.loose[0] + c[1] * c[1] * this.loose[1] + c[2] * c[2] * this.loose[2];
  }

  swivel(torque: Vec) {
    const c = unturn(this.spin, torque);
    return turn(this.spin, [c[0] * this.loose[0], c[1] * this.loose[1], c[2] * this.loose[2]]);
  }

  rotate([x, y, z]: Vec, k = 0.5) {
    const [a, b, c, d] = this.spin;
    const q = [a + k * (x * d + y * c - z * b), b + k * (y * d + z * a - x * c), c + k * (z * d + x * b - y * a), d - k * (x * a + y * b + z * c)];
    const n = Math.hypot(...q);
    this.spin = q.map((v) => v / n) as Quat;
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
export type Rope = { nodes: Body[]; from: Body; fromAt: Vec; to: Body };
export type Hit = { at: Vec; normal: Vec; speed: number };

export class World {
  bodies: Body[] = [];
  joints: Joint[] = [];
  ropes: Rope[] = [];
  hits: Hit[] = []; // steel on steel since the last frame, for sparks
  held?: { body: Body; on: Vec; to: Vec };
  anchor: Body; // the clasp: springs back to where it belongs
  still = 0; // seconds since anything moved
  private hanging = 0;
  private stiffness = 1;

  constructor(anchor: Body) {
    this.anchor = anchor;
    anchor.weight = 0;
    this.bodies.push(anchor);
  }

  join(a: Body, onA: Vec, b: Body, onB: Vec, max = 0, min = 0) {
    this.joints.push({ a, b, onA, onB, max, min });
  }

  // Hangs `to` from a point of `from` on a chain of `count` links.
  // `to` starts where it is, with the chain in a straight line.
  hang(from: Body, fromAt: Vec, to: Body, count: number, link: number, mass: number) {
    const nodes: Body[] = [];
    let last = from;
    let on = fromAt;
    const top = from.point(fromAt);
    const whole = sub(to.point([0, 0, 0]), top);
    for (let i = 1; i < count; i++) {
      const node = new Body(mass, undefined, undefined, [{ at: [0, 0, 0], r: 0.3 }], true);
      node.at = add(top, whole, i / count);
      this.join(last, on, node, [0, 0, 0], link, link * 0.55);
      nodes.push(node);
      last = node;
      on = [0, 0, 0];
    }
    this.join(last, on, to, [0, 0, 0], link, link * 0.55);
    this.bodies.push(...nodes, to);
    this.ropes.push({ nodes, from, fromAt, to });
  }

  private hold({ a, b, onA, onB, max, min }: Joint) {
    const armA = turn(a.spin, sub(onA, a.centre));
    const armB = turn(b.spin, sub(onB, b.centre));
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
    const { body, on, to } = this.held;
    const arm = turn(body.spin, sub(on, body.centre));
    const gap = sub(to, add(body.at, arm));
    const distance = length(gap);
    if (distance < 1e-6) return;
    const along = scale(gap, 1 / distance);
    body.shift(arm, along, Math.min((distance * 0.12) / body.ease(arm, along), GRIP * STEP * STEP));
  }

  private collide(contacts: Contact[]) {
    const { bodies } = this;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (!a.reach || !b.reach || (!a.loose[0] && !b.loose[0])) continue; // links ignore each other
        const reach = a.reach + b.reach;
        if (Math.abs(a.at[0] - b.at[0]) > reach || Math.abs(a.at[1] - b.at[1]) > reach || Math.abs(a.at[2] - b.at[2]) > reach) continue;
        if (this.touching(a, b)) continue;
        for (const ballA of a.balls) {
          const middleA = add(a.at, turn(a.spin, ballA.at));
          for (const ballB of b.balls) {
            const armB = turn(b.spin, ballB.at);
            const gap = sub(add(b.at, armB), middleA);
            const room = ballA.r + ballB.r;
            const far = dot(gap, gap);
            if (far >= room * room || far < 1e-9) continue;
            const distance = Math.sqrt(far);
            const normal = scale(gap, 1 / distance);
            const armA = add(sub(middleA, a.at), normal, ballA.r);
            const touchB = add(armB, normal, -ballB.r);
            const push = ((room - distance) * 0.6) / (a.ease(armA, normal) + b.ease(touchB, normal));
            const speed = dot(sub(b.speedAt(touchB), a.speedAt(armA)), normal);
            a.shift(armA, normal, -push);
            b.shift(touchB, normal, push);
            contacts.push({ a, b, armA, armB: touchB, normal, speed });
          }
        }
      }
    }
  }

  // Joined pieces overlap by design, like links in a chain. So do a chain and what it hangs from.
  private joined = new Map<Body, Set<Body>>();
  private touching(a: Body, b: Body) {
    return this.joined.get(a)?.has(b);
  }

  // Call once everything is hung.
  ready() {
    this.hanging = this.bodies.reduce((sum, body) => sum + body.weight / body.light, 0);
    const pair = (a: Body, b: Body) => {
      for (const [p, q] of [[a, b], [b, a]]) this.joined.set(p, (this.joined.get(p) ?? new Set()).add(q));
    };
    for (const { a, b } of this.joints) pair(a, b);
    for (const { nodes, from, to } of this.ropes) {
      nodes.slice(0, 2).forEach((node) => pair(node, from));
      nodes.slice(-2).forEach((node) => pair(node, to));
    }
  }

  private step() {
    const { bodies, anchor } = this;
    const calm = Math.exp(-0.75 * STEP);
    const calmTurn = Math.exp(-1.8 * STEP);
    for (const body of bodies) {
      body.speed[1] -= GRAVITY * body.weight * STEP;
      if (body.home) {
        const { x, z, yaw, pull } = body.home;
        body.speed[0] += (x - body.at[0]) * pull * STEP;
        body.speed[2] += (z - body.at[2]) * pull * 2.2 * STEP;
        // The chain untwists, so it ends up facing forward again.
        const front = turn(body.spin, [0, 0, 1]);
        const off = Math.sin((Math.atan2(front[0], front[2]) - yaw) / 2);
        body.turning[1] += (-34 * off - 0.9 * body.turning[1]) * STEP;
      }
      if (body === anchor) {
        const spring = 330 * this.stiffness;
        const drag = 2 * 0.55 * Math.sqrt(spring);
        const free = this.held?.body === anchor;
        const up = GRAVITY * this.hanging * body.light;
        for (const i of [0, 1, 2]) {
          if (!free) body.speed[i] += (spring * (body.centre[i] - body.at[i]) - drag * body.speed[i] + (i === 1 ? up : 0)) * STEP;
          body.turning[i] += (-420 * 2 * body.spin[i] * Math.sign(body.spin[3] || 1) - 24 * body.turning[i]) * STEP;
        }
      }
      body.speed = scale(body.speed, calm);
      body.turning = scale(body.turning, calmTurn);
      body.was = body.at;
      body.wasSpin = body.spin;
      body.at = add(body.at, body.speed, STEP);
      if (body.loose[0]) body.rotate(body.turning, 0.5 * STEP);
    }

    const contacts: Contact[] = [];
    if (this.held) this.grip();
    this.collide(contacts);
    // Down the chains, then back up: they stretch far less this way.
    for (const joint of this.joints) this.hold(joint);
    for (let i = this.joints.length - 1; i >= 0; i--) this.hold(this.joints[i]);

    for (const body of bodies) {
      body.speed = scale(sub(body.at, body.was), 1 / STEP);
      if (!body.loose[0]) continue;
      const [a, b, c, d] = body.spin;
      const [x, y, z, w] = body.wasSpin;
      const k = (2 / STEP) * (a * x + b * y + c * z + d * w < 0 ? -1 : 1);
      body.turning = [(-d * x + a * w - b * z + c * y) * k, (-d * y + a * z + b * w - c * x) * k, (-d * z - a * y + b * x + c * w) * k];
    }

    for (const { a, b, armA, armB, normal, speed } of contacts) {
      const slip = sub(b.speedAt(armB), a.speedAt(armA));
      const now = dot(slip, normal);
      const target = speed < -4 ? -BOUNCE * speed : 0;
      const ease = a.ease(armA, normal) + b.ease(armB, normal);
      const push = Math.max(0, target - now) / ease;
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
      if (speed < -16 && a.metal && b.metal) this.hits.push({ at: add(a.at, armA), normal, speed: -speed });
    }
  }

  private spare = 0;
  run(seconds: number) {
    // After a pull the clasp drifts back gently, then holds firm.
    this.stiffness = this.held?.body === this.anchor ? 0.25 : Math.min(1, this.stiffness + seconds * 0.6);
    this.spare += seconds;
    for (; this.spare >= STEP; this.spare -= STEP) this.step();
    const quick = this.bodies.some((body) => body.loose[0] && length(body.speed) + length(body.turning) * 1.5 > 0.22);
    this.still = quick || this.held ? 0 : this.still + seconds;
  }
}
