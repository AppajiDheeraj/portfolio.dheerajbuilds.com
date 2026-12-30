// The round download button in the resume. A click downloads the PDF. Pulled back and let go,
// it flies off, and every crash knocks a few tool logos loose. They pile up at the bottom,
// where they can be grabbed, thrown, tapped, or swept aside with the mouse.
//
// The stretchy band is adapted from Slingshot by Bencho (https://bencho.dev/blocks/slingshot),
// MIT License, Copyright (c) 2026 Lorenzo Cabra.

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

type Ball = {
  el: HTMLElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  angle: number;
  // How flat the last hit pressed it, how fast that is changing, and from which side it came.
  squash: number;
  squashSpeed: number;
  side: number;
};
type Hold = { ball: Ball; x: number; y: number; offsetX: number; offsetY: number; moved: boolean };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const speedOf = ({ vx, vy }: Ball) => Math.hypot(vx, vy);
const newBall = (el: HTMLElement, x: number, y: number, mass: number): Ball => ({
  el, x, y, mass, r: el.offsetWidth / 2, vx: 0, vy: 0, angle: 0, squash: 0, squashSpeed: 0, side: 0,
});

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
  const socket = panel.querySelector<HTMLElement>(".socket");
  const button = socket.querySelector("a");
  const pit = panel.querySelector(".pit");
  const band = panel.querySelector<SVGPathElement>(".band path");
  const tools = [...pit.querySelectorAll<HTMLElement>(".tool-ball")];
  const content = panel.querySelector(".columns");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let state: "ready" | "pulled" | "flying" = "ready";
  let ball: Ball; // the button, while it is out of its socket
  let loose: Ball[] = [];
  const holds = new Map<number, Hold>(); // by pointer, so every finger can hold one
  let home = { x: 0, y: 0, r: 0 };
  let end = { x: 0, y: 0, vx: 0, vy: 0 }; // the loose end of the band
  let grip = { x: 0, y: 0 };
  let pointer = 0; // the one pulling the button
  let dragged = false;
  let aiming = false; // the arrow points where the button goes, until it hits something
  let returning: Animation; // the button on its way back to the socket
  let spilled = 0;
  let landed = false; // touched the floor, or the pile, in this frame
  let flight = 0;
  let calm = 0;
  let still = 0;
  let freeze = 0;
  let frame = 0;
  let last = 0;

  const isHeld = (item: Ball) => [...holds.values()].some((hold) => hold.ball === item);

  function draw({ el, x, y, r, angle, squash, side }: Ball) {
    el.style.translate = `${x - r}px ${y - r}px`;
    el.style.rotate = `${angle}rad`;
    const turn = side - angle;
    el.style.transform = `rotate(${turn}rad) scale(${1 - squash}, ${1 + squash * 0.6}) rotate(${-turn}rad)`;
  }

  function findHome() {
    const box = socket.getBoundingClientRect();
    home = { x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 };
  }

  function moveButton(keyframes: PropertyIndexedKeyframes, duration: number) {
    returning?.cancel();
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
      dragged = false;
      moveButton({ scale: [0.4, 1], opacity: [0, 1] }, 260);
    };
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = freeze = 0;
    holds.clear();
    reload();
    band.removeAttribute("d");
    loose = [];
    for (const tool of tools) {
      tool.hidden = true;
      tool.classList.remove("fading", "held");
    }
  }

  function sparks(x: number, y: number, nx: number, ny: number, speed: number) {
    for (let i = 0; i < clamp(speed / 200, 4, 10); i++) {
      const angle = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.6;
      const distance = clamp(speed / 28, 24, 70) * (0.5 + Math.random() * 0.7);
      const spark = document.createElement("i");
      spark.className = "spark";
      spark.style.rotate = `${angle}rad`;
      pit.append(spark);
      spark.animate(
        [
          { translate: `${x}px ${y}px`, scale: "1", opacity: 1 },
          { translate: `${x + Math.cos(angle) * distance}px ${y + Math.sin(angle) * distance}px`, scale: "0.3 1", opacity: 0 },
        ],
        { duration: 300 + Math.random() * 160, easing: EASE_OUT },
      ).onfinish = () => spark.remove();
    }
  }

  // The button hit an edge of the screen. `nx, ny` points away from that edge.
  function crash(speed: number, nx: number, ny: number) {
    if (speed < CRASH) return;
    const hidden = tools.filter((tool) => tool.hidden);
    const spill = hidden.slice(0, Math.min(speed > HARD ? 3 : 2, SPILL - spilled));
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
    if (speed < HARD) return;

    // Weight: everything stops for a moment, logos nearby are thrown up, and the text takes a knock.
    freeze = clamp(speed / 36000, 0.02, 0.06);
    for (const item of loose) {
      const dx = item.x - ball.x;
      const push = speed * 0.35 * (1 - Math.hypot(dx, item.y - ball.y) / 280);
      if (push <= 0) continue;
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
    if (speed < 150 || squash < item.squash) return;
    item.squash = squash;
    item.squashSpeed = 0;
    item.side = Math.atan2(ny, nx);
  }

  // Push something back inside the screen, and bounce it.
  function hitEdge(item: Ball, depth: number, nx: number, ny: number) {
    const speed = -(item.vx * nx + item.vy * ny);
    item.x += nx * depth;
    item.y += ny * depth;
    if (speed <= 0) return;
    if (item === ball) {
      aiming = false;
      landed ||= ny < 0;
    }
    const bounce = speed < 60 ? 0 : BOUNCE;
    item.vx += nx * speed * (1 + bounce);
    item.vy += ny * speed * (1 + bounce);
    flatten(item, speed, nx, ny);
    if (speed > HARD) sparks(item.x - nx * item.r, item.y - ny * item.r, nx, ny, speed);
    if (item === ball) crash(speed, nx, ny);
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
    const giveA = isHeld(a) ? 0 : 1 / a.mass;
    const giveB = isHeld(b) ? 0 : 1 / b.mass;
    const give = giveA + giveB;
    if (!give) return;
    const nx = dx / distance;
    const ny = dy / distance;
    // Only part of the overlap per step, so logos that start in one spot spread out smoothly.
    const push = (overlap * 0.4) / give;
    a.x -= nx * push * giveA;
    a.y -= ny * push * giveA;
    b.x += nx * push * giveB;
    b.y += ny * push * giveB;
    const speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (speed <= 0) return;
    const impulse = (speed * (speed < 60 ? 1 : 1 + BOUNCE)) / give;
    a.vx -= impulse * nx * giveA;
    a.vy -= impulse * ny * giveA;
    b.vx += impulse * nx * giveB;
    b.vy += impulse * ny * giveB;
    flatten(a, speed, nx, ny);
    flatten(b, speed, nx, ny);
  }

  function step(dt: number, stepsLeft: number) {
    const free = state === "flying" ? [ball, ...loose] : loose;
    for (const { ball: item, x, y } of holds.values()) {
      // Reaches the pointer by the end of the frame. In small steps, so it can't skip past a logo.
      item.x += (clamp(x, item.r, innerWidth - item.r) - item.x) / stepsLeft;
      item.y += (clamp(y, item.r, innerHeight - item.r) - item.y) / stepsLeft;
      // Turns upright in the hand.
      item.angle += (Math.round(item.angle / (2 * Math.PI)) * 2 * Math.PI - item.angle) * (1 - Math.exp(-12 * dt));
    }
    for (const item of free) {
      item.squashSpeed += (-2400 * item.squash - 34 * item.squashSpeed) * dt;
      item.squash += item.squashSpeed * dt;
      if (isHeld(item)) continue;
      item.vy += GRAVITY * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      if (item !== ball || !aiming) item.angle += clamp(item.vx / item.r, -TOP_SPIN, TOP_SPIN) * dt;
      const { r } = item;
      if (item.x < r) hitEdge(item, r - item.x, 1, 0);
      if (item.x > innerWidth - r) hitEdge(item, item.x - innerWidth + r, -1, 0);
      if (item.y < r) hitEdge(item, r - item.y, 0, 1);
      if (item.y > innerHeight - r) {
        hitEdge(item, item.y - innerHeight + r, 0, -1);
        item.vx *= Math.exp(-2.5 * dt);
      }
    }
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) collide(free[i], free[j]);
    }

    // The empty band springs home.
    if (state !== "pulled") {
      end.vx += (-900 * (end.x - home.x) - 19 * end.vx) * dt;
      end.vy += (-900 * (end.y - home.y) - 19 * end.vy) * dt;
      end.x += end.vx * dt;
      end.y += end.vy * dt;
    }
  }

  function tick(now: number) {
    const dt = Math.min(0.033, (now - last) / 1000) || 0.001;
    last = now;
    freeze -= dt;
    landed = false;
    if (freeze <= 0) {
      // Smoothed, so letting go throws at the speed of the hand, and resting first just drops it.
      for (const { ball: item, x, y } of holds.values()) {
        const blend = 1 - Math.exp(-dt / 0.03);
        item.vx += ((x - item.x) / dt - item.vx) * blend;
        item.vy += ((y - item.y) / dt - item.vy) * blend;
      }
      for (let left = 4; left > 0; left--) step(dt / 4, left);
    }

    if (state === "flying" && !isHeld(ball)) {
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
    } else if (state !== "ready") draw(ball);
    loose.forEach(draw);

    const away = Math.hypot(end.x - home.x, end.y - home.y);
    const springing = away + Math.hypot(end.vx, end.vy) * 0.01 > 0.3;
    if (state === "pulled" || springing) band.setAttribute("d", capsule(home.x, home.y, home.r, end.x, end.y, home.r - 4));
    else band.removeAttribute("d");

    const busy = state !== "ready" || springing || holds.size || loose.some((item) => speedOf(item) > 14);
    still = busy ? 0 : still + dt;
    if (still < 0.3) frame = requestAnimationFrame(tick);
    else {
      frame = 0;
      // The pile stays, except for logos that cover the text.
      const textEnd = content.getBoundingClientRect().bottom;
      for (const { el, y, r } of loose) el.classList.toggle("fading", y - r < textEnd);
    }
  }

  function wake() {
    still = 0;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // Hold a logo, or catch the button in the air.
  function grab(item: Ball, event: PointerEvent) {
    if (event.button !== 0 || isHeld(item)) return;
    item.el.setPointerCapture(event.pointerId);
    item.el.classList.remove("fading");
    item.el.classList.add("held");
    const { clientX, clientY } = event;
    holds.set(event.pointerId, { ball: item, x: item.x, y: item.y, offsetX: item.x - clientX, offsetY: item.y - clientY, moved: false });
    item.vx = item.vy = 0;
    wake();
  }

  function drag(event: PointerEvent) {
    const hold = holds.get(event.pointerId);
    if (!hold) return;
    const x = event.clientX + hold.offsetX;
    const y = event.clientY + hold.offsetY;
    if (!hold.moved && Math.hypot(x - hold.x, y - hold.y) < 5) return; // still a tap
    hold.moved = true;
    hold.x = x;
    hold.y = y;
  }

  function letGo(event: PointerEvent) {
    const hold = holds.get(event.pointerId);
    if (!hold) return;
    holds.delete(event.pointerId);
    const item = hold.ball;
    item.el.classList.remove("held");
    const slowDown = Math.min(1, TOP_SPEED / (speedOf(item) || 1));
    item.vx *= slowDown;
    item.vy *= slowDown;
    // A tap makes a logo hop.
    if (!hold.moved && item !== ball) {
      item.vx = (Math.random() - 0.5) * 360;
      item.vy = -720;
    }
    wake();
  }

  for (const el of tools) {
    el.addEventListener("pointerdown", (event) => {
      const item = loose.find((tool) => tool.el === el);
      if (item) grab(item, event);
    });
    el.addEventListener("pointermove", drag);
    el.addEventListener("lostpointercapture", letGo);
    el.addEventListener("transitionend", (event) => {
      if (event.propertyName !== "opacity" || !el.classList.contains("fading")) return;
      el.hidden = true;
      el.classList.remove("fading");
      loose = loose.filter((item) => item.el !== el);
      wake(); // others may have rested on it
    });
  }

  // A quick sweep of the mouse scatters the pile. A slow one doesn't, or logos would run from the hand.
  let mouse = { x: 0, y: 0, time: 0 };
  panel.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    const from = mouse;
    mouse = { x, y, time };
    const seconds = (time - from.time) / 1000;
    if (event.buttons || !loose.length || seconds <= 0 || seconds > 0.1) return;
    const dx = x - from.x;
    const dy = y - from.y;
    const speed = Math.hypot(dx, dy) / seconds;
    if (speed < 900) return;
    const push = Math.min(speed * 0.4, 1100) / speed / seconds;
    for (const item of loose) {
      // The closest the mouse came to it since the last event.
      const along = clamp(((item.x - from.x) * dx + (item.y - from.y) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.hypot(from.x + dx * along - item.x, from.y + dy * along - item.y) > item.r) continue;
      item.vx = dx * push;
      item.vy = dy * push - 260;
      wake();
    }
  });

  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || state === "pulled") return;
    dragged = state === "flying"; // catching it isn't a click
    if (dragged) {
      returning?.cancel();
      aiming = false;
      return grab(ball, event);
    }
    if (reducedMotion.matches) return;
    pointer = event.pointerId;
    grip = { x: event.clientX, y: event.clientY };
    button.setPointerCapture(event.pointerId);
  });

  button.addEventListener("pointermove", (event) => {
    if (!button.hasPointerCapture(event.pointerId)) return;
    if (holds.has(event.pointerId)) return drag(event);
    const dx = event.clientX - grip.x;
    const dy = event.clientY - grip.y;
    const distance = Math.hypot(dx, dy);
    if (state === "ready") {
      if (distance < 5) return;
      reload();
      findHome();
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
    ball.x = end.x = clamp(home.x + dx * stretch, home.r, innerWidth - home.r);
    ball.y = end.y = clamp(home.y + dy * stretch, home.r, innerHeight - home.r);
    end.vx = end.vy = 0;
    wake();
  });

  button.addEventListener("lostpointercapture", (event) => {
    if (holds.has(event.pointerId)) {
      flight = calm = spilled = 0;
      return letGo(event);
    }
    if (state !== "pulled") return;
    flight = calm = spilled = 0;
    const dx = home.x - ball.x;
    const dy = home.y - ball.y;
    const pull = Math.hypot(dx, dy) / REACH;
    if (!dragged || pull < 0.15) return slideBack();
    const power = 9 + 14 * pull * pull; // a full stretch throws much harder than a short one
    ball.vx = dx * power;
    ball.vy = dy * power;
    state = "flying";
    wake();
  });

  // The system took the touch away, for a gesture of its own. Only letting go shoots.
  button.addEventListener("pointercancel", () => state === "pulled" && slideBack());

  // Letting go after a pull isn't a click.
  button.addEventListener("click", (event) => dragged && event.detail && event.preventDefault());
  addEventListener("resize", () => loose.length && wake());

  panel.addEventListener("close", async () => {
    for (const [id, hold] of holds) hold.ball.el.releasePointerCapture(id);
    if (state === "pulled") {
      button.releasePointerCapture(pointer);
      slideBack();
    }
    // The logos fade out with the panel. Opening it again halfway cancels the fade, which ends the wait too.
    await Promise.allSettled(panel.getAnimations().map((fade) => fade.finished));
    reset();
  });
}
