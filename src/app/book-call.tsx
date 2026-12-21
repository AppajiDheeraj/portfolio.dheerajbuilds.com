"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";
import { CheckIcon, ChevronIcon, CloseIcon, VideoIcon } from "./icons";
import { profile } from "./profile";

/*
  "Book a call" pill that morphs into a booking panel.

  The panel is always mounted at its full size and sits on top of the pill. Closed,
  a clip-path crops it to exactly the pill's rectangle (same color, same 16px
  radius), so the two read as one object. Opening transitions the clip out to the
  full card, so the pill appears to grow into it. Being a transition, it retargets
  mid-flight if the visitor closes it halfway.

  Slots and bookings go straight to Cal.com's public v2 API. It sends CORS headers
  and needs no key for these two calls.
*/

type Step = "day" | "time" | "details" | "done";
type Slots = Record<string, string[]>; // visitor-local YYYY-MM-DD -> ISO slot starts
type Geometry = { x: number; w: number; bx: number; bw: number; bh: number };

const API = "https://api.cal.com/v2";
const { booking, links } = profile;
const WINDOW_DAYS = 60;
const PANEL_MAX_W = 320;
const NARROW_MAX_W = 400; // stacked layout: the card spans the row, up to this width
const CLOSE_MS = 320; // matches the close clip-path transition in globals.css
const STEP_ORDER: Step[] = ["day", "time", "details", "done"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const pad = (n: number) => String(n).padStart(2, "0");
const toKey = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth() + n, 1);
const visitorZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
// The readable name ("India Standard Time", "Eastern Time"), not the IANA id, whose
// city can be a legacy spelling such as "Calcutta". Falls back to that city.
const zoneLabel = (zone: string) => {
  try {
    const name = new Intl.DateTimeFormat(undefined, { timeZone: zone, timeZoneName: "longGeneric" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    if (name && !/^GMT[+-]/.test(name)) return name;
  } catch {
    // Older engines without longGeneric: use the city below.
  }
  return zone.split("/").pop()?.replaceAll("_", " ") ?? zone;
};

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const fmtDay = (key: string) =>
  fromKey(key).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const fmtMonth = (d: Date) =>
  d.toLocaleDateString([], { month: "long", year: "numeric" });

// One request for the whole booking window, shared by the hover prefetch and the panel.
let slotsRequest: Promise<Slots> | null = null;

function loadSlots(): Promise<Slots> {
  if (slotsRequest) return slotsRequest;
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + WINDOW_DAYS);
  const query = new URLSearchParams({
    username: booking.username,
    eventTypeSlug: booking.eventSlug,
    start: toKey(start),
    end: toKey(end),
    timeZone: visitorZone(),
  });
  slotsRequest = fetch(`${API}/slots?${query}`, {
    headers: { "cal-api-version": "2024-09-04" },
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Slots request failed (${res.status})`);
      const json = (await res.json()) as {
        data: Record<string, { start: string }[]>;
      };
      return Object.fromEntries(
        Object.entries(json.data).map(([day, list]) => [
          day,
          list.map((s) => s.start),
        ]),
      );
    })
    .catch((error: unknown) => {
      slotsRequest = null; // let the next open retry
      throw error;
    });
  return slotsRequest;
}

async function createBooking(input: {
  start: string;
  name: string;
  email: string;
  notes: string;
}) {
  const res = await fetch(`${API}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "cal-api-version": "2024-08-13",
    },
    body: JSON.stringify({
      start: new Date(input.start).toISOString(),
      eventTypeId: booking.eventTypeId,
      attendee: {
        name: input.name,
        email: input.email,
        timeZone: visitorZone(),
        language: "en",
      },
      ...(input.notes
        ? { bookingFieldsResponses: { notes: input.notes } }
        : {}),
    }),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    const message = json?.error?.message ?? "";
    if (/email/i.test(message))
      throw new Error("That email doesn’t look right.");
    if (/no longer available|already|unavailable/i.test(message))
      throw new Error("That time was just taken. Pick another.");
    throw new Error("Couldn’t book that slot.");
  }
}

// Cal.com's own page with everything prefilled: the fallback when the API fails.
function calUrl(
  slot: string | null,
  fields: { name: string; email: string; notes: string },
) {
  const params = new URLSearchParams();
  if (slot) {
    const key = toKey(new Date(slot));
    params.set("date", key);
    params.set("month", key.slice(0, 7));
    params.set("slot", new Date(slot).toISOString());
  }
  for (const [k, v] of Object.entries(fields)) if (v) params.set(k, v);
  return `${links.call}/${booking.eventSlug}?${params}`;
}

export function BookCall() {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [step, setStep] = useState<Step>("day");
  // Direction of the last step change; null means "don't animate" (first paint after opening).
  const [dir, setDir] = useState<1 | -1 | null>(null);

  const [slots, setSlots] = useState<Slots | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [monthDir, setMonthDir] = useState<1 | -1 | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Where the panel sits relative to the pill. On desktop it starts at the pill's left
  // edge and shifts left only as far as it must to stay inside the actions row. In the
  // stacked layout it lines up with the row's left edge, so on a phone it sits on the
  // same gutters as the rest of the page.
  const measure = useCallback(() => {
    const root = rootRef.current;
    const trigger = triggerRef.current;
    const row = root?.parentElement;
    if (!root || !trigger || !row) return;
    const rowWidth = row.clientWidth;
    const left = root.offsetLeft - row.offsetLeft;
    const narrow = matchMedia("(max-width: 860px)").matches;
    const w = Math.min(narrow ? NARROW_MAX_W : PANEL_MAX_W, rowWidth);
    const panelLeft = narrow ? 0 : Math.max(0, Math.min(left, rowWidth - w));
    const x = panelLeft - left;
    setGeo({ x, w, bx: -x, bw: trigger.offsetWidth, bh: trigger.offsetHeight });
  }, []);

  useLayoutEffect(() => {
    measure();
    const row = rootRef.current?.parentElement;
    const observer = new ResizeObserver(measure);
    if (row) observer.observe(row);
    if (triggerRef.current) observer.observe(triggerRef.current); // the pill widens once Geist loads
    return () => observer.disconnect();
  }, [measure]);

  // The card hugs whatever the current step needs, so it never leaves a blank band.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(() => setHeight(body.offsetHeight));
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  const fetchSlots = useCallback(() => {
    setLoadError(false);
    loadSlots().then(
      (data) => {
        setSlots(data);
        // Nothing left this month: open on the first month that has a free slot.
        const first = Object.keys(data).find((k) => data[k].length);
        setMonth((current) => {
          const hasCurrent = Object.keys(data).some(
            (k) => k.startsWith(toKey(current).slice(0, 7)) && data[k].length,
          );
          return !hasCurrent && first ? monthStart(fromKey(first)) : current;
        });
      },
      () => setLoadError(true),
    );
  }, []);

  const go = (next: Step) => {
    setDir(STEP_ORDER.indexOf(next) > STEP_ORDER.indexOf(step) ? 1 : -1);
    setMonthDir(null);
    setStep(next);
    setSubmitError(null);
  };

  const openPanel = () => {
    measure();
    setDir(null);
    setMonthDir(null);
    setOpen(true);
    if (!slots) fetchSlots();
  };

  const closePanel = useCallback(() => {
    setOpen(false);
    if (panelRef.current?.contains(document.activeElement))
      triggerRef.current?.focus({ preventScroll: true });
  }, []);

  // A finished booking starts fresh next time, but only after the panel has shrunk
  // away, so the visitor never sees the content swap.
  useEffect(() => {
    if (open || step !== "done") return;
    const id = window.setTimeout(() => {
      setStep("day");
      setDay(null);
      setSlot(null);
      setNotes("");
      slotsRequest = null;
      setSlots(null);
    }, CLOSE_MS);
    return () => window.clearTimeout(id);
  }, [open, step]);

  // Escape and outside clicks close it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) closePanel();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, closePanel]);

  // Move focus into each step as it appears.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const target =
        panelRef.current?.querySelector<HTMLElement>("[data-autofocus]");
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [open, step, slots]);

  const today = toKey(new Date());
  const minMonth = monthStart(new Date());
  const maxMonth = monthStart(new Date(Date.now() + WINDOW_DAYS * 86_400_000));
  const canPrev = month > minMonth;
  const canNext = month < maxMonth;
  const zone = zoneLabel(visitorZone());

  const changeMonth = (delta: 1 | -1) => {
    setMonthDir(delta);
    setMonth((m) => addMonths(m, delta));
  };

  const pickDay = (key: string) => {
    if (key !== day) setSlot(null);
    setDay(key);
    go("time");
  };

  const pickSlot = (iso: string) => {
    setSlot(iso);
    go("details");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!slot || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await createBooking({
        start: slot,
        name: name.trim(),
        email: email.trim(),
        notes: notes.trim(),
      });
      go("done");
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Couldn’t book that slot.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const style = geo
    ? ({
        "--pop-x": `${geo.x}px`,
        "--pop-w": `${geo.w}px`,
        "--bx": `${geo.bx}px`,
        "--bw": `${geo.bw}px`,
        "--bh": `${geo.bh}px`,
        ...(height ? { "--pop-h": `${height}px` } : {}),
      } as CSSProperties)
    : undefined;

  return (
    <div ref={rootRef} className="book" data-open={open || undefined}>
      <button
        ref={triggerRef}
        type="button"
        className="button button-primary"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => (open ? closePanel() : openPanel())}
        onPointerEnter={() => void loadSlots().catch(() => {})}
        onFocus={() => void loadSlots().catch(() => {})}
      >
        <span className="button-content">
          <VideoIcon className="button-icon button-icon-video" />
          <span>Book a call</span>
        </span>
      </button>

      <div className="book-pop" style={style} data-ready={geo ? "" : undefined}>
        <div
          ref={panelRef}
          className="book-panel"
          role="dialog"
          aria-label="Book a call"
          inert={!open}
        >
          {/* The pill's label, left where the pill was, so the morph starts from it. */}
          <span className="book-ghost" aria-hidden="true">
            <span className="button-content">
              <VideoIcon className="button-icon button-icon-video" />
              <span>Book a call</span>
            </span>
          </span>

          {/* Dates and times are locale- and zone-dependent, so the steps render only in the browser. */}
          <div ref={bodyRef} className="book-body">
            {geo && (
              <div key={step} className="book-step" data-dir={dir ?? undefined}>
                {step === "day" && (
                  <>
                    <header className="book-head">
                      <div className="book-titles">
                        <p className="book-title">{fmtMonth(month)}</p>
                        <p className="book-sub">{booking.minutes} min call</p>
                      </div>
                      <div className="book-tools">
                        <button
                          type="button"
                          className="book-icon-btn book-prev"
                          onClick={() => changeMonth(-1)}
                          disabled={!canPrev}
                          aria-label="Previous month"
                        >
                          <ChevronIcon className="book-glyph" />
                        </button>
                        <button
                          type="button"
                          className="book-icon-btn"
                          onClick={() => changeMonth(1)}
                          disabled={!canNext}
                          aria-label="Next month"
                        >
                          <ChevronIcon className="book-glyph" />
                        </button>
                        <button
                          type="button"
                          className="book-icon-btn"
                          onClick={closePanel}
                          aria-label="Close"
                        >
                          <CloseIcon className="book-glyph" />
                        </button>
                      </div>
                    </header>
                    <MonthGrid
                      key={toKey(month)}
                      month={month}
                      dir={monthDir}
                      slots={slots}
                      selected={day}
                      today={today}
                      onPick={pickDay}
                    />
                    <p className="book-foot" aria-live="polite">
                      {loadError ? (
                        <>
                          Couldn’t load times.{" "}
                          <button
                            type="button"
                            className="book-text-btn"
                            onClick={fetchSlots}
                          >
                            Retry
                          </button>{" "}
                          or{" "}
                          <a
                            className="book-text-btn"
                            href={links.call}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            open Cal.com
                          </a>
                        </>
                      ) : slots ? (
                        `Times in ${zone}`
                      ) : (
                        "Loading free times…"
                      )}
                    </p>
                  </>
                )}

                {step === "time" && day && (
                  <>
                    <StepHead
                      title={fmtDay(day)}
                      sub={`${booking.minutes} min · ${zone}`}
                      onBack={() => go("day")}
                      onClose={closePanel}
                    />
                    <div
                      ref={markOverflow}
                      className="book-slots"
                      role="list"
                      aria-label={`Free times on ${fmtDay(day)}`}
                    >
                      {(slots?.[day] ?? []).map((iso, i) => (
                        <button
                          key={iso}
                          type="button"
                          role="listitem"
                          className="book-slot"
                          data-selected={iso === slot || undefined}
                          data-autofocus={
                            (slot ? iso === slot : i === 0) || undefined
                          }
                          onClick={() => pickSlot(iso)}
                        >
                          {fmtTime(iso)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {step === "details" && day && slot && (
                  <>
                    <StepHead
                      title="Your details"
                      sub={`${fmtDay(day)} · ${fmtTime(slot)} · ${booking.minutes} min`}
                      onBack={() => go("time")}
                      onClose={closePanel}
                    />
                    <form className="book-form" onSubmit={submit}>
                      <input
                        className="book-field"
                        name="name"
                        autoComplete="name"
                        placeholder="Your name"
                        aria-label="Name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        data-autofocus
                      />
                      <input
                        className="book-field"
                        type="email"
                        name="email"
                        autoComplete="email"
                        placeholder="Email for the invite"
                        aria-label="Email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <textarea
                        className="book-field book-notes"
                        name="notes"
                        placeholder="What should we talk about? (optional)"
                        aria-label="What should we talk about? (optional)"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="book-submit"
                        disabled={submitting}
                        data-busy={submitting || undefined}
                      >
                        {submitting
                          ? "Booking…"
                          : `Book ${booking.minutes}-min call`}
                      </button>
                      {submitError ? (
                        <p className="book-error" role="alert">
                          {submitError}{" "}
                          <a
                            className="book-text-btn"
                            href={calUrl(slot, { name, email, notes })}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Finish on Cal.com
                          </a>
                        </p>
                      ) : null}
                    </form>
                  </>
                )}

                {step === "done" && day && slot && (
                  <div className="book-done">
                    <span className="book-done-mark">
                      <CheckIcon className="book-done-check" />
                    </span>
                    <p className="book-title">You’re booked</p>
                    <p className="book-sub">
                      {fmtDay(day)} at {fmtTime(slot)}.
                      <br />
                      The invite is on its way to {email.trim()}.
                    </p>
                    <button
                      type="button"
                      className="book-submit book-done-btn"
                      onClick={closePanel}
                      data-autofocus
                    >
                      Done
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepHead({
  title,
  sub,
  onBack,
  onClose,
}: {
  title: string;
  sub: string;
  onBack: () => void;
  onClose: () => void;
}) {
  return (
    <header className="book-head">
      <button
        type="button"
        className="book-icon-btn book-prev"
        onClick={onBack}
        aria-label="Back"
      >
        <ChevronIcon className="book-glyph" />
      </button>
      <div className="book-titles">
        <p className="book-title">{title}</p>
        <p className="book-sub">{sub}</p>
      </div>
      <div className="book-tools">
        <button
          type="button"
          className="book-icon-btn"
          onClick={onClose}
          aria-label="Close"
        >
          <CloseIcon className="book-glyph" />
        </button>
      </div>
    </header>
  );
}

type GridProps = {
  month: Date;
  dir: 1 | -1 | null;
  slots: Slots | null;
  selected: string | null;
  today: string;
  onPick: (key: string) => void;
};

// Monday-first month. One roving tab stop; arrow keys move by day and week.
function MonthGrid({ month, dir, slots, selected, today, onPick }: GridProps) {
  const lead = (month.getDay() + 6) % 7;
  const count = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const days = Array.from({ length: count }, (_, i) =>
    toKey(new Date(month.getFullYear(), month.getMonth(), i + 1)),
  );
  const open = (key: string) => Boolean(slots?.[key]?.length);
  const firstOpen = days.find(open);
  const initial =
    selected && days.includes(selected) ? selected : (firstOpen ?? days[0]);
  // Null until the visitor moves focus, so the tab stop can follow slots as they load.
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const tabStop = focusKey && days.includes(focusKey) ? focusKey : initial;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      e.key
    ];
    if (!step) return;
    e.preventDefault();
    const index = Math.min(
      count - 1,
      Math.max(0, days.indexOf(tabStop) + step),
    );
    const key = days[index];
    setFocusKey(key);
    e.currentTarget.querySelector<HTMLElement>(`[data-day="${key}"]`)?.focus();
  };

  return (
    <div className="book-cal" data-dir={dir ?? undefined}>
      <div className="book-week" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div
        className="book-days"
        role="grid"
        aria-label={fmtMonth(month)}
        onKeyDown={onKeyDown}
      >
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden="true" />
        ))}
        {days.map((key, i) => {
          const available = open(key);
          return (
            <button
              key={key}
              type="button"
              role="gridcell"
              className="book-day"
              data-day={key}
              data-open={available || undefined}
              data-today={key === today || undefined}
              data-selected={key === selected || undefined}
              aria-disabled={!available}
              aria-label={`${fromKey(key).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}${available ? "" : ", no free times"}`}
              tabIndex={key === tabStop ? 0 : -1}
              // Focus lands in the grid at once, so it never sits on the covered pill
              // while times load; once they arrive it moves to the first free day.
              data-autofocus={key === tabStop || undefined}
              // Before times load, focus here is the placeholder autofocus, not a
              // choice, so it mustn't pin the tab stop (arrow keys still do).
              onFocus={() => slots && setFocusKey(key)}
              onClick={() => available && onPick(key)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Fades the list's bottom edge only when there is more to scroll to.
function markOverflow(el: HTMLDivElement | null) {
  if (!el) return;
  el.toggleAttribute("data-overflow", el.scrollHeight > el.clientHeight + 1);
}
