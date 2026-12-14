/** Outage feed (through our own API route), reservoir levels (NVE) and weather (Open-Meteo). */
import { ZONES, type ZoneId } from "../data/zones";
import type { OutageFeed } from "./umm";

export type OutageResult =
  | { state: "ok"; feed: OutageFeed }
  | { state: "not_covered" }
  | { state: "no_service" }
  | { state: "error"; detail: string };

export async function fetchOutages(zone: ZoneId, signal?: AbortSignal): Promise<OutageResult> {
  // Nord Pool UMM carries no German messages (checked against the live API), so don't ask.
  if (zone === "DE-LU") return { state: "not_covered" };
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
