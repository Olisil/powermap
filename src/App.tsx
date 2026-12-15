import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Legend } from "./components/Legend";
import { MapView, type MapLayers, type ZoneValue } from "./components/MapView";
import { Overview } from "./components/Overview";
import { Sources } from "./components/Sources";
import { Splitter } from "./components/Splitter";
import { describe, floorSlot, TimeBar } from "./components/TimeBar";
import { ZonePanel, type Tab } from "./components/ZonePanel";
import { isZoneId, ZONE_BY_ID, ZONES, type Currency, type ZoneId } from "./data/zones";
import { ALL_IN, NO_TAX, SPOT_ONLY, type Group, type Layers } from "./lib/consumer";
import { useDark, useData, useFlows, useNow, useStored, useWeatherGrid } from "./lib/hooks";
import { initialLang, tr, type Key, type Lang } from "./lib/i18n";
import { allValues, buildUpAt, hasDay, settingsFor, toDisplay, type Selection, type SettingsMap, type View } from "./lib/model";
import type { Plant } from "./lib/plants";
import { makeScale } from "./lib/scale";
import { formatDate } from "./lib/time";
import { HeaderNav } from "./components/HeaderNav";
import { ThemeToggle } from "./theme";

/** Placeholder symbol until PowerMap has its own logo file: a bolt on the signal-green tile. */
function AppMark() {
  return (
    <svg className="app-mark" viewBox="0 0 68 68" width="25" height="25" aria-hidden focusable="false">
      <path fill="#BAD70A" fillRule="evenodd" d="M0 0h68v68H0z M39 9 17 39h15l-3 20 22-30H36z" />
    </svg>
  );
}

const CURRENCIES: Currency[] = ["SEK", "NOK", "DKK", "EUR", "PLN"];
const DEFAULT_MAP: MapLayers = { plants: true, links: true, wind: false, sun: false };
const LAYER_KEYS: (keyof Layers)[] = ["markup", "grid", "taxes", "vat", "support"];
const same = (a: Layers, b: Layers) => LAYER_KEYS.every((k) => a[k] === b[k]);

