"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { ClaudeIcon, GeminiIcon, OpenAIIcon, PerplexityIcon } from "./icons";
import { Mascot, MASCOT_SIZE } from "./mascot";
import { profile } from "./profile";

/*
  "Ask AI" corner widget. Behavior follows lnkiai.com's AskAI: hover opens it after a
  short delay, a click pins it open, Escape and outside clicks close it, and each
  assistant opens in a new tab with a ready-made question.

  The card's shape follows diegohaz's `border-shape: polygon(round r, ...)` notch: a
  square turned 45° is cut out of the bottom-right corner and every vertex is rounded
  by r. With c = r·√2, the two inner corners' arcs meet in a half circle around the
  mascot, so the mascot sits in its own pocket of the card. border-shape isn't
  shipped widely yet, so the same polygon is rounded here in JS and drawn as an SVG.
*/

const MASCOT = MASCOT_SIZE;
const GAP = 6; // space between the mascot and the notch's edge
const R_NOTCH = MASCOT / 2 + GAP; // diegohaz's --r
const C = R_NOTCH * Math.SQRT2; // diegohaz's --c: notch center's inset from both edges
const R_CARD = 18; // card corners, matching the booking panel
const OPEN_DELAY = 140;
const CLOSE_DELAY = 380;
// A click this soon after hover opened the card was aimed at opening it, so it pins
// the card. Any later click on the pill closes it.
const PIN_WINDOW = 500;

type Pt = [number, number];

// polygon(round r, ...) in SVG path form: each vertex becomes an arc of its radius,
// tangent to both edges. Concave vertices (left turns, in screen space) sweep the other way.
function roundedPolygon(points: Pt[], radii: number[]) {
  const n = points.length;
  let d = "";
  for (let i = 0; i < n; i++) {
    const [px, py] = points[i];
    const [ax, ay] = points[(i - 1 + n) % n];
    const [bx, by] = points[(i + 1) % n];
    const l1 = Math.hypot(ax - px, ay - py);
    const l2 = Math.hypot(bx - px, by - py);
    const u1: Pt = [(ax - px) / l1, (ay - py) / l1];
    const u2: Pt = [(bx - px) / l2, (by - py) / l2];
    const angle = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    const t = Math.min(radii[i] / Math.tan(angle / 2), l1 / 2, l2 / 2);
    const r = t * Math.tan(angle / 2);
    const s: Pt = [px + u1[0] * t, py + u1[1] * t];
    const e: Pt = [px + u2[0] * t, py + u2[1] * t];
    const sweep = (px - ax) * (by - py) - (py - ay) * (bx - px) > 0 ? 1 : 0;
    const f = (v: number) => Math.round(v * 100) / 100;
    d += `${i ? "L" : "M"}${f(s[0])} ${f(s[1])}A${f(r)} ${f(r)} 0 0 ${sweep} ${f(e[0])} ${f(e[1])}`;
  }
  return `${d}Z`;
}

function cardPath(w: number, h: number) {
  // Clockwise from the top-left; the four points after (w, 0) are the notch.
  const points: Pt[] = [
    [0, 0],
    [w, 0],
    [w, h - C],
    [w - C, h - 2 * C],
    [w - 2 * C, h - C],
    [w - C, h],
    [0, h],
  ];
  const r = R_NOTCH;
  return roundedPolygon(points, [R_CARD, R_CARD, r, r, r, r, R_CARD]);
}

const assistants = (() => {
  const q = encodeURIComponent(profile.askAiPrompt);
  return [
    { id: "chatgpt", label: "ChatGPT", href: `https://chatgpt.com/?q=${q}&hints=search`, Icon: OpenAIIcon },
    { id: "claude", label: "Claude", href: `https://claude.ai/new?q=${q}`, Icon: ClaudeIcon },
    { id: "gemini", label: "Gemini", note: "Google AI Mode", href: `https://www.google.com/search?udm=50&q=${q}`, Icon: GeminiIcon },
    { id: "perplexity", label: "Perplexity", href: `https://www.perplexity.ai/search?q=${q}`, Icon: PerplexityIcon },
  ];
})();

const canHover = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

// For pages without the async Clipboard API, such as a phone opening the dev server
// over the LAN (plain http). execCommand is deprecated but still the only fallback.
function legacyCopy(text: string) {
  const active = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;font-size:16px";
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, text.length); // iOS ignores select() on a read-only field
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  field.remove();
  active?.focus({ preventScroll: true });
  return ok;
}

type CopyStatus = "idle" | "copied" | "failed";

