import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ZONE_BY_ID, type Currency, type ZoneId } from "../data/zones";
import type { Flow } from "../lib/flows";
import { fmtNum, fmtPrice, unitLabel } from "../lib/format";
import { GRID, LINK_SHAPES, MAP_H, MAP_W, SHAPES } from "../lib/geo";
import { useTip, type Loadable } from "../lib/hooks";
import { tr, type Key, type Lang } from "../lib/i18n";
import type { FlowResult, WeatherGrid } from "../lib/outlook";
import { colorOf, type Scale } from "../lib/scale";
import { clock } from "../lib/time";
import { Tip } from "./Tip";

export interface ZoneValue {
  /** Display currency, minor unit per kWh. */
  value: number;
  spot: number;
}
export interface MapLayers {
  links: boolean;
  wind: boolean;
  sun: boolean;
}
export const LAYER_KEYS: (keyof MapLayers)[] = ["links", "wind", "sun"];

interface Props {
  values: Partial<Record<ZoneId, ZoneValue | null>>;
  scale: Scale;
  dark: boolean;
  selected: ZoneId | null;
  onSelect: (z: ZoneId) => void;
  lang: Lang;
  currency: Currency;
  when: string;
  loading: boolean;
  spotOnly: boolean;
  layers: MapLayers;
  onLayers: (l: MapLayers) => void;
  flows: FlowResult | { state: "loading" } | null;
  grid: Loadable<WeatherGrid> | null;
  /** Hours of the weather grid the time selection covers: [first, last + 1]. */
  hours: [number, number];
  /** The price legend, kept in place while the map moves. */
  legend: ReactNode;
}

const MAX_ZOOM = 8;
const COMPASS = { sv: ["N", "NO", "O", "SO", "S", "SV", "V", "NV"], en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] };

/** Mean of the hours in range; wind direction is averaged as a vector. */
function gridAt(g: WeatherGrid, i: number, [from, to]: [number, number]) {
  const p = g.points[i];
  let wind = 0, sun = 0, ux = 0, uy = 0, nw = 0, ns = 0;
  for (let h = Math.max(0, from); h < Math.min(to, g.hours); h++) {
    const w = p.wind[h], d = p.dir[h], s = p.sun[h];
    if (w != null && d != null) {
      wind += w;
      ux += w * Math.sin((d * Math.PI) / 180);
      uy += w * Math.cos((d * Math.PI) / 180);
      nw++;
    }
    if (s != null) {
      sun += s;
      ns++;
    }
  }
  return { wind: nw ? wind / nw : null, from: nw ? ((Math.atan2(ux, uy) * 180) / Math.PI + 360) % 360 : null, sun: ns ? sun / ns : null };
}

