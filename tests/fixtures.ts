/** Real responses captured from the live APIs on 2026-12-14 (trimmed to a few rows). */
export const SE3_ROWS = [
  { SEK_per_kWh: 1.62053, EUR_per_kWh: 0.14382, EXR: 11.267742, time_start: "2026-12-14T00:00:00+01:00", time_end: "2026-12-14T00:15:00+01:00" },
  { SEK_per_kWh: 1.49827, EUR_per_kWh: 0.13297, EXR: 11.267742, time_start: "2026-12-14T23:45:00+01:00", time_end: "2026-12-15T00:00:00+01:00" },
];
export const NO1_ROWS = [
  { NOK_per_kWh: 1.96575, EUR_per_kWh: 0.18327, EXR: 10.726, time_start: "2026-12-14T00:00:00+01:00", time_end: "2026-12-14T01:00:00+01:00" },
  { NOK_per_kWh: 1.78652, EUR_per_kWh: 0.16656, EXR: 10.726, time_start: "2026-12-14T23:00:00+01:00", time_end: "2026-12-15T00:00:00+01:00" },
];
export const SMARD_DE = {
  meta_data: { version: 1, created: 1797250990794 },
  series: [[1797202800000, 179.62], [1797203700000, 175.38], [1797204600000, 170.39], [1797205500000, 164.24], [1797206400000, null]],
};
export const NVE_LATEST = [
  { dato_Id: "2026-12-06", omrType: "EL", omrnr: 1, iso_aar: 2026, iso_uke: 49, fyllingsgrad: 0.65773076, kapasitet_TWh: 6.0032635, fylling_TWh: 3.9485312, neste_Publiseringsdato: "2026-12-16T13:00:00", fyllingsgrad_forrige_uke: 0.6836239, endring_fyllingsgrad: -0.025893152 },
  { dato_Id: "2026-12-06", omrType: "VASS", omrnr: 2, iso_aar: 2026, iso_uke: 49, fyllingsgrad: 0.49908844, kapasitet_TWh: 23.237715, fylling_TWh: 11.597674, neste_Publiseringsdato: "2026-12-16T13:00:00", fyllingsgrad_forrige_uke: 0.5086868, endring_fyllingsgrad: -0.009598345 },
];
export const NVE_STATS = [
  { omrType: "EL", omrnr: 1, iso_uke: 1, minFyllingsgrad: 0.4569424, minFyllingTWH: 2.7431457, medianFyllingsGrad: 0.6194726, medianFylling_TWH: 3.7188573, maxFyllingsgrad: 0.7595958, maxFyllingTWH: 4.560054 },
  { omrType: "EL", omrnr: 1, iso_uke: 49, minFyllingsgrad: 0.55, minFyllingTWH: 3.3, medianFyllingsGrad: 0.72, medianFylling_TWH: 4.3, maxFyllingsgrad: 0.86, maxFyllingTWH: 5.2 },
];
/** Four UMM messages: an icing outage published twice (producer + ENTSO-E mirror), a second
 *  producer notice for the same unit, a wind farm, and a generator-level nuclear failure. */