export function AskAI() {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef(0);
  const copiedTimer = useRef(0);
  const hoverOpenedAt = useRef(0);
  const id = useId();

  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // opened by click: hover-out won't close it
  const [focusPanel, setFocusPanel] = useState(false); // opened from the keyboard
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const [cheer, setCheer] = useState(0); // bumps make the mascot cheer
  const [size, setSize] = useState({ w: 288, h: 200 });

  const close = (returnFocus = false) => {
    clearTimeout(hoverTimer.current);
    setOpen(false);
    setPinned(false);
    setFocusPanel(false);
    if (returnFocus || popRef.current?.contains(document.activeElement)) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  // The notch path follows the card's real size.
  useLayoutEffect(() => {
    const pop = popRef.current;
    if (!pop) return;
    const measure = () => setSize({ w: pop.offsetWidth, h: pop.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(pop);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  // Keyboard opens move focus into the card; pointer opens leave it alone.
  useEffect(() => {
    if (open && focusPanel) popRef.current?.focus({ preventScroll: true });
  }, [open, focusPanel]);

  useEffect(
    () => () => {
      clearTimeout(hoverTimer.current);
      clearTimeout(copiedTimer.current);
    },
    [],
  );

  const onPointerEnter = (e: ReactPointerEvent) => {
    if (e.pointerType === "touch" || !canHover()) return;
    clearTimeout(hoverTimer.current); // cancels a pending hover close
    if (open) return; // back inside before it closed: it never left
    hoverTimer.current = window.setTimeout(() => {
      hoverOpenedAt.current = performance.now();
      setOpen(true);
    }, OPEN_DELAY);
  };

  const onPointerLeave = (e: ReactPointerEvent) => {
    if (e.pointerType === "touch" || pinned) return;
    clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY);
  };

  const onTrigger = (e: MouseEvent) => {
    clearTimeout(hoverTimer.current);
    const justHoverOpened = open && !pinned && performance.now() - hoverOpenedAt.current < PIN_WINDOW;
    if (open && !justHoverOpened) {
      close();
      return;
    }
    setOpen(true);
    setPinned(true);
    setFocusPanel(e.detail === 0);
  };

  const copy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(profile.askAiPrompt);
      ok = true;
    } catch {
      ok = legacyCopy(profile.askAiPrompt);
    }
    setCopyStatus(ok ? "copied" : "failed");
    if (ok) setCheer((n) => n + 1);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopyStatus("idle"), ok ? 1600 : 2600);
  };

  const style = { "--mascot": `${MASCOT}px`, "--notch": `${C}px` } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className="ask"
      data-open={open || undefined}
      style={style}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div
        ref={popRef}
        id={`${id}-pop`}
        className="ask-pop"
        role="dialog"
        tabIndex={-1}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc`}
        inert={!open}
      >
        <svg className="ask-shape" width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
          <path d={cardPath(size.w, size.h)} />
        </svg>
        <div className="ask-body">
          <p className="ask-title" id={`${id}-title`}>Ask an AI about me</p>
          <p className="ask-desc" id={`${id}-desc`}>Opens your favorite assistant with a question about me already typed in.</p>
          <ul className="ask-list" aria-label="Assistants">
            {assistants.map(({ id: key, label, note, href, Icon }) => (
              <li key={key}>
                <a
                  className="ask-link"
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Ask ${label}${note ? ` (${note})` : ""}`}
                  title={note ? `${label} · ${note}` : label}
                  onClick={() => close()}
                >
                  <Icon className="ask-logo" />
                </a>
              </li>
            ))}
          </ul>
          {/* A text link, not a tile: underline on hover, like the bio's links. Both labels
              share one grid cell so the swap blurs across without shifting anything. */}
          <button
            type="button"
            className="ask-copy"
            data-status={copyStatus === "idle" ? undefined : copyStatus}
            onClick={copy}
          >
            <span className="ask-copy-icon" aria-hidden="true">
              <svg viewBox="0 0 16 16" className="ask-copy-glyph ask-copy-glyph-copy">
                <rect x="5.5" y="5.5" width="8" height="8" rx="2" />
                <path d="M10.5 3.5v-.25A1.75 1.75 0 0 0 8.75 1.5h-5.5A1.75 1.75 0 0 0 1.5 3.25v5.5c0 .97.78 1.75 1.75 1.75h.25" />
              </svg>
              <svg viewBox="0 0 16 16" className="ask-copy-glyph ask-copy-glyph-check">
                <path d="M3 8.5l3.2 3L13 4.5" />
              </svg>
            </span>
            <span className="ask-copy-text">
              <span className="ask-copy-label ask-copy-idle" aria-hidden={copyStatus !== "idle" || undefined}>Copy the prompt instead</span>
              <span className="ask-copy-label ask-copy-done" aria-hidden={copyStatus !== "copied" || undefined}>Copied to clipboard</span>
              <span className="ask-copy-label ask-copy-failed" aria-hidden={copyStatus !== "failed" || undefined}>Browser blocked copying</span>
            </span>
          </button>
          <span className="visually-hidden" aria-live="polite">
            {copyStatus === "copied" ? "Prompt copied" : copyStatus === "failed" ? "Couldn’t copy the prompt. Use an assistant link instead." : ""}
          </span>
        </div>
      </div>

      <button
        ref={triggerRef}
        type="button"
        className="ask-trigger"
        aria-expanded={open}
        aria-controls={`${id}-pop`}
        aria-haspopup="dialog"
        aria-label="Ask an AI about me"
        onClick={onTrigger}
      >
        <span className="ask-label-clip" aria-hidden="true">
          <span className="ask-label">Ask AI</span>
        </span>
        <Mascot open={open} cheer={cheer} watch={popRef} />
      </button>
    </div>
  );
}
