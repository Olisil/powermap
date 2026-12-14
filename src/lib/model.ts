/** Turns loaded prices plus the user's choices into the numbers every view shows. */
import { ZONE_BY_ID, ZONES, type Currency, type ZoneId } from "../data/zones";
import { averageBuildUps, buildUp, defaultSettings, type BuildUp, type Layers, type ZoneSettings } from "./consumer";
import { convert, type Fx } from "./fx";
import { intervalAt, intervalsBetween, type Interval, type PriceWindow, type ZonePrices } from "./prices";
import { marketDate } from "./time";

export type Selection = { kind: "slot"; t: number } | { kind: "day"; day: 0 | 1 };
export type SettingsMap = Partial<Record<ZoneId, ZoneSettings>>;

export interface View {
  layers: Layers;
  currency: Currency;
  settings: SettingsMap;
  fx: Fx;
}

export const settingsFor = (map: SettingsMap, zone: ZoneId): ZoneSettings => map[zone] ?? defaultSettings(zone);

/**
 * Spot price of an interval in the zone's own minor unit per kWh.
 *
 * Shown in the zone's own currency it is the local price the source publishes. Shown in any
 * other currency it is derived from the EUR auction price, so that EUR figures are the exact
 * auction results and every zone is converted at the same (ECB) rate.
 */
export function spotMinor(zone: ZoneId, iv: Interval, fx: Fx, display: Currency): number {
  const home = ZONE_BY_ID[zone].currency;
  if (iv.local != null && (display === home || !fx.rates[home])) return iv.local * 100;
  const rate = fx.rates[home];
  return rate ? (iv.eur * rate) / 10 : NaN;
}

export function buildUpFor(zone: ZoneId, iv: Interval, view: View): BuildUp {
  return buildUp(ZONE_BY_ID[zone], spotMinor(zone, iv, view.fx, view.currency), marketDate(iv.t0), view.layers, settingsFor(view.settings, zone));
}

/** In the display currency's minor unit. */
export function toDisplay(zone: ZoneId, local: number, view: View): number {
  const from = ZONE_BY_ID[zone].currency;
  if (!view.fx.rates[from] || !view.fx.rates[view.currency]) return NaN;
  return convert(local, from, view.currency, view.fx);
}

export function dayRange(win: PriceWindow, day: 0 | 1): [number, number] {
  return day === 0 ? [win.start, win.mid] : [win.mid, win.end];
}

/** The build-up a selection points at: one interval, or the time-weighted mean of a day. */
export function buildUpAt(p: ZonePrices | undefined, sel: Selection, win: PriceWindow, view: View): BuildUp | null {
  if (!p || !p.intervals.length) return null;
  if (sel.kind === "slot") {
    const iv = intervalAt(p.intervals, sel.t);
    return iv ? buildUpFor(p.zone, iv, view) : null;
  }
  const [from, to] = dayRange(win, sel.day);
  const ivs = intervalsBetween(p.intervals, from, to);
  // A day counts only when it is complete, allowing for the 23- and 25-hour days.
  if (!ivs.length || ivs[0].t0 !== from || ivs[ivs.length - 1].t1 !== to) return null;
  return averageBuildUps(ivs.map((iv) => ({ b: buildUpFor(p.zone, iv, view), weight: iv.t1 - iv.t0 })));
}

export function hasDay(p: ZonePrices | undefined, win: PriceWindow, day: 0 | 1): boolean {
  if (!p) return false;
  const [from, to] = dayRange(win, day);
  const ivs = intervalsBetween(p.intervals, from, to);
  return ivs.length > 0 && ivs[0].t0 === from && ivs[ivs.length - 1].t1 === to;
}

export interface HourBar {
  t0: number;
  t1: number;
  /** Display currency, minor unit per kWh. */
  total: number;
  spot: number;
}

/** Hourly means for the chart. */
export function hourBars(p: ZonePrices | undefined, win: PriceWindow, view: View): HourBar[] {
  if (!p) return [];
  const out: HourBar[] = [];
  for (let t = win.start; t < win.end; t += 3600000) {
    const ivs = p.intervals.filter((iv) => iv.t0 >= t && iv.t1 <= t + 3600000);
    if (!ivs.length) continue;
    const b = averageBuildUps(ivs.map((iv) => ({ b: buildUpFor(p.zone, iv, view), weight: iv.t1 - iv.t0 })))!;
    out.push({ t0: t, t1: t + 3600000, total: toDisplay(p.zone, b.total, view), spot: toDisplay(p.zone, b.byGroup.spot, view) });
  }
  return out;
}

/** Every interval value across all zones, in the display unit, to fix the colour scale for the window. */
export function allValues(prices: Partial<Record<ZoneId, ZonePrices>>, view: View): number[] {
  const out: number[] = [];
  for (const z of ZONES) {
    const p = prices[z.id];
    if (!p) continue;
    for (const iv of p.intervals) {
      const v = toDisplay(z.id, buildUpFor(z.id, iv, view).total, view);
      if (Number.isFinite(v)) out.push(v);
    }
  }
  return out;
}
