"use client";

import { useEffect, useRef } from "react";
import type { RefObject } from "react";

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

export const MASCOT_SIZE = 32;

type Mood = "idle" | "wink" | "think" | "wide" | "happy" | "sleep";

// What each mood does to the face. Values ease toward these every frame.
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

// Superellipse (|x|^n + |y|^n = r^n): squarer than a circle, softer than a rounded rect.
const BODY = (() => {
  const n = 3.6;
  const r = 15.2;
  let d = "";
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = Math.sign(c) * Math.abs(c) ** (2 / n) * r;
    const y = Math.sign(s) * Math.abs(s) ** (2 / n) * r;
    d += `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return `${d}Z`;
})();

type Props = {
  open: boolean;
  /** Increment to make it cheer for a moment. */
  cheer: number;
  /** While focus is inside this element, the mascot looks at the focused control. */
  watch: RefObject<HTMLElement | null>;
};

export function Mascot({ open, cheer, watch }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const bodyRef = useRef<SVGGElement>(null);
  const eyeRefs = useRef<(SVGRectElement | null)[]>([]);
  const smileRefs = useRef<(SVGPathElement | null)[]>([]);
  const external = useRef({ open, cheerUntil: 0 });
  const redrawRef = useRef<(() => void) | null>(null); // set only under reduced motion, where nothing loops
  const wakeRef = useRef<(() => void) | null>(null); // restarts the loop after it stopped to doze

  useEffect(() => {
    external.current.open = open;
    wakeRef.current?.();
  }, [open]);

  useEffect(() => {
    if (!cheer) return;
    external.current.cheerUntil = performance.now() + 1500;
    wakeRef.current?.();
    redrawRef.current?.();
    const id = window.setTimeout(() => redrawRef.current?.(), 1550);
    return () => clearTimeout(id);
  }, [cheer]);

  useEffect(() => {
    const svg = svgRef.current;
    const body = bodyRef.current;
    if (!svg || !body) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let pointer: { x: number; y: number } | null = null;
    let lastMove = performance.now();
    let frame = 0;
    let running = false;
    // The mascot is fixed in place, so its center only changes on resize. Measuring it
    // once here keeps getBoundingClientRect out of the per-frame loop.
    let center = { x: 0, y: 0 };
    const measure = () => {
      const box = svg.getBoundingClientRect();
      center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    };
    measure();
    let prev = 0;
    let t = 0; // seconds of animation time
    let cycleIndex = 0;
    let cycleEnds = CYCLE[0][1];
    let nextBlink = 1.8;
    const face = { ...MOODS.idle, yaw: 0, pitch: 0, lid: 1 };

    // Where to look, as yaw/pitch in degrees.
    const gaze = (): [number, number] => {
      const { x: cx, y: cy } = center;
      const focused = document.activeElement;
      let target = pointer;
      if (focused instanceof HTMLElement && watch.current?.contains(focused) && focused.matches(":focus-visible")) {
        const r = focused.getBoundingClientRect();
        target = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      if (!target) return external.current.open ? [-MAX_YAW * 0.5, -MAX_PITCH * 0.5] : [0, 0];
      const nx = clamp((target.x - cx) / Math.max(1, innerWidth / 2));
      const ny = clamp((target.y - cy) / Math.max(1, innerHeight / 2));
      return [nx * MAX_YAW, ny * MAX_PITCH];
    };

    const mood = (now: number): Mood => {
      if (now < external.current.cheerUntil) return "happy";
      if (!reduce && now - lastMove > SLEEP_AFTER && !external.current.open) return "sleep";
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

    const render = () => {
      const breath = 1 + Math.sin((t / 3.4) * Math.PI * 2) * (face.left < 0.3 ? 0.02 : 0.008);
      body.setAttribute("transform", `scale(${(2 - breath).toFixed(4)} ${breath.toFixed(4)})`);
      [-1, 1].forEach((side, i) => {
        const az = rad(face.yaw + side * SPLIT);
        const fore = Math.max(0.35, Math.cos(az)); // far eye narrows as the head turns
        const x = SPHERE * Math.sin(az);
        const y = SPHERE * Math.sin(rad(face.pitch)) - 1;
        const open = (i === 0 ? face.left : face.right) * face.lid * (1 - face.happy * 0.9);
        const w = EYE_W * face.w * fore;
        const h = Math.max(1.1, EYE_H * face.h * open);
        const eye = eyeRefs.current[i];
        if (eye) {
          eye.setAttribute("x", (x - w / 2).toFixed(2));
          eye.setAttribute("y", (y - h / 2).toFixed(2));
          eye.setAttribute("width", w.toFixed(2));
          eye.setAttribute("height", h.toFixed(2));
          eye.setAttribute("rx", (Math.min(w, h) / 2).toFixed(2));
          eye.style.opacity = String(1 - face.happy);
        }
        const smile = smileRefs.current[i];
        if (smile) {
          const sw = 2.6 * fore;
          smile.setAttribute("d", `M${(x - sw).toFixed(2)} ${(y + 1.4).toFixed(2)}Q${x.toFixed(2)} ${(y - 2.6).toFixed(2)} ${(x + sw).toFixed(2)} ${(y + 1.4).toFixed(2)}`);
          smile.style.opacity = String(face.happy);
        }
      });
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = prev ? Math.min((now - prev) / 1000, 0.064) : 0;
      prev = now;
      t += dt;
      if (t >= cycleEnds) {
        cycleIndex = (cycleIndex + 1) % CYCLE.length;
        cycleEnds = t + CYCLE[cycleIndex][1];
      }
      const m = MOODS[mood(now)];
      const [gy, gp] = mood(now) === "sleep" ? [0, 0] : gaze();
      const wanderYaw = wave(t, 11.3, 0.4) * 4 + wave(t, 3.7, 2.1) * 1.2;
      const wanderPitch = wave(t, 9.1, 1.3) * 3 + wave(t, 4.3, 0.7) * 1;
      const k = 1 - Math.exp(-dt * 10);
      const kMood = 1 - Math.exp(-dt * 14);
      face.yaw += (gy + m.yaw + wanderYaw - face.yaw) * k;
      face.pitch += (gp + m.pitch + wanderPitch - face.pitch) * k;
      face.h += (m.h - face.h) * kMood;
      face.w += (m.w - face.w) * kMood;
      face.left += (m.left - face.left) * kMood;
      face.right += (m.right - face.right) * kMood;
      face.happy += (m.happy - face.happy) * kMood;
      face.lid = lidAt();
      render();
      // Asleep with the eyes shut for long enough: stop until something wakes it.
      if (now - lastMove > STOP_AFTER && !external.current.open && face.left < 0.15) {
        cancelAnimationFrame(frame);
        running = false;
      }
    };

    const wake = () => {
      if (running || reduce || document.hidden) return;
      running = true;
      prev = 0;
      frame = requestAnimationFrame(tick);
    };

    // Reduced motion: no loop. The eyes jump to the pointer on each move.
    const still = () => {
      const [gy, gp] = gaze();
      face.yaw = gy;
      face.pitch = gp;
      face.happy = performance.now() < external.current.cheerUntil ? 1 : 0;
      render();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      // Chrome fires pointermove at a resting cursor whenever the page under it repaints.
      // Those aren't the visitor moving, so they mustn't keep the mascot awake.
      if (pointer && pointer.x === e.clientX && pointer.y === e.clientY) return;
      pointer = { x: e.clientX, y: e.clientY };
      lastMove = performance.now();
      if (reduce) still();
      else wake();
    };
    const onLeave = () => {
      pointer = null;
      if (reduce) still();
    };
    const onFocus = () => {
      lastMove = performance.now();
      if (reduce) still();
      else wake();
    };
    // Don't animate in a background tab.
    const onVisibility = () => {
      if (reduce) return;
      if (document.hidden) {
        cancelAnimationFrame(frame);
        running = false;
      } else wake();
    };

    window.addEventListener("resize", measure);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    if (reduce) {
      redrawRef.current = still;
      still();
    } else {
      wakeRef.current = wake;
      wake();
    }

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      redrawRef.current = null;
      wakeRef.current = null;
    };
  }, [watch]);

  return (
    <svg ref={svgRef} className="ask-mascot" viewBox="-16 -16 32 32" width={MASCOT_SIZE} height={MASCOT_SIZE} aria-hidden="true">
      <g className="ask-mascot-squish">
        <g ref={bodyRef}>
          <path className="ask-mascot-body" d={BODY} />
        </g>
        {[0, 1].map((i) => (
          <g key={i}>
            <rect
              ref={(el) => {
                eyeRefs.current[i] = el;
              }}
              className="ask-mascot-eye"
              x={i ? 4.6 : -8} y={-4.5} width={EYE_W} height={EYE_H} rx={EYE_W / 2}
            />
            <path
              ref={(el) => {
                smileRefs.current[i] = el;
              }}
              className="ask-mascot-smile"
              style={{ opacity: 0 }}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
