// The round download button in the resume. A click downloads the PDF. Pulled back and let go,
// it flies off, and every crash knocks a few tool logos loose. They pile up at the bottom,
// where they can be grabbed, thrown, tapped, swept aside with the mouse, or shaken about (shake.ts).
//
// The stretchy band is adapted from Slingshot by Bencho (https://bencho.dev/blocks/slingshot),
// MIT License, Copyright (c) 2026 Lorenzo Cabra.

import { shake } from "./shake";

// Distances are in px, speeds in px per second.
const REACH = 110; // how far the band stretches
const WOBBLE = 16; // a press that moves less than this is still a click
const SPILL = 6; // logos knocked loose per shot, so there are some left for the next one
const GRAVITY = 1700;
const BOUNCE = 0.5;
const CRASH = 260; // the button knocks logos loose above this speed
const HARD = 700; // sparks fly above this speed
const TOP_SPEED = 2800; // for anything thrown by hand
const TOP_SPIN = 26; // radians per second; any faster and it flickers instead of turning
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)"; // --ease-out

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const speedOf = ({ vx, vy }: Ball) => Math.hypot(vx, vy);
const newBall = (el: HTMLElement, x: number, y: number, mass: number) => ({
  el, x, y, mass, r: el.offsetWidth / 2, vx: 0, vy: 0, angle: 0,
  gain: 1, turn: 0, lift: 0, bounce: BOUNCE, grip: 2.5, weight: 1, // how it takes a shake, see shuffle
  squash: 0, squashSpeed: 0, side: 0, // how flat the last hit pressed it, and from which side
  held: false, moved: false, toX: 0, toY: 0, gripX: 0, gripY: 0, // in a hand: where it's going, and where it's held
});
const UPRIGHT = { x: 0, y: 1 };
type Ball = ReturnType<typeof newBall>;

// The outline around two circles: a capsule, or just the first circle when it holds the other.
function capsule(ax: number, ay: number, ar: number, bx: number, by: number, br: number) {
  const distance = Math.hypot(bx - ax, by - ay);
  if (distance <= ar - br + 0.5) return `M${ax - ar},${ay}a${ar},${ar} 0 1,0 ${ar * 2},0a${ar},${ar} 0 1,0 ${-ar * 2},0Z`;
  const angle = Math.atan2(by - ay, bx - ax);
  const spread = Math.acos((ar - br) / distance);
  const at = (x: number, y: number, r: number, a: number) => `${x + r * Math.cos(a)},${y + r * Math.sin(a)}`;
  return (
    `M${at(ax, ay, ar, angle + spread)}L${at(bx, by, br, angle + spread)}` +
    `A${br},${br} 0 0,0 ${at(bx, by, br, angle - spread)}L${at(ax, ay, ar, angle - spread)}` +
    `A${ar},${ar} 0 1,0 ${at(ax, ay, ar, angle + spread)}Z`
  );
}

