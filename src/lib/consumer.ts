/**
 * Builds a household's price per kWh from the day-ahead price, one line per component.
 * Everything is in the zone's own minor unit (öre, øre, ct) per kWh.
 */
import { NO_RULES, rateAt, SE_NORTH, TARIFFS, type Source, type Statutory, type Status, type Text } from "../data/tariffs";
import type { Zone, ZoneId } from "../data/zones";

export type Group = "spot" | "markup" | "grid" | "taxes" | "vat" | "support";
export const GROUPS: Group[] = ["spot", "markup", "grid", "taxes", "vat", "support"];

/** Which components are added on top of the spot price. */
export interface Layers {
  markup: boolean;
  grid: boolean;
  taxes: boolean;
  vat: boolean;
  support: boolean;
}
export const SPOT_ONLY: Layers = { markup: false, grid: false, taxes: false, vat: false, support: false };
export const NO_TAX: Layers = { markup: true, grid: true, taxes: false, vat: false, support: false };
export const ALL_IN: Layers = { markup: true, grid: true, taxes: true, vat: true, support: true };

export interface ZoneSettings {
  /** Grid fee per kWh excl. VAT; null uses the published default. */
  grid: number | null;
  /** Supplier mark-up per kWh excl. VAT. */
  markup: number;
  /** Sweden: the reduced energy tax of the northern municipalities. */
  seNorth: boolean;
  /** Norway: the action zone without elavgift. */
  noTiltakssone: boolean;
  /** Norway: which household scheme applies. */
  noScheme: "stromstotte" | "norgespris";
}

export function defaultSettings(zone: ZoneId): ZoneSettings {
  return { grid: null, markup: 0, seNorth: SE_NORTH.defaultOn.includes(zone), noTiltakssone: false, noScheme: "stromstotte" };
}

export interface Line {
  key: string;
  group: Group;
  label: Text;
  value: number;
  note?: Text;
  source?: Source;
  status?: Status;
  /** The date is past the point this rate was verified for. */
  stale?: boolean;
  /** Set by the user or a default they can change. */
  editable?: "grid" | "markup";
}
export interface BuildUp {
  lines: Line[];
  total: number;
  byGroup: Record<Group, number>;
}

function statutory(s: Statutory, date: string, group: Group): Line {
  const r = rateAt(s.rates, date);
  return { key: s.key, group, label: s.label, value: r.value, note: s.note, source: s.source, status: r.status, stale: date > s.verifiedThrough };
}

export function vatRate(zone: Zone, date: string): number {
  if (NO_RULES.vatExemptZones.includes(zone.id)) return 0;
  return rateAt(TARIFFS[zone.country].vat.rates, date).value / 100;
}

/**
 * @param spot day-ahead price for one interval, zone minor unit per kWh, excl. VAT
 * @param date market date of the interval, YYYY-MM-DD
 */
