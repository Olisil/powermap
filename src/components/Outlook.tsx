import type { Zone } from "../data/zones";
import { fmtNum, fmtPct, fmtPrice, fmtSigned, unitLabel } from "../lib/format";
import { useTip, type Loadable } from "../lib/hooks";
import { tr, type Lang } from "../lib/i18n";
import type { Reservoir, Weather, WeatherDay } from "../lib/outlook";
import { formatDate } from "../lib/time";
import type { Currency } from "../data/zones";
import { Tip } from "./Tip";

const W = 420;

function ReservoirChart({ r, lang }: { r: Reservoir; lang: Lang }) {
  const { tip, show, hide } = useTip();
  const H = 140;
  const M = { l: 34, r: 8, t: 8, b: 22 };
  const x = (week: number) => M.l + ((week - 1) / 52) * (W - M.l - M.r);
  const y = (v: number) => M.t + (1 - v) * (H - M.t - M.b);
  const band = r.weeks.map((w) => `${x(w.week)},${y(w.max)}`).join(" ") + " " + [...r.weeks].reverse().map((w) => `${x(w.week)},${y(w.min)}`).join(" ");
  const median = r.weeks.map((w, i) => `${i ? "L" : "M"}${x(w.week)} ${y(w.median)}`).join(" ");
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${tr(lang, "fill")} ${fmtPct(r.fill, lang, 1)}, ${tr(lang, "median")} ${fmtPct(r.median, lang, 1)}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line className={v === 0 ? "axis" : "grid"} x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} />
            <text className="tick" x={M.l - 5} y={y(v) + 3.5} textAnchor="end">{v * 100}%</text>
          </g>
        ))}
        <polygon className="res-band" points={band} />
        <path className="res-median" d={median} />
        <circle className="res-now-ring" cx={x(r.week)} cy={y(r.fill)} r={6} />
        <circle className="res-now" cx={x(r.week)} cy={y(r.fill)} r={4} />
        {[1, 14, 27, 40, 52].map((w) => (
          <text key={w} className="tick" x={x(w)} y={H - 7} textAnchor="middle">{tr(lang, "week").slice(0, 1)}{w}</text>
        ))}
        <rect
          className="hit" x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const wk = Math.max(1, Math.min(53, Math.round(((e.clientX - box.left) / box.width) * 52) + 1));
            const w = r.weeks.find((k) => k.week === wk);
            if (!w) return;
            show(e, `${tr(lang, "week")} ${wk}`, [
              [tr(lang, "median"), fmtPct(w.median, lang, 1)],
              [tr(lang, "range"), `${fmtPct(w.min, lang, 0)}–${fmtPct(w.max, lang, 0)}`],
              ...(wk === r.week ? [[`${r.year}`, fmtPct(r.fill, lang, 1)] as [string, string]] : []),
            ]);
          }}
          onPointerLeave={hide}
        />
      </svg>
      <ul className="stack-legend">
        <li><span className="dot res-dot-now" />{r.year}, {tr(lang, "week")} {r.week}</li>
        <li><span className="dash res-dash" />{tr(lang, "median")}</li>
        <li><span className="dot res-dot-band" />{tr(lang, "range")}</li>
      </ul>
      <Tip tip={tip} />
    </div>
  );
}

