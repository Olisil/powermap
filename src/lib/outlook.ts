/** Outage feed (through our own API route), reservoir levels (NVE) and weather (Open-Meteo). */
import { ZONES, type ZoneId } from "../data/zones";
import type { FlowFeed } from "./flows";
import type { OutageFeed } from "./umm";

export type OutageResult =
  | { state: "ok"; feed: OutageFeed }
  | { state: "not_covered" }
  | { state: "no_service" }
  | { state: "error"; detail: string };

export async function fetchOutages(zone: ZoneId, signal?: AbortSignal): Promise<OutageResult> {
  // Nord Pool UMM carries no German or Polish messages (checked against the live API), so don't ask.
  if (zone === "DE-LU" || zone === "PL") return { state: "not_covered" };
  try {
    const r = await fetch(`${import.meta.env.BASE_URL.replace(/\/?$/, "/")}api/umm?zone=${encodeURIComponent(zone)}`, { signal });
    const type = r.headers.get("content-type") ?? "";
    // A static host answers every path with the app's own HTML: the API is not deployed.
    if (!type.includes("json")) return { state: "no_service" };
    const body = await r.json();
    if (r.ok) return { state: "ok", feed: body as OutageFeed };
    if (body?.error === "not_covered") return { state: "not_covered" };
    return { state: "error", detail: body?.detail ?? `HTTP ${r.status}` };
  } catch (e) {
    return { state: "error", detail: e instanceof Error ? e.message : String(e) };
  }
}

/* ---------- Reservoirs: NVE magasinstatistikk, weekly, per Norwegian price area ---------- */

export interface Reservoir {
  zone: ZoneId;
  date: string;
  year: number;
  week: number;
  /** Share of capacity, 0–1. */
  fill: number;
  previous: number;
  change: number;
  capacityTWh: number;
  fillTWh: number;
  nextPublish: string;
  /** Same ISO week over NVE's reference period. */
  min: number;
  median: number;
  max: number;
  /** Min/median/max for every week of the year, for the seasonal curve. */
  weeks: { week: number; min: number; median: number; max: number }[];
}
interface NveLatest {
  dato_Id: string; omrType: string; omrnr: number; iso_aar: number; iso_uke: number; fyllingsgrad: number;
  kapasitet_TWh: number; fylling_TWh: number; neste_Publiseringsdato: string; fyllingsgrad_forrige_uke: number; endring_fyllingsgrad: number;
}
interface NveStat { omrType: string; omrnr: number; iso_uke: number; minFyllingsgrad: number; medianFyllingsGrad: number; maxFyllingsgrad: number }

const NVE = "https://biapi.nve.no/magasinstatistikk/api/Magasinstatistikk";

export function parseReservoirs(latest: NveLatest[], stats: NveStat[]): Reservoir[] {
  const out: Reservoir[] = [];
  for (const row of latest) {
    if (row.omrType !== "EL" || row.omrnr < 1 || row.omrnr > 5) continue;
    const weeks = stats
      .filter((s) => s.omrType === "EL" && s.omrnr === row.omrnr)
      .map((s) => ({ week: s.iso_uke, min: s.minFyllingsgrad, median: s.medianFyllingsGrad, max: s.maxFyllingsgrad }))
      .sort((a, b) => a.week - b.week);
    const w = weeks.find((x) => x.week === row.iso_uke);
    if (!w) continue;
    out.push({
      zone: `NO${row.omrnr}` as ZoneId, date: row.dato_Id, year: row.iso_aar, week: row.iso_uke,
      fill: row.fyllingsgrad, previous: row.fyllingsgrad_forrige_uke, change: row.endring_fyllingsgrad,
      capacityTWh: row.kapasitet_TWh, fillTWh: row.fylling_TWh, nextPublish: row.neste_Publiseringsdato,
      min: w.min, median: w.median, max: w.max, weeks,
    });
  }
  return out;
}

export async function fetchReservoirs(signal?: AbortSignal): Promise<Reservoir[]> {
  const [a, b] = await Promise.all([
    fetch(`${NVE}/HentOffentligDataSisteUke`, { signal }),
    fetch(`${NVE}/HentOffentligDataMinMaxMedian`, { signal }),
  ]);
  if (!a.ok || !b.ok) throw new Error(`NVE answered HTTP ${a.ok ? b.status : a.status}`);
  return parseReservoirs(await a.json(), await b.json());
}

/* ---------- Weather: Open-Meteo 16-day forecast, one point per zone ---------- */

