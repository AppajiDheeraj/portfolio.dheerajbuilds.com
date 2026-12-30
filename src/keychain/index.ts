// Brings the keychain to life: loads it, runs the physics while something moves, and lets you
// pick the charms up. A quick click on a charm opens its link; holding or dragging it never does.
import { charms, clasp, hang, ring } from "./charms";
import { Gate, PIN } from "./gate";
import { loadParts } from "./parts";
import { hit } from "./pick";
import { add, type Body, dot, length, scale, sub, turn, unturn, type Vec } from "./physics";
import { Scene } from "./scene";

const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const canvas = stage.querySelector("canvas")!;
const area = canvas.parentElement!;
const slot = stage.querySelector<HTMLElement>("[data-slot]")!; // the space the clasp fills, between the 4s
const links = new Map([...document.querySelectorAll<HTMLElement>("[data-charm]")].map((link) => [link.dataset.charm!, link]));
const page = document.querySelector("main")!; // its data-keychain is "loading", then "ready". Without one, the page is a plain 404 with text links
const SNAP = 0.12; // how much the clasp shakes when its gate falls shut
const FRONT = 3.5; // how close a held charm comes, to pass in front of the others
type Spot = { clientX: number; clientY: number };
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
let calm = lessMotion.matches; // kept, as Chrome skips the change event if this is read every frame

// Without the 3D, everything here stops for good.
const over = new AbortController();
const { signal } = over;
const fail = () => {
  over.abort();
  delete page.dataset.keychain;
};

