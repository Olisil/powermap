/** All four countries share Central European Time; the market day runs midnight to midnight CET. */
export const TZ = "Europe/Stockholm";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function parts(ts: number) {
  const o: Record<string, number> = {};
  for (const p of partsFmt.formatToParts(ts)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Offset of CET/CEST from UTC at `ts`, in ms. */
export function tzOffset(ts: number): number {
  const p = parts(ts);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ts / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Market date (YYYY-MM-DD, CET) that `ts` falls on. */
export function marketDate(ts: number): string {
  const p = parts(ts);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** UTC ms of 00:00 CET on a market date. */
export function dayStart(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let ts = guess - tzOffset(guess);
  ts = guess - tzOffset(ts); // settle across a DST change
  return ts;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** "14:15" in CET. */
export function clock(ts: number): string {
  const p = parts(ts);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function hourOf(ts: number): number {
  return parts(ts).hour;
}

export function formatDate(ts: number, lang: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Intl.DateTimeFormat(lang === "sv" ? "sv-SE" : "en-GB", { timeZone: TZ, ...opts }).format(ts);
}

/** ISO week number of a market date. */
export function isoWeek(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7);
}