export function MapView(props: Props) {
  const { values, scale, dark, selected, onSelect, lang, currency, when, loading, spotOnly, layers, onLayers, flows, grid, hours, legend } = props;
  const { tip, show, hide } = useTip();
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [t, setT] = useState({ x: 0, y: 0, k: 1 });
  const [hover, setHover] = useState<ZoneId | null>(null);
  const kRef = useRef(1);
  kRef.current = t.k;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, MAX_ZOOM])
      .translateExtent([[-MAP_W * 0.35, -MAP_H * 0.15], [MAP_W * 1.35, MAP_H * 1.15]])
      // One finger scrolls the page until the map is zoomed in; two fingers, the wheel and the buttons always zoom.
      .filter((e: Event) => {
        const me = e as MouseEvent;
        if (e.type === "wheel") return true;
        if (e.type === "touchstart") return (e as TouchEvent).touches.length > 1 || kRef.current > 1;
        return !me.button && !me.ctrlKey;
      })
      .on("zoom", (e) => {
        hide();
        setT({ x: e.transform.x, y: e.transform.y, k: e.transform.k });
      });
    zoomRef.current = z;
    select(svg).call(z).on("dblclick.zoom", null);
    return () => {
      select(svg).on(".zoom", null);
    };
  }, [hide]);

  const zoomBy = (f: number) => svgRef.current && zoomRef.current && select(svgRef.current).call(zoomRef.current.scaleBy, f);
  const reset = () => svgRef.current && zoomRef.current && select(svgRef.current).call(zoomRef.current.transform, zoomIdentity);

  const flowById = useMemo(() => {
    const m = new Map<string, Flow>();
    if (flows?.state === "ok") for (const f of flows.feed.flows) m.set(f.id, f);
    return m;
  }, [flows]);
  const weather = grid?.state === "ok" ? grid.data : null;
  const inv = 1 / t.k;
  const shapeOf = (id: ZoneId | null) => (id ? SHAPES.find((s) => s.id === id) : undefined);
  const hovered = hover && hover !== selected ? shapeOf(hover) : undefined;
  const chosen = shapeOf(selected);

  const zoneTip = (id: ZoneId) => {
    const v = values[id];
    const lines: (string | [string, string])[] = v
      ? [[spotOnly ? tr(lang, "spot") : tr(lang, "price"), `${fmtPrice(v.value, lang)} ${unitLabel(currency)}`]]
      : [loading ? tr(lang, "loading") : tr(lang, "notPublished")];
    if (v && !spotOnly) lines.push([tr(lang, "spotOnly"), `${fmtPrice(v.spot, lang)} ${unitLabel(currency)}`]);
    lines.push(when);
    return lines;
  };

  return (
    <div className="map-stage">
      <svg ref={svgRef} className="map" viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="group" aria-label={tr(lang, "tagline")} style={{ touchAction: t.k > 1 ? "none" : "pan-y" }}>
        <defs>
          <pattern id="nodata" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" className="nodata-bg" />
            <line x1="0" y1="0" x2="0" y2="6" className="nodata-line" />
          </pattern>
          <filter id="zone-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={3.2 * inv} />
          </filter>
          {hovered ? <clipPath id="clip-hover"><path d={hovered.d} /></clipPath> : null}
          {chosen ? <clipPath id="clip-selected"><path d={chosen.d} /></clipPath> : null}
        </defs>
        <g transform={`translate(${t.x},${t.y}) scale(${t.k})`}>
          {SHAPES.map((s) => {
            const v = values[s.id];
            const z = ZONE_BY_ID[s.id];
            return (
              <path
                key={s.id}
                d={s.d}
                className="zone"
                fill={(v ? colorOf(scale, v.value, dark) : null) ?? "url(#nodata)"}
                tabIndex={0}
                role="button"
                aria-pressed={selected === s.id}
                aria-label={`${s.id} ${z.name}: ${v ? `${fmtPrice(v.value, lang)} ${unitLabel(currency)}` : tr(lang, "noData")}`}
                onClick={() => onSelect(s.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(s.id);
                  }
                }}
                onFocus={() => setHover(s.id)}
                onBlur={() => setHover((h) => (h === s.id ? null : h))}
                onPointerMove={(e) => {
                  setHover(s.id);
                  show(e, `${s.id} · ${z.name}`, zoneTip(s.id));
                }}
                onPointerLeave={() => {
                  setHover((h) => (h === s.id ? null : h));
                  hide();
                }}
              />
            );
          })}

          {/* Outlines sit above every zone so they run all the way round; the glow is the same line, blurred and kept inside the shape. */}
          {hovered ? (
            <g className="zone-ring hover" aria-hidden>
              <g clipPath="url(#clip-hover)"><path d={hovered.d} className="zone-ring-glow" filter="url(#zone-glow)" /></g>
              <path d={hovered.d} className="zone-ring-line" />
            </g>
          ) : null}
          {chosen ? (
            <g className="zone-ring selected" aria-hidden>
              <g clipPath="url(#clip-selected)"><path d={chosen.d} className="zone-ring-glow" filter="url(#zone-glow)" /></g>
              <path d={chosen.d} className="zone-ring-line" />
            </g>
          ) : null}

          {layers.sun && weather
            ? GRID.map((p, i) => {
                const v = gridAt(weather, i, hours).sun;
                if (v == null || v < 5) return null;
                return (
                  <g key={`s${i}`} transform={`translate(${p.x},${p.y}) scale(${inv})`} className="sun-dot"
                    onPointerMove={(e) => show(e, tr(lang, "l_sun"), [[tr(lang, "sunUnit"), `${fmtNum(v, lang)} W/m²`], when])} onPointerLeave={hide}>
                    <circle r={Math.min(11, Math.sqrt(v) / 2.6)} />
                  </g>
                );
              })
            : null}

          {layers.wind && weather
            ? GRID.map((p, i) => {
                const v = gridAt(weather, i, hours);
                if (v.wind == null || v.from == null) return null;
                // Heading the wind blows towards, turned by the projection's local north.
                const th = ((v.from + 180) * Math.PI) / 180;
                const [nx, ny] = p.north;
                const dx = nx * Math.cos(th) - ny * Math.sin(th);
                const dy = ny * Math.cos(th) + nx * Math.sin(th);
                const len = 5 + v.wind * 1.5;
                const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
                return (
                  <g key={`w${i}`} transform={`translate(${p.x},${p.y}) scale(${inv}) rotate(${ang})`} className="wind-arrow"
                    onPointerMove={(e) => show(e, tr(lang, "l_wind"), [[tr(lang, "windUnit"), `${fmtNum(v.wind, lang, 1)} m/s`], [tr(lang, "windFrom"), COMPASS[lang][Math.round((v.from as number) / 45) % 8]], when])} onPointerLeave={hide}>
                    <path className="wind-halo" d={`M${-len / 2} 0H${len / 2}M${len / 2 - 5} -3.5L${len / 2} 0L${len / 2 - 5} 3.5`} />
                    <path className="wind-line" d={`M${-len / 2} 0H${len / 2}M${len / 2 - 5} -3.5L${len / 2} 0L${len / 2 - 5} 3.5`} />
                  </g>
                );
              })
            : null}

          {layers.links
            ? LINK_SHAPES.map((ls) => {
                const f = flowById.get(ls.link.id);
                const mw = f ? Math.round(f.mw) : null;
                const fromTo = mw != null && mw < 0 ? `${ls.link.b} → ${ls.link.a}` : `${ls.link.a} → ${ls.link.b}`;
                const lines: (string | [string, string])[] =
                  mw == null
                    ? [`${ls.link.a} – ${ls.link.b}`, flows?.state === "loading" ? tr(lang, "loading") : tr(lang, "flowNone")]
                    : mw === 0
                      ? [`${ls.link.a} – ${ls.link.b}`, [tr(lang, "flowNow"), "0 MW"], `${tr(lang, "measured")} ${clock(f!.at)}`]
                      : [[fromTo, `${fmtNum(Math.abs(mw), lang)} MW`], `${tr(lang, "measured")} ${clock(f!.at)} · ${f!.source === "statnett" ? "Statnett" : "Energy-Charts"}`];
                const width = 1.5 + Math.min(2.5, Math.sqrt(Math.abs(mw ?? 0)) / 20);
                return (
                  <g key={ls.link.id} className={`link${mw ? "" : " idle"}`} onPointerMove={(e) => show(e, `${ls.link.name} · ${ls.link.kind}`, lines)} onPointerLeave={hide}>
                    <path className="link-halo" d={ls.d} style={{ strokeWidth: width + 3 }} />
                    <path className="link-line" d={ls.d} style={{ strokeWidth: width }} />
                    <path className="link-hit" d={ls.d} />
                    {mw ? (
                      <g transform={`translate(${ls.mid[0]},${ls.mid[1]}) scale(${inv}) rotate(${ls.angle + (mw < 0 ? 180 : 0)})`}>
                        <path className="link-arrow" d="M7.5 0L-5.5 -6.5L-2.5 0L-5.5 6.5Z" />
                      </g>
                    ) : null}
                    {mw && t.k >= 1.8 ? (
                      <g transform={`translate(${ls.mid[0]},${ls.mid[1]}) scale(${inv})`}>
                        <text className="link-label" y={-11}>{fmtNum(Math.abs(mw), lang)} MW</text>
                      </g>
                    ) : null}
                  </g>
                );
              })
            : null}

          {SHAPES.map((s) => {
            const v = values[s.id];
            const text = v ? fmtPrice(v.value, lang) : "–";
            const w = Math.max(38, 12 + Math.max(s.id.length, text.length) * 7.2);
            return (
              <g key={s.id} className={`zone-label${selected === s.id ? " selected" : ""}`} transform={`translate(${s.label[0]},${s.label[1]}) scale(${inv})`} aria-hidden>
                <rect x={-w / 2} y={-17} width={w} height={34} rx={4} />
                <text className="zl-code" y={-4}>{s.id}</text>
                <text className="zl-value" y={11}>{text}</text>
              </g>
            );
          })}
        </g>
      </svg>

      <div className="map-layers" role="group" aria-label={tr(lang, "layers")}>
        <span className="map-layers-title">{tr(lang, "layers")}</span>
        {LAYER_KEYS.map((k) => (
          <button key={k} type="button" className={`chip small${layers[k] ? " on" : ""}`} aria-pressed={layers[k]} onClick={() => onLayers({ ...layers, [k]: !layers[k] })}>
            <span className={`layer-key layer-${k}`} aria-hidden />
            {tr(lang, `l_${k}` as Key)}
          </button>
        ))}
      </div>

      <div className="map-zoom" role="group" aria-label={tr(lang, "zoom")}>
        <button type="button" className="btn-map" aria-label={tr(lang, "zoomIn")} title={tr(lang, "zoomIn")} disabled={t.k >= MAX_ZOOM} onClick={() => zoomBy(1.6)}>+</button>
        <button type="button" className="btn-map" aria-label={tr(lang, "zoomOut")} title={tr(lang, "zoomOut")} disabled={t.k <= 1} onClick={() => zoomBy(1 / 1.6)}>−</button>
        <button type="button" className="btn-map" aria-label={tr(lang, "zoomReset")} title={tr(lang, "zoomReset")} disabled={t.k === 1 && t.x === 0 && t.y === 0} onClick={reset}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>

      <div className="map-legend">
        {legend}
        {layers.links || layers.wind || layers.sun ? (
          <div className="legend-lines">
            {layers.links ? (
              <div className="legend-line">
                <svg width="34" height="12" viewBox="0 0 34 12" aria-hidden><path className="link-line" d="M1 6H33" style={{ strokeWidth: 2 }} /><path className="link-arrow" d="M23.5 6L10.5 -0.5L13.5 6L10.5 12.5Z" /></svg>
                {flows?.state === "ok"
                  ? tr(lang, "flowLegend")
                  : flows?.state === "loading" ? tr(lang, "loading") : <span className="pill warn flat">{tr(lang, flows?.state === "no_service" ? "flowNoService" : "flowError")}</span>}
              </div>
            ) : null}
            {layers.wind ? (
              <div className="legend-line">
                <svg width="34" height="12" viewBox="0 0 34 12" aria-hidden><path className="wind-line" d="M7 6H27M22 2.5L27 6L22 9.5" /></svg>
                {grid?.state === "error" ? <span className="pill warn flat">{tr(lang, "failed")}</span> : grid?.state === "loading" ? tr(lang, "loading") : tr(lang, "windLegend")}
              </div>
            ) : null}
            {layers.sun ? (
              <div className="legend-line">
                <svg width="34" height="12" viewBox="0 0 34 12" aria-hidden><g className="sun-dot"><circle cx="11" cy="6" r="3" /><circle cx="25" cy="6" r="5.5" /></g></svg>
                {grid?.state === "error" ? <span className="pill warn flat">{tr(lang, "failed")}</span> : grid?.state === "loading" ? tr(lang, "loading") : tr(lang, "sunLegend")}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <Tip tip={tip} />
    </div>
  );
}
