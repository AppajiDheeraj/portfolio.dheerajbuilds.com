// Draws the keychain. The light is a photographer's tent, written as maths: bright cards on both sides
// and above, with a dark gap in the middle that gives round steel its black line.
import { Camera, Geometry, Mesh, Program, Renderer, Texture, Transform } from "ogl";
import { charms, clasp, EYE, ring, RING as WIRE } from "./charms";
import { PIN } from "./gate";
import type { Shape } from "./parts";
import { add, type Body, cross, dot, length, type Quat, scale, sub, turn, unturn, type Vec, type Rope, type World } from "./physics";

const DISTANCE = 70; // from the camera to the page
const PRESSED = 0.97; // how small a pressed charm gets, like the site's buttons
const RING = -2; // the ring's number in the shader, as the chains darken it where they touch
const FACE = { y: -3.7, size: 8.3 }; // where the picture sits on its charm, as in models/keychain.py

const vertex = `#version 300 es
in vec3 position, normal;
in vec2 surface;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec2 bend;
out vec3 world, facing, local;
out float shade;
flat out int material;
void main() {
  vec3 p = position;
  float down = max(0., -p.y - 1.6) / 8.5; // only the strap bends
  p.xz += bend * down * down;
  local = position;
  world = (modelMatrix * vec4(p, 1.)).xyz;
  vec2 slope = bend * down * (p.y < -1.6 ? 2. / 8.5 : 0.);
  facing = mat3(modelMatrix) * vec3(normal.x, normal.y + dot(slope, normal.xz), normal.z);
  shade = surface.x;
  material = int(surface.y + .5);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 world, facing, local;
in float shade;
flat in int material;
uniform vec3 cameraPosition;
uniform vec4 balls[BALLS]; // rough shapes of the charms, which shade each other
uniform float owner[BALLS];
uniform float self;
uniform vec3 touch[TOUCHES]; // where the chains and the eye hold the ring
uniform sampler2D picture;
out vec4 color;

// Color and roughness, in the order of MATERIALS in models/keychain.py. The first three are steel.
const int POLISHED = 0, SATIN = 1, BRUSHED = 2, CREAM = 3, KRAFT = 4, WEBBING = 5, PRINT = 6, CORD = 7, PICTURE = 8;
const vec4 look[9] = vec4[](
  vec4(.62, .597, .575, .13), vec4(.66, .637, .615, .26), vec4(.70, .675, .65, .48),
  vec4(.84, .77, .67, .42), vec4(.50, .28, .13, .8), vec4(.024, .024, .026, .85), vec4(.88, .88, .87, .6), vec4(.72, .03, .015, .55),
  vec4(1., 1., 1., .34)
);

float card(float at, float middle, float wide, float soft) {
  return smoothstep(-soft, soft, wide - abs(at - middle));
}

float light(vec3 d, float rough) {
  float soft = .035 + rough * .75;
  float side = atan(d.x, d.z);
  float level = 1. - smoothstep(.75 - soft, .75 + soft, abs(d.y));
  float walls = card(side, -.86, .64, soft) * mix(1.25, .75, smoothstep(.5, 1.5, -side)) + card(side, .92, .66, soft) * mix(.98, .55, smoothstep(.5, 1.6, side));
  float sky = smoothstep(.62 - soft, .62 + soft, d.y) * 1.7;
  return .16 + .10 * d.y + walls * level + sky;
}

float glow(vec3 n) { // the same tent, blurred completely
  return .62 + .34 * n.y + .22 * n.z - .10 * n.x;
}

float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1, 0), vec2(12.99, 78.23)), dot(i + vec2(0, 1), vec2(12.99, 78.23)), dot(i + vec2(1, 1), vec2(12.99, 78.23)))) * 43758.5);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}

vec3 tone(vec3 c) { // Khronos PBR Neutral: keeps colors true
  float x = min(c.r, min(c.g, c.b));
  c -= x < .08 ? x - 6.25 * x * x : .04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < .76) return c;
  float squeezed = 1. - .0576 / (peak + .24 - .76);
  c *= squeezed / peak;
  return mix(vec3(squeezed), c, 1. / (.15 * (peak - squeezed) + 1.));
}

void main() {
  vec3 n = normalize(facing);
  vec3 eye = normalize(cameraPosition - world);
  vec3 base = look[material].rgb;
  float rough = look[material].a;
  float open = shade;
  float fine = 1. - smoothstep(.02, .06, fwidth(local.y)); // no fine patterns where they would flicker

  if (material == BRUSHED) { // brushed steel
    float line = grain(vec2(local.x * 1.3, local.y * 34.)) + grain(vec2(local.x * 2.1, local.y * 71.)) - 1.;
    n = normalize(n + vec3(0., line * .035, 0.) * (.35 + .65 * fine));
    base *= 1. + line * .06;
  } else if (material == WEBBING) { // woven strap
    vec2 thread = vec2(local.x * 11., local.y * 11.);
    float weave = sin(thread.x * 6.283) * .5 + sin(thread.y * 6.283 + step(.5, fract(thread.x * .5)) * 3.1416) * .5;
    float edge = smoothstep(1., 1.04, abs(local.x)) - smoothstep(1.06, 1.10, abs(local.x));
    base *= 1. + weave * .8 * fine + edge * .8;
  } else if (material == KRAFT) { // cardboard sleeve
    base *= .93 + .14 * grain(local.xy * vec2(9., 26.));
  } else if (material == PICTURE) {
    vec2 at = (local.xy - vec2(0., FACE_Y)) / FACE_SIZE + .5;
    base = pow(texture(picture, vec2(at.x, 1. - at.y)).rgb, vec3(2.2));
    base = mix(vec3(.045, .04, .04), base, smoothstep(-.75, -.45, local.z)); // a plain dark back
  }

  // Charms close by block some of the light.
  float near = 1.;
  for (int i = 0; i < BALLS; i++) {
    if (owner[i] == self) continue;
    vec3 to = balls[i].xyz - world;
    float far = length(to);
    float r = balls[i].w;
    float hidden = clamp(dot(n, to / far) * .5 + .5, 0., 1.) * min(1., r * r / (far * far));
    near *= 1. - hidden * .8;
  }
  if (self == RING_SELF)
    for (int i = 0; i < TOUCHES; i++) {
      vec3 to = touch[i] - world;
      near *= 1. - .7 * exp(-dot(to, to) * 5.);
    }
  open *= near;

  vec3 bounce = reflect(-eye, n);
  float edge = pow(1. - max(dot(n, eye), 0.), 5.);
  float mirrored = light(bounce, rough);
  vec3 c;
  if (material <= BRUSHED) {
    c = mirrored * mix(base, vec3(1.), edge * .5) * mix(.3, 1., open);
  } else if (material == PICTURE) { // it was drawn with its own light, so this only adds a little
    c = base * mix(.35, 1., open) * mix(1., glow(n) / .84, .7) + mirrored * (.018 + .3 * edge) * open;
  } else {
    c = base * glow(n) * mix(.38, 1.08, open) + mirrored * (.04 + .5 * edge * (1. - rough)) * open;
  }
  if (material == WEBBING) c += .10 * pow(1. - max(dot(n, eye), 0.), 2.) * open; // fibers catch light at the edges
  if (material != PICTURE) c = tone(c);
  color = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;

// The charms' soft shadow on the page behind them.
const shadowFragment = `#version 300 es
precision highp float;
in vec3 world;
uniform vec4 balls[BALLS];
uniform float strength;
out vec4 color;
void main() {
  float lit = 1.;
  for (int i = 0; i < BALLS; i++) {
    float lift = balls[i].z + 3.; // from the page: further away is softer, fainter and lower
    vec2 d = (world.xy - balls[i].xy - vec2(.12, -.3) * lift) / (balls[i].w + .5 + .2 * lift);
    lit *= 1. - (.43 - .03 * lift) * exp(-dot(d, d) * 1.7);
  }
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) / 255.;
  color = vec4(0., 0., 0., (1. - lit) * strength + dither - .5 / 255.);
}`;
const shadowVertex = `#version 300 es
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 world;
void main() {
  world = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`;

// OGL waits for its shaders, which freezes the page for about a third of a second on a first visit.
// This one only starts them, and lets OGL look once they are done.
class PatientProgram extends Program {
  setShaders({ vertex, fragment }: { vertex: string; fragment: string }) {
    const { gl } = this;
    gl.shaderSource(this.vertexShader, vertex);
    gl.shaderSource(this.fragmentShader, fragment);
    gl.compileShader(this.vertexShader);
    gl.compileShader(this.fragmentShader);
    gl.linkProgram(this.program);
  }

  async ready() {
    const { gl } = this;
    const status = gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR;
    // A timer, as animation frames don't come in a background tab.
    while (status && !gl.getProgramParameter(this.program, status)) await new Promise((done) => setTimeout(done, 10));
    super.setShaders({ vertex: "", fragment: "" }); // nothing new to compile: it only reads what's there
    if (!this.attributeLocations) throw new Error("The shaders don't work here");
  }
}

export class Scene {
  private renderer: Renderer;
  private camera: Camera;
  private root = new Transform();
  private places: (() => void)[] = []; // put every part where the physics says
  private geometry: Record<string, Geometry> = {};
  private program: PatientProgram;
  private shadow: PatientProgram;
  private wall: Mesh;
  private outline: { body: Body; at: Vec; r: number; owner: number }[] = [];
  private bend: Vec = [0, 0, 0];
  private world: World;
  unit = 1; // CSS pixels per unit
  gate = 0; // how far the clasp's gate is open, in radians
  pressed?: Body; // the charm a click is about to open
  private seconds = 0; // since the last drawing

  constructor(canvas: HTMLCanvasElement, world: World, shapes: Record<string, Shape>, picture: ImageBitmap) {
    this.world = world;
    this.renderer = new Renderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!this.renderer.isWebgl2) throw new Error("The shaders need WebGL 2");
    const { gl } = this.renderer;
    gl.clearColor(0, 0, 0, 0);
    this.camera = new Camera(gl, { near: 40, far: 110 });

    charms.forEach(({ body, shade }, owner) => {
      for (const { at, r } of shade) this.outline.push({ body, at: sub(at, body.centre), r, owner });
    });
    const define = (source: string) =>
      source
        .replaceAll("BALLS", `${this.outline.length}`)
        .replaceAll("TOUCHES", `${charms.length + 1}`)
        .replaceAll("RING_SELF", RING.toFixed(1))
        .replaceAll("FACE_Y", FACE.y.toFixed(3))
        .replaceAll("FACE_SIZE", FACE.size.toFixed(3));
    const balls = { value: this.outline.map(() => [0, 0, 0, 1]) };
    this.program = new PatientProgram(gl, {
      vertex,
      fragment: define(fragment),
      cullFace: false as any,
      uniforms: {
        balls,
        owner: { value: this.outline.map((ball) => ball.owner) },
        self: { value: -1 },
        touch: { value: Array(charms.length + 1).fill([0, 0, 0]) },
        bend: { value: [0, 0] },
        picture: { value: new Texture(gl, { image: picture as any, flipY: false, premultiplyAlpha: false, anisotropy: 4 }) },
      },
    });
    this.shadow = new PatientProgram(gl, { vertex: shadowVertex, fragment: define(shadowFragment), transparent: true, depthTest: false, depthWrite: false, uniforms: { balls, strength: { value: 1 } } });

    this.wall = new Mesh(gl, {
      geometry: new Geometry(gl, { position: { size: 3, data: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]) } }),
      program: this.shadow,
      mode: gl.TRIANGLE_STRIP,
      frustumCulled: false,
    });
    this.wall.setParent(this.root);

    for (const [name, { position, normal, surface, index }] of Object.entries(shapes))
      this.geometry[name] = new Geometry(gl, { position: { size: 3, data: position }, normal: { size: 3, data: normal }, surface: { size: 2, data: surface }, index: { data: index } });

    const solid = (name: string, body: Body, self: number) => {
      let size = 1; // it shrinks towards where it hangs, so its chain stays on
      this.add(name, self, (mesh) => {
        size += ((body === this.pressed ? PRESSED : 1) - size) * (1 - Math.exp(-this.seconds * 30));
        put(mesh, body.point([0, 0, 0]), body.spin, size);
      });
    };
    solid("clasp", clasp, -1);
    this.add("gate", -1, (mesh) => {
      const [c, s] = [Math.cos(this.gate), Math.sin(this.gate)];
      const [x, y, z] = [[c, -s, 0], [s, c, 0], [0, 0, 1]].map((axis) => turn(clasp.spin, axis as Vec));
      basis(mesh, add(add(clasp.point(PIN), x, -PIN[0]), y, -PIN[1]), x, y, z);
    });
    solid("ring", ring, RING);
    // The eye turns with the ring, so the ring's wire goes straight through it.
    this.add("eye", -1, (mesh) => {
      const up = turn(clasp.spin, [0, 1, 0]);
      const x = across(world.along(world.eye), up);
      basis(mesh, clasp.point(EYE), x, up, cross(x, up));
    });
    charms.forEach(({ name, body, kind, links }, owner) => {
      solid(name, body, owner);
      const rope = world.ropes[owner];
      if (kind === "beads") {
        rope.nodes.forEach((bead, i) =>
          this.add("bead", -1, (mesh) => {
            const [before, after] = [links - 1, 1].map((k) => rope.nodes[(i + k) % links].at);
            const y = unit(sub(before, after));
            const x = across([1, 0, 0], y);
            basis(mesh, bead.at, x, y, cross(x, y));
          }),
        );
      } else if (kind === "cord") {
        // Two strands, from round the ring to the eyelet. Cord stretches a little from its length of 0.42.
        const piece = (path: (cord: Cord, step: number) => Vec, a: number, b: number) =>
          this.add("cord", -1, (mesh) => {
            const [from, to] = [path(this.cord!, a), path(this.cord!, b)];
            const y = unit(sub(from, to));
            const x = across(this.cord!.wire, y);
            basis(mesh, scale(add(from, to), 0.5), x, y, cross(x, y), length(sub(to, from)) / 0.36);
          });
        const over = 8, down = 9;
        for (let i = 0; i < over; i++) piece(overRing, (i / over) * Math.PI, ((i + 1) / over) * Math.PI);
        for (const side of [-1, 1]) for (let i = 0; i < down; i++) piece((cord, t) => strand(cord, t, side), i / down, (i + 1) / down);
        this.places.push(() => (this.cord = cordOf(world, rope))); // before its pieces are placed again
        this.places.unshift(this.places.pop()!);
        this.add("crimp", -1, (mesh) => {
          const [a, b] = [curve(this.cord!.points, 0.42), curve(this.cord!.points, 0.7)];
          const y = unit(sub(a, b));
          const x = across(this.cord!.wire, y);
          basis(mesh, scale(add(a, b), 0.5), x, y, cross(x, y));
        });
      } else {
        const [first, rest] = kind === "chain" ? ["hoop", "link"] : ["finehoop", "fine"];
        let chain: Frame[] = [];
        let twist = 0;
        for (let i = 0; i < links; i++)
          this.add(i ? rest : first, -1, (mesh) => {
            if (!i) [chain, twist] = framesOf(world, rope, twist);
            const { at, x, y, z } = chain[i];
            basis(mesh, at, x, y, z);
          });
      }
    });
  }
  private cord?: Cord;

  // Wait for this before drawing.
  ready() {
    return Promise.all([this.program.ready(), this.shadow.ready()]);
  }

  private add(name: string, self: number, place: (mesh: Mesh) => void) {
    const mesh = new Mesh(this.renderer.gl, { geometry: this.geometry[name], program: this.program, frustumCulled: false });
    mesh.matrixAutoUpdate = false;
    mesh.setParent(this.root);
    const bend = [0, 0];
    mesh.onBeforeRender(() => {
      this.program.uniforms.self.value = self;
      this.program.uniforms.bend.value = bend;
    });
    this.places.push(() => place(mesh));
    if (name === "strap") this.strap = bend;
  }
  private strap: number[] = [0, 0];

  // Lines the scene up with the page: `x, y` is the clasp's origin in CSS pixels, `unit` the size of one unit.
  resize(width: number, height: number, x: number, y: number, unit: number, dark: boolean) {
    this.unit = unit;
    // Sharp enough for steel edges, without filling memory on big screens.
    this.renderer.dpr = Math.min(devicePixelRatio, 2, Math.sqrt(4.4e6 / (width * height)));
    this.renderer.setSize(width, height);
    const fov = (2 * Math.atan(height / unit / 2 / DISTANCE) * 180) / Math.PI;
    this.camera.perspective({ fov, aspect: width / height });
    this.camera.position.set((width / 2 - x) / unit, (y - height / 2) / unit, DISTANCE);
    this.shadow.uniforms.strength.value = dark ? 0.55 : 0.5;
  }

  // From the page to the scene: where a ray through a pixel starts, and its direction.
  ray(x: number, y: number, width: number, height: number): [Vec, Vec] {
    const from = [...this.camera.position] as Vec;
    const to: Vec = [from[0] + (x - width / 2) / this.unit, from[1] - (y - height / 2) / this.unit, 0];
    const d = sub(to, from);
    return [from, scale(d, 1 / length(d))];
  }

  project(p: Vec, width: number, height: number) {
    const [cx, cy] = this.camera.position;
    const k = (DISTANCE / (DISTANCE - p[2])) * this.unit;
    return { x: width / 2 + (p[0] - cx) * k, y: height / 2 - (p[1] - cy) * k, k };
  }

  draw(seconds: number) {
    this.seconds = seconds;
    this.outline.forEach(({ body, at, r }, i) => {
      const p = add(body.at, turn(body.spin, at));
      this.program.uniforms.balls.value[i] = [...p, r];
    });
    this.program.uniforms.touch.value = [...this.world.ropes.map(({ place }) => ring.point(place.at)), clasp.point(EYE)];

    // The shadow only covers the charms and as far as it fades, as every pixel of it takes work.
    const balls = this.program.uniforms.balls.value as number[][];
    const edge = (k: 0 | 1, side: 1 | -1) => side * Math.max(...balls.map((ball) => side * ball[k] + (ball[3] + 1.8) * 2 + 2));
    this.wall.position.set(edge(0, -1), edge(1, -1), -3);
    this.wall.scale.set(edge(0, 1) - edge(0, -1), edge(1, 1) - edge(1, -1), 1);

    // The strap trails behind its clip.
    const body = charms[4].body;
    const { spin } = body;
    const lag = unturn(spin, add(scale(body.speed, -0.045), scale(cross(body.turning, turn(spin, [0, -4, 0])), -0.05)));
    const ease = 1 - Math.exp(-seconds * 9);
    const free = this.world.held?.body === body ? 0 : 1; // but not from under your finger
    this.bend = add(this.bend, sub([clamp(lag[0], 0.7) * free, 0, clamp(lag[2], 2.4) * free], this.bend), ease);
    this.strap[0] = this.bend[0];
    this.strap[1] = this.bend[2];

    for (const place of this.places) place();
    this.renderer.render({ scene: this.root, camera: this.camera, sort: false });
  }
}

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));

function basis(mesh: Mesh, at: Vec, x: Vec, y: Vec, z: Vec, stretch = 1) {
  mesh.matrix.set(x[0], x[1], x[2], 0, y[0] * stretch, y[1] * stretch, y[2] * stretch, 0, z[0], z[1], z[2], 0, at[0], at[1], at[2], 1);
  mesh.worldMatrixNeedsUpdate = true;
}

function put(mesh: Mesh, at: Vec, spin: Quat, size: number) {
  basis(mesh, at, turn(spin, [size, 0, 0]), turn(spin, [0, size, 0]), turn(spin, [0, 0, size]));
}

const unit = (v: Vec) => scale(v, 1 / (length(v) || 1));

// The part of `v` that is square to `y`, one unit long.
function across(v: Vec, y: Vec): Vec {
  const left = sub(v, scale(y, dot(v, y)));
  if (length(left) > 0.05) return unit(left);
  const other: Vec = Math.abs(y[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0];
  return unit(sub(other, scale(y, dot(other, y))));
}

// Where each link of a chain is, and which way it is turned. The first one goes through the ring, each next one is
// a quarter turn further, and the last one goes through the charm's eyelet. The links share what twist is left.
type Frame = { at: Vec; x: Vec; y: Vec; z: Vec };
function framesOf(world: World, { place, nodes, to }: Rope, was: number): [Frame[], number] {
  const wire = world.along(place);
  const from = ring.point(place.at);
  const down = sub(nodes[0].at, from);
  // A hoop rests on the far side of the wire.
  const points = [add(from, unit(sub(down, scale(wire, dot(down, wire)))), -WIRE.wire), ...nodes.map((node) => node.at), to.point([0, 0, 0])];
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
function curve(points: Vec[], t: number): Vec {
  const place = Math.min(0.99999, Math.max(0, t)) * (points.length - 1);
  const i = Math.floor(place);
  const f = place - i;
  const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
  return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f ** 3)) as Vec;
}

// The cord: its middle line, the way the ring's wire runs through its top, and the way through the eyelet at its end.
type Cord = { points: Vec[]; wire: Vec; pull: Vec; eyelet: Vec };
const THICK = 0.155; // half the cord
function cordOf(world: World, { place, nodes, to }: Rope): Cord {
  const wire = world.along(place);
  const from = ring.point(place.at);
  const down = sub(nodes[0].at, from);
  const eyelet = turn(to.spin, [0, 0, 1]);
  return { points: [from, ...nodes.map((node) => node.at), to.point([0, 0, 0])], wire, pull: unit(sub(down, scale(wire, dot(down, wire)))), eyelet };
}

const smooth = (from: number, to: number, t: number) => {
  const f = clamp((t - from) / (to - from) - 0.5, 0.5) + 0.5;
  return f * f * (3 - 2 * f);
};

// One of its two strands, t from the ring (0) to the eyelet (1). They pass the wire on both sides, open up into a loop,
// meet in the crimp, and pass the eyelet on both sides.
function strand({ points, wire, eyelet, pull }: Cord, t: number, side: number): Vec {
  const at = curve(points, t);
  if (!t) return add(at, cross(wire, pull), side * (WIRE.wire + THICK));
  const y = unit(sub(curve(points, t - 0.02), curve(points, t + 0.02)));
  const round = across(cross(wire, y), y); // off the wire
  const flat = across(wire, y); // the loops face the viewer
  const through = across(eyelet, y);
  const top = (WIRE.wire + THICK) * (1 - smooth(0.02, 0.22, t));
  const end = 0.2 * smooth(0.86, 1, t);
  const open = 0.13 + 0.16 * Math.sin(Math.PI * Math.min(1, t / 0.4)) + 0.1 * Math.sin(Math.PI * Math.max(0, (t - 0.72) / 0.28)); // tight in the crimp
  return add(add(add(at, round, -side * top), flat, side * open * smooth(0, 0.15, t) * (1 - 0.6 * smooth(0.9, 1, t))), through, side * end);
}

// The part of the cord that goes over the ring's wire, from one strand (0) to the other (π).
function overRing({ points, wire, pull }: Cord, angle: number): Vec {
  const r = WIRE.wire + THICK;
  return add(add(points[0], cross(wire, pull), r * Math.cos(angle)), pull, -r * Math.sin(angle));
}
