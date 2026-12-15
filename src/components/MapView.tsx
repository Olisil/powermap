import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { isOutside, OUTSIDE } from "../data/links";
import { ZONE_BY_ID, type Currency, type ZoneId } from "../data/zones";
import type { Flow } from "../lib/flows";
import { fmtNum, fmtPrice, unitLabel } from "../lib/format";
import { CONTEXT_D, GRID, LINK_SHAPES, MAP_H, MAP_W, SHAPES } from "../lib/geo";
import { useTip, type Loadable } from "../lib/hooks";
import { tr, type Key, type Lang } from "../lib/i18n";
import type { FlowResult, WeatherGrid } from "../lib/outlook";
import { FAMILIES, PLANT_META, stepOf, ZONE_MIX, ZOOM_STEPS, type Cluster, type Family, type Kind, type Plant } from "../lib/plants";
import { colorOf, type Scale } from "../lib/scale";
import { clock } from "../lib/time";
import { fmtPower, PlantLayer, PlantTile } from "./PlantLayer";
import { Tip } from "./Tip";

export interface ZoneValue {
  /** Display currency, minor unit per kWh. */
  value: number;
  spot: number;
}
export interface MapLayers {
  plants: boolean;
  links: boolean;
  wind: boolean;
  sun: boolean;
}
export const LAYER_KEYS: (keyof MapLayers)[] = ["plants", "links", "wind", "sun"];
const LEGEND_TILES: [Family, Kind[]][] = [["coal", ["coal"]], ["thermal", ["gas", "bio"]], ["firm", ["nuclear", "hydro"]], ["weather", ["wind", "sun"]]];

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
  onPlant: (p: Plant) => void;
}