export const UMM_ITEMS = [
  { messageType: 1, isOutdated: false, unavailabilityType: 1, reasonCode: 1, unavailabilityReason: "Icing condition.", remarks: "Reduced production due to ice on blades.", productionUnits: [{ name: "Kölvallen Vindpark", eic: "46WPU0000000222R", fuelType: 19, areaEic: "10Y1001A1001A45N", areaName: "SE2", installedCapacity: 277, timePeriods: [{ unavailableCapacity: 114, availableCapacity: 163, eventStart: "2026-12-14T18:14:37.0000000Z", eventStop: "2026-12-14T20:14:37.0000000Z" }] }], transmissionUnits: [], eventStatus: 1, messageId: "5e106b49-e74a-449d-b88c-7a77b9d7d5c4", version: 1, publicationDate: "2026-12-14T18:14:39.2284240Z", publisherId: "N03543", publisherName: "Arise AB" },
  { messageType: 1, isOutdated: false, unavailabilityType: 1, reasonCode: 1, unavailabilityReason: "Failure", remarks: "Icing condition.", productionUnits: [{ name: "Turinge", eic: "46WPU00000001004", fuelType: 19, areaEic: "10Y1001A1001A45N", areaName: "SE2", installedCapacity: 241, timePeriods: [{ unavailableCapacity: 110, availableCapacity: 131, eventStart: "2026-12-14T17:24:00.0000000Z", eventStop: "2026-12-14T18:00:00.0000000Z" }, { unavailableCapacity: 110, availableCapacity: 131, eventStart: "2026-12-14T18:00:00.0000000Z", eventStop: "2026-12-14T19:24:00.0000000Z" }] }], transmissionUnits: [], eventStatus: 1, messageId: "2f1c60b3-93f2-4ba1-aafe-96987f5ba45e", version: 1, publicationDate: "2026-12-14T17:35:26.0000000Z", publisherId: "ad8bfa7e539b4c73b978582063551cc3", publisherName: "European Network of Transmission System Operators for Electricity" },
  { messageType: 1, isOutdated: false, unavailabilityType: 1, reasonCode: 1, unavailabilityReason: "Icing condition.", remarks: "Reduced production due to ice on blades and de-icing.", productionUnits: [{ name: "Turinge", eic: "46WPU00000001004", fuelType: 19, areaEic: "10Y1001A1001A45N", areaName: "SE2", installedCapacity: 241, timePeriods: [{ unavailableCapacity: 110, availableCapacity: 131, eventStart: "2026-12-14T17:24:15.0000000Z", eventStop: "2026-12-14T19:24:15.0000000Z" }] }], transmissionUnits: [], eventStatus: 1, messageId: "26ac74f3-e242-45b8-af01-36a635028279", version: 1, publicationDate: "2026-12-14T17:24:17.1328130Z", publisherId: "N03543", publisherName: "Arise AB" },
  { messageType: 1, isOutdated: false, unavailabilityType: 1, reasonCode: 1, unavailabilityReason: "Failure due to steam leakage on TG41.", remarks: "Failure, duration unknown.", generationUnits: [{ productionUnitName: "Ringhals block 4", productionUnitEic: "46WPU0000000014Y", productionUnitInstalledCapacity: 1134, areaEic: "10Y1001A1001A46L", areaName: "SE3", fuelType: 14, name: "G41", eic: "46WGU0000000148J", installedCapacity: 565, timePeriods: [{ unavailableCapacity: 565, availableCapacity: 0, eventStart: "2026-12-14T10:15:00.0000000Z", eventStop: "2026-12-17T22:59:00.0000000Z" }] }], transmissionUnits: [], eventStatus: 1, messageId: "ce37c264-44b7-4b7a-b3a6-0eb58ce6c527", version: 1, publicationDate: "2026-12-14T10:15:45.9606110Z", publisherId: "N02101", publisherName: "Ringhals AB" },
];

/** Elering /api/nps/price, Finland, first rows of 14 Dec 2026 (they equal Nord Pool's own figures). */
export const ELERING_FI = {
  success: true,
  data: {
    ee: [{ timestamp: 1797202800, price: 120.0 }],
    fi: [
      { timestamp: 1797202800, price: 101.92 },
      { timestamp: 1797203700, price: 95.72 },
      { timestamp: 1797204600, price: 96.79 },
      { timestamp: 1797205500, price: 107.31 },
    ],
  },
};
/** Statnett PhysicalFlowMap/GetFlow, read 2026-12-14 22:32:59Z (the pairs the map uses plus a few it ignores). */
const flow = (pair: string, v: number) => ({ OutAreaElspotId: pair.split(">")[0], InAreaElspotId: pair.split(">")[1], Value: v, MeasureDate: 1797287579000 });
export const STATNETT_FLOWS = [
  flow("DE>SE4", 0), flow("DK1>DE", -1162.903), flow("DK1>NL", -693), flow("DK1>SE3", -314), flow("DK2>DE", -987), flow("DK2>DK1", -96),
  flow("FI>EE", 981), flow("FI>SE1", -1749), flow("FI>SE3", -964), flow("NO1>SE3", 107), flow("NO2>DE", -1247), flow("NO2>DK1", -1582),
  flow("NO3>SE2", 370), flow("NO4>FI", 99), flow("NO4>SE1", 655), flow("NO4>SE2", 176), flow("SE2>SE3", 6404), flow("SE4>DK2", 525), flow("SE4>PL", 503),
  // The cables to countries outside the zones, as the same feed had them at 09:22Z that day.
  flow("GB>DK1", 306.4223), flow("LT>SE4", 697.4147), flow("NO2>EN", -892.8156), flow("NO2>NL", -597.4594), flow("PL>LT", 122.84),
];
/** Energy-Charts /cbpf?country=de, last rows of 14 Dec 2026: GW, negative = Germany exports. */
export const CBPF_DE = {
  unix_seconds: [1797276600, 1797277500, 1797278400, 1797279300],
  countries: [
    { name: "Denmark", data: [-0.95, -0.97, -0.989, null] },
    { name: "Poland", data: [-2.05, -2.15, -2.213, null] },
    { name: "sum", data: [-0.7, -0.8, -0.825, null] },
  ],
  deprecated: false,
};
