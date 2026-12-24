/*
  The "Ask AI" mascot: a soft pebble with two bar eyes.

  The face model is adapted from bloub by Jérémy Perret (MIT, github.com/jeremy-prt/bloub):
  the eyes sit on an imaginary sphere, so when the head turns they slide across the face
  and the far eye narrows, instead of the whole face shifting flat. Gaze eases toward the
  pointer, a slow sum-of-sines adds idle wander, and the blink schedule is irregular.

  Shape, eyes, moods and reactions are this site's own: the body is a superellipse, the
  eyes are rounded bars that turn into ^ ^ when happy, it watches whichever control has
  keyboard focus in the card, cheers after a copy and dozes off when left alone.

  Copyright (c) 2026 Jérémy Perret, MIT License, for the adapted face model:
  Permission is hereby granted, free of charge, to any person obtaining a copy of this
  software and associated documentation files, to deal in the Software without
  restriction, subject to the condition that the above copyright notice and this
  permission notice be included in all copies or substantial portions of the Software.
  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
*/

type Mood = "idle" | "wink" | "think" | "wide" | "happy" | "sleep";

// What each mood does to the face. Values ease toward these.
const MOODS: Record<Mood, { h: number; w: number; left: number; right: number; happy: number; yaw: number; pitch: number }> = {
  idle: { h: 1, w: 1, left: 1, right: 1, happy: 0, yaw: 0, pitch: 0 },
  wink: { h: 1, w: 1, left: 1, right: 0.08, happy: 0, yaw: 0, pitch: 0 },
  think: { h: 0.55, w: 1.1, left: 1, right: 1, happy: 0, yaw: 16, pitch: -14 },
  wide: { h: 1.25, w: 1.2, left: 1, right: 1, happy: 0, yaw: 0, pitch: 0 },
  happy: { h: 1, w: 1, left: 1, right: 1, happy: 1, yaw: 0, pitch: 0 },
  sleep: { h: 1, w: 1.15, left: 0.1, right: 0.1, happy: 0, yaw: 0, pitch: 10 },
};

// Idle rotation of moods, in seconds. Mostly idle; the rest are brief.
const CYCLE: [Mood, number][] = [
  ["idle", 7],
  ["wink", 0.9],
  ["idle", 6],
  ["think", 2.2],
  ["idle", 8],
  ["wide", 1.1],
];

const SLEEP_AFTER = 20_000; // ms without pointer movement
// Once asleep this long, the loop stops so the page can go idle. Any input wakes it.
const STOP_AFTER = 60_000;
// Between looks and blinks only the slow wander is left, under a fifth of a pixel per step at this
// pace. Drawing it on every frame looks the same and costs over four times as much.
const CALM_MS = 125;
const EYE_W = 3.4;
const EYE_H = 7;
const SPHERE = 12.5; // radius the eyes ride on
const SPLIT = 21; // degrees between each eye and the face's center line
const MAX_YAW = 30;
const MAX_PITCH = 24;
const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number, a = -1, b = 1) => Math.min(b, Math.max(a, v));
// Smooth quasi-random wander, bloub-style: three sines with unrelated periods.
const wave = (t: number, period: number, phase: number) => {
  const a = (t / period) * Math.PI * 2;
  return 0.55 * Math.sin(a + phase) + 0.3 * Math.sin(2 * a + phase * 1.7 + 1.1) + 0.15 * Math.sin(3 * a + phase * 2.3 + 2.4);
};

const ask = document.querySelector<HTMLElement>(".ask")!;
const svg = ask.querySelector("svg")!;
const body = svg.querySelector("g g")!;
const eyes = svg.querySelectorAll("rect");
const smiles = svg.querySelectorAll<SVGPathElement>(".ask-mascot-smile");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isOpen = () => ask.hasAttribute("data-open");

let cheerUntil = 0;
let pointer: { x: number; y: number } | null = null;
let lastMove = performance.now();
let frame = 0;
let calm = 0; // timer for the next frame while calm
let prev = 0;
let t = 0; // seconds of animation time
let cycleIndex = 0;
let cycleEnds = CYCLE[0][1];
let nextBlink = 1.8;
const face = { ...MOODS.idle, lid: 1 };