export interface WeatherDay {
  date: string;
  /** °C */
  temp: number | null;
  tempMin: number | null;
  /** m/s at 10 m */
  wind: number | null;
  /** mm */
  precip: number | null;
  /** MJ/m² */
  sun: number | null;
}
export type Weather = Partial<Record<ZoneId, WeatherDay[]>>;

interface MeteoLoc {
  daily: { time: string[]; temperature_2m_mean: (number | null)[]; temperature_2m_min: (number | null)[]; wind_speed_10m_mean: (number | null)[]; precipitation_sum: (number | null)[]; shortwave_radiation_sum: (number | null)[] };
}

export function parseWeather(json: unknown): Weather {
  const list = (Array.isArray(json) ? json : [json]) as MeteoLoc[];
  const out: Weather = {};
  ZONES.forEach((z, i) => {
    const d = list[i]?.daily;
    if (!d) return;
    out[z.id] = d.time
      .map((date, k) => ({ date, temp: d.temperature_2m_mean[k], tempMin: d.temperature_2m_min[k], wind: d.wind_speed_10m_mean[k], precip: d.precipitation_sum[k], sun: d.shortwave_radiation_sum[k] }))
      .filter((x) => x.temp != null || x.wind != null);
  });
  return out;
}

export async function fetchWeather(signal?: AbortSignal): Promise<Weather> {
  const q = new URLSearchParams({
    latitude: ZONES.map((z) => z.weather.lat).join(","),
    longitude: ZONES.map((z) => z.weather.lon).join(","),
    daily: "temperature_2m_mean,temperature_2m_min,wind_speed_10m_mean,precipitation_sum,shortwave_radiation_sum",
    forecast_days: "16",
    timezone: "Europe/Stockholm",
    wind_speed_unit: "ms",
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal });
  if (!r.ok) throw new Error(`Open-Meteo answered HTTP ${r.status}`);
  return parseWeather(await r.json());
}

/* ---------- Map layers: live flows (own route) and a weather grid (Open-Meteo, hourly) ---------- */


export type FlowResult = { state: "ok"; feed: FlowFeed } | { state: "no_service" } | { state: "error"; detail: string };

export async function fetchFlows(signal?: AbortSignal): Promise<FlowResult> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL.replace(/\/?$/, "/")}api/flows`, { signal });
    if (!(r.headers.get("content-type") ?? "").includes("json")) return { state: "no_service" };
    const body = await r.json();
    if (r.ok && Array.isArray(body?.flows)) return { state: "ok", feed: body as FlowFeed };
    return { state: "error", detail: body?.detail ?? `HTTP ${r.status}` };
  } catch (e) {
    return { state: "error", detail: e instanceof Error ? e.message : String(e) };
  }
}

export interface GridPoint {
  lon: number;
  lat: number;
}
export interface WeatherGrid {
  /** Start of the first hour, ms. */
  start: number;
  hours: number;
  points: {
    lon: number;
    lat: number;
    /** Wind speed at 100 m, m/s, per hour. */
    wind: (number | null)[];
    /** Direction the wind comes from, degrees, per hour. */
    dir: (number | null)[];
    /** Global horizontal irradiance, W/m², per hour. */
    sun: (number | null)[];
  }[];
}
interface MeteoHourly {
  hourly: { time: string[]; wind_speed_100m: (number | null)[]; wind_direction_100m: (number | null)[]; shortwave_radiation: (number | null)[] };
}

export function parseWeatherGrid(json: unknown, points: GridPoint[], start: number): WeatherGrid {
  const list = (Array.isArray(json) ? json : [json]) as MeteoHourly[];
  if (!list[0]?.hourly?.time) throw new Error("unexpected response");
  return {
    start,
    hours: list[0].hourly.time.length,
    points: points
      .map((p, i) => ({ ...p, h: list[i]?.hourly }))
      .filter((p) => p.h)
      .map((p) => ({ lon: p.lon, lat: p.lat, wind: p.h.wind_speed_100m, dir: p.h.wind_direction_100m, sun: p.h.shortwave_radiation })),
  };
}

/** Hourly wind and sun for today and tomorrow (market days) on a grid of points. */
export async function fetchWeatherGrid(points: GridPoint[], today: string, tomorrow: string, start: number, signal?: AbortSignal): Promise<WeatherGrid> {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(","),
    longitude: points.map((p) => p.lon).join(","),
    hourly: "wind_speed_100m,wind_direction_100m,shortwave_radiation",
    start_date: today,
    end_date: tomorrow,
    timezone: "Europe/Stockholm",
    wind_speed_unit: "ms",
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal });
  if (!r.ok) throw new Error(`Open-Meteo answered HTTP ${r.status}`);
  return parseWeatherGrid(await r.json(), points, start);
}
