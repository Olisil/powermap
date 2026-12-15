import type { Currency, Zone } from "../data/zones";
import { defaultSettings, type BuildUp, type Layers, type ZoneSettings } from "../lib/consumer";
import { fmtPrice, unitLabel } from "../lib/format";
import { useOutages, type Data } from "../lib/hooks";
import { tr, type Key, type Lang } from "../lib/i18n";
import { buildUpAt, buildUpFor, hasDay, hourBars, toDisplay, type Selection, type View } from "../lib/model";
import { intervalsBetween } from "../lib/prices";
import type { Scale } from "../lib/scale";
import { Breakdown } from "./Breakdown";
import { Outages } from "./Outages";
import { Outlook } from "./Outlook";
import { PriceChart } from "./PriceChart";
import { Producers } from "./Producers";

export type Tab = "price" | "parts" | "plants" | "outages" | "outlook";
const TABS: { id: Tab; key: Key }[] = [
  { id: "price", key: "tabPrice" },
  { id: "parts", key: "tabParts" },
  { id: "plants", key: "tabPlants" },
  { id: "outages", key: "tabOutages" },
  { id: "outlook", key: "tabOutlook" },
];

interface Props {
  zone: Zone;
  data: Data;
  view: View;
  sel: Selection;
  onSel: (s: Selection) => void;
  scale: Scale;
  dark: boolean;
  lang: Lang;
  now: number;
  when: string;
  tab: Tab;
  onTab: (t: Tab) => void;
  settings: ZoneSettings;
  onSettings: (s: ZoneSettings) => void;
  onBack: () => void;
  layers: Layers;
  currency: Currency;
}

export function ZonePanel({ zone, data, view, sel, onSel, scale, dark, lang, now, when, tab, onTab, settings, onSettings, onBack, layers, currency }: Props) {
  const p = data.prices[zone.id];
  const outages = useOutages(zone.id, tab === "outages");
  const current: BuildUp | null = buildUpAt(p, sel, data.win, view);
  // The components table is always in the zone's own currency, from the locally published price.
  const home: BuildUp | null = currency === zone.currency ? current : buildUpAt(p, sel, data.win, { ...view, currency: zone.currency });
  const dayAvg = (day: 0 | 1) => {
    const b = hasDay(p, data.win, day) ? buildUpAt(p, { kind: "day", day }, data.win, view) : null;
    return b ? toDisplay(zone.id, b.total, view) : null;
  };
  const bars = hourBars(p, data.win, view);
  // Low and high are over the market's own intervals (quarter-hours where the source has them), not the hourly bars.
  const today = p ? intervalsBetween(p.intervals, data.win.start, data.win.mid).map((iv) => toDisplay(zone.id, buildUpFor(zone.id, iv, view).total, view)).filter(Number.isFinite) : [];
  const value = current ? toDisplay(zone.id, current.total, view) : null;
  const spotOnly = !(layers.markup || layers.grid || layers.taxes || layers.vat || (layers.support && zone.country === "NO"));
  const converted =
    current && currency !== zone.currency
      ? `= ${fmtPrice(toDisplay(zone.id, current.total, view), lang)} ${unitLabel(currency)} · ${tr(lang, "fxNote")}${view.fx.date ? ` ${view.fx.date}` : ""}`
      : null;
  return (
    <div className="zone-panel">
      <button type="button" className="btn btn-link back" onClick={onBack}>← {tr(lang, "back")}</button>
      <div className="zone-head">
        <div>
          <h2>{zone.id}</h2>
          <div className="muted">{zone.name}</div>
        </div>
        <div className="zone-price">
          <span className="zone-price-value">{fmtPrice(value, lang)}</span>
          <span className="zone-price-unit">{unitLabel(currency)}</span>
          <span className="muted small">{when}</span>
        </div>
      </div>
      {p?.error ? <p className="notice">{tr(lang, "failed")}: {p.error}</p> : null}
      <div className="stat-row three">
        <div className="stat"><span className="stat-label">{tr(lang, "min")} · {tr(lang, "today").toLowerCase()}</span><span className="stat-value">{today.length ? fmtPrice(Math.min(...today), lang) : "–"}</span></div>
        <div className="stat"><span className="stat-label">{tr(lang, "avg")}</span><span className="stat-value">{fmtPrice(dayAvg(0), lang)}</span></div>
        <div className="stat"><span className="stat-label">{tr(lang, "max")}</span><span className="stat-value">{today.length ? fmtPrice(Math.max(...today), lang) : "–"}</span></div>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`step${tab === t.id ? " on" : ""}`} onClick={() => onTab(t.id)}>{tr(lang, t.key)}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "price" ? (
          <>
            <h3>{tr(lang, "perHour")} <span className="muted">· {unitLabel(currency)}</span></h3>
            <PriceChart bars={bars} win={data.win} scale={scale} dark={dark} lang={lang} currency={currency} sel={sel} now={now} spotOnly={spotOnly} onPick={(t) => onSel({ kind: "slot", t })} />
            {!hasDay(p, data.win, 1) ? <p className="muted small">{tr(lang, "tomorrowAt13")}.</p> : null}
            <p className="muted small">{tr(lang, "source")}: <a href={p?.source.url} target="_blank" rel="noreferrer">{p?.source.name}</a></p>
          </>
        ) : null}
        {tab === "parts" ? (
          <Breakdown zone={zone} b={home} layers={layers} settings={settings} onSettings={onSettings} onReset={() => onSettings(defaultSettings(zone.id))} lang={lang} when={when} converted={converted} />
        ) : null}
        {tab === "plants" ? <Producers zone={zone} lang={lang} /> : null}
        {tab === "outages" ? <Outages zone={zone} result={outages} now={now} lang={lang} /> : null}
        {tab === "outlook" ? <Outlook zone={zone} lang={lang} currency={currency} todayAvg={dayAvg(0)} tomorrowAvg={dayAvg(1)} reservoirs={data.reservoirs} weather={data.weather} /> : null}
      </div>
    </div>
  );
}
