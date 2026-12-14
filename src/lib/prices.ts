/**
 * Day-ahead prices, fetched in the browser from three open sources that allow cross-origin
 * requests (checked from nassau.se):
 *  - Sweden:  elprisetjustnu.se          (15-minute, EUR and SEK per kWh)
 *  - Norway:  hvakosterstrommen.no       (hourly, EUR and NOK per kWh)
 *  - Denmark, Germany–Luxembourg and Poland: SMARD.de, Bundesnetzagentur (15-minute, EUR/MWh, CC BY 4.0)
 * Finland has no such source: its prices come from Elering, the Estonian grid operator, through
 * this app's own /api/prices route (15-minute, EUR/MWh).
 * All are the results of the same European day-ahead auction (SDAC), which is settled in EUR.
 */
import { ZONE_BY_ID, type ZoneId } from "../data/zones";
import { addDays, dayStart, hourOf, marketDate } from "./time";

export interface Interval {
  t0: number;
  t1: number;
  /** EUR/MWh. */
  eur: number;
  /** Price per kWh in the zone's own currency, when the source publishes one. */
  local?: number;
  /** Exchange rate the source used for `local`, local currency per EUR. */
  exr?: number;
}
export interface PriceSource {
  name: string;
  url: string;
  licence: string;
}
export interface ZonePrices {
  zone: ZoneId;
  intervals: Interval[];
  source: PriceSource;
  fetchedAt: number;
  /** Set when nothing could be loaded for today. */
  error?: string;
}

export const SOURCES: Record<"SE" | "NO" | "SMARD" | "ELERING", PriceSource> = {
  SE: { name: "Elpriset just nu.se", url: "https://www.elprisetjustnu.se/", licence: "Fri användning med länk" },
  NO: { name: "Hva koster strømmen.no", url: "https://www.hvakosterstrommen.no/", licence: "Fri bruk med lenke" },
  SMARD: { name: "Bundesnetzagentur | SMARD.de", url: "https://www.smard.de/", licence: "CC BY 4.0" },
  ELERING: { name: "Elering", url: "https://dashboard.elering.ee/", licence: "Open data" },
};

interface NordicRow {
  EUR_per_kWh: number;
  EXR: number;
  time_start: string;
  time_end: string;
  SEK_per_kWh?: number;
  NOK_per_kWh?: number;
}

/** elprisetjustnu.se and hvakosterstrommen.no share one format. */
export function parseNordic(rows: unknown): Interval[] {
  if (!Array.isArray(rows)) throw new Error("unexpected response");
  return (rows as NordicRow[]).map((r) => {
    const t0 = Date.parse(r.time_start);
    const t1 = Date.parse(r.time_end);
    const local = r.SEK_per_kWh ?? r.NOK_per_kWh;
    if (!Number.isFinite(t0) || !Number.isFinite(t1) || typeof r.EUR_per_kWh !== "number") throw new Error("unexpected row");
    return { t0, t1, eur: r.EUR_per_kWh * 1000, local, exr: r.EXR };
  });
}

/** SMARD chart_data series: [[unixMs, EUR/MWh | null], …] at a fixed step. */
export function parseSmard(json: unknown, stepMs = 15 * 60000): Interval[] {
  const series = (json as { series?: [number, number | null][] })?.series;
  if (!Array.isArray(series)) throw new Error("unexpected response");
  const out: Interval[] = [];
  for (const [t, v] of series) if (typeof v === "number") out.push({ t0: t, t1: t + stepMs, eur: v });
  return out;
}

/** SMARD filter ids for day-ahead prices by bidding zone. */
const SMARD_FILTER: Partial<Record<ZoneId, number>> = { "DE-LU": 4169, DK1: 252, DK2: 253, PL: 257 };

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new HttpError(r.status, url);
  return r.json();
}
export class HttpError extends Error {
  constructor(public status: number, url: string) {
    super(`HTTP ${status} from ${new URL(url).host}`);
  }
}

async function fetchNordic(zone: ZoneId, host: string, dates: string[], signal?: AbortSignal): Promise<Interval[]> {
  const days = await Promise.all(
    dates.map(async (d, i) => {
      const [y, m, dd] = d.split("-");
      try {
        return parseNordic(await getJson(`${host}/api/v1/prices/${y}/${m}-${dd}_${zone}.json`, signal));
      } catch (e) {
        // Tomorrow is published around 13:00 CET; until then the file is simply missing.
        if (i > 0 && e instanceof HttpError && e.status === 404) return [];
        throw e;
      }
    }),
  );
  return days.flat();
}

