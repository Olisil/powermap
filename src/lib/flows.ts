/**
 * Live physical flows on the interconnectors.
 *
 * Nordic links come from Statnett's driftsdata (the feed behind statnett.no's Nordic power
 * flow map): one figure per pair of areas, positive when power runs from `OutAreaElspotId` to
 * `InAreaElspotId`. That sign was checked against the same feed's country balances. The feed
 * also has the cables to Estonia, Lithuania, the Netherlands and Great Britain.
 * Germany–Poland is not in that feed and comes from Energy-Charts (Fraunhofer ISE, ENTSO-E
 * data): Germany's physical exchange with each neighbour in GW, negative when Germany exports;
 * it runs a couple of hours behind.
 */
import { isOutside, LINKS, OUTSIDE } from "../data/links";

export interface Flow {
  /** Link id from data/links.ts. */
  id: string;
  /** MW from the link's `a` to its `b`; negative runs the other way. */
  mw: number;
  /** When it was measured, ms. */
  at: number;
  source: "statnett" | "energy-charts";
}
export interface FlowFeed {
  fetchedAt: number;
  flows: Flow[];
  /** True when one of the two sources did not answer, so some links have no reading. */
  partial?: boolean;
}

export interface StatnettFlow {
  OutAreaElspotId: string;
  InAreaElspotId: string;
  Value: number;
  MeasureDate: number;
}
export interface EnergyChartsCbpf {
  unix_seconds: number[];
  countries: { name: string; data: (number | null)[] }[];
}

/** Statnett's names for an area: Germany is "DE"; Great Britain goes by two names. */
const statnettArea = (area: string): string[] => (area === "DE-LU" ? ["DE"] : isOutside(area) ? OUTSIDE[area].statnett : [area]);

export function parseStatnett(rows: StatnettFlow[]): Flow[] {
  if (!Array.isArray(rows)) throw new Error("unexpected response");
  const out: Flow[] = [];
  for (const link of LINKS) {
    const a = statnettArea(link.a);
    const b = statnettArea(link.b);
    const fwd = rows.find((r) => a.includes(r.OutAreaElspotId) && b.includes(r.InAreaElspotId));
    const rev = rows.find((r) => b.includes(r.OutAreaElspotId) && a.includes(r.InAreaElspotId));
    const row = fwd ?? rev;
    if (!row || typeof row.Value !== "number") continue;
    out.push({ id: link.id, mw: fwd ? row.Value : -row.Value, at: row.MeasureDate, source: "statnett" });
  }
  return out;
}

/** Germany → Poland from Germany's exchange with Poland (GW, negative = German export). */
export function parseGermanyPoland(json: EnergyChartsCbpf): Flow | null {
  const pl = json?.countries?.find((c) => c.name === "Poland");
  if (!pl || !Array.isArray(json.unix_seconds)) return null;
  for (let i = pl.data.length - 1; i >= 0; i--) {
    const v = pl.data[i];
    if (typeof v === "number") return { id: "DE-LU-PL", mw: -v * 1000, at: json.unix_seconds[i] * 1000, source: "energy-charts" };
  }
  return null;
}
