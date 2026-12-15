import { describe, expect, it } from "vitest";
import { ZONE_BY_ID } from "../src/data/zones";
import { rateAt, TARIFFS } from "../src/data/tariffs";
import { ALL_IN, NO_TAX, SPOT_ONLY, averageBuildUps, buildUp, defaultSettings } from "../src/lib/consumer";
import { convert, resolveFx } from "../src/lib/fx";
import { parseReservoirs } from "../src/lib/outlook";
import { intervalAt, parseNordic, parseSmard, priceWindow, weightedMean } from "../src/lib/prices";
import { addDays, clock, dayStart, isoWeek, marketDate } from "../src/lib/time";
import { dailyUnavailable, normalise, unavailableByGroup, type RawMessage } from "../src/lib/umm";
import { LINKS } from "../src/data/links";
import { parseGermanyPoland, parseStatnett } from "../src/lib/flows";
import { parseWeatherGrid } from "../src/lib/outlook";
import { finlandPrices, flowFeed, handleApi, parseElering, ummFeed } from "../src/server/api";
import { CBPF_DE, ELERING_FI, NO1_ROWS, NVE_LATEST, NVE_STATS, SE3_ROWS, SMARD_DE, STATNETT_FLOWS, UMM_ITEMS } from "./fixtures";