export function buildUp(zone: Zone, spot: number, date: string, layers: Layers, s: ZoneSettings): BuildUp {
  const t = TARIFFS[zone.country];
  const lines: Line[] = [
    { key: "spot", group: "spot", label: { sv: "Spotpris (day-ahead)", en: "Spot price (day-ahead)" }, value: spot },
  ];

  if (layers.markup)
    lines.push({
      key: "markup", group: "markup", editable: "markup", value: s.markup,
      label: { sv: "Elhandlarens påslag", en: "Supplier mark-up" },
      note: { sv: "Enligt ditt elavtal; 0 tills du anger ett värde", en: "From your own contract; 0 until you enter a value" },
    });

  if (layers.grid) {
    const g = t.grid[zone.id] ?? t.grid.default;
    lines.push({
      key: "grid", group: "grid", editable: "grid", value: s.grid ?? g.value,
      label: { sv: "Elnät (lokalt nätbolag)", en: "Grid fee (local grid company)" },
      note: s.grid == null ? g.basis : { sv: "Ditt eget värde", en: "Your own value" },
      source: s.grid == null ? g.source : undefined,
    });
  }

  if (layers.taxes) {
    for (const levy of t.levies) {
      const line = statutory(levy, date, "taxes");
      if (zone.country === "SE" && levy.key === "energiskatt" && s.seNorth && SE_NORTH.zones.includes(zone.id)) {
        line.value -= SE_NORTH.reduction;
        line.label = { sv: "Energiskatt på el (nedsatt, norra Sverige)", en: "Energy tax on electricity (reduced, northern Sweden)" };
        line.note = SE_NORTH.note;
      }
      if (zone.country === "NO" && levy.key === "elavgift" && s.noTiltakssone && NO_RULES.tiltakssoneZones.includes(zone.id)) {
        line.value = 0;
        line.note = NO_RULES.tiltakssoneNote;
      }
      lines.push(line);
    }
  }

  const vr = layers.vat ? vatRate(zone, date) : 0;
  if (layers.vat) {
    const base = lines.reduce((a, l) => a + l.value, 0);
    const exempt = NO_RULES.vatExemptZones.includes(zone.id);
    lines.push({
      ...statutory(t.vat, date, "vat"),
      value: base * vr,
      label: exempt ? { sv: "Moms (mva) 0 %", en: "VAT (mva) 0%" } : t.vat.label,
      note: exempt ? NO_RULES.vatExemptNote : { sv: "Beräknas på alla rader ovan", en: "Charged on every line above" },
      source: exempt ? NO_RULES.vatExemptSource : t.vat.source,
    });
  }

  if (layers.support && zone.country === "NO") {
    if (s.noScheme === "norgespris") {
      const np = rateAt(NO_RULES.norgespris.price, date);
      lines.push({
        key: "norgespris", group: "support", value: (np.value - spot) * (1 + vr), status: np.status,
        stale: date > NO_RULES.norgespris.verifiedThrough, source: NO_RULES.norgespris.source,
        label: { sv: `Norgespris: fast ${np.value} øre i stället för spot`, en: `Norgespris: fixed ${np.value} øre instead of spot` },
        note: { sv: "Gäller upp till 5 000 kWh per månad för hushåll som valt Norgespris", en: "Applies up to 5,000 kWh a month for households that chose Norgespris" },
      });
    } else {
      const thr = rateAt(NO_RULES.stromstotte.threshold, date);
      const support = NO_RULES.stromstotte.share * Math.max(0, spot - thr.value);
      lines.push({
        key: "stromstotte", group: "support", value: -support * (1 + vr), status: thr.status,
        stale: date > NO_RULES.stromstotte.verifiedThrough, source: NO_RULES.stromstotte.source,
        label: { sv: "Strømstøtte (statligt elstöd)", en: "Strømstøtte (state support)" },
        note: {
          sv: `Staten täcker 90 % av timpriset över ${thr.value} øre/kWh exkl. moms`,
          en: `The state covers 90% of the hourly price above ${thr.value} øre/kWh excl. VAT`,
        },
      });
    }
  }

  const byGroup = { spot: 0, markup: 0, grid: 0, taxes: 0, vat: 0, support: 0 } as Record<Group, number>;
  for (const l of lines) byGroup[l.group] += l.value;
  return { lines, total: lines.reduce((a, l) => a + l.value, 0), byGroup };
}

/** Time-weighted average of several build-ups with identical line sets (one zone, one day). */
export function averageBuildUps(items: { b: BuildUp; weight: number }[]): BuildUp | null {
  if (!items.length) return null;
  const w = items.reduce((a, i) => a + i.weight, 0);
  const lines = items[0].b.lines.map((l, idx) => ({
    ...l,
    value: items.reduce((a, i) => a + (i.b.lines[idx]?.value ?? 0) * i.weight, 0) / w,
  }));
  const byGroup = { spot: 0, markup: 0, grid: 0, taxes: 0, vat: 0, support: 0 } as Record<Group, number>;
  for (const l of lines) byGroup[l.group] += l.value;
  return { lines, total: lines.reduce((a, l) => a + l.value, 0), byGroup };
}
