/** The fourteen bidding zones on the map. EIC codes are the ENTSO-E area identifiers. */
export type Country = "SE" | "NO" | "DK" | "DE" | "FI" | "PL";
export type Currency = "SEK" | "NOK" | "DKK" | "EUR" | "PLN";
export type ZoneId =
  | "SE1" | "SE2" | "SE3" | "SE4"
  | "NO1" | "NO2" | "NO3" | "NO4" | "NO5"
  | "DK1" | "DK2" | "DE-LU" | "FI" | "PL";

export interface Zone {
  id: ZoneId;
  country: Country;
  currency: Currency;
  /** Name in the geometry file (entsoe-py). */
  geo: string;
  /** Conventional area name: the reference city or region. */
  name: string;
  eic: string;
  /** Label anchor on the map, [lon, lat]. */
  label: [number, number];
  /** One representative point for the weather outlook. */
  weather: { place: string; lat: number; lon: number };
}

export const ZONES: Zone[] = [
  { id: "SE1", country: "SE", currency: "SEK", geo: "SE_1", name: "Luleå", eic: "10Y1001A1001A44P", label: [20.2, 66.9], weather: { place: "Luleå", lat: 65.58, lon: 22.15 } },
  { id: "SE2", country: "SE", currency: "SEK", geo: "SE_2", name: "Sundsvall", eic: "10Y1001A1001A45N", label: [15.9, 63.5], weather: { place: "Sundsvall", lat: 62.39, lon: 17.31 } },
  { id: "SE3", country: "SE", currency: "SEK", geo: "SE_3", name: "Stockholm", eic: "10Y1001A1001A46L", label: [15.3, 59.5], weather: { place: "Stockholm", lat: 59.33, lon: 18.07 } },
  { id: "SE4", country: "SE", currency: "SEK", geo: "SE_4", name: "Malmö", eic: "10Y1001A1001A47J", label: [15.1, 57.0], weather: { place: "Malmö", lat: 55.6, lon: 13.0 } },
  { id: "NO1", country: "NO", currency: "NOK", geo: "NO_1", name: "Oslo", eic: "10YNO-1--------2", label: [10.6, 60.9], weather: { place: "Oslo", lat: 59.91, lon: 10.75 } },
  { id: "NO2", country: "NO", currency: "NOK", geo: "NO_2", name: "Kristiansand", eic: "10YNO-2--------T", label: [7.4, 58.9], weather: { place: "Kristiansand", lat: 58.15, lon: 8.0 } },
  { id: "NO3", country: "NO", currency: "NOK", geo: "NO_3", name: "Trondheim", eic: "10YNO-3--------J", label: [10.6, 63.4], weather: { place: "Trondheim", lat: 63.43, lon: 10.4 } },
  { id: "NO4", country: "NO", currency: "NOK", geo: "NO_4", name: "Tromsø", eic: "10YNO-4--------9", label: [24.0, 69.8], weather: { place: "Tromsø", lat: 69.65, lon: 18.96 } },
  { id: "NO5", country: "NO", currency: "NOK", geo: "NO_5", name: "Bergen", eic: "10Y1001A1001A48H", label: [6.6, 60.9], weather: { place: "Bergen", lat: 60.39, lon: 5.32 } },
  { id: "DK1", country: "DK", currency: "DKK", geo: "DK_1", name: "Jylland–Fyn", eic: "10YDK-1--------W", label: [8.75, 56.35], weather: { place: "Aarhus", lat: 56.16, lon: 10.2 } },
  { id: "DK2", country: "DK", currency: "DKK", geo: "DK_2", name: "Sjælland", eic: "10YDK-2--------M", label: [11.85, 54.95], weather: { place: "København", lat: 55.68, lon: 12.57 } },
  { id: "DE-LU", country: "DE", currency: "EUR", geo: "DE_LU", name: "Deutschland", eic: "10Y1001A1001A82H", label: [10.3, 51.0], weather: { place: "Hannover", lat: 52.37, lon: 9.73 } },
  { id: "FI", country: "FI", currency: "EUR", geo: "FI", name: "Suomi", eic: "10YFI-1--------U", label: [26.2, 62.6], weather: { place: "Helsinki", lat: 60.17, lon: 24.94 } },
  { id: "PL", country: "PL", currency: "PLN", geo: "PL", name: "Polska", eic: "10YPL-AREA-----S", label: [19.4, 52.1], weather: { place: "Warszawa", lat: 52.23, lon: 21.01 } },
];

export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<ZoneId, Zone>;

export function isZoneId(s: string | null): s is ZoneId {
  return !!s && s in ZONE_BY_ID;
}