describe("market time (CET)", () => {
  it("finds the market date and day start", () => {
    expect(dayStart("2026-12-14")).toBe(1797202800000); // SMARD's own timestamp for Mon 14 Dec 00:00 CET
    expect(marketDate(1797202800000)).toBe("2026-12-14");
    expect(marketDate(1797202800000 - 1)).toBe("2026-12-13");
    expect(clock(1797202800000 + 15 * 60000)).toBe("00:15");
  });
  it("handles the days the clocks change", () => {
    expect(dayStart("2027-03-29") - dayStart("2027-03-28")).toBe(23 * 3600000);
    expect(dayStart("2026-10-26") - dayStart("2026-10-25")).toBe(25 * 3600000);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("numbers ISO weeks like NVE", () => {
    expect(isoWeek("2026-12-06")).toBe(49);
    expect(isoWeek("2027-01-03")).toBe(53);
  });
  it("builds a two-day window", () => {
    const w = priceWindow(Date.parse("2026-12-14T19:31:00+01:00"));
    expect([w.today, w.tomorrow]).toEqual(["2026-12-14", "2026-12-15"]);
    expect(w.end - w.start).toBe(48 * 3600000);
  });
});

describe("price sources", () => {
  it("reads elprisetjustnu.se rows", () => {
    const iv = parseNordic(SE3_ROWS);
    expect(iv[0]).toMatchObject({ t0: 1797202800000, t1: 1797202800000 + 900000, local: 1.62053, exr: 11.267742 });
    expect(iv[0].eur).toBeCloseTo(143.82, 6);
  });
  it("reads hvakosterstrommen.no rows", () => {
    const iv = parseNordic(NO1_ROWS);
    expect(iv[0].t1 - iv[0].t0).toBe(3600000);
    expect(iv[0].eur).toBeCloseTo(183.27, 6);
    expect(iv[0].local).toBe(1.96575);
  });
  it("reads SMARD series and skips unpublished slots", () => {
    const iv = parseSmard(SMARD_DE);
    expect(iv).toHaveLength(4);
    expect(iv[0]).toEqual({ t0: 1797202800000, t1: 1797203700000, eur: 179.62 });
    expect(weightedMean(iv, (x) => x.eur)).toBeCloseTo((179.62 + 175.38 + 170.39 + 164.24) / 4, 9);
    expect(intervalAt(iv, 1797203700000)?.eur).toBe(175.38);
    expect(intervalAt(iv, 1797206400000)).toBeUndefined();
  });
  it("rejects anything that is not price data", () => {
    expect(() => parseNordic({ error: "x" })).toThrow();
    expect(() => parseSmard({})).toThrow();
  });
});

describe("exchange rates", () => {
  const ecb = { date: "2026-12-14", rates: { SEK: 11.2915, NOK: 10.7695, DKK: 7.4754 } };
  it("uses ECB rates when they load", () => {
    const fx = resolveFx(ecb, []);
    expect(convert(100, "EUR", "SEK", fx)).toBeCloseTo(1129.15, 6);
    expect(convert(100, "NOK", "SEK", fx)).toBeCloseTo((100 / 10.7695) * 11.2915, 6);
  });
  it("falls back to the sources' own rates", () => {
    const prices = [{ zone: "SE3" as const, intervals: parseNordic(SE3_ROWS), source: { name: "", url: "", licence: "" }, fetchedAt: 0 }];
    const fx = resolveFx(null, prices);
    expect(fx.rates.SEK).toBe(11.267742);
    expect(fx.origin).toMatchObject({ SEK: "source", DKK: "parity" });
    expect(fx.rates.NOK).toBeUndefined();
  });
});

describe("household price build-up", () => {
  const d = "2026-12-14";
  it("is just the spot price with no layers", () => {
    const b = buildUp(ZONE_BY_ID.SE3, 162.053, d, SPOT_ONLY, defaultSettings("SE3"));
    expect(b.lines).toHaveLength(1);
    expect(b.total).toBe(162.053);
  });
  it("Sweden SE3: spot + grid + energy tax, VAT on all of it", () => {
    const b = buildUp(ZONE_BY_ID.SE3, 162.053, d, ALL_IN, defaultSettings("SE3"));
    expect(b.byGroup.taxes).toBe(36.0);
    expect(b.byGroup.grid).toBe(46.0);
    expect(b.byGroup.vat).toBeCloseTo((162.053 + 46 + 36) * 0.25, 9);
    expect(b.total).toBeCloseTo((162.053 + 46 + 36) * 1.25, 9);
    expect(b.byGroup.support).toBe(0);
  });
  it("Sweden SE1: reduced energy tax by default", () => {
    const b = buildUp(ZONE_BY_ID.SE1, 30, d, ALL_IN, defaultSettings("SE1"));
    expect(b.byGroup.taxes).toBeCloseTo(26.4, 9);
  });
  it("without tax leaves out energy tax and VAT", () => {
    const b = buildUp(ZONE_BY_ID.SE3, 100, d, NO_TAX, { ...defaultSettings("SE3"), markup: 5, grid: 30 });
    expect(b.total).toBe(135);
  });
  it("Norway NO1: strømstøtte covers 90% above 77 øre, with VAT", () => {
    const b = buildUp(ZONE_BY_ID.NO1, 196.575, d, ALL_IN, defaultSettings("NO1"));
    const pre = (196.575 + 32.6 + 7.13 + 1) * 1.25;
    const support = 0.9 * (196.575 - 77) * 1.25;
    expect(b.byGroup.support).toBeCloseTo(-support, 9);
    expect(b.total).toBeCloseTo(pre - support, 9);
  });
  it("Norway: no support below the threshold; Norgespris pins the energy price", () => {
    expect(buildUp(ZONE_BY_ID.NO3, 30, d, ALL_IN, defaultSettings("NO3")).byGroup.support).toBeCloseTo(0, 12);
    const b = buildUp(ZONE_BY_ID.NO2, 196.575, d, ALL_IN, { ...defaultSettings("NO2"), noScheme: "norgespris" });
    expect(b.total).toBeCloseTo((40 + 32.6 + 8.13) * 1.25, 9);
  });
  it("Norway NO4: no VAT; no elavgift in the action zone", () => {
    const b = buildUp(ZONE_BY_ID.NO4, 30.322, d, ALL_IN, defaultSettings("NO4"));
    expect(b.byGroup.vat).toBe(0);
    expect(b.total).toBeCloseTo(30.322 + 32.6 + 8.13, 9);
    const z = buildUp(ZONE_BY_ID.NO4, 30.322, d, ALL_IN, { ...defaultSettings("NO4"), noTiltakssone: true });
    expect(z.byGroup.taxes).toBe(1.0);
  });
  it("Denmark and Germany add their national levies", () => {
    const dk = buildUp(ZONE_BY_ID.DK1, 100, d, ALL_IN, defaultSettings("DK1"));
    expect(dk.byGroup.taxes).toBeCloseTo(0.8 + 7.2 + 4.3, 9);
    const de = buildUp(ZONE_BY_ID["DE-LU"], 20, d, ALL_IN, defaultSettings("DE-LU"));
    expect(de.byGroup.taxes).toBeCloseTo(2.05 + 0.446 + 0.941 + 1.559 + 1.666, 9);
    expect(de.total).toBeCloseTo((20 + 9.24 + 6.662) * 1.19, 9);
  });
  it("switches rates by date and flags what is unverified or only proposed", () => {
    expect(rateAt(TARIFFS.DK.levies[1].rates, "2026-12-31").value).toBe(7.2);
    expect(rateAt(TARIFFS.DK.levies[1].rates, "2027-01-01").value).toBe(4.9);
    const se = buildUp(ZONE_BY_ID.SE3, 100, "2027-01-01", ALL_IN, defaultSettings("SE3"));
    expect(se.lines.find((l) => l.key === "energiskatt")).toMatchObject({ value: 36.0, stale: true });
    const de = buildUp(ZONE_BY_ID["DE-LU"], 20, "2027-01-01", ALL_IN, defaultSettings("DE-LU"));
    expect(de.lines.find((l) => l.key === "stromsteuer")).toMatchObject({ value: 0.1, status: "proposed" });
  });
  it("averages per-hour build-ups rather than building up an average", () => {
    const s = defaultSettings("NO1");
    const hours = [50, 250].map((p) => ({ b: buildUp(ZONE_BY_ID.NO1, p, d, ALL_IN, s), weight: 1 }));
    const avg = averageBuildUps(hours)!;
    expect(avg.byGroup.spot).toBe(150);
    expect(avg.byGroup.support).toBeCloseTo((-0.9 * (250 - 77) * 1.25) / 2, 9);
  });
});

describe("outages (Nord Pool UMM)", () => {
  const raw = UMM_ITEMS as unknown as RawMessage[];
  it("flattens messages and drops the ENTSO-E mirror of a producer's own notice", () => {
    const se2 = normalise(raw, "SE2");
    expect(se2.map((e) => e.plant)).toEqual(["Turinge", "Kölvallen Vindpark"]);
    expect(se2[0].publisher).toBe("Arise AB");
    expect(se2[0]).toMatchObject({ planned: false, fuel: 19, maxUnavailable: 110, installed: 241, level: "plant" });
  });
  it("keeps generator-level messages under their plant", () => {
    const [e] = normalise(raw, "SE3");
    expect(e).toMatchObject({ unit: "G41", plant: "Ringhals block 4", plantInstalled: 1134, maxUnavailable: 565, level: "generator", fuel: 14 });
  });
  it("totals unavailable capacity once per plant", () => {
    const t = Date.parse("2026-12-14T18:30:00Z");
    expect(unavailableByGroup(normalise(raw, "SE2"), t)).toEqual({ nuclear: 0, hydro: 0, wind: 224, thermal: 0 });
    expect(unavailableByGroup(normalise(raw, "SE3"), t).nuclear).toBe(565);
    const days = dailyUnavailable(normalise(raw, "SE3"), dayStart("2026-12-14"), 5);
    expect(days.map((x) => x.total)).toEqual([565, 565, 565, 565, 0]);
  });
  it("ignores cancelled and outdated messages", () => {
    const cancelled = raw.map((m) => ({ ...m, eventStatus: 3 }));
    expect(normalise(cancelled, "SE2")).toEqual([]);
  });
  it("serves a feed through the API route and refuses unknown zones", async () => {
    const calls: string[] = [];
    const fake = (async (u: string) => {
      calls.push(u);
      return new Response(JSON.stringify({ items: UMM_ITEMS, total: UMM_ITEMS.length }), { status: 200 });
    }) as unknown as typeof fetch;
    const feed = await ummFeed("SE2", Date.parse("2026-12-14T18:30:00Z"), fake);
    expect(feed.events).toHaveLength(2);
    expect(calls[0]).toContain("areas=10Y1001A1001A45N");
    expect(calls[0]).toContain("status=Active");
    expect((await handleApi(new URL("http://x/powermap/api/umm?zone=XX"), fake))!.status).toBe(400);
    expect((await handleApi(new URL("http://x/powermap/api/umm?zone=DE-LU"), fake))!.status).toBe(404);
    expect((await handleApi(new URL("http://x/powermap/api/umm?zone=PL"), fake))!.status).toBe(404);
    expect(await handleApi(new URL("http://x/powermap/"), fake)).toBeNull();
    const failing = (async () => new Response("nope", { status: 503 })) as unknown as typeof fetch;
    expect((await handleApi(new URL("http://x/api/umm?zone=SE3"), failing))!.status).toBe(502);
  });
});

describe("reservoirs (NVE)", () => {
  it("joins the latest week with its historical range", () => {
    const [r] = parseReservoirs(NVE_LATEST, NVE_STATS);
    expect(r).toMatchObject({ zone: "NO1", week: 49, year: 2026, median: 0.72 });
    expect(r.fill).toBeCloseTo(0.6577, 4);
    expect(parseReservoirs(NVE_LATEST, NVE_STATS)).toHaveLength(1);
  });
});

describe("outage edge cases", () => {
  it("drops notices with nothing unavailable and reads the current step of a stepped outage", async () => {
    const { unavailableAt } = await import("../src/lib/umm");
    const base = { messageId: "x", version: 1, publicationDate: "2026-12-01T00:00:00Z", publisherName: "P", unavailabilityType: 2, eventStatus: 1, isOutdated: false };
    const unit = (periods: [string, string, number][]) => ({ name: "U", eic: "E1", fuelType: 12, areaName: "NO2", installedCapacity: 400, timePeriods: periods.map(([a, b, v]) => ({ eventStart: a, eventStop: b, unavailableCapacity: v, availableCapacity: 400 - v })) });
    const zero = normalise([{ ...base, productionUnits: [unit([["2026-12-14T00:00:00Z", "2026-12-20T00:00:00Z", 0]])] }] as RawMessage[], "NO2");
    expect(zero).toEqual([]);
    const [e] = normalise([{ ...base, productionUnits: [unit([["2026-12-10T00:00:00Z", "2026-12-15T00:00:00Z", 49], ["2026-12-15T00:00:00Z", "2026-12-20T00:00:00Z", 400]])] }] as RawMessage[], "NO2");
    expect(e.maxUnavailable).toBe(400);
    expect(unavailableAt(e, Date.parse("2026-12-14T12:00:00Z"))).toBe(49);
    expect(unavailableAt(e, Date.parse("2026-12-21T00:00:00Z"))).toBe(0);
  });
});

describe("currency of the spot price", () => {
  it("uses the source's local price at home and the EUR auction price elsewhere", async () => {
    const { spotMinor, toDisplay } = await import("../src/lib/model");
    const fx = resolveFx({ date: "2026-12-14", rates: { SEK: 11.2915, NOK: 10.7695, DKK: 7.4754 } }, []);
    const [iv] = parseNordic(SE3_ROWS);
    expect(spotMinor("SE3", iv, fx, "SEK")).toBeCloseTo(162.053, 9);
    const view = { layers: SPOT_ONLY, currency: "EUR" as const, settings: {}, fx };
    expect(toDisplay("SE3", spotMinor("SE3", iv, fx, "EUR"), view)).toBeCloseTo(14.382, 9);
    const [de] = parseSmard(SMARD_DE);
    expect(spotMinor("DE-LU", de, fx, "SEK")).toBeCloseTo(17.962, 9);
    expect(toDisplay("DE-LU", 17.962, { ...view, currency: "SEK" })).toBeCloseTo(17.962 * 11.2915, 9);
  });
});

describe("colour scale", () => {
  it("keeps even classes from zero", async () => {
    const { makeScale, classOf } = await import("../src/lib/scale");
    const s = makeScale([10, 120, 260, 340]);
    expect(s.breaks).toEqual([0, 50, 100, 150, 200, 250, 300, 350]);
    expect(s.open).toBe(false);
    expect(classOf(s, 340)).toBe(6);
  });
  it("does not let a few extreme prices flatten the map", async () => {
    const { makeScale, classOf } = await import("../src/lib/scale");
    const values = [...Array.from({ length: 300 }, (_, i) => 20 + i), 800, 900, 1400];
    const s = makeScale(values);
    expect(s.hi).toBe(350);
    expect(s.open).toBe(true);
    expect(classOf(s, 1400)).toBe(6);
    expect(classOf(s, 180)).toBe(3);
  });
});

describe("Finland prices (Elering through the app's route)", () => {
  it("reads quarter-hour rows", () => {
    const iv = parseElering(ELERING_FI);
    expect(iv).toHaveLength(4);
    expect(iv[0]).toEqual({ t0: 1797202800000, t1: 1797203700000, eur: 101.92 });
    expect(() => parseElering({ success: false })).toThrow();
  });
  it("asks Elering for the two market days and serves only FI", async () => {
    const calls: string[] = [];
    const fake = (async (u: string) => {
      calls.push(u);
      return new Response(JSON.stringify(ELERING_FI), { status: 200 });
    }) as unknown as typeof fetch;
    const out = await finlandPrices(Date.parse("2026-12-14T22:40:00Z"), fake);
    expect(out.intervals[1].eur).toBe(95.72);
    expect(decodeURIComponent(calls[0])).toContain("start=2026-12-13T23:00:00.000Z&end=2026-12-15T22:59:59.000Z");
    expect((await handleApi(new URL("http://x/powermap/api/prices?zone=SE3"), fake))!.status).toBe(404);
    expect((await handleApi(new URL("http://x/powermap/api/prices?zone=FI"), fake))!.status).toBe(200);
  });
});

describe("interconnector flows", () => {
  it("turns Statnett pairs into signed flows along each link", () => {
    const flows = Object.fromEntries(parseStatnett(STATNETT_FLOWS).map((f) => [f.id, f.mw]));
    // positive = from the link's a to its b
    expect(flows["NO4-SE1"]).toBe(655);
    expect(flows["SE1-FI"]).toBe(1749); // Statnett lists it as FI>SE1 -1749
    expect(flows["NO2-DE-LU"]).toBe(-1247); // Germany is sending to Norway
    expect(flows["SE4-DE-LU"]).toBe(-0); // listed as DE>SE4 0
    expect(flows["DK1-DE-LU"]).toBeCloseTo(-1162.903, 6);
    expect(flows["DE-LU-PL"]).toBeUndefined(); // not in the Nordic feed
    expect(Object.keys(flows)).toHaveLength(LINKS.length - 1);
  });
  it("reads Germany to Poland from Germany's exchange, latest value", () => {
    expect(parseGermanyPoland(CBPF_DE)).toEqual({ id: "DE-LU-PL", mw: 2213, at: 1797278400000, source: "energy-charts" });
    expect(parseGermanyPoland({ unix_seconds: [], countries: [] })).toBeNull();
  });
  it("keeps the Nordic flows when the German source fails, and fails only when both do", async () => {
    const fake = (async (u: string) =>
      u.includes("statnett") ? new Response(JSON.stringify(STATNETT_FLOWS), { status: 200 }) : new Response("busy", { status: 429 })) as unknown as typeof fetch;
    const feed = await flowFeed(Date.parse("2026-12-14T22:40:00Z"), fake);
    expect(feed.flows).toHaveLength(LINKS.length - 1);
    expect(feed.partial).toBe(true);
    const down = (async () => new Response("no", { status: 503 })) as unknown as typeof fetch;
    expect((await handleApi(new URL("http://x/powermap/api/flows"), down))!.status).toBe(502);
    expect((await handleApi(new URL("http://x/powermap/api/flows"), fake))!.status).toBe(200);
  });
  it("asks a source a second time, and reuses the last Germany–Poland reading when it stays down", async () => {
    const now = Date.parse("2026-12-14T22:40:00Z");
    let calls = 0;
    const flaky = (async (u: string) => {
      if (u.includes("statnett")) return new Response(JSON.stringify(STATNETT_FLOWS), { status: 200 });
      return ++calls === 1 ? new Response("busy", { status: 429 }) : new Response(JSON.stringify(CBPF_DE), { status: 200 });
    }) as unknown as typeof fetch;
    const first = await flowFeed(now, flaky);
    expect(calls).toBe(2);
    expect(first.partial).toBeUndefined();
    expect(first.flows).toHaveLength(LINKS.length);
    const seen = first.flows.find((f) => f.id === "DE-LU-PL")!;
    const germanDown = (async (u: string) =>
      u.includes("statnett") ? new Response(JSON.stringify(STATNETT_FLOWS), { status: 200 }) : new Response("busy", { status: 429 })) as unknown as typeof fetch;
    const second = await flowFeed(now + 5 * 60_000, germanDown);
    expect(second.partial).toBe(true);
    expect(second.flows.find((f) => f.id === "DE-LU-PL")).toEqual(seen); // same value, same reading time
    const muchLater = await flowFeed(seen.at + 7 * 3600_000, germanDown);
    expect(muchLater.flows.find((f) => f.id === "DE-LU-PL")).toBeUndefined();
  });
  it("reads the cables to countries outside the zones, with Statnett's own names and the right sign", () => {
    const by = Object.fromEntries(parseStatnett(STATNETT_FLOWS as never).map((f) => [f.id, f.mw]));
    expect(by["FI-EE"]).toBe(981); // FI>EE as given
    expect(by["SE4-LT"]).toBeCloseTo(-697.41, 1); // given as LT>SE4: power runs into Sweden
    expect(by["NO2-GB"]).toBeCloseTo(-892.82, 1); // Great Britain is "EN" in the feed
    expect(by["DK1-GB"]).toBeCloseTo(-306.42, 1);
    expect(by["NO2-NL"]).toBeCloseTo(-597.46, 1);
    expect(by["DK1-NL"]).toBe(-693);
    expect(by["PL-LT"]).toBe(122.84);
  });
  it("gives every link a known zone at one end, a zone or a named country at the other, and a route", async () => {
    const { ZONE_BY_ID } = await import("../src/data/zones");
    const { OUTSIDE } = await import("../src/data/links");
    for (const l of LINKS) {
      expect(ZONE_BY_ID[l.a] && (ZONE_BY_ID[l.b as keyof typeof ZONE_BY_ID] || OUTSIDE[l.b as keyof typeof OUTSIDE]), l.id).toBeTruthy();
      expect(l.route.length).toBeGreaterThanOrEqual(2);
      expect(l.id).toBe(`${l.a}-${l.b}`);
    }
  });
});

describe("weather grid", () => {
  it("pairs each answer with its point", () => {
    const pts = [{ lon: 18.1, lat: 59.3 }, { lon: 9.7, lat: 52.4 }];
    const hourly = (w: number) => ({ hourly: { time: ["a", "b"], wind_speed_100m: [w, w + 1], wind_direction_100m: [331, 321], shortwave_radiation: [12, 31] } });
    const g = parseWeatherGrid([hourly(5.89), hourly(7.1)], pts, 1797202800000);
    expect(g.hours).toBe(2);
    expect(g.points[1]).toMatchObject({ lon: 9.7, lat: 52.4, wind: [7.1, 8.1], dir: [331, 321], sun: [12, 31] });
    expect(() => parseWeatherGrid({ error: true }, pts, 0)).toThrow();
  });
});

describe("Finland and Poland build-up", () => {
  it("Finland: electricity tax 2.325 c from April 2026, VAT 25.5%", () => {
    const b = buildUp(ZONE_BY_ID.FI, 14.999, "2026-12-14", ALL_IN, defaultSettings("FI"));
    expect(b.byGroup.taxes).toBe(2.325);
    expect(b.total).toBeCloseTo((14.999 + 4.145 + 2.325) * 1.255, 9);
    expect(buildUp(ZONE_BY_ID.FI, 10, "2026-03-31", ALL_IN, defaultSettings("FI")).byGroup.taxes).toBe(2.253);
  });
  it("Poland: excise and the per-kWh levies, VAT 23%, in grosz", () => {
    const b = buildUp(ZONE_BY_ID.PL, 72.0, "2026-12-14", ALL_IN, defaultSettings("PL"));
    expect(b.byGroup.taxes).toBeCloseTo(0.5 + 0.73 + 0.3 + 3.31, 9);
    expect(b.byGroup.grid).toBe(0);
    expect(b.total).toBeCloseTo((72 + 4.84) * 1.23, 9);
    const fx = resolveFx({ date: "2026-12-14", rates: { SEK: 11.2915, NOK: 10.7695, DKK: 7.4754, PLN: 4.4663 } }, []);
    expect(convert(100, "PLN", "EUR", fx)).toBeCloseTo(100 / 4.4663, 9);
  });
});