// The mascot is fixed in place, so its center only changes on resize. Measuring it
// once here keeps getBoundingClientRect out of the per-frame loop.
let center = { x: 0, y: 0 };
const measure = () => {
  const box = svg.getBoundingClientRect();
  center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

// Where to look, as yaw/pitch in degrees.
const gaze = (): [number, number] => {
  const { x: cx, y: cy } = center;
  const focused = document.activeElement;
  let target = pointer;
  if (focused?.matches(".ask-pop:focus-visible, .ask-pop :focus-visible")) {
    const r = focused.getBoundingClientRect();
    target = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  if (!target) return isOpen() ? [-MAX_YAW * 0.5, -MAX_PITCH * 0.5] : [0, 0];
  const nx = clamp((target.x - cx) / Math.max(1, innerWidth / 2));
  const ny = clamp((target.y - cy) / Math.max(1, innerHeight / 2));
  return [nx * MAX_YAW, ny * MAX_PITCH];
};

const mood = (now: number): Mood => {
  if (now < cheerUntil) return "happy";
  if (!reduce && now - lastMove > SLEEP_AFTER && !isOpen()) return "sleep";
  return reduce ? "idle" : CYCLE[cycleIndex][0];
};

// Lid closure for a blink in progress: 1 open, ~0 shut.
let blinkStart = -1;
const lidAt = () => {
  if (reduce) return 1;
  if (t >= nextBlink && blinkStart < 0) blinkStart = t;
  if (blinkStart < 0) return 1;
  const p = (t - blinkStart) / 0.16;
  if (p >= 1) {
    blinkStart = -1;
    nextBlink = t + (Math.random() < 0.18 ? 0.25 : 2.4 + Math.random() * 3.6);
    return 1;
  }
  return p < 0.45 ? 1 - p / 0.45 : (p - 0.45) / 0.55;
};

const render = (yaw = face.yaw, pitch = face.pitch) => {
  const breath = 1 + Math.sin((t / 3.4) * Math.PI * 2) * (face.left < 0.3 ? 0.02 : 0.008);
  body.setAttribute("transform", `scale(${(2 - breath).toFixed(4)} ${breath.toFixed(4)})`);
  [-1, 1].forEach((side, i) => {
    const az = rad(yaw + side * SPLIT);
    const fore = Math.max(0.35, Math.cos(az)); // far eye narrows as the head turns
    const x = SPHERE * Math.sin(az);
    const y = SPHERE * Math.sin(rad(pitch)) - 1;
    const open = (i === 0 ? face.left : face.right) * face.lid * (1 - face.happy * 0.9);
    const w = EYE_W * face.w * fore;
    const h = Math.max(1.1, EYE_H * face.h * open);
    const eye = eyes[i];
    const box = { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: Math.min(w, h) / 2 };
    for (const [key, value] of Object.entries(box)) eye.setAttribute(key, value.toFixed(2));
    eye.style.opacity = String(1 - face.happy);
    const sw = 2.6 * fore;
    smiles[i].setAttribute("d", `M${(x - sw).toFixed(2)} ${(y + 1.4).toFixed(2)}Q${x.toFixed(2)} ${(y - 2.6).toFixed(2)} ${(x + sw).toFixed(2)} ${(y + 1.4).toFixed(2)}`);
    smiles[i].style.opacity = String(face.happy);
  });
};

const stop = () => {
  cancelAnimationFrame(frame);
  clearTimeout(calm);
  frame = calm = 0;
};

const tick = (now: number) => {
  const dt = prev ? Math.min((now - prev) / 1000, 0.2) : 0;
  // A change that starts after a calm step eases in from its first frame instead of jumping.
  const ease = calm ? Math.min(dt, 1 / 60) : Math.min(dt, 0.064);
  calm = 0;
  prev = now;
  t += dt;
  if (t >= cycleEnds) {
    cycleIndex = (cycleIndex + 1) % CYCLE.length;
    cycleEnds = t + CYCLE[cycleIndex][1];
  }
  const current = mood(now);
  const { yaw, pitch, ...shape } = MOODS[current];
  const [gy, gp] = current === "sleep" ? [0, 0] : gaze();
  let settled = true;
  const approach = (key: keyof typeof MOODS.idle, target: number, speed: number, close: number) => {
    face[key] += (target - face[key]) * (1 - Math.exp(-ease * speed));
    settled &&= Math.abs(target - face[key]) < close;
  };
  approach("yaw", gy + yaw, 10, 0.1);
  approach("pitch", gp + pitch, 10, 0.1);
  for (const key of ["h", "w", "left", "right", "happy"] as const) approach(key, shape[key], 14, 0.01);
  face.lid = lidAt();
  render(face.yaw + wave(t, 11.3, 0.4) * 4 + wave(t, 3.7, 2.1) * 1.2, face.pitch + wave(t, 9.1, 1.3) * 3 + wave(t, 4.3, 0.7));
  // Asleep with the eyes shut for long enough: stop until something wakes it.
  if (now - lastMove > STOP_AFTER && !isOpen() && face.left < 0.15) return stop();
  if (settled && blinkStart < 0) calm = window.setTimeout(() => (frame = requestAnimationFrame(tick)), CALM_MS);
  else frame = requestAnimationFrame(tick);
};

export const wake = () => {
  if ((frame && !calm) || reduce || document.hidden) return;
  if (!calm) prev = 0;
  clearTimeout(calm); // `calm` stays set, so the next frame knows what it follows
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
};

// Reduced motion: no loop. The eyes jump to the pointer on each move.
const still = () => {
  [face.yaw, face.pitch] = gaze();
  face.happy = performance.now() < cheerUntil ? 1 : 0;
  render();
};
const update = reduce ? still : wake;

/** Cheers for a moment. */
export const cheer = () => {
  cheerUntil = performance.now() + 1500;
  update();
  if (reduce) setTimeout(still, 1550);
};

measure();
update();
addEventListener("resize", measure);
addEventListener("pointermove", (e) => {
  // Chrome fires pointermove at a resting cursor whenever the page under it repaints.
  // Those aren't the visitor moving, so they mustn't keep the mascot awake.
  if (e.pointerType === "touch" || (pointer?.x === e.clientX && pointer.y === e.clientY)) return;
  pointer = { x: e.clientX, y: e.clientY };
  lastMove = performance.now();
  update();
}, { passive: true });
document.documentElement.addEventListener("pointerleave", () => {
  pointer = null;
  if (reduce) still();
});
document.addEventListener("focusin", () => {
  lastMove = performance.now();
  update();
});
// Don't animate in a background tab.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
  else wake();
});