export function slingshot(panel: HTMLDialogElement) {
  const button = panel.querySelector<HTMLElement>(".socket a");
  const pit = panel.querySelector(".pit");
  const band = panel.querySelector(".band path");
  const tools = [...pit.querySelectorAll<HTMLElement>(".tool-ball")];
  const content = panel.querySelector(".columns");
  const notes = [...panel.querySelectorAll<HTMLElement>(".pen-note span")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let state: "ready" | "pulled" | "flying" = "ready";
  let ball: Ball; // the button, while it is out of its socket
  let loose: Ball[] = [];
  const held = new Map<number, Ball>(); // by pointer, so every finger can hold one
  let home = { x: 0, y: 0, r: 0 };
  let end = { x: 0, y: 0, vx: 0, vy: 0 }; // the loose end of the band
  let grip = { x: 0, y: 0, pointer: 0 }; // where the button is being pulled from
  let mouse = { x: 0, y: 0, time: 0 };
  let dragged = false;
  let aiming = false; // the arrow points where the button goes, until it hits something
  let landed = false; // touched the floor, or the pile, in this frame
  let returning: Animation; // the button on its way back to the socket
  let down = UPRIGHT; // which way the logos fall
  let shaken = { x: 0, y: 0, time: -Infinity }; // the last push from a shake
  let [spilled, flight, calm, still, freeze, frame, last] = [0, 0, 0, 0, 0, 0, 0];

  function draw({ el, x, y, r, angle, squash, side }: Ball) {
    el.style.translate = `${x - r}px ${y - r}px`;
    el.style.rotate = `${angle}rad`;
    const turn = side - angle;
    el.style.transform = `rotate(${turn}rad) scale(${1 - squash}, ${1 + squash * 0.6}) rotate(${-turn}rad)`;
  }

  function moveButton(keyframes: PropertyIndexedKeyframes, duration: number) {
    returning = button.animate(keyframes, { duration, easing: EASE_OUT });
    return returning;
  }

  // Back in its socket, as an ordinary link again.
  function reload() {
    returning?.cancel();
    state = "ready";
    aiming = false;
    button.classList.remove("loose", "aiming");
    button.style.translate = button.style.rotate = button.style.transform = "";
  }

  // After a pull that wasn't a shot.
  function slideBack() {
    const { x, y, angle } = ball;
    reload();
    moveButton({ translate: [`${x - home.x}px ${y - home.y}px`, "0 0"], rotate: [`${angle}rad`, "0rad"] }, 180);
  }

  // After a shot: fades out where it lies, then grows back in its socket.
  function comeBack() {
    ball.vy = 0; // no last bounce
    moveButton({ scale: [1, 0.6], opacity: [1, 0] }, 140).onfinish = () => {
      reload();
      moveButton({ scale: [0.4, 1], opacity: [0, 1] }, 260).onfinish = updateNote;
    };
  }

  // The handwritten note is rewritten after the first logos, and again after the last one.
  function updateNote() {
    const next = notes[loose.length === tools.length ? 2 : loose.length ? 1 : 0];
    if (!next.hidden) return;
    const pen = next.parentElement;
    pen.animate({ opacity: [1, 0] }, { duration: 140, easing: EASE_OUT }).onfinish = () => {
      for (const note of notes) note.hidden = note !== next;
      // Like pen-write in global.css.
      pen.animate({ clipPath: ["inset(-6px 100% -6px 0)", "inset(-6px -8px -6px 0)"] }, { duration: 500, easing: EASE_OUT });
    };
  }

  function sparks(x: number, y: number, nx: number, ny: number, speed: number) {
    for (let i = 0; i < clamp(speed / 200, 4, 10); i++) {
      const angle = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.6;
      const distance = clamp(speed / 28, 24, 70) * (0.5 + Math.random() * 0.7);
      const to = `${x + Math.cos(angle) * distance}px ${y + Math.sin(angle) * distance}px`;
      const spark = pit.appendChild(document.createElement("i"));
      spark.className = "spark";
      spark.style.rotate = `${angle}rad`;
      spark.animate(
        { translate: [`${x}px ${y}px`, to], scale: ["1", "0.3 1"], opacity: [1, 0] },
        { duration: 300 + Math.random() * 160, easing: EASE_OUT },
      ).onfinish = () => spark.remove();
    }
  }

  // The button hit an edge of the screen. `nx, ny` points away from that edge.
  function crash(speed: number, nx: number, ny: number) {
    if (speed < CRASH) return;
    const spill = tools.filter((tool) => tool.hidden).slice(0, Math.min(speed > HARD ? 3 : 2, SPILL - spilled));
    spilled += spill.length;
    for (const el of spill) {
      const angle = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.2;
      const kick = clamp(speed * 0.5, 260, 800) * (0.6 + Math.random() * 0.6);
      el.hidden = false;
      const tool = newBall(el, ball.x + Math.random() * 8 - 4, ball.y + Math.random() * 8 - 4, 1);
      tool.x += nx * tool.r;
      tool.y += ny * tool.r;
      tool.vx = Math.cos(angle) * kick;
      tool.vy = Math.sin(angle) * kick;
      loose.push(tool);
    }
    if (loose.length) shaking.start();
    if (speed < HARD) return;

    // Weight: everything stops for a moment, logos nearby are thrown up, and the text takes a knock.
    freeze = clamp(speed / 36000, 0.02, 0.06);
    for (const item of loose) {
      const dx = item.x - ball.x;
      const push = Math.max(0, speed * 0.35 * (1 - Math.hypot(dx, item.y - ball.y) / 280));
      item.vx += Math.sign(dx) * push * 0.5;
      item.vy -= push;
    }
    const jolt = clamp(speed / 500, 1.5, 5);
    // Only the columns. Moving the header would move the button with it.
    content.animate(
      { translate: ["0 0", `${-nx * jolt}px ${-ny * jolt}px`, `${nx * jolt * 0.3}px ${ny * jolt * 0.3}px`, "0 0"] },
      { duration: 240, easing: EASE_OUT },
    );
  }

  function flatten(item: Ball, speed: number, nx: number, ny: number) {
    const squash = Math.min(0.3, speed / 5000);
    if (speed >= 150 && squash >= item.squash) Object.assign(item, { squash, squashSpeed: 0, side: Math.atan2(ny, nx) });
  }

  // Push something back inside the screen, and bounce it. `depth` is how far out it is.
  function hitEdge(item: Ball, depth: number, nx: number, ny: number) {
    if (depth <= 0) return;
    const speed = -(item.vx * nx + item.vy * ny);
    item.x += nx * depth;
    item.y += ny * depth;
    if (speed <= 0) return;
    const bounce = speed < 60 ? 0 : item.bounce;
    item.vx += nx * speed * (1 + bounce);
    item.vy += ny * speed * (1 + bounce);
    flatten(item, speed, nx, ny);
    // Not from a shaken pile: every logo in it hits the edge at once.
    if (speed > HARD && (item === ball || performance.now() - shaken.time > 400)) sparks(item.x - nx * item.r, item.y - ny * item.r, nx, ny, speed);
    if (item !== ball) return;
    aiming = false;
    landed ||= ny < 0;
    crash(speed, nx, ny);
  }

  function collide(a: Ball, b: Ball) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 0.01;
    const overlap = a.r + b.r - distance;
    if (overlap <= 0) return;
    if (a === ball) {
      aiming = false;
      landed ||= b.y > a.y + a.r;
    }
    // Something in a hand doesn't give way.
    const giveA = a.held ? 0 : 1 / a.mass;
    const giveB = b.held ? 0 : 1 / b.mass;
    const give = giveA + giveB;
    if (!give) return;
    const nx = dx / distance;
    const ny = dy / distance;
    const speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    // Only part of the overlap per step, so logos that start in one spot spread out smoothly.
    const push = (overlap * 0.4) / give;
    const impulse = speed > 0 ? (speed * (speed < 60 ? 1 : 1 + BOUNCE)) / give : 0;
    for (const [item, share] of [[a, -giveA], [b, giveB]] as const) {
      item.x += nx * push * share;
      item.y += ny * push * share;
      item.vx += impulse * nx * share;
      item.vy += impulse * ny * share;
      flatten(item, speed, nx, ny);
    }
  }

  function step(dt: number, stepsLeft: number) {
    const free = state === "flying" ? [ball, ...loose] : loose;
    for (const item of held.values()) {
      // Reaches the pointer by the end of the frame. In small steps, so it can't skip past a logo.
      item.x += (clamp(item.toX, item.r, innerWidth - item.r) - item.x) / stepsLeft;
      item.y += (clamp(item.toY, item.r, innerHeight - item.r) - item.y) / stepsLeft;
      // Turns upright in the hand.
      item.angle += (Math.round(item.angle / (2 * Math.PI)) * 2 * Math.PI - item.angle) * (1 - Math.exp(-12 * dt));
    }
    for (const item of free) {
      item.squashSpeed += (-2400 * item.squash - 34 * item.squashSpeed) * dt;
      item.squash += item.squashSpeed * dt;
      if (item.held) continue;
      const fall = item === ball ? UPRIGHT : down;
      item.vx += GRAVITY * item.weight * fall.x * dt;
      item.vy += GRAVITY * item.weight * fall.y * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      // Rolls along whichever edge it falls to.
      const roll = (item.vx * fall.y - item.vy * fall.x) / Math.hypot(fall.x, fall.y);
      if (item !== ball || !aiming) item.angle += clamp(roll / item.r, -TOP_SPIN, TOP_SPIN) * dt;
      const edges = [
        [item.r - item.x, 1, 0],
        [item.x - innerWidth + item.r, -1, 0],
        [item.r - item.y, 0, 1],
        [item.y - innerHeight + item.r, 0, -1],
      ];
      for (const [depth, nx, ny] of edges) {
        hitEdge(item, depth, nx, ny);
        // Slows down on the edge it lies on.
        if (depth <= 0 || fall.x * nx + fall.y * ny > -0.2) continue;
        if (nx) item.vy *= Math.exp(-item.grip * dt);
        else item.vx *= Math.exp(-item.grip * dt);
      }
    }
    free.forEach((a, i) => free.slice(i + 1).forEach((b) => collide(a, b)));

    if (state === "pulled") return;
    // The empty band springs home.
    end.vx += (-900 * (end.x - home.x) - 19 * end.vx) * dt;
    end.vy += (-900 * (end.y - home.y) - 19 * end.vy) * dt;
    end.x += end.vx * dt;
    end.y += end.vy * dt;
  }

  function tick(now: number) {
    const dt = clamp((now - last) / 1000, 0.001, 0.1);
    last = now;
    freeze -= dt;
    landed = false;
    if (freeze <= 0) {
      // Smoothed, so letting go throws at the speed of the hand, and resting first just drops it.
      const blend = 1 - Math.exp(-dt / 0.03);
      for (const item of held.values()) {
        item.vx += ((item.toX - item.x) / dt - item.vx) * blend;
        item.vy += ((item.toY - item.y) / dt - item.vy) * blend;
      }
      // More steps in a longer frame, so a slow device drops frames instead of playing in slow motion.
      const steps = Math.max(4, Math.ceil(dt / 0.005));
      for (let left = steps; left > 0; left--) step(dt / steps, left);
    }

    if (state === "flying" && !ball.held) {
      flight += dt;
      calm = speedOf(ball) < 70 ? calm + dt : 0;
      const done = calm > 0.2 || (landed && flight > 1.4);
      if (done && returning?.playState !== "running") comeBack();
    }

    if (aiming) {
      const [dx, dy] = state === "pulled" ? [home.x - ball.x, home.y - ball.y] : [ball.vx, ball.vy];
      const turn = Math.atan2(-dx, dy) - ball.angle; // the arrow points down at 0
      ball.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-30 * dt)); // the short way round
    }

    if (state === "pulled") {
      // Trembles when it can't stretch much further.
      const strain = Math.max(0, Math.hypot(ball.x - home.x, ball.y - home.y) / REACH - 0.85) * 8;
      draw({ ...ball, x: ball.x + (Math.random() - 0.5) * strain, y: ball.y + (Math.random() - 0.5) * strain });
    } else if (state === "flying") draw(ball);
    loose.forEach(draw);

    const springing = Math.hypot(end.x - home.x, end.y - home.y) + Math.hypot(end.vx, end.vy) * 0.01 > 0.3;
    const stretched = state === "pulled" || springing;
    band.setAttribute("d", stretched ? capsule(home.x, home.y, home.r, end.x, end.y, home.r - 4) : "");

    const busy = state !== "ready" || springing || held.size || loose.some((item) => speedOf(item) > 14);
    still = busy ? 0 : still + dt;
    frame = still < 0.3 ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    still = 0;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // Hold a logo, or catch the button in the air.
  function grab(item: Ball, { pointerId, clientX, clientY }: PointerEvent) {
    if (item.held) return;
    item.el.setPointerCapture(pointerId);
    item.el.classList.add("held");
    held.set(pointerId, item);
    const { x, y } = item;
    Object.assign(item, { held: true, moved: false, toX: x, toY: y, gripX: x - clientX, gripY: y - clientY, vx: 0, vy: 0 });
    wake();
  }

  function letGo(item: Ball, pointerId: number) {
    held.delete(pointerId);
    item.held = false;
    item.el.classList.remove("held");
    const slowDown = Math.min(1, TOP_SPEED / speedOf(item));
    item.vx *= slowDown;
    item.vy *= slowDown;
    if (item === ball) flight = calm = spilled = 0;
    else if (!item.moved) {
      // A tap makes a logo hop.
      item.vx = (Math.random() - 0.5) * 360;
      item.vy = -720;
    }
    wake();
  }

  function pull({ clientX, clientY }: PointerEvent) {
    const dx = clientX - grip.x;
    const dy = clientY - grip.y;
    const distance = Math.hypot(dx, dy);
    if (state === "ready") {
      if (distance < 5) return;
      reload();
      const box = button.parentElement.getBoundingClientRect();
      home = { x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 };
      ball = newBall(button, home.x, home.y, 2);
      state = "pulled";
      button.classList.add("loose");
    }
    if (state !== "pulled") return;
    if (!dragged && distance > WOBBLE) {
      dragged = aiming = true;
      button.classList.add("aiming");
    }
    // Follows the hand at first, then gets stiffer.
    const stretch = (REACH * Math.tanh(distance / REACH)) / (distance || 1);
    ball.x = clamp(home.x + dx * stretch, home.r, innerWidth - home.r);
    ball.y = clamp(home.y + dy * stretch, home.r, innerHeight - home.r);
    end = { x: ball.x, y: ball.y, vx: 0, vy: 0 };
    wake();
  }

  function shoot() {
    flight = calm = spilled = 0;
    const dx = home.x - ball.x;
    const dy = home.y - ball.y;
    const stretch = Math.hypot(dx, dy) / REACH;
    if (!dragged || stretch < 0.15) return slideBack();
    const power = 9 + 14 * stretch * stretch; // a full stretch throws much harder than a short one
    ball.vx = dx * power;
    ball.vy = dy * power;
    state = "flying";
    wake();
  }

  // A quick sweep of the mouse scatters the pile. A slow one doesn't, or logos would run from the hand.
  function sweep(from: typeof mouse) {
    const dx = mouse.x - from.x;
    const dy = mouse.y - from.y;
    const seconds = (mouse.time - from.time) / 1000;
    const speed = Math.hypot(dx, dy) / seconds;
    if (!loose.length || seconds <= 0 || seconds > 0.1 || speed < 900) return;
    const push = Math.min(speed * 0.4, 1100) / speed / seconds;
    for (const item of loose) {
      // The closest the mouse came to it since the last event.
      const along = clamp(((item.x - from.x) * dx + (item.y - from.y) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.hypot(from.x + dx * along - item.x, from.y + dy * along - item.y) > item.r) continue;
      item.vx = dx * push;
      item.vy = dy * push - 260;
      wake();
    }
  }

  // Every logo takes a shake its own way, or the pile would move as one block.
  function shuffle(item: Ball) {
    item.gain = 0.5 + Math.random();
    item.turn = (Math.random() - 0.5) * 1.4;
    item.lift = Math.random() * 0.4;
    item.bounce = 0.3 + Math.random() * 0.4;
    item.grip = 1 + Math.random() * 3;
    item.weight = 0.75 + Math.random() * 0.5;
  }

  // These only move the loose logos. The button and anything in a hand stay as they are.
  function push(x: number, y: number) {
    if (reducedMotion.matches) return;
    const time = performance.now();
    // A new swing, not more of the last one.
    const swing = x * shaken.x + y * shaken.y < 0 || time - shaken.time > 300;
    shaken = { x, y, time };
    for (const item of loose) {
      if (item.held) continue;
      if (swing) shuffle(item);
      const cos = Math.cos(item.turn) * item.gain;
      const sin = Math.sin(item.turn) * item.gain;
      const lift = Math.hypot(x, y) * item.lift; // hops off the edge it lies on
      item.vx += x * cos - y * sin - down.x * lift;
      item.vy += x * sin + y * cos - down.y * lift;
      const slowDown = Math.min(1, TOP_SPEED / speedOf(item));
      item.vx *= slowDown;
      item.vy *= slowDown;
      wake();
    }
  }

  function lean(x: number, y: number) {
    const change = Math.hypot(x - down.x, y - down.y);
    if (reducedMotion.matches || change < 0.06) return; // a hand is never quite still
    down = { x, y };
    for (const item of loose) {
      if (item.held) continue;
      shuffle(item);
      item.vx += (Math.random() - 0.5) * 300 * change;
      item.vy += (Math.random() - 0.5) * 300 * change;
      wake();
    }
  }

  const shaking = shake(push, lean);
  pit.addEventListener("touchend", shaking.ask);

  panel.addEventListener("pointerdown", (event) => {
    const el = (event.target as Element).closest(".socket a, .tool-ball");
    if (!el || event.button !== 0) return;
    if (el !== button) return grab(loose.find((tool) => tool.el === el), event);
    if (state === "pulled") return;
    dragged = state === "flying"; // catching it isn't a click
    if (dragged) {
      returning?.cancel();
      aiming = false;
      grab(ball, event);
    } else if (!reducedMotion.matches && !button.hasPointerCapture(grip.pointer)) {
      // Only the first finger holds the button. A second one would make a tap look like a pull.
      grip = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
      button.setPointerCapture(event.pointerId);
    }
  });

  panel.addEventListener("pointermove", (event) => {
    const { clientX, clientY, pointerId } = event;
    const from = mouse;
    if (event.pointerType === "mouse") mouse = { x: clientX, y: clientY, time: event.timeStamp };
    const item = held.get(pointerId);
    if (item) {
      const x = clientX + item.gripX;
      const y = clientY + item.gripY;
      item.moved ||= Math.hypot(x - item.toX, y - item.toY) >= 5; // less is still a tap
      if (item.moved) Object.assign(item, { toX: x, toY: y });
    } else if (button.hasPointerCapture(pointerId)) pull(event);
    else if (event.pointerType === "mouse" && !event.buttons) sweep(from);
  });

  panel.addEventListener("lostpointercapture", ({ pointerId }) => {
    if (held.has(pointerId)) letGo(held.get(pointerId), pointerId);
    else if (state === "pulled" && pointerId === grip.pointer) shoot();
  });

  // The system took the touch away, for a gesture of its own. Only letting go shoots.
  button.addEventListener("pointercancel", () => state === "pulled" && slideBack());

  button.addEventListener("click", (event) => {
    // Without its icon the button doesn't download, not even with Enter: while it's out, or still fading back in.
    const empty = state !== "ready" || Number(getComputedStyle(button).opacity) < 0.5;
    // Letting go after a pull isn't a click.
    if (empty || (dragged && event.detail)) event.preventDefault();
  });
  addEventListener("resize", () => loose.length && wake());

  panel.addEventListener("close", async () => {
    for (const [id, item] of held) item.el.releasePointerCapture(id);
    if (state === "pulled") {
      button.releasePointerCapture(grip.pointer);
      slideBack();
    }
    // The logos fade out with the panel. Opening it again halfway cancels the fade, which ends the wait too.
    await Promise.allSettled(panel.getAnimations().map((fade) => fade.finished));
    cancelAnimationFrame(frame);
    shaking.stop();
    frame = freeze = 0;
    held.clear();
    reload();
    band.removeAttribute("d");
    loose = [];
    down = UPRIGHT;
    notes.forEach((note, i) => (note.hidden = i > 0));
    for (const tool of tools) {
      tool.hidden = true;
      tool.classList.remove("held");
    }
  });
}
