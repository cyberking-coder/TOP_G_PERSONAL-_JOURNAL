import type { SessionWindow } from "./types";

// IST is a fixed UTC+05:30 offset with no daylight saving, so conversion is arithmetic.
const IST_OFFSET_MIN = 330;

export const OFF_SESSION = "Off-session";

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** IST date + IST time → UTC ISO string. */
export function istToUtcIso(date: string, time: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const utcMs = Date.UTC(y, mo - 1, d, 0, 0) + (toMinutes(time) - IST_OFFSET_MIN) * 60_000;
  return new Date(utcMs).toISOString();
}

/** UTC ISO → { date: YYYY-MM-DD, time: HH:MM } in IST. */
export function utcIsoToIst(iso: string): { date: string; time: string } {
  const shifted = new Date(new Date(iso).getTime() + IST_OFFSET_MIN * 60_000);
  const date = shifted.toISOString().slice(0, 10);
  const time = shifted.toISOString().slice(11, 16);
  return { date, time };
}

export function todayIst(now: Date = new Date()): string {
  return utcIsoToIst(now.toISOString()).date;
}

export function nowIstTime(now: Date = new Date()): string {
  return utcIsoToIst(now.toISOString()).time;
}

export function dayOfWeek(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function inWindow(time: string, w: Pick<SessionWindow, "startIst" | "endIst">): boolean {
  const t = toMinutes(time);
  const s = toMinutes(w.startIst);
  const e = toMinutes(w.endIst);
  return s <= e ? t >= s && t < e : t >= s || t < e;
}

/** Session name for an IST entry time, from the blueprint windows. */
export function deriveSession(time: string, windows: SessionWindow[]): string {
  return windows.find((w) => inWindow(time, w))?.name ?? OFF_SESSION;
}

export function durationMinutes(entryIso?: string, exitIso?: string): number | undefined {
  if (!entryIso || !exitIso) return undefined;
  const diff = (new Date(exitIso).getTime() - new Date(entryIso).getTime()) / 60_000;
  return diff >= 0 ? diff : undefined;
}

export function formatDuration(min?: number): string {
  if (min === undefined) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Exit time is entered as HH:MM; if it is earlier than entry it is the next IST day. */
export function exitIsoFrom(date: string, entryTime: string, exitTime: string): string {
  const iso = istToUtcIso(date, exitTime);
  if (toMinutes(exitTime) < toMinutes(entryTime)) {
    return new Date(new Date(iso).getTime() + 86_400_000).toISOString();
  }
  return iso;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