async function start() {
  const [shapes, picture] = await Promise.all([
    loadParts("/404/keychain.bin"),
    fetch("/404/face.webp").then((file) => file.blob()).then(createImageBitmap),
  ]);
  const world = hang(JSON.parse(stage.dataset.rest));
  const scene = new Scene(canvas, world, shapes, picture);
  canvas.addEventListener("webglcontextlost", fail, { signal });
  await scene.ready();
  if (signal.aborted || !page.dataset.keychain) return; // too late: the page gave up waiting, and must not jump
  calm = lessMotion.matches; // it may have changed while loading
  if (!calm) for (const body of world.bodies) body.speed = [9, 0, 0]; // a gentle swing says it's real
  const gate = new Gate();
  let width = 0, height = 0, left = 0, frame = 0, last = 0;

  // The clasp's loop is as tall as the 4s, so everything is measured against the slot.
  const layout = () => {
    if (signal.aborted) return;
    const box = area.getBoundingClientRect();
    const gap = slot.getBoundingClientRect();
    [width, height] = [box.width, box.height];
    left = box.left - page.getBoundingClientRect().left;
    const unit = gap.height / 7.8;
    scene.resize(width, height, gap.left - box.left + gap.width / 2, gap.top - box.top + 2.525 * unit, unit, dark());
    if (hand && world.held) {
      aim(); // the page moved under the pointer
      hand.path = [];
    }
    wake();
  };
  const dark = () => getComputedStyle(stage).colorScheme === "dark" || (getComputedStyle(stage).colorScheme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);

  const draw = (now: number) => {
    const seconds = Math.min(0.1, (now - last) / 1000); // a slow phone still gets the right speed
    last = now;
    if (!calm) {
      clasp.turning[2] += gate.run(seconds) * SNAP; // you feel it close
      world.run(seconds);
    }
    scene.gate = gate.angle;
    scene.pressed = !calm && hand && !hand.moved && linkOf(hand.body) ? hand.body : undefined;
    hover();
    scene.draw(seconds);
    labels();
    // Nothing is drawn while nothing moves.
    frame = !calm && (world.still < 0.5 || gate.moving) ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  const rayTo = ({ clientX, clientY }: Spot) => {
    const box = area.getBoundingClientRect();
    return scene.ray(clientX - box.left, clientY - box.top, width, height);
  };
  // Which part is under the pointer, and where on it: halfway through, as if between two fingers.
  const solids = [...charms.map(({ name, body }) => ({ name, body })), { name: "clasp", body: clasp }, { name: "ring", body: ring }];
  const pick = (spot: Spot) => {
    const [from, along] = rayTo(spot);
    let best: { body: Body; at: Vec } | undefined;
    let nearest = Infinity;
    for (const { name, body } of solids) {
      const far = hit(body, shapes[name], from, along);
      if (far >= nearest) continue;
      const middle = dot(sub(body.at, from), along);
      [nearest, best] = [far, { body, at: add(from, along, Math.abs(middle - far) < 2 ? middle : far) }];
    }
    // How far along the line each ball of a part is, and how far the line misses it.
    const balls = (body: Body) =>
      body.balls.map(({ r }, i) => {
        const to = sub(add(body.at, body.ballArms()[i]), from);
        const middle = dot(to, along);
        return { body, middle, miss: length(sub(to, scale(along, middle))) - r };
      });
    // The X is hollow, but its middle is still the X.
    for (const { body, middle, miss } of balls(charms.find(({ name }) => name === "x")!.body))
      if (miss < 0 && middle < nearest) [nearest, best] = [middle, { body, at: add(from, along, middle) }];
    if (best) return best;
    // Then a little around them, as they have gaps and fingers aren't exact. Of those right under the pointer, the front one.
    const [near] = solids
      .flatMap(({ body }) => balls(body))
      .filter(({ miss }) => miss < 0.6)
      .sort((a, b) => Math.max(a.miss, 0) - Math.max(b.miss, 0) || a.middle - b.middle);
    return near && { body: near.body, at: add(from, along, near.middle) };
  };
  // Is it the gate? It is thin, so a little beside it counts too.
  const onGate = ({ body, at }: { body: Body; at: Vec }) => {
    if (calm || body !== clasp) return false;
    const [x, y] = sub(unturn(clasp.spin, sub(at, clasp.at)), sub(PIN, clasp.centre));
    return Math.abs(x) < 1 && y > -0.4 && y < 2;
  };
  const linkOf = (body?: Body) => links.get(charms.find((charm) => charm.body === body)?.name ?? "");

  // Keeps each link's name and focus ring on its charm.
  const rings = charms.filter(({ name }) => links.has(name)).map(({ name, body }) => {
    const middle = scale(body.balls.reduce<Vec>((sum, ball) => add(sum, ball.at), [0, 0, 0]), 1 / body.balls.length);
    return { link: links.get(name)!, body, middle, reach: Math.max(...body.balls.map((ball) => length(sub(ball.at, middle)) + ball.r)) };
  });
  const labels = () => {
    for (const { link, body, middle, reach } of rings) {
      const at = scene.project(add(body.at, turn(body.spin, middle)), width, height);
      const size = reach * at.k;
      link.style.setProperty("--at", `${(left + at.x - size).toFixed(1)}px ${(at.y - size).toFixed(1)}px`);
      link.style.setProperty("--size", `${(size * 2).toFixed(1)}px`);
    }
  };

  // The mouse can stay where it is while a charm swings under it, or away.
  let mouse: Spot | undefined;
  const hover = () => {
    if (hand) return;
    const over = mouse && pick(mouse);
    stage.toggleAttribute("data-press", !!over && onGate(over));
    stage.toggleAttribute("data-over", !!over && (!calm || !!linkOf(over.body)));
  };

  // Moves the hand to where the pointer is.
  const aim = () => {
    const { spot, x, y } = hand;
    const far = Math.hypot(spot.clientX - x, spot.clientY - y);
    const [from, along] = rayTo(spot);
    const depth = hand.depth + (FRONT - hand.depth) * Math.min(1, far / 80);
    world.held.to = add(from, along, (depth - from[2]) / along[2]);
    world.held.along = along;
  };

  type Hand = { spot: Spot; id: number; since: number; x: number; y: number; moved: boolean; depth: number; body: Body; at: Vec; path: { time: number; at: Vec }[] };
  let hand: Hand | undefined;
  const hold = () => {
    const { body, at, spot } = hand;
    world.held = { body, on: unturn(body.spin, sub(at, body.at)), at, to: at, along: rayTo(spot)[1] };
    stage.dataset.holding = "";
  };
  stage.addEventListener("pointerdown", (event) => {
    if (hand || event.button !== 0) return;
    const found = pick(event);
    if (!found) return;
    event.preventDefault(); // no text selection
    stage.setPointerCapture(event.pointerId);
    const { body, at } = found;
    (document.activeElement as HTMLElement)?.blur(); // the keyboard's label would stay on another charm
    hand = { spot: event, id: event.pointerId, since: event.timeStamp, x: event.clientX, y: event.clientY, moved: false, depth: at[2], body, at, path: [] };
    if (calm) return;
    if (onGate(found)) gate.press();
    else hold();
    wake();
  }, { signal });
  stage.addEventListener("pointermove", (event) => {
    if (!hand) {
      if (event.pointerType === "touch") return;
      mouse = event;
      if (!frame) hover();
      return;
    }
    if (event.pointerId !== hand.id) return;
    const far = Math.hypot(event.clientX - hand.x, event.clientY - hand.y);
    if (far > (event.pointerType === "touch" ? 9 : 5)) hand.moved = true; // no longer a click
    if (calm) return;
    if (!world.held) {
      if (!hand.moved) return;
      gate.release(); // not a press after all: this swings the clasp
      hold();
    }
    hand.spot = event;
    aim();
    hand.path.push({ time: event.timeStamp, at: world.held.to });
    if (hand.path.length > 20) hand.path.shift();
    wake();
  }, { signal });
  const release = (event: PointerEvent) => {
    if (event.pointerId !== hand?.id) return;
    const { moved, since, body, path } = hand;
    hand = undefined;
    gate.release();
    wake();
    delete stage.dataset.holding;
    mouse = event.pointerType === "touch" ? undefined : event;
    if (world.held) {
      // Thrown as fast as the hand went in the last moment, so it doesn't matter when in a frame you let go.
      const last = path.filter(({ time }) => event.timeStamp - time < 80);
      const [first, end] = [last[0], last.at(-1)];
      const time = (event.timeStamp - first?.time) / 1000;
      world.drop(time > 0.01 ? scale(sub(end.at, first.at), 1 / time) : undefined);
    }
    if (event.type === "pointerup" && !moved && event.timeStamp - since < 400) linkOf(body)?.click();
  };
  stage.addEventListener("pointerup", release, { signal });
  stage.addEventListener("pointercancel", release, { signal });
  stage.addEventListener("lostpointercapture", release, { signal });
  stage.addEventListener("pointerleave", () => {
    mouse = undefined;
    hover();
  }, { signal });
  // A second finger must not zoom the page while a charm is held. Otherwise it may.
  for (const type of ["touchstart", "touchmove"] as const)
    page.addEventListener(type, (event) => {
      if (!hand || event.touches.length < 2) return;
      hand.moved = true; // two fingers are never a click
      if (!calm && event.cancelable) event.preventDefault();
    }, { passive: false, signal });

  lessMotion.addEventListener("change", () => {
    calm = lessMotion.matches;
    delete stage.dataset.holding;
    hand = undefined;
    gate.shut();
    world.settle();
    wake();
  }, { signal });
  const resized = new ResizeObserver(layout);
  resized.observe(area);
  const themed = new MutationObserver(layout);
  themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", layout, { signal });
  // Another screen, or zooming, can need more or fewer pixels for the same size.
  const sharpen = () => {
    layout();
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", sharpen, { once: true, signal });
  };
  document.fonts.ready.then(layout);
  document.addEventListener("visibilitychange", () => {
    last = performance.now(); // nothing moved while the page was hidden
    wake();
  }, { signal });
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    themed.disconnect();
    for (const name of ["data-over", "data-press", "data-holding"]) stage.removeAttribute(name);
  });

  sharpen();
  cancelAnimationFrame(frame); // drawn right here instead, so there is something to fade in
  draw(performance.now());
  page.dataset.keychain = "ready";
}

start().catch(fail);