function zoneFromHash(): ZoneId | null {
  const h = decodeURIComponent(location.hash.replace(/^#/, "")).toUpperCase();
  return isZoneId(h) ? h : null;
}

export default function App() {
  const data = useData();
  const dark = useDark();
  const now = useNow();
  const [lang, setLang] = useState<Lang>(initialLang);
  const [prefs, setPrefs] = useStored<{ layers: Layers; currency: Currency; map: Partial<MapLayers>; side: number | null }>("powermap:view", {
    layers: SPOT_ONLY,
    currency: lang === "sv" ? "SEK" : "EUR",
    map: DEFAULT_MAP,
    side: null,
  });
  // Layers added after a visitor's choices were saved take their default.
  const mapLayers: MapLayers = useMemo(() => ({ ...DEFAULT_MAP, ...prefs.map }), [prefs.map]);
  const flows = useFlows(mapLayers.links);
  const grid = useWeatherGrid(mapLayers.wind || mapLayers.sun, data.win);
  const [stored, setStored] = useStored<{ zones: SettingsMap }>("powermap:settings", { zones: {} });
  const [sel, setSel] = useState<Selection>(() => ({ kind: "slot", t: floorSlot(Date.now()) }));
  const [followNow, setFollowNow] = useState(true);
  const [zone, setZone] = useState<ZoneId | null>(zoneFromHash);
  const [tab, setTab] = useState<Tab>("price");
  const [showSources, setShowSources] = useState(false);

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("powermap:lang", lang); } catch { /* private mode */ }
  }, [lang]);

  // The zone is the one bookmarkable view: nassau.se/powermap#SE3
  useEffect(() => {
    const on = () => setZone(zoneFromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const selectZone = useCallback((z: ZoneId | null) => {
    setZone(z);
    history.replaceState(null, "", z ? `#${z}` : location.pathname + location.search);
  }, []);
  const openPlant = useCallback((p: Plant) => {
    selectZone(p.zone);
    setTab("plants");
  }, [selectZone]);

  // "Now" keeps up with the clock until the user picks another time.
  useEffect(() => {
    if (followNow) setSel({ kind: "slot", t: floorSlot(now) });
  }, [now, followNow]);
  const changeSel = useCallback((s: Selection) => {
    setFollowNow(s.kind === "slot" && s.t === floorSlot(Date.now()));
    setSel(s);
  }, []);

  const currency = data.fx.rates[prefs.currency] ? prefs.currency : "EUR";
  const view: View = useMemo(() => ({ layers: prefs.layers, currency, settings: stored.zones, fx: data.fx }), [prefs.layers, currency, stored.zones, data.fx]);

  const values = useMemo(() => {
    const out: Partial<Record<ZoneId, ZoneValue | null>> = {};
    for (const z of ZONES) {
      const b = buildUpAt(data.prices[z.id], sel, data.win, view);
      const v = b ? toDisplay(z.id, b.total, view) : NaN;
      out[z.id] = b && Number.isFinite(v) ? { value: v, spot: toDisplay(z.id, b.byGroup.spot, view) } : null;
    }
    return out;
  }, [data.prices, data.win, sel, view]);

  const scale = useMemo(() => makeScale(allValues(data.prices, view)), [data.prices, view]);
  const lastSlot = useMemo(() => {
    let t = data.win.mid - 15 * 60000;
    for (const z of ZONES) for (const iv of data.prices[z.id]?.intervals ?? []) t = Math.max(t, iv.t1 - 15 * 60000);
    return Math.min(t, data.win.end - 15 * 60000);
  }, [data.prices, data.win]);
  const hasTomorrow = ZONES.some((z) => hasDay(data.prices[z.id], data.win, 1));
  const when = describe(sel, data.win, lang);
  // Hours of the two market days the selection covers, for the weather layers.
  const hours: [number, number] =
    sel.kind === "slot"
      ? [Math.floor((sel.t - data.win.start) / 3600000), Math.floor((sel.t - data.win.start) / 3600000) + 1]
      : sel.day === 0 ? [0, Math.round((data.win.mid - data.win.start) / 3600000)] : [Math.round((data.win.mid - data.win.start) / 3600000), Math.round((data.win.end - data.win.start) / 3600000)];
  const errors = Object.fromEntries(ZONES.filter((z) => data.prices[z.id]?.error).map((z) => [z.id, data.prices[z.id]!.error!])) as Partial<Record<ZoneId, string>>;
  const spotOnly = same(prefs.layers, SPOT_ONLY) || LAYER_KEYS.every((k) => k === "support" || !prefs.layers[k]);

  const setLayers = (layers: Layers) => setPrefs((p) => ({ ...p, layers }));
  const preset = same(prefs.layers, SPOT_ONLY) ? "spot" : same(prefs.layers, NO_TAX) ? "noTax" : same(prefs.layers, ALL_IN) ? "withTax" : null;
  const z = zone ? ZONE_BY_ID[zone] : null;

  return (
    <div className="app">
      <header className="topbar app-header home-header">
        <div className="app-header-start">
          <a className="app-logo" href="#" aria-label="PowerMap" onClick={(e) => { e.preventDefault(); selectZone(null); }}>
            <AppMark />
            <span className="app-wordmark">PowerMap</span>
          </a>
          <nav className="breadcrumb hide-narrow" aria-label="Breadcrumb">
            <span className="crumb-current">{tr(lang, "tagline")}</span>
          </nav>
        </div>
        <div className="topbar-end">
          <HeaderNav />
          <div className="segmented lang" role="group" aria-label="Language">
            {(["sv", "en"] as Lang[]).map((l) => (
              <button key={l} type="button" className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
            ))}
          </div>
          <ThemeToggle />
        </div>
      </header>

      <div className="controls">
        <div className="control">
          <span className="control-label">{tr(lang, "show")}</span>
          <div className="segmented" role="group" aria-label={tr(lang, "show")}>
            <button type="button" className={preset === "spot" ? "on" : ""} onClick={() => setLayers(SPOT_ONLY)}>{tr(lang, "spot")}</button>
            <button type="button" className={preset === "noTax" ? "on" : ""} onClick={() => setLayers(NO_TAX)}>{tr(lang, "noTax")}</button>
            <button type="button" className={preset === "withTax" ? "on" : ""} onClick={() => setLayers(ALL_IN)}>{tr(lang, "withTax")}</button>
          </div>
        </div>
        <div className="control grow">
          <span className="control-label">{tr(lang, "includes")}</span>
          <div className="chips" role="group" aria-label={tr(lang, "includes")}>
            <span className="chip on locked"><span className="dot seg-spot" />{tr(lang, "g_spot")}</span>
            {LAYER_KEYS.map((k) => (
              <button key={k} type="button" className={`chip${prefs.layers[k] ? " on" : ""}`} aria-pressed={prefs.layers[k]} onClick={() => setLayers({ ...prefs.layers, [k]: !prefs.layers[k] })}>
                <span className={`dot seg-${k as Group}`} />{tr(lang, `g_${k}` as Key)}
              </button>
            ))}
          </div>
        </div>
        <label className="control">
          <span className="control-label">{tr(lang, "currency")}</span>
          <select value={currency} onChange={(e) => setPrefs((p) => ({ ...p, currency: e.target.value as Currency }))}>
            {CURRENCIES.map((c) => (<option key={c} value={c} disabled={!data.fx.rates[c]}>{c}</option>))}
          </select>
        </label>
      </div>

      <main className="layout" style={prefs.side ? ({ "--side-w": `${prefs.side}px` } as CSSProperties) : undefined}>
        <section className="map-pane" aria-busy={!data.loaded}>
          <MapView
            values={values} scale={scale} dark={dark} selected={zone} onSelect={(id) => selectZone(id)} lang={lang} currency={currency} when={when} loading={!data.loaded} spotOnly={spotOnly}
            layers={mapLayers} onLayers={(map) => setPrefs((p) => ({ ...p, map }))} flows={flows} grid={grid} hours={hours}
            legend={<Legend scale={scale} dark={dark} currency={currency} lang={lang} />} onPlant={openPlant}
          />
          <TimeBar sel={sel} onChange={changeSel} win={data.win} lastSlot={lastSlot} hasTomorrow={hasTomorrow} now={now} lang={lang} />
        </section>
        <aside className="side">
          <Splitter width={prefs.side} onWidth={(side) => setPrefs((p) => ({ ...p, side }))} label={tr(lang, "resize")} />
          {z ? (
            <ZonePanel
              zone={z} data={data} view={view} sel={sel} onSel={changeSel} scale={scale} dark={dark} lang={lang} now={now} when={when}
              tab={tab} onTab={setTab} layers={prefs.layers} currency={currency}
              settings={settingsFor(stored.zones, z.id)}
              onSettings={(s) => setStored((prev) => ({ zones: { ...prev.zones, [z.id]: s } }))}
              onBack={() => selectZone(null)}
            />
          ) : (
            <Overview values={values} scale={scale} dark={dark} lang={lang} currency={currency} when={when} onSelect={(id) => selectZone(id)} errors={errors} loading={!data.loaded} />
          )}
        </aside>
      </main>

      <footer className="footer">
        <span className="app-version">Version {__APP_VERSION__}</span>
        <span>{data.updatedAt ? `${tr(lang, "updated")} ${formatDate(data.updatedAt, lang, { hour: "2-digit", minute: "2-digit" })}` : tr(lang, "loading")}</span>
        <button type="button" className="btn btn-link" onClick={data.refresh}>{tr(lang, "refresh")}</button>
        <button type="button" className="btn btn-link" onClick={() => setShowSources(true)}>{tr(lang, "sources")}</button>
        <span className="header-spacer" />
        <span className="muted credits">
          {tr(lang, "source")}: <a href="https://www.elprisetjustnu.se/" target="_blank" rel="noreferrer">Elpriset just nu.se</a> · <a href="https://www.hvakosterstrommen.no/" target="_blank" rel="noreferrer">Hva koster strømmen.no</a> · <a href="https://www.smard.de/" target="_blank" rel="noreferrer">Bundesnetzagentur | SMARD.de</a> · Elering · Statnett · Energy-Charts · Nord Pool UMM · NVE · Open-Meteo · ECB · <a href="https://github.com/PyPSA/powerplantmatching" target="_blank" rel="noreferrer">powerplantmatching</a> (CC BY 4.0)
        </span>
      </footer>
      {showSources ? <Sources lang={lang} prices={data.prices} fx={data.fx} onClose={() => setShowSources(false)} /> : null}
    </div>
  );
}
