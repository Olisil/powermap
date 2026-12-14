import { useCallback, useEffect, useRef, useState } from "react";
import { ZONES, type ZoneId } from "../data/zones";
import { fetchFx, resolveFx, type Fx } from "./fx";
import { GRID } from "./geo";
import { fetchFlows, fetchOutages, fetchReservoirs, fetchWeather, fetchWeatherGrid, type FlowResult, type OutageResult, type Reservoir, type Weather, type WeatherGrid } from "./outlook";
import { fetchZonePrices, priceWindow, type PriceWindow, type ZonePrices } from "./prices";

export type Loadable<T> = { state: "loading" } | { state: "ok"; data: T; at: number } | { state: "error"; detail: string };

export interface Data {
  win: PriceWindow;
  prices: Partial<Record<ZoneId, ZonePrices>>;
  fx: Fx;
  loaded: boolean;
  updatedAt: number | null;
  reservoirs: Loadable<Reservoir[]>;
  weather: Loadable<Weather>;
  refresh: () => void;
}

const REFRESH_MS = 10 * 60000;

/** Loads everything the map needs and keeps it fresh while the tab is visible. */
export function useData(): Data {
  const [win, setWin] = useState(() => priceWindow(Date.now()));
  const [prices, setPrices] = useState<Partial<Record<ZoneId, ZonePrices>>>({});
  const [fx, setFx] = useState<Fx>(() => resolveFx(null, []));
  const [loaded, setLoaded] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [reservoirs, setReservoirs] = useState<Loadable<Reservoir[]>>({ state: "loading" });
  const [weather, setWeather] = useState<Loadable<Weather>>({ state: "loading" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    const w = priceWindow(Date.now());
    setWin(w);
    (async () => {
      const [list, ecb] = await Promise.all([Promise.all(ZONES.map((z) => fetchZonePrices(z.id, w, ctl.signal))), fetchFx(ctl.signal)]);
      if (ctl.signal.aborted) return;
      setPrices(Object.fromEntries(list.map((p) => [p.zone, p])));
      setFx(resolveFx(ecb, list));
      setLoaded(true);
      setUpdatedAt(Date.now());
    })();
    fetchReservoirs(ctl.signal)
      .then((data) => setReservoirs({ state: "ok", data, at: Date.now() }))
      .catch((e) => !ctl.signal.aborted && setReservoirs({ state: "error", detail: String(e?.message ?? e) }));
    fetchWeather(ctl.signal)
      .then((data) => setWeather({ state: "ok", data, at: Date.now() }))
      .catch((e) => !ctl.signal.aborted && setWeather({ state: "error", detail: String(e?.message ?? e) }));
    return () => ctl.abort();
  }, [tick]);

  useEffect(() => {
    let last = Date.now();
    const maybe = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= REFRESH_MS) {
        last = Date.now();
        setTick((n) => n + 1);
      }
    };
    const id = window.setInterval(maybe, 30000);
    document.addEventListener("visibilitychange", maybe);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", maybe);
    };
  }, []);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  return { win, prices, fx, loaded, updatedAt, reservoirs, weather, refresh };
}

/** Outages for one zone, fetched when first needed and kept for ten minutes. */
export function useOutages(zone: ZoneId | null, wanted: boolean): OutageResult | { state: "loading" } | null {
  const cache = useRef(new Map<ZoneId, { at: number; result: OutageResult }>());
  const [, bump] = useState(0);
  useEffect(() => {
    if (!zone || !wanted) return;
    const hit = cache.current.get(zone);
    if (hit && Date.now() - hit.at < REFRESH_MS) return;
    const ctl = new AbortController();
    fetchOutages(zone, ctl.signal).then((result) => {
      if (ctl.signal.aborted) return;
      cache.current.set(zone, { at: Date.now(), result });
      bump((n) => n + 1);
    });
    return () => ctl.abort();
  }, [zone, wanted]);
  if (!zone || !wanted) return null;
  return cache.current.get(zone)?.result ?? { state: "loading" };
}

/** Live flows on the interconnectors, while that layer is on; asked again every two minutes. */
export function useFlows(enabled: boolean): FlowResult | { state: "loading" } | null {
  const [result, setResult] = useState<FlowResult | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const ctl = new AbortController();
    const load = () => {
      if (document.visibilityState === "visible") fetchFlows(ctl.signal).then((r) => !ctl.signal.aborted && setResult(r));
    };
    load();
    const id = window.setInterval(load, 2 * 60000);
    return () => {
      ctl.abort();
      window.clearInterval(id);
    };
  }, [enabled]);
  if (!enabled) return null;
  return result ?? { state: "loading" };
}

/** Hourly wind and sun on the map grid for the two market days, fetched when a weather layer is first switched on. */
export function useWeatherGrid(enabled: boolean, win: PriceWindow): Loadable<WeatherGrid> | null {
  const [state, setState] = useState<{ key: string; value: Loadable<WeatherGrid> } | null>(null);
  const key = win.today;
  useEffect(() => {
    if (!enabled) return;
    if (state?.key === key && state.value.state !== "error") return;
    const ctl = new AbortController();
    setState({ key, value: { state: "loading" } });
    fetchWeatherGrid(GRID, win.today, win.tomorrow, win.start, ctl.signal)
      .then((data) => setState({ key, value: { state: "ok", data, at: Date.now() } }))
      .catch((e) => !ctl.signal.aborted && setState({ key, value: { state: "error", detail: String(e?.message ?? e) } }));
    return () => {
      ctl.abort();
      // A request cut short must not leave "loading" behind, or the next switch-on would wait forever.
      setState((prev) => (prev?.value.state === "loading" ? null : prev));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);
  if (!enabled) return null;
  return state?.key === key ? state.value : { state: "loading" };
}

/** True while <html> carries nassau.se's dark-mode class. */
export function useDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark-mode"));
  useEffect(() => {
    const mo = new MutationObserver(() => setDark(document.documentElement.classList.contains("dark-mode")));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

/** State that survives a reload (per browser). */
export function useStored<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? initial : { ...(initial as object), ...JSON.parse(raw) };
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode: lasts for this visit */
    }
  }, [key, value]);
  return [value, setValue];
}

/** The current time, updated every half minute. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export interface TipState {
  x: number;
  y: number;
  lines: (string | [string, string])[];
  title?: string;
}
/** One floating tooltip shared by a chart. */
export function useTip() {
  const [tip, setTip] = useState<TipState | null>(null);
  const show = useCallback((e: { clientX: number; clientY: number }, title: string, lines: TipState["lines"]) => {
    setTip({ x: e.clientX, y: e.clientY, title, lines });
  }, []);
  const hide = useCallback(() => setTip(null), []);
  return { tip, show, hide };
}
