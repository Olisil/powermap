import raw from "../data/plants.json";
import { ZONES, type ZoneId } from "../data/zones";
import { project, SHAPES } from "./geo";

/** What a plant runs on. */
export type Kind = "coal" | "lignite" | "gas" | "oil" | "bio" | "waste" | "other" | "nuclear" | "hydro" | "wind" | "sun";
/**
 * The four colours on the map. Coal is its own; the rest of the thermal plants share a muted one;
 * nuclear and hydro share the darker blue; wind and sun share the light blue. Inside a colour the symbol tells the kinds apart.
 */
export type Family = "coal" | "thermal" | "firm" | "weather";

export const FAMILIES: Family[] = ["coal", "thermal", "firm", "weather"];
export const FAMILY_OF: Record<Kind, Family> = {
  coal: "coal", lignite: "coal",
  gas: "thermal", oil: "thermal", bio: "thermal", waste: "thermal", other: "thermal",
  nuclear: "firm", hydro: "firm",
  wind: "weather", sun: "weather",
};
/** The symbol drawn in the box. Lignite uses the coal symbol; waste and other use the flame. */
export type Glyph = "coal" | "flame" | "leaf" | "nuclear" | "hydro" | "wind" | "sun";
export const GLYPH_OF: Record<Kind, Glyph> = {
  coal: "coal", lignite: "coal", gas: "flame", oil: "flame", waste: "flame", other: "flame", bio: "leaf", nuclear: "nuclear", hydro: "hydro", wind: "wind", sun: "sun",
};

export interface Plant {
  id: number;
  /** Null for a park put together from single turbines or panels that carry no usable name. */
  name: string | null;
  kind: Kind;
  family: Family;
  mw: number;
  lat: number;
  lon: number;
  zone: ZoneId;
  /** Reactors, blocks, turbines or register entries behind the figure. */
  units: number;
  since: number | null;
  offshore: boolean;
  pumped: boolean;
  chp: boolean;
  /** Joined from single turbines or panels in the German register. */
  grouped: boolean;
  /** Status or capacity corrected by hand against a named source. */
  fixed: boolean;
  x: number;
  y: number;
  /** Side of the box in screen pixels: three steps by capacity. */
  size: number;
  /** Wind and solar parks: the ground they cover, drawn when zoomed in. */
  area: PlantArea | null;
}
export interface PlantArea {
  km2: number;
  /** True when it is the outline round the registered units; false when it is a circle of the area estimated from the capacity. */
  measured: boolean;
  /** SVG path relative to the plant's own point, in map units. */
  d: string;
}

type Row = [number, string | null, Kind, number, number, number, ZoneId, number, number | null, string, (number | [number, number][])?];
const file = raw as unknown as { source: string; version: string; asOf: string; minMW: number; plants: Row[] };

export const PLANT_META = { source: file.source, version: file.version, asOf: file.asOf, minMW: file.minMW };
export const sizeOf = (mw: number) => (mw >= 1000 ? 20 : mw >= 300 ? 16 : 13);

function areaOf(raw: Row[10], lon: number, lat: number, x: number, y: number): PlantArea | null {
  if (raw == null) return null;
  if (typeof raw === "number") {
    // A circle: the radius in km becomes map units with the scale at the plant's own latitude.
    const [, y1] = project([lon, lat + 0.1]);
    const r = (raw * Math.abs(y1 - y)) / 11.06;
    return { km2: Math.PI * raw * raw, measured: false, d: `M${r.toFixed(3)} 0A${r.toFixed(3)} ${r.toFixed(3)} 0 1 1 ${(-r).toFixed(3)} 0A${r.toFixed(3)} ${r.toFixed(3)} 0 1 1 ${r.toFixed(3)} 0Z` };
  }
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.57;
  let twice = 0;
  for (let i = 0; i < raw.length - 1; i++) twice += raw[i][0] * kx * raw[i + 1][1] * ky - raw[i + 1][0] * kx * raw[i][1] * ky;
  const pts = raw.map((c) => project(c)).map(([px, py]) => `${(px - x).toFixed(2)} ${(py - y).toFixed(2)}`);
  return { km2: Math.abs(twice) / 2, measured: true, d: `M${pts.join("L")}Z` };
}

export const PLANTS: Plant[] = file.plants.map(([id, name, kind, mw, lat, lon, zone, units, since, flags, area]) => {
  const [x, y] = project([lon, lat]);
  return {
    id, name, kind, family: FAMILY_OF[kind], mw, lat, lon, zone, units, since,
    offshore: flags.includes("o"), pumped: flags.includes("p"), chp: flags.includes("h"), grouped: flags.includes("g"), fixed: flags.includes("c"),
    x, y, size: sizeOf(mw),
    area: areaOf(area, lon, lat, x, y),
  };
});

export interface Mix {
  count: number;
  total: number;
  by: Record<Family, { n: number; mw: number }>;
}
const emptyMix = (): Mix => ({ count: 0, total: 0, by: { coal: { n: 0, mw: 0 }, thermal: { n: 0, mw: 0 }, firm: { n: 0, mw: 0 }, weather: { n: 0, mw: 0 } } });

export function mixOf(plants: Plant[]): Mix {
  const m = emptyMix();
  for (const p of plants) {
    m.count++;
    m.total += p.mw;
    m.by[p.family].n++;
    m.by[p.family].mw += p.mw;
  }
  return m;
}

const byZone = new Map<ZoneId, Plant[]>(ZONES.map((z) => [z.id, []]));
for (const p of PLANTS) byZone.get(p.zone)?.push(p);
/** Plants of a zone, largest first. */
export const plantsOf = (zone: ZoneId): Plant[] => byZone.get(zone) ?? [];
export const ZONE_MIX = Object.fromEntries(ZONES.map((z) => [z.id, mixOf(plantsOf(z.id))])) as Record<ZoneId, Mix>;

