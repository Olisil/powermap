/**
 * Planned and unplanned production outages from Nord Pool's REMIT UMM service
 * (Urgent Market Messages), the public channel where producers must disclose them.
 * This module turns the raw messages into flat events and daily totals; it runs both in the
 * worker (normalising) and in the browser (aggregating).
 */

/** ENTSO-E production types, as numbered in UMM (`fuelType`). */
export const FUEL: Record<number, { sv: string; en: string; group: FuelGroup }> = {
  1: { sv: "Biomassa", en: "Biomass", group: "thermal" },
  2: { sv: "Brunkol", en: "Lignite", group: "thermal" },
  3: { sv: "Kolgas", en: "Coal-derived gas", group: "thermal" },
  4: { sv: "Naturgas", en: "Fossil gas", group: "thermal" },
  5: { sv: "Stenkol", en: "Hard coal", group: "thermal" },
  6: { sv: "Olja", en: "Oil", group: "thermal" },
  7: { sv: "Oljeskiffer", en: "Oil shale", group: "thermal" },
  8: { sv: "Torv", en: "Peat", group: "thermal" },
  9: { sv: "Geotermi", en: "Geothermal", group: "thermal" },
  10: { sv: "Pumpkraft", en: "Pumped storage", group: "hydro" },
  11: { sv: "Strömkraft", en: "Run-of-river hydro", group: "hydro" },
  12: { sv: "Vattenkraft (magasin)", en: "Reservoir hydro", group: "hydro" },
  13: { sv: "Marin", en: "Marine", group: "thermal" },
  14: { sv: "Kärnkraft", en: "Nuclear", group: "nuclear" },
  15: { sv: "Övrigt förnybart", en: "Other renewable", group: "thermal" },
  16: { sv: "Sol", en: "Solar", group: "wind" },
  17: { sv: "Avfall", en: "Waste", group: "thermal" },
  18: { sv: "Havsvind", en: "Offshore wind", group: "wind" },
  19: { sv: "Landvind", en: "Onshore wind", group: "wind" },
  20: { sv: "Övrigt", en: "Other", group: "thermal" },
};
export type FuelGroup = "nuclear" | "hydro" | "wind" | "thermal";
export const FUEL_GROUPS: FuelGroup[] = ["nuclear", "hydro", "wind", "thermal"];
export const fuelGroup = (fuel: number): FuelGroup => FUEL[fuel]?.group ?? "thermal";

export interface Period {
  start: number;
  end: number;
  unavailable: number;
  available: number;
}
/** One unit in one message. */
export interface Outage {
  id: string;
  version: number;
  published: number;
  publisher: string;
  planned: boolean;
  reason: string;
  remarks: string;
  fuel: number;
  /** The generating unit or plant the message names. */
  unit: string;
  unitEic: string;
  /** The plant it belongs to (the same as `unit` for plant-level messages). */
  plant: string;
  plantEic: string;
  installed: number;
  plantInstalled: number;
  level: "plant" | "generator";
  periods: Period[];
  start: number;
  end: number;
  maxUnavailable: number;
}
export interface OutageFeed {
  zone: string;
  fetchedAt: number;
  /** Messages the upstream reported for the window; more than `events` if any were dropped. */
  total: number;
  events: Outage[];
}

interface RawPeriod { unavailableCapacity: number; availableCapacity: number; eventStart: string; eventStop: string }
interface RawUnit {
  name: string; eic: string; fuelType: number; areaName: string; installedCapacity: number; timePeriods: RawPeriod[];
  productionUnitName?: string; productionUnitEic?: string; productionUnitInstalledCapacity?: number;
}
export interface RawMessage {
  messageId: string; version: number; publicationDate: string; publisherName: string;
  unavailabilityType: number; eventStatus: number; isOutdated: boolean;
  unavailabilityReason?: string; remarks?: string;
  productionUnits?: RawUnit[]; generationUnits?: RawUnit[];
}

