/**
 * The main cross-border interconnectors between the zones on the map. Routes are a few
 * points each, [lon, lat], close to the real landing points; they are drawn schematically.
 * `a` → `b` is the positive direction of the flow figures.
 */
import type { ZoneId } from "./zones";

export interface Link {
  id: string;
  a: ZoneId;
  b: ZoneId;
  name: string;
  kind: "AC" | "HVDC";
  route: [number, number][];
}

export const LINKS: Link[] = [
  { id: "NO4-SE1", a: "NO4", b: "SE1", name: "Ofoten–Ritsem", kind: "AC", route: [[17.0, 68.4], [18.6, 67.9]] },
  { id: "NO4-SE2", a: "NO4", b: "SE2", name: "Røssåga–Ajaure", kind: "AC", route: [[13.9, 66.0], [15.7, 65.5]] },
  { id: "NO3-SE2", a: "NO3", b: "SE2", name: "Nea–Järpströmmen", kind: "AC", route: [[11.9, 63.2], [13.5, 63.35]] },
  { id: "NO1-SE3", a: "NO1", b: "SE3", name: "Hasle", kind: "AC", route: [[11.3, 59.6], [12.7, 59.6]] },
  { id: "NO4-FI", a: "NO4", b: "FI", name: "Varangerbotn–Ivalo", kind: "AC", route: [[28.6, 70.1], [27.5, 68.7]] },
  { id: "SE1-FI", a: "SE1", b: "FI", name: "Norra snittet (Kalix–Keminmaa, Aurora Line)", kind: "AC", route: [[23.0, 66.0], [24.9, 65.9]] },
  { id: "SE3-FI", a: "SE3", b: "FI", name: "Fenno-Skan", kind: "HVDC", route: [[18.2, 60.4], [19.9, 60.9], [21.5, 61.1]] },
  { id: "SE3-DK1", a: "SE3", b: "DK1", name: "Konti-Skan", kind: "HVDC", route: [[12.0, 57.6], [11.0, 57.4], [10.1, 57.1]] },
  { id: "SE4-DK2", a: "SE4", b: "DK2", name: "Øresund", kind: "AC", route: [[13.2, 55.85], [12.3, 55.85]] },
  { id: "NO2-DK1", a: "NO2", b: "DK1", name: "Skagerrak", kind: "HVDC", route: [[8.0, 58.15], [8.7, 57.3], [9.5, 56.5]] },
  { id: "NO2-DE-LU", a: "NO2", b: "DE-LU", name: "NordLink", kind: "HVDC", route: [[6.7, 58.7], [6.4, 57.2], [7.2, 55.2], [8.6, 54.3], [9.4, 53.9]] },
  { id: "SE4-DE-LU", a: "SE4", b: "DE-LU", name: "Baltic Cable", kind: "HVDC", route: [[13.15, 55.37], [12.0, 54.6], [10.8, 53.9]] },
  { id: "SE4-PL", a: "SE4", b: "PL", name: "SwePol Link", kind: "HVDC", route: [[14.85, 56.15], [16.0, 55.3], [16.9, 54.6]] },
  { id: "DK1-DE-LU", a: "DK1", b: "DE-LU", name: "Jylland–Schleswig-Holstein", kind: "AC", route: [[9.2, 55.25], [9.5, 54.4]] },
  { id: "DK2-DE-LU", a: "DK2", b: "DE-LU", name: "Kontek / Kriegers Flak", kind: "HVDC", route: [[12.0, 55.4], [12.3, 54.7], [12.2, 54.1]] },
  { id: "DE-LU-PL", a: "DE-LU", b: "PL", name: "Vierraden–Krajnik, Hagenwerder–Mikułowa", kind: "AC", route: [[13.6, 52.4], [15.4, 52.4]] },
];