/* ---------- What is drawn at each zoom ---------- */

/**
 * Zoom steps. Below the first, the plants are gathered in their zone's box as a bar. From there on they
 * stand on the map; where they would overlap they are gathered round the largest one of the group.
 */
export const ZOOM_STEPS = [1.45, 1.9, 2.5, 3.3, 4.4, 5.8, 7.5, 10];
/** -1 while the plants are gathered in the zone boxes. */
export const stepOf = (k: number): number => {
  let s = -1;
  for (let i = 0; i < ZOOM_STEPS.length; i++) if (k >= ZOOM_STEPS[i]) s = i;
  return s;
};
/** Names are written out from this step on. */
export const LABEL_STEP = 2;
/** The ground wind and solar parks cover is drawn from this step on. */
export const AREA_STEP = 3;

export interface Cluster {
  /** The largest member: the group sits on its site and keeps its place while the map is zoomed. */
  lead: Plant;
  members: Plant[];
  mix: Mix;
  /** The largest member is a major plant: it stays visible as itself, with the others counted beside it. */
  major: boolean;
}
/** Plants this large are never folded into a count. */
export const MAJOR_MW = 1000;
export interface Placed {
  /** Where each plant is drawn, in map units: its own site, its group's site, or its zone's box. */
  at: Map<number, [number, number]>;
  /** Plants standing on their own. */
  free: Plant[];
  clusters: Cluster[];
  /** Free plants with room for their name beside them. */
  labelled: Set<number>;
}

/** Screen pixels between two boxes before they are gathered. Wider at the first steps, so the map opens up gradually. */
const REACH = [40, 31, 25, 21, 18, 17, 17, 17];
/** Width of a group's box: the count over a bar of the colours. */
export const clusterWidth = (n: number) => Math.max(22, 12 + String(n).length * 6.6);
const zoneSpot = new Map<ZoneId, [number, number]>(SHAPES.map((s) => [s.id, s.label]));

/** Rough text width at 11px, to keep names from running into each other. */
export const labelWidth = (p: Plant) => 12 + (p.name ?? "").length * 5.9 + String(Math.round(p.mw)).length * 6 + 26;

function place(step: number): Placed {
  const at = new Map<number, [number, number]>();
  if (step < 0) {
    for (const p of PLANTS) at.set(p.id, zoneSpot.get(p.zone) ?? [p.x, p.y]);
    return { at, free: [], clusters: [], labelled: new Set() };
  }
  const k = ZOOM_STEPS[step];
  const reach = REACH[step] / k;
  // PLANTS is sorted largest first, so every group forms round its largest plant.
  const groups: Plant[][] = [];
  const cell = new Map<string, Plant[][]>();
  const keyOf = (x: number, y: number) => `${Math.floor(x / reach)},${Math.floor(y / reach)}`;
  for (const p of PLANTS) {
    const cx = Math.floor(p.x / reach), cy = Math.floor(p.y / reach);
    let home: Plant[] | null = null;
    let best = reach;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const g of cell.get(`${cx + dx},${cy + dy}`) ?? []) {
        const d = Math.hypot(g[0].x - p.x, g[0].y - p.y);
        if (d < best) {
          best = d;
          home = g;
        }
      }
    }
    if (home) home.push(p);
    else {
      const g = [p];
      groups.push(g);
      const key = keyOf(p.x, p.y);
      cell.set(key, [...(cell.get(key) ?? []), g]);
    }
  }
  const free: Plant[] = [];
  const clusters: Cluster[] = [];
  for (const g of groups) {
    for (const p of g) at.set(p.id, [g[0].x, g[0].y]);
    if (g.length === 1) free.push(g[0]);
    else clusters.push({ lead: g[0], members: g, mix: mixOf(g), major: g[0].mw >= MAJOR_MW });
  }
  // What can take a name: plants on their own, and major plants that lead a group.
  const nameable = [...free, ...clusters.filter((c) => c.major).map((c) => c.lead)].sort((a, b) => b.mw - a.mw);

  // Names: largest plants first, each only where its text meets no box and no earlier name.
  const labelled = new Set<number>();
  if (step >= LABEL_STEP) {
    type Box = [number, number, number, number];
    const taken: Box[] = [];
    for (const p of nameable) taken.push([p.x * k - p.size / 2 - 1, p.y * k - p.size / 2 - 1, p.x * k + p.size / 2 + 1, p.y * k + p.size / 2 + 1]);
    for (const c of clusters) {
      if (c.major) continue;
      const w = clusterWidth(c.members.length) + 2;
      taken.push([c.lead.x * k - w / 2, c.lead.y * k - 11, c.lead.x * k + w / 2, c.lead.y * k + 11]);
    }
    // The zone boxes with their prices stay clear.
    for (const [zx, zy] of zoneSpot.values()) taken.push([zx * k - 24, zy * k - 18, zx * k + 24, zy * k + 18]);
    const hits = (b: Box) => taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    for (const p of nameable) {
      if (!p.name) continue;
      const x0 = p.x * k + p.size / 2 + 1.5;
      const box: Box = [x0, p.y * k - 8, x0 + labelWidth(p), p.y * k + 8];
      if (hits(box)) continue;
      taken.push(box);
      labelled.add(p.id);
    }
  }
  return { at, free, clusters, labelled };
}

const memo = new Map<number, Placed>();
export function placed(step: number): Placed {
  let v = memo.get(step);
  if (!v) memo.set(step, (v = place(step)));
  return v;
}
