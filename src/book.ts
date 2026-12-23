import { profile } from "./profile";
import css from "./styles/book.css?inline"; // a plain import would put it in the page's HTML

/*
  "Book a call" pill that morphs into a booking panel. Loaded on the first sign of intent.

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

const { booking, links } = profile;
const WINDOW_DAYS = 60;
const PANEL_MAX_W = 320;
const NARROW_MAX_W = 400; // stacked layout: the card spans the row, up to this width
const CLOSE_MS = 320; // matches the close clip-path transition in book.css
const STEPS: Step[] = ["day", "time", "details", "done"];

const toKey = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const fromKey = (key: string) => new Date(`${key}T00:00`);
const monthStart = (d: Date, add = 0) => new Date(d.getFullYear(), d.getMonth() + add, 1);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
// The readable name ("India Standard Time", "Eastern Time"), not the IANA id, whose
// city can be a legacy spelling such as "Calcutta". Falls back to that city.
const zoneLabel = (() => {
  try {
    const name = new Intl.DateTimeFormat(undefined, { timeZone: zone, timeZoneName: "longGeneric" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    if (name && !/^GMT[+-]/.test(name)) return name;
  } catch {
    // Older engines without longGeneric: use the city below.
  }
  return zone.split("/").pop()!.replaceAll("_", " ");
})();

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const fmtDay = (key: string) => fromKey(key).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
const fmtMonth = (d: Date) => d.toLocaleDateString([], { month: "long", year: "numeric" });

const cal = (path: string, version: string, init?: RequestInit) =>
  fetch(`https://api.cal.com/v2${path}`, { ...init, headers: { "cal-api-version": version, ...(init && { "Content-Type": "application/json" }) } });

// One request for the whole booking window, shared by the hover prefetch and the panel.
let request: Promise<Slots> | null = null;

function loadSlots() {
  const end = new Date();
  end.setDate(end.getDate() + WINDOW_DAYS);
  const query = new URLSearchParams({ username: booking.username, eventTypeSlug: booking.eventSlug, start: toKey(new Date()), end: toKey(end), timeZone: zone });
  return (request ??= cal(`/slots?${query}`, "2024-09-04")
    .then(async (res) => {
      if (!res.ok) throw new Error(`Slots request failed (${res.status})`);
      const { data } = (await res.json()) as { data: Record<string, { start: string }[]> };
      return Object.fromEntries(Object.entries(data).map(([key, list]) => [key, list.map((s) => s.start)]));
    })
    .catch((error) => {
      request = null; // let the next open retry
      throw error;
    }));
}

async function createBooking(start: string, { name, email, notes }: typeof fields) {
  const res = await cal("/bookings", "2024-08-13", {
    method: "POST",
    body: JSON.stringify({
      start: new Date(start).toISOString(),
      eventTypeId: booking.eventTypeId,
      attendee: { name: name.trim(), email: email.trim(), timeZone: zone, language: "en" },
      ...(notes.trim() && { bookingFieldsResponses: { notes: notes.trim() } }),
    }),
  });
  if (res.ok) return;
  const message: string = (await res.json().catch(() => null))?.error?.message ?? "";
  if (/email/i.test(message)) throw new Error("That email doesn’t look right.");
  if (/no longer available|already|unavailable/i.test(message)) throw new Error("That time was just taken. Pick another.");
  throw new Error("Couldn’t book that slot.");
}

// Cal.com's own page with everything prefilled: the fallback when the API fails.
function calUrl() {
  const params = new URLSearchParams({ date: toKey(new Date(slot!)), month: toKey(new Date(slot!)).slice(0, 7), slot: new Date(slot!).toISOString() });
  for (const [key, value] of Object.entries(fields)) if (value) params.set(key, value);
  return `${links.call}/${booking.eventSlug}?${params}`;
}

const glyph = (d: string, name = "book-glyph") =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" class="${name}"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEVRON = glyph("M6 3.5 10.5 8 6 12.5");
const iconButton = (act: string, label: string, icon: string, extra = "") =>
  `<button type="button" class="book-icon-btn ${extra}" data-act="${act}" aria-label="${label}">${icon}</button>`;
const CLOSE = iconButton("close", "Close", glyph("m4.5 4.5 7 7m0-7-7 7"));
const head = (title: string, sub: string, back: Step | null, tools = "") => `<header class="book-head">
  ${back ? iconButton(back, "Back", CHEVRON, "book-prev") : ""}
  <div class="book-titles"><p class="book-title">${title}</p><p class="book-sub">${sub}</p></div>
  <div class="book-tools">${tools}${CLOSE}</div>
</header>`;
const external = `target="_blank" rel="noopener noreferrer"`;

document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);
const root = document.querySelector<HTMLElement>(".book")!;
const trigger = root.querySelector("button")!;
const row = root.parentElement!;
root.insertAdjacentHTML(
  "beforeend",
  `<div class="book-pop"><div class="book-panel" role="dialog" aria-label="Book a call" inert>
    <span class="book-ghost" aria-hidden="true">${trigger.innerHTML}</span>
    <div class="book-body"></div>
  </div></div>`,
);
const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const pop = $(".book-pop");
const panel = $(".book-panel");
const body = $(".book-body");

let open = false;
let step: Step = "day";
let slots: Slots | null = null;
let month = monthStart(new Date());
let day: string | null = null;
let slot: string | null = null;
let focusKey: string | null = null; // the day the visitor moved focus to
let submitting = false;
let resetTimer = 0;
let focusFrame = 0;
const fields = { name: "", email: "", notes: "" };

// Where the panel sits relative to the pill. On desktop it starts at the pill's left
// edge and shifts left only as far as it must to stay inside the actions row. In the
// stacked layout it lines up with the row's left edge, so on a phone it sits on the
// same gutters as the rest of the page.
function measure() {
  const left = root.offsetLeft - row.offsetLeft;
  const narrow = matchMedia("(max-width: 860px)").matches;
  const w = Math.min(narrow ? NARROW_MAX_W : PANEL_MAX_W, row.clientWidth);
  const x = (narrow ? 0 : Math.max(0, Math.min(left, row.clientWidth - w))) - left;
  const geometry = { "--pop-x": x, "--pop-w": w, "--bx": -x, "--bw": trigger.offsetWidth, "--bh": trigger.offsetHeight };
  for (const [key, value] of Object.entries(geometry)) pop.style.setProperty(key, `${value}px`);
  // The card hugs whatever the current step needs, so it never leaves a blank band.
  pop.style.setProperty("--pop-h", `${body.offsetHeight}px`);
}

function autofocus() {
  cancelAnimationFrame(focusFrame);
  if (open) focusFrame = requestAnimationFrame(() => panel.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true }));
}

const views: Record<Step, () => string> = {
  day: () => `${head("", `${booking.minutes} min call`, null, iconButton("prev", "Previous month", CHEVRON, "book-prev") + iconButton("next", "Next month", CHEVRON))}
    <div class="book-cal"></div>
    <p class="book-foot" aria-live="polite"></p>`,
  time: () => `${head(fmtDay(day!), `${booking.minutes} min · ${zoneLabel}`, "day")}
    <div class="book-slots" role="list" aria-label="Free times on ${fmtDay(day!)}">${slots![day!]
      .map((iso, i) => `<button type="button" role="listitem" class="book-slot" data-act="slot" data-slot="${i}"
        ${iso === slot ? "data-selected" : ""} ${(slot ? iso === slot : i === 0) ? "data-autofocus" : ""}>${fmtTime(iso)}</button>`)
      .join("")}</div>`,
  details: () => `${head("Your details", `${fmtDay(day!)} · ${fmtTime(slot!)} · ${booking.minutes} min`, "time")}
    <form class="book-form">
      <input class="book-field" name="name" autocomplete="name" placeholder="Your name" aria-label="Name" required data-autofocus>
      <input class="book-field" type="email" name="email" autocomplete="email" placeholder="Email for the invite" aria-label="Email" required>
      <textarea class="book-field book-notes" name="notes" placeholder="What should we talk about? (optional)" aria-label="What should we talk about? (optional)" rows="3"></textarea>
      <button type="submit" class="book-submit"></button>
    </form>`,
  done: () => `<div class="book-done">
      <span class="book-done-mark">${glyph("m3.5 8.5 3 3 6-7", "book-done-check")}</span>
      <p class="book-title">You’re booked</p>
      <p class="book-sub">${fmtDay(day!)} at ${fmtTime(slot!)}.<br>The invite is on its way to </p>
      <button type="button" class="book-submit book-done-btn" data-act="close" data-autofocus>Done</button>
    </div>`,
};

function show(next: Step, animate = true) {
  const dir = STEPS.indexOf(next) > STEPS.indexOf(step) ? 1 : -1;
  step = next;
  body.innerHTML = `<div class="book-step" ${animate ? `data-dir="${dir}"` : ""}>${views[step]()}</div>`;
  if (step === "day") {
    showMonth();
    showFoot();
  }
  if (step === "time") {
    // Fades the list's bottom edge only when there is more to scroll to.
    const list = $(".book-slots");
    list.toggleAttribute("data-overflow", list.scrollHeight > list.clientHeight + 1);
  }
  if (step === "details") {
    for (const [name, value] of Object.entries(fields)) $<HTMLInputElement>(`[name=${name}]`).value = value;
    showBusy();
  }
  if (step === "done") $(".book-sub").append(`${fields.email.trim()}.`);
  autofocus();
  resetWhenDone();
}

// Monday-first month. One roving tab stop; arrow keys move by day and week.
function showMonth(dir?: 1 | -1) {
  focusKey = null;
  $(".book-title").textContent = fmtMonth(month);
  $<HTMLButtonElement>("[data-act=prev]").disabled = month <= monthStart(new Date());
  $<HTMLButtonElement>("[data-act=next]").disabled = month >= monthStart(new Date(Date.now() + WINDOW_DAYS * 86_400_000));
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: count }, (_, i) => toKey(new Date(month.getFullYear(), month.getMonth(), i + 1)));
  $(".book-cal").outerHTML = `<div class="book-cal" ${dir ? `data-dir="${dir}"` : ""}>
    <div class="book-week" aria-hidden="true">${[..."MTWTFSS"].map((d) => `<span>${d}</span>`).join("")}</div>
    <div class="book-days" role="grid" aria-label="${fmtMonth(month)}">${"<span aria-hidden=true></span>".repeat((month.getDay() + 6) % 7)}${days
      .map((key, i) => `<button type="button" role="gridcell" class="book-day" data-act="pick" data-day="${key}">${i + 1}</button>`)
      .join("")}</div>
  </div>`;
  showSlots();
}

// Updates the days in place, so free ones fade in when the times arrive.
function showSlots() {
  const days = [...root.querySelectorAll<HTMLElement>(".book-day")];
  const free = (el: HTMLElement) => Boolean(slots?.[el.dataset.day!]?.length);
  const is = (key: string | null) => days.find((el) => el.dataset.day === key);
  const tabStop = is(focusKey) ?? is(day) ?? days.find(free) ?? days[0];
  for (const el of days) {
    const key = el.dataset.day!;
    el.toggleAttribute("data-open", free(el));
    el.toggleAttribute("data-today", key === toKey(new Date()));
    el.toggleAttribute("data-selected", key === day);
    // Focus lands in the grid at once, so it never sits on the covered pill
    // while times load; once they arrive it moves to the first free day.
    el.toggleAttribute("data-autofocus", el === tabStop);
    el.tabIndex = el === tabStop ? 0 : -1;
    el.ariaDisabled = String(!free(el));
    el.ariaLabel = fromKey(key).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) + (free(el) ? "" : ", no free times");
  }
}

// A live region, so it's only written when what it says changes.
function showFoot(failed = false) {
  $(".book-foot").innerHTML = failed
    ? `Couldn’t load times. <button type="button" class="book-text-btn" data-act="retry">Retry</button> or <a class="book-text-btn" href="${links.call}" ${external}>open Cal.com</a>`
    : slots ? `Times in ${zoneLabel}` : "Loading free times…";
}

async function fetchSlots() {
  showFoot();
  try {
    slots = await loadSlots();
  } catch {
    return showFoot(true);
  }
  // Nothing left this month: open on the first month that has a free slot.
  const free = Object.keys(slots).filter((key) => slots![key].length);
  if (free.length && !free.some((key) => key.startsWith(toKey(month).slice(0, 7)))) {
    month = monthStart(fromKey(free[0]));
    showMonth();
  } else showSlots();
  showFoot();
  autofocus();
}

function showBusy() {
  const button = $<HTMLButtonElement>(".book-submit");
  button.disabled = submitting;
  button.toggleAttribute("data-busy", submitting);
  button.textContent = submitting ? "Booking…" : `Book ${booking.minutes}-min call`;
}

async function submit() {
  if (submitting) return;
  submitting = true;
  const booked = { day, slot }; // the visitor can go back and pick another while this one sends
  root.querySelector(".book-error")?.remove();
  showBusy();
  let error = "";
  try {
    await createBooking(slot!, fields);
  } catch (e) {
    error = e instanceof Error ? e.message : "Couldn’t book that slot.";
  }
  submitting = false;
  if (!error) {
    ({ day, slot } = booked);
    return show("done");
  }
  if (step !== "details") return;
  showBusy();
  $(".book-form").insertAdjacentHTML("beforeend", `<p class="book-error" role="alert">${error} <a class="book-text-btn" ${external}>Finish on Cal.com</a></p>`);
  $<HTMLAnchorElement>(".book-error a").href = calUrl();
}

// A finished booking starts fresh next time, but only after the panel has shrunk
// away, so the visitor never sees the content swap.
function resetWhenDone() {
  clearTimeout(resetTimer);
  if (open || step !== "done") return;
  resetTimer = window.setTimeout(() => {
    day = slot = request = slots = null;
    fields.notes = "";
    show("day", false);
  }, CLOSE_MS);
}

function setOpen(next: boolean) {
  measure();
  void panel.offsetWidth; // settle the closed shape first, so even the first open morphs
  open = next;
  root.toggleAttribute("data-open", open);
  trigger.ariaExpanded = String(open);
  if (!open && panel.contains(document.activeElement)) trigger.focus({ preventScroll: true });
  panel.inert = !open;
  resetWhenDone();
  if (!open) return;
  autofocus();
  if (!slots) fetchSlots();
}

export const toggle = () => setOpen(!open);
export const prefetch = () => void loadSlots().catch(() => {});

const changeMonth = (dir: 1 | -1) => {
  month = monthStart(month, dir);
  showMonth(dir);
};
const actions: Record<string, (el: HTMLElement) => void> = {
  close: () => setOpen(false),
  prev: () => changeMonth(-1),
  next: () => changeMonth(1),
  retry: () => fetchSlots(),
  day: () => show("day"),
  time: () => show("time"),
  pick: (el) => {
    if (!el.hasAttribute("data-open")) return;
    if (el.dataset.day !== day) slot = null;
    day = el.dataset.day!;
    show("time");
  },
  slot: (el) => {
    slot = slots![day!][+el.dataset.slot!];
    show("details");
  },
};

panel.addEventListener("click", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-act]");
  if (el) actions[el.dataset.act!](el);
});
panel.addEventListener("submit", (e) => {
  e.preventDefault();
  submit();
});
panel.addEventListener("input", (e) => {
  const { name, value } = e.target as HTMLInputElement;
  fields[name as keyof typeof fields] = value;
  const link = root.querySelector<HTMLAnchorElement>(".book-error a");
  if (link) link.href = calUrl();
});
panel.addEventListener("focusin", (e) => {
  // Before times load, focus here is the placeholder autofocus, not a
  // choice, so it mustn't pin the tab stop (arrow keys still do).
  const key = (e.target as HTMLElement).dataset.day;
  if (!key || !slots || key === focusKey) return;
  focusKey = key;
  showSlots();
});
panel.addEventListener("keydown", (e) => {
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  const days = [...root.querySelectorAll<HTMLElement>(".book-day")];
  if (!move || !days.includes(e.target as HTMLElement)) return;
  e.preventDefault();
  const next = days[Math.min(days.length - 1, Math.max(0, days.findIndex((el) => el.tabIndex === 0) + move))];
  focusKey = next.dataset.day!;
  showSlots();
  next.focus();
});
document.addEventListener("keydown", (e) => {
  if (open && e.key === "Escape") setOpen(false);
});
document.addEventListener("pointerdown", (e) => {
  if (open && !root.contains(e.target as Node)) setOpen(false);
});

show("day", false);
measure();
const resize = new ResizeObserver(measure);
resize.observe(row);
resize.observe(trigger); // the pill widens once Geist loads
resize.observe(body);
