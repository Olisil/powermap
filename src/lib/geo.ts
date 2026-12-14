import { geoArea, geoConicConformal, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import raw from "../data/zones.geo.json";
import { ZONES, type ZoneId } from "../data/zones";

export const MAP_W = 560;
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

const projection = geoConicConformal().parallels([52, 66]).rotate([-13, 0]).fitExtent([[8, 8], [MAP_W - 8, MAP_H - 8]], collection);
const path = geoPath(projection);

export interface ZoneShape {
  id: ZoneId;
  d: string;
  label: [number, number];
}

export const SHAPES: ZoneShape[] = ZONES.map((z) => {
  const f = collection.features.find((x) => x.properties.zoneName === z.geo)!;
  return { id: z.id, d: path(f) ?? "", label: projection(z.label) as [number, number] };
});
