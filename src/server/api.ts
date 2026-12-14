/**
 * Server-side routes, run by src/worker.ts on Webflow Cloud and by the Vite dev server.
 *
 * GET <base>/api/umm?zone=SE3
 *   Production outages for a bidding zone from Nord Pool's public UMM API, which sends no
 *   CORS headers and so cannot be called from the browser. Returns an OutageFeed.
 */
import { ZONE_BY_ID, isZoneId } from "../data/zones";
import { normalise, type OutageFeed, type RawMessage } from "../lib/umm";

const UMM = "https://ummapi.nordpoolgroup.com/messages";
/** How far ahead to look. Annual nuclear outages are announced up to about three years out. */
const HORIZON_DAYS = 3 * 365;
const PAGE = 500;

const json = (body: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
  });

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
    const r = await fetchImpl(`${UMM}?${q}`, { headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`UMM answered HTTP ${r.status}`);
    const page = (await r.json()) as { items?: RawMessage[]; total?: number };
    raw.push(...(page.items ?? []));
    total = page.total ?? raw.length;
    if (!page.items?.length || raw.length >= total) break;
  }
  return { zone, fetchedAt: now, total, events: normalise(raw, zone) };
}

/** Returns null for anything that is not an API route. */
export async function handleApi(url: URL, fetchImpl: typeof fetch = fetch): Promise<Response | null> {
  if (!/\/api\/umm$/.test(url.pathname)) return null;
  const zone = url.searchParams.get("zone") ?? "";
  if (!isZoneId(zone)) return json({ error: "unknown zone" }, 400);
  if (zone === "DE-LU") return json({ error: "not_covered", detail: "German outages are not published on Nord Pool UMM" }, 404);
  try {
    return json(await ummFeed(zone, Date.now(), fetchImpl), 200, 600);
  } catch (e) {
    return json({ error: "upstream", detail: e instanceof Error ? e.message : String(e) }, 502);
  }
}