/** UMM `unavailabilityType`: 1 unplanned, 2 planned. `eventStatus`: 1 active, 3 cancelled. */
export function normalise(messages: RawMessage[], zone: string): Outage[] {
  const out: Outage[] = [];
  for (const m of messages) {
    if (m.eventStatus !== 1 || m.isOutdated) continue;
    const add = (u: RawUnit, level: Outage["level"]) => {
      if (u.areaName !== zone) return;
      const periods = (u.timePeriods ?? [])
        .map((p) => ({ start: Date.parse(p.eventStart), end: Date.parse(p.eventStop), unavailable: p.unavailableCapacity, available: p.availableCapacity }))
        .filter((p) => Number.isFinite(p.start) && Number.isFinite(p.end) && p.end > p.start)
        .sort((a, b) => a.start - b.start);
      // Notices with nothing unavailable (tests, information only) say nothing about supply.
      if (!periods.length || !periods.some((p) => p.unavailable > 0)) return;
      out.push({
        id: m.messageId, version: m.version, published: Date.parse(m.publicationDate), publisher: m.publisherName,
        planned: m.unavailabilityType === 2,
        reason: (m.unavailabilityReason ?? "").trim(), remarks: (m.remarks ?? "").trim(),
        fuel: u.fuelType, unit: u.name, unitEic: u.eic,
        plant: u.productionUnitName ?? u.name, plantEic: u.productionUnitEic ?? u.eic,
        installed: u.installedCapacity, plantInstalled: u.productionUnitInstalledCapacity ?? u.installedCapacity,
        level, periods,
        start: periods[0].start, end: Math.max(...periods.map((p) => p.end)),
        maxUnavailable: Math.max(...periods.map((p) => p.unavailable)),
      });
    };
    for (const u of m.productionUnits ?? []) add(u, "plant");
    for (const u of m.generationUnits ?? []) add(u, "generator");
  }
  return dedupe(out);
}

/**
 * The same outage is often published twice: by the producer and again through the TSOs'
 * NUCS/ENTSO-E feed. Keep one per unit and overlapping period, preferring the producer's own.
 */
function dedupe(events: Outage[]): Outage[] {
  const mirror = (e: Outage) => /European Network of Transmission System Operators|NUCS/i.test(e.publisher);
  const sorted = [...events].sort((a, b) => Number(mirror(a)) - Number(mirror(b)) || b.published - a.published);
  const kept: Outage[] = [];
  for (const e of sorted) {
    const twin = kept.find(
      (k) => k.unitEic === e.unitEic && k.start < e.end && e.start < k.end && Math.abs(k.maxUnavailable - e.maxUnavailable) < 1 && mirror(e) !== mirror(k),
    );
    if (!twin) kept.push(e);
  }
  return kept.sort((a, b) => a.start - b.start || b.maxUnavailable - a.maxUnavailable);
}

/** MW a unit has unavailable at time t according to one event. */
export function unavailableAt(e: Outage, t: number): number {
  let v = 0;
  for (const p of e.periods) if (t >= p.start && t < p.end) v = Math.max(v, p.unavailable);
  return v;
}

/**
 * Unavailable capacity at time t, counted once per plant: the larger of its plant-level
 * messages and the sum of its generator-level ones, never more than the plant's capacity.
 */
export function unavailableByGroup(events: Outage[], t: number): Record<FuelGroup, number> {
  const plants = new Map<string, { plantLevel: number; gens: Map<string, number>; cap: number; group: FuelGroup }>();
  for (const e of events) {
    if (t < e.start || t >= e.end) continue;
    const v = unavailableAt(e, t);
    if (v <= 0) continue;
    let p = plants.get(e.plantEic);
    if (!p) plants.set(e.plantEic, (p = { plantLevel: 0, gens: new Map(), cap: e.plantInstalled, group: fuelGroup(e.fuel) }));
    p.cap = Math.max(p.cap, e.plantInstalled);
    if (e.level === "plant") p.plantLevel = Math.max(p.plantLevel, v);
    else p.gens.set(e.unitEic, Math.max(p.gens.get(e.unitEic) ?? 0, v));
  }
  const out = { nuclear: 0, hydro: 0, wind: 0, thermal: 0 } as Record<FuelGroup, number>;
  for (const p of plants.values()) {
    const gens = [...p.gens.values()].reduce((a, b) => a + b, 0);
    out[p.group] += Math.min(p.cap || Infinity, Math.max(p.plantLevel, gens));
  }
  return out;
}

/** Daily series (sampled at local noon of each day) for the outlook chart. */
export function dailyUnavailable(events: Outage[], from: number, days: number): { t: number; byGroup: Record<FuelGroup, number>; total: number }[] {
  const out = [];
  for (let i = 0; i < days; i++) {
    const t = from + i * 86400000 + 12 * 3600000;
    const byGroup = unavailableByGroup(events, t);
    out.push({ t, byGroup, total: FUEL_GROUPS.reduce((a, g) => a + byGroup[g], 0) });
  }
  return out;
}
