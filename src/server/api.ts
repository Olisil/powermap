/**
 * Server-side routes, run by src/worker.ts on Webflow Cloud and by the Vite dev server. They
 * exist for the sources that send no CORS headers and so cannot be read from the browser.
 *
 * GET <base>/api/umm?zone=SE3     production outages, Nord Pool UMM            → OutageFeed
 * GET <base>/api/prices?zone=FI   day-ahead prices for Finland, Elering        → { intervals }
 * GET <base>/api/flows            live flows on the interconnectors            → FlowFeed
 */
import { ZONE_BY_ID, isZoneId } from "../data/zones";
import { parseGermanyPoland, parseStatnett, type Flow, type FlowFeed } from "../lib/flows";
import { addDays, dayStart, marketDate } from "../lib/time";
import { normalise, type OutageFeed, type RawMessage } from "../lib/umm";

const UMM = "https://ummapi.nordpoolgroup.com/messages";
/** Zones whose producers do not publish on Nord Pool UMM (checked against the live service). */
export const UMM_NOT_COVERED = ["DE-LU", "PL"];
/** How far ahead to look. Annual nuclear outages are announced up to about three years out. */
const HORIZON_DAYS = 3 * 365;
const PAGE = 500;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

async function getJson(url: string, fetchImpl: typeof fetch, who: string): Promise<unknown> {
  const r = await fetchImpl(url, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`${who} answered HTTP ${r.status}`);
  return r.json();
}

export async function ummFeed(zone: string, now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<OutageFeed> {
  if (!isZoneId(zone)) throw new Error("unknown zone");
  const z = ZONE_BY_ID[zone];
  const q = new URLSearchParams({
    messageTypes: "ProductionUnavailability",
    areas: z.eic,
    status: "Active",
    eventStartDate: new Date(now).toISOString(),
    eventStopDate: new Date(now + HORIZON_DAYS * 86400000).toISOString(),
    limit: String(PAGE),
  });
  const raw: RawMessage[] = [];
  let total = 0;
  for (let skip = 0; skip < 4 * PAGE; skip += PAGE) {
    q.set("skip", String(skip));
    const page = (await getJson(`${UMM}?${q}`, fetchImpl, "UMM")) as { items?: RawMessage[]; total?: number };
    raw.push(...(page.items ?? []));
    total = page.total ?? raw.length;
    if (!page.items?.length || raw.length >= total) break;
  }
  return { zone, fetchedAt: now, total, events: normalise(raw, zone) };
}

/* ---------- Finland: Elering (the Estonian TSO) publishes the Nord Pool prices for FI ---------- */

export interface ApiInterval {
  t0: number;
  t1: number;
  eur: number;
}
interface EleringPrices {
  success: boolean;
  data?: Record<string, { timestamp: number; price: number }[]>;
}

/** Elering rows are a start time in seconds and EUR/MWh, at the market's time step. */
export function parseElering(body: EleringPrices, area = "fi"): ApiInterval[] {
  const rows = body?.data?.[area];
  if (!body?.success || !Array.isArray(rows)) throw new Error("unexpected response");
  const sorted = [...rows].sort((a, b) => a.timestamp - b.timestamp);
  let step = 900;
  for (let i = 1; i < sorted.length; i++) step = Math.min(step, Math.max(1, sorted[i].timestamp - sorted[i - 1].timestamp));
  if (sorted.length < 2) step = 3600;
  return sorted.filter((r) => typeof r.price === "number").map((r) => ({ t0: r.timestamp * 1000, t1: (r.timestamp + step) * 1000, eur: r.price }));
}

export async function finlandPrices(now = Date.now(), fetchImpl: typeof fetch = fetch) {
  const today = marketDate(now);
  const start = new Date(dayStart(today)).toISOString();
  const end = new Date(dayStart(addDays(today, 2)) - 1000).toISOString();
  const body = (await getJson(`https://dashboard.elering.ee/api/nps/price?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, fetchImpl, "Elering")) as EleringPrices;
  return { zone: "FI", fetchedAt: now, intervals: parseElering(body) };
}

/* ---------- Flows ---------- */

/** The last Germany–Poland reading this instance saw, reused (with its own time) when Energy-Charts does not answer. */
let lastGermanyPoland: Flow | null = null;
const REUSE_MS = 6 * 3600_000;

/** One more try after a failure: both services answer most second attempts. */
async function twice(url: string, fetchImpl: typeof fetch, who: string): Promise<unknown> {
  try {
    return await getJson(url, fetchImpl, who);
  } catch {
    return getJson(url, fetchImpl, who);
  }
}

export async function flowFeed(now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<FlowFeed> {
  const day = marketDate(now);
  const [nordic, germany] = await Promise.allSettled([
    twice("https://driftsdata.statnett.no/restapi/PhysicalFlowMap/GetFlow", fetchImpl, "Statnett"),
    twice(`https://api.energy-charts.info/cbpf?country=de&start=${addDays(day, -1)}&end=${day}`, fetchImpl, "Energy-Charts"),
  ]);
  const flows: Flow[] = [];
  let partial = false;
  if (nordic.status === "fulfilled") flows.push(...parseStatnett(nordic.value as never));
  else partial = true;
  let gp: Flow | null = null;
  if (germany.status === "fulfilled") {
    try {
      gp = parseGermanyPoland(germany.value as never);
    } catch {
      gp = null;
    }
  }
  if (gp) lastGermanyPoland = gp;
  else {
    partial = true;
    if (lastGermanyPoland && now - lastGermanyPoland.at < REUSE_MS) gp = lastGermanyPoland;
  }
  if (gp) flows.push(gp);
  if (!flows.length) throw new Error(nordic.status === "rejected" ? String(nordic.reason?.message ?? nordic.reason) : "no flows");
  return partial ? { fetchedAt: now, flows, partial } : { fetchedAt: now, flows };
}

/** Returns null for anything that is not an API route. */
export async function handleApi(url: URL, fetchImpl: typeof fetch = fetch): Promise<Response | null> {
  const route = /\/api\/([a-z]+)$/.exec(url.pathname)?.[1];
  if (route !== "umm" && route !== "prices" && route !== "flows") return null;
  try {
    if (route === "flows") return json(await flowFeed(Date.now(), fetchImpl));
    const zone = url.searchParams.get("zone") ?? "";
    if (!isZoneId(zone)) return json({ error: "unknown zone" }, 400);
    if (route === "prices") {
      if (zone !== "FI") return json({ error: "not_served", detail: "only FI is served here; the other zones are read in the browser" }, 404);
      return json(await finlandPrices(Date.now(), fetchImpl));
    }
    if (UMM_NOT_COVERED.includes(zone)) return json({ error: "not_covered", detail: "outages for this zone are not published on Nord Pool UMM" }, 404);
    return json(await ummFeed(zone, Date.now(), fetchImpl));
  } catch (e) {
    return json({ error: "upstream", detail: e instanceof Error ? e.message : String(e) }, 502);
  }
}
