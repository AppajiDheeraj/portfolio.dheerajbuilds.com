// The two Cal.com requests behind "Book a call".
import { profile } from "./profile";

const { booking, links } = profile;
const API = "https://api.cal.com/v2";
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export const WINDOW_DAYS = 60;

/** Free start times for each day: { "2026-01-31": ["2026-01-31T10:00:00.000+05:30"] } */
export type Slots = Record<string, string[]>;

export async function getSlots(): Promise<Slots> {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + WINDOW_DAYS);

  const query = new URLSearchParams({
    username: booking.username,
    eventTypeSlug: booking.eventSlug,
    start: start.toLocaleDateString("sv-SE"),
    end: end.toLocaleDateString("sv-SE"),
    timeZone,
  });
  const response = await fetch(`${API}/slots?${query}`, { headers: { "cal-api-version": "2024-09-04" } });
  if (!response.ok) throw new Error(`Slots request failed (${response.status})`);

  const { data } = await response.json();
  const days = Object.entries<{ start: string }[]>(data);
  return Object.fromEntries(days.map(([day, times]) => [day, times.map((time) => time.start)]));
}

export async function bookSlot(start: string, { name, email, notes }: Record<string, string>) {
  const response = await fetch(`${API}/bookings`, {
    method: "POST",
    headers: { "cal-api-version": "2024-08-13", "Content-Type": "application/json" },
    body: JSON.stringify({
      start: new Date(start).toISOString(),
      eventTypeId: booking.eventTypeId,
      attendee: { name: name.trim(), email: email.trim(), timeZone, language: "en" },
      bookingFieldsResponses: notes.trim() ? { notes: notes.trim() } : undefined,
    }),
  }).catch(() => null);
  if (response?.ok) return;

  const body = await response?.json().catch(() => null);
  const message = body?.error?.message ?? "";
  if (/email/i.test(message)) throw new Error("That email doesn’t look right.");
  if (/already|available/i.test(message)) throw new Error("That time was just taken. Pick another.", { cause: "taken" });
  throw new Error("Couldn’t book that slot.");
}

/** Cal.com's own booking page with everything filled in, for when the request fails. */
export function calLink(start: string, details: Record<string, string>) {
  const date = new Date(start).toLocaleDateString("sv-SE");
  const query = new URLSearchParams({ date, month: date.slice(0, 7), slot: new Date(start).toISOString(), ...details });
  return `${links.call}/${booking.eventSlug}?${query}`;
}
