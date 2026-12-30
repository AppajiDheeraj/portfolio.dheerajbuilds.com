// Brings the keychain to life: loads it, runs the physics while something moves, and lets you
// pick the charms up. A quick click on a charm opens its link; holding or dragging it never does.
import { charms, clasp, hang, ring } from "./charms";
import { loadParts } from "./parts";
import { add, type Body, dot, length, scale, sub, turn, unturn, type Vec } from "./physics";
import { Scene } from "./scene";

const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const canvas = stage.querySelector("canvas")!;
const area = canvas.parentElement!;
const slot = stage.querySelector<HTMLElement>("[data-slot]")!; // the space the clasp fills, between the 4s
const links = new Map([...document.querySelectorAll<HTMLElement>("[data-charm]")].map((link) => [link.dataset.charm!, link]));
const page = document.querySelector("main")!; // its data-keychain tells the styles what to show
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Without the 3D the page is a plain 404 with text links.
const fail = () => (page.dataset.keychain = "off");

async function start() {
  const [shapes, picture] = await Promise.all([
    loadParts("/404/keychain.bin"),
    fetch("/404/face.webp").then((file) => file.blob()).then(createImageBitmap),
  ]);
  const world = hang();
  if (calm.matches) {
    for (let i = 0; i < 240; i++) world.run(1 / 60); // settled, as it won't move
    world.hits = [];
  } else {
    for (const { body } of charms) body.speed = [6, 0, 0]; // a gentle swing says it's real
  }
  const scene = new Scene(canvas, world, shapes, picture);
  let width = 0, height = 0, left = 0, frame = 0, last = 0;

  // The clasp's loop is as tall as the 4s, so everything is measured against the slot.
  const layout = () => {
    const box = area.getBoundingClientRect();
    const gap = slot.getBoundingClientRect();
    [width, height] = [box.width, box.height];
    left = box.left - page.getBoundingClientRect().left;
    const unit = gap.height / 7.8;
    scene.resize(width, height, gap.left - box.left + gap.width / 2, gap.top - box.top + 2.525 * unit, unit, dark());
    wake();
  };
  const dark = () => getComputedStyle(stage).colorScheme === "dark" || (getComputedStyle(stage).colorScheme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);

  const draw = (now: number) => {
    const seconds = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (!calm.matches) world.run(seconds);
    for (const { at, normal, speed } of world.hits.splice(0)) scene.spark(at, normal, speed);
    scene.draw(seconds);
    labels();
    // Nothing is drawn while nothing moves.
    frame = !calm.matches && (world.still < 0.5 || scene.sparking) ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  // Which part is under the pointer, and where on it: halfway through, as if between two fingers.
  const rayTo = (event: PointerEvent) => {
    const box = area.getBoundingClientRect();
    return scene.ray(event.clientX - box.left, event.clientY - box.top, width, height);
  };
  const bodies: Body[] = [...charms.map((charm) => charm.body), clasp, ring];
  const pickNear = (event: PointerEvent, extra: number) => {
    const [from, along] = rayTo(event);
    let best: { body: Body; at: Vec } | undefined;
    let nearest = Infinity;
    for (const body of bodies)
      for (const ball of body.balls) {
        const to = sub(add(body.at, turn(body.spin, ball.at)), from);
        const middle = dot(to, along);
        const miss = length(sub(to, scale(along, middle)));
        const reach = ball.r + extra;
        if (miss > reach) continue;
        const front = middle - Math.sqrt(reach * reach - miss * miss);
        if (front < nearest) [nearest, best] = [front, { body, at: add(from, along, middle) }];
      }
    return best;
  };
  // Then a little around it, as the shapes have gaps and fingers aren't exact.
  const pick = (event: PointerEvent) => pickNear(event, 0) ?? pickNear(event, 0.6);
  const linkOf = (body?: Body) => links.get(charms.find((charm) => charm.body === body)?.name ?? "");

  // Keeps each link's name and focus ring on its charm.
  const labels = () => {
    for (const { name, body } of charms) {
      const link = links.get(name);
      if (!link) continue;
      const middle = scale(body.balls.reduce<Vec>((sum, ball) => add(sum, ball.at), [0, 0, 0]), 1 / body.balls.length);
      const at = scene.project(add(body.at, turn(body.spin, middle)), width, height);
      const size = Math.max(...body.balls.map((ball) => length(sub(ball.at, middle)) + ball.r)) * at.k;
      link.style.setProperty("--at", `${(left + at.x - size).toFixed(1)}px ${(at.y - size).toFixed(1)}px`);
      link.style.setProperty("--size", `${(size * 2).toFixed(1)}px`);
    }
  };

  type Hand = { id: number; since: number; x: number; y: number; moved: boolean; depth: number; body: Body; path: { time: number; at: Vec }[] };
  let hand: Hand | undefined;
  stage.addEventListener("pointerdown", (event) => {
    if (hand || event.button !== 0) return;
    const found = pick(event);
    if (!found) return;
    event.preventDefault(); // no text selection
    stage.setPointerCapture(event.pointerId);
    const { body, at } = found;
    hand = { id: event.pointerId, since: event.timeStamp, x: event.clientX, y: event.clientY, moved: false, depth: at[2], body, path: [] };
    if (calm.matches) return;
    world.held = { body, on: unturn(body.spin, sub(at, body.at)), at, to: at };
    stage.dataset.holding = "";
    wake();
  });
  stage.addEventListener("pointermove", (event) => {
    if (!hand) {
      if (event.pointerType !== "touch") stage.toggleAttribute("data-over", !!pick(event));
      return;
    }
    if (event.pointerId !== hand.id) return;
    const far = Math.hypot(event.clientX - hand.x, event.clientY - hand.y);
    if (far > (event.pointerType === "touch" ? 9 : 5)) hand.moved = true; // no longer a click
    if (!world.held) return;
    const [from, along] = rayTo(event);
    const depth = Math.min(3.5, hand.depth + 1.5 * Math.min(1, far / 80)); // lifted a little closer, to pass in front of the others
    const at = add(from, along, (depth - from[2]) / along[2]);
    world.held.to = at;
    hand.path.push({ time: event.timeStamp, at });
    if (hand.path.length > 20) hand.path.shift();
    wake();
  });
  const release = (event: PointerEvent) => {
    if (event.pointerId !== hand?.id) return;
    const { moved, since, body, path } = hand;
    hand = undefined;
    delete stage.dataset.holding;
    if (world.held) {
      // Thrown as fast as the hand went in the last moment, so it doesn't matter when in a frame you let go.
      const last = path.filter(({ time }) => event.timeStamp - time < 80);
      const [first, end] = [last[0], last.at(-1)];
      const time = (event.timeStamp - first?.time) / 1000;
      world.drop(time > 0.01 ? scale(sub(end.at, first.at), 1 / time) : undefined);
    }
    if (event.type === "pointerup" && !moved && event.timeStamp - since < 400) linkOf(body)?.click();
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("lostpointercapture", release);
  stage.addEventListener("pointerleave", () => {
    if (!hand) stage.removeAttribute("data-over");
  });
  // A second finger must not zoom the page while a charm is held. Otherwise it may.
  for (const type of ["touchstart", "touchmove"] as const)
    page.addEventListener(type, (event) => {
      if (hand && event.touches.length > 1 && event.cancelable) event.preventDefault();
    }, { passive: false });

  new ResizeObserver(layout).observe(area);
  new MutationObserver(layout).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", layout);
  document.fonts.ready.then(layout);
  document.addEventListener("visibilitychange", wake);

  layout();
  page.dataset.keychain = "ready";
  canvas.addEventListener("webglcontextlost", fail);
}

start().catch(fail);