function MiniChart({ days, pickValue, kind, title, unit, digits, lang }: { days: WeatherDay[]; pickValue: (d: WeatherDay) => number | null; kind: "line" | "bars"; title: string; unit: string; digits: number; lang: Lang }) {
  const { tip, show, hide } = useTip();
  const H = 92;
  const M = { l: 34, r: 8, t: 8, b: 20 };
  const vals = days.map(pickValue);
  const nums = vals.filter((v): v is number => v != null);
  if (!nums.length) return null;
  let lo = Math.min(...nums, 0);
  let hi = Math.max(...nums, kind === "bars" ? 1 : 0);
  if (kind === "line") {
    lo = Math.floor((Math.min(...nums) - 0.5) / 2) * 2;
    hi = Math.ceil((Math.max(...nums) + 0.5) / 2) * 2;
  } else {
    hi = [1, 2, 4, 6, 8, 10, 12, 16, 20, 30, 40, 60, 80, 100, 150, 200].find((n) => n >= hi) ?? Math.ceil(hi / 100) * 100;
  }
  const bw = (W - M.l - M.r) / days.length;
  const x = (i: number) => M.l + (i + 0.5) * bw;
  const y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const pts = vals.map((v, i) => (v == null ? null : [x(i), y(v)] as const)).filter((p): p is readonly [number, number] => !!p);
  const mid = (lo + hi) / 2;
  return (
    <div className="chart mini">
      <div className="mini-title">{title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {[lo, mid, hi].map((v) => (
          <g key={v}>
            <line className={v === 0 ? "axis" : "grid"} x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} />
            <text className="tick" x={M.l - 5} y={y(v) + 3.5} textAnchor="end">{fmtNum(v, lang, Number.isInteger(v) ? 0 : 1)}</text>
          </g>
        ))}
        {kind === "line" && lo < 0 && hi > 0 ? <line className="axis" x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} /> : null}
        {kind === "bars"
          ? vals.map((v, i) => (v == null || v <= 0 ? null : <rect key={i} className="wx-bar" x={x(i) - bw / 2 + 1.5} y={y(v)} width={bw - 3} height={Math.max(1, y(0) - y(v))} rx={2} />))
          : (<><path className="wx-line" d={pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join(" ")} />{pts.map((p, i) => <circle key={i} className="wx-dot" cx={p[0]} cy={p[1]} r={2.5} />)}</>)}
        {days.map((d, i) => (i % 3 === 0 ? <text key={d.date} className="tick" x={x(i)} y={H - 6} textAnchor="middle">{formatDate(Date.parse(d.date + "T12:00:00Z"), lang, { day: "numeric", month: "numeric" })}</text> : null))}
        {days.map((d, i) => (
          <rect
            key={d.date} className="hit" x={x(i) - bw / 2} y={M.t} width={bw} height={H - M.t - M.b}
            onPointerMove={(e) => show(e, formatDate(Date.parse(d.date + "T12:00:00Z"), lang, { weekday: "short", day: "numeric", month: "short" }), [[title.split(",")[0], vals[i] == null ? "–" : `${fmtNum(vals[i], lang, digits)} ${unit}`]])}
            onPointerLeave={hide}
          />
        ))}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

interface Props {
  zone: Zone;
  lang: Lang;
  currency: Currency;
  todayAvg: number | null;
  tomorrowAvg: number | null;
  reservoirs: Loadable<Reservoir[]>;
  weather: Loadable<Weather>;
}

export function Outlook({ zone, lang, currency, todayAvg, tomorrowAvg, reservoirs, weather }: Props) {
  const res = reservoirs.state === "ok" ? reservoirs.data.find((r) => r.zone === zone.id) : undefined;
  const wx = weather.state === "ok" ? weather.data[zone.id] : undefined;
  const diff = todayAvg != null && tomorrowAvg != null && todayAvg !== 0 ? (tomorrowAvg - todayAvg) / Math.abs(todayAvg) : null;
  return (
    <div className="outlook">
      <h3>{tr(lang, "dayAhead")}</h3>
      {tomorrowAvg != null ? (
        <div className="stat-row">
          <div className="stat"><span className="stat-label">{tr(lang, "avgTomorrow")}</span><span className="stat-value">{fmtPrice(tomorrowAvg, lang)} <small>{unitLabel(currency)}</small></span></div>
          <div className="stat"><span className="stat-label">{tr(lang, "vsToday")}</span><span className="stat-value">{diff == null ? "–" : `${fmtSigned(diff * 100, lang, 0)} %`}</span></div>
        </div>
      ) : (
        <p className="muted">{tr(lang, "tomorrowAt13")}.</p>
      )}

      <h3>{tr(lang, "reservoir")}</h3>
      {zone.country === "NO" ? (
        reservoirs.state === "loading" ? <p className="muted">{tr(lang, "loading")}</p>
        : reservoirs.state === "error" || !res ? <p className="notice">{tr(lang, "failed")}{reservoirs.state === "error" ? `: ${reservoirs.detail}` : ""}</p>
        : (
          <>
            <div className="stat-row">
              <div className="stat"><span className="stat-label">{tr(lang, "fill")} · {tr(lang, "week")} {res.week}</span><span className="stat-value">{fmtPct(res.fill, lang, 1)}</span></div>
              <div className="stat"><span className="stat-label">{tr(lang, "vsMedian")}</span><span className="stat-value">{fmtSigned((res.fill - res.median) * 100, lang, 1)} <small>{tr(lang, "pp")}</small></span></div>
            </div>
            <ReservoirChart r={res} lang={lang} />
            <p className="muted small">
              {fmtNum(res.fillTWh, lang, 1)} {tr(lang, "of")} {fmtNum(res.capacityTWh, lang, 1)} TWh · {fmtSigned(res.change * 100, lang, 1)} {tr(lang, "pp")} {tr(lang, "lastWeek")} · {tr(lang, "nextUpdate")} {formatDate(Date.parse(res.nextPublish + "+01:00"), lang, { day: "numeric", month: "long" })}. {tr(lang, "resNote")} {tr(lang, "source")}: <a href="https://www.nve.no/energi/analyser-og-statistikk/om-magasinstatistikken/" target="_blank" rel="noreferrer">NVE magasinstatistikk</a>.
            </p>
          </>
        )
      ) : (
        <p className="muted">{tr(lang, zone.country === "SE" ? "resSe" : zone.country === "FI" ? "resFi" : "resNone")}</p>
      )}

      <h3>{tr(lang, "weather")}</h3>
      {weather.state === "loading" ? <p className="muted">{tr(lang, "loading")}</p>
      : weather.state === "error" || !wx ? <p className="notice">{tr(lang, "failed")}{weather.state === "error" ? `: ${weather.detail}` : ""}</p>
      : (
        <>
          <MiniChart days={wx} pickValue={(d) => d.temp} kind="line" title={tr(lang, "temp")} unit="°C" digits={1} lang={lang} />
          <MiniChart days={wx} pickValue={(d) => d.wind} kind="bars" title={tr(lang, "wind")} unit="m/s" digits={1} lang={lang} />
          <MiniChart days={wx} pickValue={(d) => d.precip} kind="bars" title={tr(lang, "precip")} unit="mm" digits={1} lang={lang} />
          <p className="muted small">{tr(lang, "weatherAt")} {zone.weather.place}. {tr(lang, "weatherNote")} {tr(lang, "source")}: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p>
        </>
      )}
    </div>
  );
}
