import { ZONE_BY_ID, type ZoneId } from "../data/zones";
import { fmtPrice, unitLabel } from "../lib/format";
import { MAP_H, MAP_W, SHAPES } from "../lib/geo";
import { useTip } from "../lib/hooks";
import { tr, type Lang } from "../lib/i18n";
import { colorOf, type Scale } from "../lib/scale";
import type { Currency } from "../data/zones";
import { Tip } from "./Tip";

export interface ZoneValue {
  /** Display currency, minor unit per kWh. */
  value: number;
  spot: number;
}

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
}

export function MapView({ values, scale, dark, selected, onSelect, lang, currency, when, loading, spotOnly }: Props) {
  const { tip, show, hide } = useTip();
  const order = [...SHAPES].sort((a, b) => Number(a.id === selected) - Number(b.id === selected));
  return (
    <div className="map-wrap">
      <svg className="map" viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="group" aria-label={tr(lang, "tagline")}>
        <defs>
          <pattern id="nodata" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" className="nodata-bg" />
            <line x1="0" y1="0" x2="0" y2="6" className="nodata-line" />
          </pattern>
        </defs>
        {order.map((s) => {
          const v = values[s.id];
          const fill = v ? colorOf(scale, v.value, dark) : null;
          const z = ZONE_BY_ID[s.id];
          const lines: (string | [string, string])[] = v
            ? [[spotOnly ? tr(lang, "spot") : tr(lang, "price"), `${fmtPrice(v.value, lang)} ${unitLabel(currency)}`]]
            : [loading ? tr(lang, "loading") : tr(lang, "notPublished")];
          if (v && !spotOnly) lines.push([tr(lang, "spotOnly"), `${fmtPrice(v.spot, lang)} ${unitLabel(currency)}`]);
          lines.push(when);
          return (
            <path
              key={s.id}
              d={s.d}
              className={`zone${selected === s.id ? " selected" : ""}`}
              fill={fill ?? "url(#nodata)"}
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
              onPointerMove={(e) => show(e, `${s.id} · ${z.name}`, lines)}
              onPointerLeave={hide}
            />
          );
        })}
        {SHAPES.map((s) => {
          const v = values[s.id];
          const text = v ? fmtPrice(v.value, lang) : "–";
          const w = Math.max(38, 12 + Math.max(s.id.length, text.length) * 7.2);
          return (
            <g key={s.id} className={`zone-label${selected === s.id ? " selected" : ""}`} transform={`translate(${s.label[0]},${s.label[1]})`} aria-hidden>
              <rect x={-w / 2} y={-17} width={w} height={34} rx={4} />
              <text className="zl-code" y={-4}>{s.id}</text>
              <text className="zl-value" y={11}>{text}</text>
            </g>
          );
        })}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}