async function fetchSmard(zone: ZoneId, from: number, to: number, signal?: AbortSignal): Promise<Interval[]> {
  const f = SMARD_FILTER[zone]!;
  const region = "DE-LU";
  const base = `https://www.smard.de/app/chart_data/${f}/${region}`;
  const index = (await getJson(`${base}/index_quarterhour.json`, signal)) as { timestamps: number[] };
  // Files hold one week each, starting Monday 00:00 CET.
  const ts = index.timestamps.filter((t) => t < to && t + 8 * 86400000 > from).slice(-2);
  const files = await Promise.all(ts.map((t) => getJson(`${base}/${f}_${region}_quarterhour_${t}.json`, signal)));
  return files.flatMap((j) => parseSmard(j)).filter((iv) => iv.t1 > from && iv.t0 < to);
}

/** Finland, through this app's own route (see src/server/api.ts). */
async function fetchFromApi(zone: ZoneId, from: number, to: number, signal?: AbortSignal): Promise<Interval[]> {
  const url = `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}api/prices?zone=${encodeURIComponent(zone)}`;
  const r = await fetch(url, { signal });
  if (!(r.headers.get("content-type") ?? "").includes("json")) throw new Error("price route not running");
  const body = (await r.json()) as { intervals?: Interval[]; detail?: string };
  if (!r.ok || !Array.isArray(body.intervals)) throw new Error(body.detail ?? `HTTP ${r.status}`);
  return body.intervals
    .filter((iv) => Number.isFinite(iv.t0) && Number.isFinite(iv.t1) && typeof iv.eur === "number" && iv.t1 > from && iv.t0 < to)
    .map((iv) => ({ t0: iv.t0, t1: iv.t1, eur: iv.eur }));
}

export interface PriceWindow {
  today: string;
  tomorrow: string;
  start: number;
  mid: number;
  end: number;
}

export function priceWindow(now: number): PriceWindow {
  const today = marketDate(now);
  const tomorrow = addDays(today, 1);
  return { today, tomorrow, start: dayStart(today), mid: dayStart(tomorrow), end: dayStart(addDays(today, 2)) };
}

export async function fetchZonePrices(zone: ZoneId, win: PriceWindow, signal?: AbortSignal): Promise<ZonePrices> {
  const country = ZONE_BY_ID[zone].country;
  const source = country === "SE" ? SOURCES.SE : country === "NO" ? SOURCES.NO : country === "FI" ? SOURCES.ELERING : SOURCES.SMARD;
  // The auction result for tomorrow is published around 12:45–13:00 CET; don't ask before noon.
  const dates = hourOf(Date.now()) >= 12 ? [win.today, win.tomorrow] : [win.today];
  try {
    let intervals: Interval[];
    if (country === "SE") intervals = await fetchNordic(zone, "https://www.elprisetjustnu.se", dates, signal);
    else if (country === "NO") intervals = await fetchNordic(zone, "https://www.hvakosterstrommen.no", dates, signal);
    else if (country === "FI") intervals = await fetchFromApi(zone, win.start, win.end, signal);
    else intervals = await fetchSmard(zone, win.start, win.end, signal);
    intervals.sort((a, b) => a.t0 - b.t0);
    if (!intervals.some((iv) => iv.t0 < win.mid)) throw new Error("no prices for today");
    return { zone, intervals, source, fetchedAt: Date.now() };
  } catch (e) {
    return { zone, intervals: [], source, fetchedAt: Date.now(), error: e instanceof Error ? e.message : String(e) };
  }
}

/** The interval that covers `t`, if any. */
export function intervalAt(intervals: Interval[], t: number): Interval | undefined {
  let lo = 0;
  let hi = intervals.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const iv = intervals[mid];
    if (t < iv.t0) hi = mid - 1;
    else if (t >= iv.t1) lo = mid + 1;
    else return iv;
  }
  return undefined;
}

export function intervalsBetween(intervals: Interval[], from: number, to: number): Interval[] {
  return intervals.filter((iv) => iv.t0 >= from && iv.t1 <= to);
}

/** Time-weighted mean of f over the intervals. */
export function weightedMean(intervals: Interval[], f: (iv: Interval) => number): number {
  let sum = 0;
  let w = 0;
  for (const iv of intervals) {
    const d = iv.t1 - iv.t0;
    sum += f(iv) * d;
    w += d;
  }
  return w ? sum / w : NaN;
}