const MAX_ZOOM = 12;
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
  const { values, scale, dark, selected, onSelect, lang, currency, when, loading, spotOnly, layers, onLayers, flows, grid, hours, legend, onPlant } = props;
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

  const glide = () => select(svgRef.current!).transition().duration(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320);
  const zoomBy = (f: number) => svgRef.current && zoomRef.current && glide().call(zoomRef.current.scaleBy, f);
  const reset = () => svgRef.current && zoomRef.current && glide().call(zoomRef.current.transform, zoomIdentity);
  // A group of plants opens when the map is zoomed to the next step, centred on the group.
  const openCluster = useCallback((c: Cluster) => {
    if (!svgRef.current || !zoomRef.current) return;
    const next = ZOOM_STEPS.find((s) => s > kRef.current * 1.02) ?? MAX_ZOOM;
    const k = Math.min(MAX_ZOOM, next * 1.04);
    glide().call(zoomRef.current.transform, zoomIdentity.translate(MAP_W / 2 - c.lead.x * k, MAP_H / 2 - c.lead.y * k).scale(k));
  }, []);
  const step = layers.plants ? stepOf(t.k) : null;
  // On a phone the whole map is a few hundred pixels wide: the zone boxes then carry the bar without the figure.
  const [small, setSmall] = useState(() => matchMedia("(max-width: 900px)").matches);
  useEffect(() => {
    const mq = matchMedia("(max-width: 900px)");
    const on = () => setSmall(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const flowById = useMemo(() => {
    const m = new Map<string, Flow>();
    if (flows?.state === "ok") for (const f of flows.feed.flows) m.set(f.id, f);
    return m;
  }, [flows]);
  const weather = grid?.state === "ok" ? grid.data : null;
  const inv = 1 / t.k;
  // Flow arrows: smaller on the whole map, full size from about twice the zoom.
  const arrow = Math.min(1, 0.68 + 0.32 * (t.k - 1));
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
    const mix = ZONE_MIX[id];
    if (layers.plants && mix.count) {
      lines.push([`${tr(lang, "prTitle")} (${fmtNum(mix.count, lang)})`, fmtPower(mix.total, lang)]);
      for (const f of FAMILIES) if (mix.by[f].n) lines.push([tr(lang, `fam_${f}` as Key), fmtPower(mix.by[f].mw, lang)]);
    }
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
          {/* The neighbouring countries fade out with distance from the zones, so the background has no edge. */}
          {[["ctx-fill", 1], ["ctx-line", 2.2]].map(([id, f]) => (
            <radialGradient key={id} id={id as string} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(310 330) scale(385 445)">
              {[[0.56, 0.125], [0.68, 0.105], [0.78, 0.07], [0.87, 0.036], [0.95, 0.011], [1, 0]].map(([o, a]) => (
                <stop key={o} offset={o} className="ctx-stop" stopOpacity={Math.min(1, a * (f as number))} />
              ))}
            </radialGradient>
          ))}
          <radialGradient id="area-soft">
            <stop offset="0" className="area-stop" stopOpacity="0.5" />
            <stop offset="0.6" className="area-stop" stopOpacity="0.36" />
            <stop offset="1" className="area-stop" stopOpacity="0" />
          </radialGradient>
          {hovered ? <clipPath id="clip-hover"><path d={hovered.d} /></clipPath> : null}
          {chosen ? <clipPath id="clip-selected"><path d={chosen.d} /></clipPath> : null}
        </defs>
        <g transform={`translate(${t.x},${t.y}) scale(${t.k})`} style={{ "--inv": inv } as CSSProperties}>
          <path className="context" d={CONTEXT_D} fill="url(#ctx-fill)" stroke="url(#ctx-line)" aria-hidden />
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
            ? LINK_SHAPES.map((ls, i) => {
                const f = flowById.get(ls.link.id);
                const mw = f ? Math.round(f.mw) : null;
                // An end outside the zones is written out by country: "SE4 → Litauen".
                const end = isOutside(ls.link.b) ? OUTSIDE[ls.link.b][lang] : ls.link.b;
                const fromTo = mw != null && mw < 0 ? `${end} → ${ls.link.a}` : `${ls.link.a} → ${end}`;
                const lines: (string | [string, string])[] =
                  mw == null
                    ? [`${ls.link.a} – ${end}`, flows?.state === "loading" ? tr(lang, "loading") : tr(lang, "flowNone")]
                    : mw === 0
                      ? [`${ls.link.a} – ${end}`, [tr(lang, "flowNow"), "0 MW"], `${tr(lang, "measured")} ${clock(f!.at)}`]
                      : [[fromTo, `${fmtNum(Math.abs(mw), lang)} MW`], `${tr(lang, "measured")} ${clock(f!.at)} · ${f!.source === "statnett" ? "Statnett" : "Energy-Charts"}`];
                const width = 1.5 + Math.min(2.5, Math.sqrt(Math.abs(mw ?? 0)) / 20);
                return (
                  <g key={ls.link.id} className={`link${mw ? "" : " idle"}`} onPointerMove={(e) => show(e, `${ls.link.name} · ${ls.link.kind}`, lines)} onPointerLeave={hide}>
                    <path className="link-halo" d={ls.d} style={{ strokeWidth: width + 3 }} />
                    <path className="link-line" d={ls.d} style={{ strokeWidth: width }} />
                    <path className="link-hit" d={ls.d} />
                    {mw ? (
                      <g transform={`translate(${ls.mid[0]},${ls.mid[1]}) scale(${inv * arrow}) rotate(${ls.angle + (mw < 0 ? 180 : 0)})`}>
                        <path className="link-arrow live" style={{ animationDelay: `${-(i % 5) * 0.52}s` }} d="M7.5 0L-5.5 -6.5L-2.5 0L-5.5 6.5Z" />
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

          {step != null ? <PlantLayer step={step} lang={lang} show={show} hide={hide} onPlant={onPlant} onCluster={openCluster} /> : null}

          {SHAPES.map((s) => {
            const v = values[s.id];
            const text = v ? fmtPrice(v.value, lang) : "–";
            // Zoomed out, the zone's plants sit in its box: installed power and a bar of the four colours.
            const mix = step === -1 && ZONE_MIX[s.id].count ? ZONE_MIX[s.id] : null;
            const power = mix ? `${fmtNum(mix.total / 1000, lang, mix.total >= 9950 ? 0 : 1)}` : "";
            const w = Math.max(mix ? 44 : 38, 12 + Math.max(s.id.length, text.length) * 7.2);
            let x = -w / 2 + 4;
            return (
              <g key={s.id} className={`zone-label${selected === s.id ? " selected" : ""}`} transform={`translate(${s.label[0]},${s.label[1]}) scale(${inv})`} aria-hidden>
                <rect x={-w / 2} y={-17} width={w} height={mix ? (small ? 40 : 48) : 34} rx={4} />
                <text className="zl-code" y={-4}>{s.id}</text>
                <text className="zl-value" y={11}>{text}</text>
                {mix ? (
                  <>
                    {small ? null : <text className="zl-power" y={21.5}>{power} <tspan>GW</tspan></text>}
                    {FAMILIES.filter((f) => mix.by[f].mw > 0).map((f, _i, all) => {
                      const full = w - 8 - (all.length - 1) * 1.5;
                      const bw = Math.max(1.5, (full * mix.by[f].mw) / mix.total);
                      const el = <rect key={f} className={`zl-bar fam-${f}`} x={x} y={small ? 16.6 : 24.8} width={bw} height={3.4} rx={1} />;
                      x += bw + 1.5;
                      return el;
                    })}
                  </>
                ) : null}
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
        {layers.plants || layers.links || layers.wind || layers.sun ? (
          <div className="legend-lines">
            {layers.plants ? (
              <>
                {LEGEND_TILES.map(([f, kinds]) => (
                  <div className="legend-line" key={f}>
                    <span className="tiles">{kinds.map((k) => <PlantTile key={k} kind={k} family={f} size={14} />)}</span>
                    {tr(lang, `fam_${f}` as Key)}
                  </div>
                ))}
                <div className="legend-line">≥ {fmtNum(PLANT_META.minMW, lang)} MW{step === -1 ? ` · ${tr(lang, "plZoomIn")}` : ""}</div>
              </>
            ) : null}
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
