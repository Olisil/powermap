import { geoArea, geoConicConformal, geoContains, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import context from "../data/context.geo.json";
import raw from "../data/zones.geo.json";
import { LINKS, type Link } from "../data/links";
import { ZONES, type ZoneId } from "../data/zones";

export const MAP_W = 620;
export const MAP_H = 700;

type Shape = Feature<Polygon | MultiPolygon, { zoneName: string }>;

/** d3 reads ring direction on the sphere; flip any polygon that would cover the globe. */
function rewind(f: Shape): Shape {
  const fix = (poly: number[][][]) =>
    geoArea({ type: "Polygon", coordinates: poly }) > 2 * Math.PI ? poly.map((ring) => [...ring].reverse()) : poly;
  const g = f.geometry;
  const geometry: Polygon | MultiPolygon =
    g.type === "Polygon" ? { type: "Polygon", coordinates: fix(g.coordinates) } : { type: "MultiPolygon", coordinates: g.coordinates.map(fix) };
  return { ...f, geometry };
}

const collection: FeatureCollection<Polygon | MultiPolygon, { zoneName: string }> = {
  type: "FeatureCollection",
  features: (raw as unknown as FeatureCollection<Polygon | MultiPolygon, { zoneName: string }>).features.map(rewind),
};

const projection = geoConicConformal().parallels([50, 68]).rotate([-17, 0])
  // Room is left at the top for the layer switches and at the bottom for the legend.
  .fitExtent([[8, 40], [MAP_W - 8, MAP_H - 102]], collection);
const path = geoPath(projection);
export const project = (lonLat: [number, number]) => projection(lonLat) as [number, number];

/**
 * The countries round the zones, for bearings only: Natural Earth 1:50m (public domain, via world-atlas),
 * cut to the map's area and simplified. The seven countries the zones cover are left out, so the two
 * sets of coastlines never show side by side.
 */
export const CONTEXT_D: string = (context as unknown as FeatureCollection<Polygon | MultiPolygon, { zoneName: string }>).features
  .map((f) => path(rewind(f)) ?? "")
  .join("");

export interface ZoneShape {
  id: ZoneId;
  d: string;
  label: [number, number];
}

export const SHAPES: ZoneShape[] = ZONES.map((z) => {
  const f = collection.features.find((x) => x.properties.zoneName === z.geo)!;
  return { id: z.id, d: path(f) ?? "", label: project(z.label) };
});

/* ---------- Interconnectors: projected routes with their midpoint and direction ---------- */

export interface LinkShape {
  link: Link;
  d: string;
  /** Midpoint along the route. */
  mid: [number, number];
  /** Screen angle of travel from a to b at the midpoint, degrees. */
  angle: number;
}

type Pt = [number, number];

/** Points along the drawn line: straight for two points, a chain of quadratic curves for more. */
function sampleRoute(pts: Pt[]): { d: string; samples: Pt[] } {
  if (pts.length === 2) return { d: `M${pts[0]}L${pts[1]}`, samples: pts };
  let d = `M${pts[0]}`;
  const samples: Pt[] = [pts[0]];
  let start = pts[0];
  for (let k = 1; k < pts.length - 1; k++) {
    const c = pts[k];
    const end: Pt = k === pts.length - 2 ? pts[k + 1] : [(c[0] + pts[k + 1][0]) / 2, (c[1] + pts[k + 1][1]) / 2];
    d += `Q${c} ${end}`;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12;
      const u = 1 - t;
      samples.push([u * u * start[0] + 2 * u * t * c[0] + t * t * end[0], u * u * start[1] + 2 * u * t * c[1] + t * t * end[1]]);
    }
    start = end;
  }
  return { d, samples };
}

export const LINK_SHAPES: LinkShape[] = LINKS.map((link) => {
  const { d, samples } = sampleRoute(link.route.map(project));
  const seg = samples.slice(1).map((p, i) => Math.hypot(p[0] - samples[i][0], p[1] - samples[i][1]));
  let half = seg.reduce((x, y) => x + y, 0) / 2;
  let i = 0;
  while (i < seg.length - 1 && half > seg[i]) half -= seg[i++];
  const [a, b] = [samples[i], samples[i + 1]];
  const f = seg[i] ? half / seg[i] : 0.5;
  return { link, d, mid: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
});

/* ---------- Weather grid: points on the zones and the seas between them ---------- */

const SEAS: [number, number, number, number][] = [
  // lonMin, lonMax, latMin, latMax
  [4.5, 10.5, 53.5, 59], // North Sea, Skagerrak
  [10, 21, 54, 60], // Kattegat, southern Baltic
  [17, 25, 60, 65.6], // Gulf of Bothnia
  [4.5, 13, 60, 67.5], // Norwegian coast
];

export interface GridShape {
  lon: number;
  lat: number;
  x: number;
  y: number;
  /** Unit vector pointing north on screen at this point (the projection turns it slightly). */
  north: [number, number];
}

export const GRID: GridShape[] = (() => {
  const out: GridShape[] = [];
  for (let lat = 48.6; lat <= 70.7; lat += 1.6) {
    const step = 1.7 / Math.cos((lat * Math.PI) / 180);
    for (let lon = 5; lon <= 31.5; lon += step) {
      const p: [number, number] = [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100];
      const onMap = collection.features.some((f) => geoContains(f, p)) || SEAS.some(([a, b, c, d]) => p[0] >= a && p[0] <= b && p[1] >= c && p[1] <= d);
      if (!onMap) continue;
      const [x, y] = project(p);
      const [nx, ny] = project([p[0], p[1] + 0.2]);
      const len = Math.hypot(nx - x, ny - y) || 1;
      out.push({ lon: p[0], lat: p[1], x, y, north: [(nx - x) / len, (ny - y) / len] });
    }
  }
  return out;
})();
