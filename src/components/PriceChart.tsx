import type { Currency } from "../data/zones";
import { fmtNum, fmtPrice, unitLabel } from "../lib/format";
import { useTip } from "../lib/hooks";
import { tr, type Lang } from "../lib/i18n";
import type { HourBar, Selection } from "../lib/model";
import type { PriceWindow } from "../lib/prices";
import { colorOf, type Scale } from "../lib/scale";
import { clock, formatDate } from "../lib/time";
import { Tip } from "./Tip";

interface Props {
  bars: HourBar[];
  win: PriceWindow;
  scale: Scale;
  dark: boolean;
  lang: Lang;
  currency: Currency;
  sel: Selection;
  now: number;
  spotOnly: boolean;
  onPick: (t: number) => void;
}

const W = 420;
const H = 190;
const M = { l: 34, r: 6, t: 18, b: 26 };

function ticks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 4.5;
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * pow).find((s) => s >= raw) ?? raw;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** Hourly prices for today and tomorrow. Bars share the map's colour classes. */
export function PriceChart({ bars, win, scale, dark, lang, currency, sel, now, spotOnly, onPick }: Props) {
  const { tip, show, hide } = useTip();
  if (!bars.length) return <p className="muted">{tr(lang, "noData")}</p>;
  const hours = Math.round((win.end - win.start) / 3600000);
  const hi = Math.max(...bars.map((b) => b.total), 0) * 1.05 || 1;
  const lo = Math.min(...bars.map((b) => b.total), 0);
  const x = (t: number) => M.l + ((t - win.start) / (win.end - win.start)) * (W - M.l - M.r);
  const y = (v: number) => M.t + (1 - (v - lo) / (hi - lo)) * (H - M.t - M.b);
  const bw = (W - M.l - M.r) / hours;
  const selected = (b: HourBar) => (sel.kind === "slot" ? sel.t >= b.t0 && sel.t < b.t1 : sel.day === 0 ? b.t0 < win.mid : b.t0 >= win.mid);
  const xt = [win.start, win.start + 6 * 3600000, win.start + 12 * 3600000, win.start + 18 * 3600000, win.mid, win.mid + 6 * 3600000, win.mid + 12 * 3600000, win.mid + 18 * 3600000];
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${tr(lang, "perHour")}, ${unitLabel(currency)}`}>
        {ticks(lo, hi).map((v) => (
          <g key={v}>
            <line className={v === 0 ? "axis" : "grid"} x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} />
            <text className="tick" x={M.l - 5} y={y(v) + 3.5} textAnchor="end">{fmtNum(v, lang, hi - lo < 10 ? 1 : 0)}</text>
          </g>
        ))}
        <line className="grid day-sep" x1={x(win.mid)} x2={x(win.mid)} y1={M.t - 8} y2={H - M.b} />
        <text className="tick day" x={x(win.start) + 2} y={10}>{tr(lang, "today")} · {formatDate(win.start, lang)}</text>
        <text className="tick day" x={x(win.mid) + 4} y={10}>{tr(lang, "tomorrow")} · {formatDate(win.mid, lang)}</text>
        {bars.map((b) => {
          const y0 = y(Math.max(b.total, 0));
          const h = Math.max(1, Math.abs(y(b.total) - y(0)));
          const r = Math.min(2, (bw - 1.5) / 2);
          return (
            <g key={b.t0}>
              <rect
                className={`bar${selected(b) ? " on" : ""}`}
                x={x(b.t0) + 0.75} y={y0} width={Math.max(1, bw - 1.5)} height={h} rx={r}
                fill={colorOf(scale, b.total, dark) ?? "var(--bg-surface-muted)"}
              />
              <rect
                className="hit" x={x(b.t0)} y={M.t} width={bw} height={H - M.t - M.b}
                onPointerMove={(e) => show(e, `${formatDate(b.t0, lang, { weekday: "short", day: "numeric", month: "short" })} ${clock(b.t0)}–${clock(b.t1)}`, spotOnly ? [[tr(lang, "spot"), `${fmtPrice(b.total, lang)} ${unitLabel(currency)}`]] : [[tr(lang, "price"), `${fmtPrice(b.total, lang)} ${unitLabel(currency)}`], [tr(lang, "spotOnly"), `${fmtPrice(b.spot, lang)} ${unitLabel(currency)}`]])}
                onPointerLeave={hide}
                onClick={() => onPick(b.t0)}
              />
            </g>
          );
        })}
        {now >= win.start && now < win.end ? <line className="now-line" x1={x(now)} x2={x(now)} y1={M.t} y2={H - M.b} /> : null}
        {xt.map((t) => (
          <text key={t} className="tick" x={x(t)} y={H - 9} textAnchor="middle">{clock(t).slice(0, 2)}</text>
        ))}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}
