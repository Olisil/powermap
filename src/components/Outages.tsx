import { useMemo, useState } from "react";
import type { Zone } from "../data/zones";
import { fmtNum } from "../lib/format";
import { useTip } from "../lib/hooks";
import { tr, type Lang } from "../lib/i18n";
import type { OutageResult } from "../lib/outlook";
import { dayStart, formatDate, marketDate } from "../lib/time";
import { dailyUnavailable, FUEL, FUEL_GROUPS, unavailableAt, unavailableByGroup, type FuelGroup, type Outage } from "../lib/umm";
import { Tip } from "./Tip";

const GROUP_LABEL: Record<FuelGroup, { sv: string; en: string }> = {
  hydro: { sv: "Vattenkraft", en: "Hydro" },
  nuclear: { sv: "Kärnkraft", en: "Nuclear" },
  wind: { sv: "Vind & sol", en: "Wind & solar" },
  thermal: { sv: "Värmekraft & övrigt", en: "Thermal & other" },
};
/** Stack order = colour slot order. */
const ORDER: FuelGroup[] = ["hydro", "nuclear", "wind", "thermal"];
const DAYS = 365;
const W = 420;
const H = 150;
const M = { l: 40, r: 6, t: 8, b: 22 };

function Chart({ events, now, lang }: { events: Outage[]; now: number; lang: Lang }) {
  const { tip, show, hide } = useTip();
  const from = dayStart(marketDate(now));
  const days = useMemo(() => dailyUnavailable(events, from, DAYS), [events, from]);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.total), 1);
  const step = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000].find((s) => max / s <= 4) ?? 10000;
  const top = Math.ceil(max / step) * step;
  const bw = (W - M.l - M.r) / DAYS;
  const y = (v: number) => M.t + (1 - v / top) * (H - M.t - M.b);
  const used = ORDER.filter((g) => days.some((d) => d.byGroup[g] > 0));
  const months: { i: number; label: string }[] = [];
  days.forEach((d, i) => {
    const date = marketDate(d.t);
    if (date.endsWith("-01") && i > 8) months.push({ i, label: formatDate(d.t, lang, { month: "short" }) });
  });
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${tr(lang, "outagesTitle")}, ${tr(lang, "next12")}`}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line className={v === 0 ? "axis" : "grid"} x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} />
            <text className="tick" x={M.l - 5} y={y(v) + 3.5} textAnchor="end">{fmtNum(v, lang)}</text>
          </g>
        ))}
        {days.map((d, i) => {
          let acc = 0;
          return ORDER.map((g) => {
            const v = d.byGroup[g];
            if (v <= 0) return null;
            const y1 = y(acc + v);
            const h = y(acc) - y1;
            acc += v;
            return <rect key={`${i}${g}`} className={`fuel-${g}`} x={M.l + i * bw} y={y1} width={bw + 0.3} height={h} />;
          });
        })}
        {months.filter((_, k) => k % 2 === 0).map((m) => (
          <text key={m.i} className="tick" x={M.l + m.i * bw} y={H - 7} textAnchor="middle">{m.label}</text>
        ))}
        {hover != null ? <line className="crosshair" x1={M.l + (hover + 0.5) * bw} x2={M.l + (hover + 0.5) * bw} y1={M.t} y2={H - M.b} /> : null}
        <rect
          className="hit" x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const i = Math.max(0, Math.min(DAYS - 1, Math.floor(((e.clientX - box.left) / box.width) * DAYS)));
            setHover(i);
            const d = days[i];
            show(e, formatDate(d.t, lang, { weekday: "short", day: "numeric", month: "short", year: "numeric" }), [
              ...ORDER.filter((g) => d.byGroup[g] > 0).map((g) => [GROUP_LABEL[g][lang], `${fmtNum(d.byGroup[g], lang)} MW`] as [string, string]),
              [tr(lang, "total"), `${fmtNum(d.total, lang)} MW`],
            ]);
          }}
          onPointerLeave={() => { setHover(null); hide(); }}
        />
      </svg>
      {used.length > 0 ? (
        <ul className="stack-legend">
          {used.map((g) => (<li key={g}><span className={`dot fuel-${g}`} />{GROUP_LABEL[g][lang]}</li>))}
        </ul>
      ) : null}
      <Tip tip={tip} />
    </div>
  );
}

function Card({ e, now, lang }: { e: Outage; now: number; lang: Lang }) {
  const range = `${formatDate(e.start, lang, { day: "numeric", month: "short", year: "numeric" })} – ${formatDate(e.end, lang, { day: "numeric", month: "short", year: "numeric" })}`;
  const ongoing = e.start <= now;
  const days = Math.max(1, Math.round((e.end - Math.max(e.start, now)) / 86400000));
  // An ongoing outage shows what is out right now; a coming one its largest step.
  const mw = ongoing ? unavailableAt(e, now) : e.maxUnavailable;
  const name = e.level === "generator" && e.unit !== e.plant ? `${e.plant} · ${e.unit}` : e.plant;
  return (
    <li className="outage">
      <div className="outage-head">
        <span className={`dot fuel-${FUEL[e.fuel]?.group ?? "thermal"}`} />
        <span className="outage-name">{name}</span>
        <span className="outage-mw">−{fmtNum(mw, lang)} MW</span>
      </div>
      <div className="outage-meta">
        <span className={`pill ${e.planned ? "" : "warn"}`}>{tr(lang, e.planned ? "planned" : "unplanned")}</span>
        <span>{FUEL[e.fuel]?.[lang] ?? "–"}</span>
        <span>{fmtNum(mw, lang)} {tr(lang, "of")} {fmtNum(e.installed, lang)} MW{mw !== e.maxUnavailable ? ` (max ${fmtNum(e.maxUnavailable, lang)})` : ""}</span>
      </div>
      <div className="outage-when">{range} · {days} {tr(lang, "days")}{ongoing ? ` ${tr(lang, "left")}` : ""}</div>
      {e.reason ? <div className="outage-reason">{e.reason}{e.remarks && e.remarks !== e.reason ? ` — ${e.remarks}` : ""}</div> : null}
      <div className="outage-pub">{e.publisher}, {tr(lang, "published")} {formatDate(e.published, lang, { day: "numeric", month: "short", year: "numeric" })}</div>
    </li>
  );
}

type Filter = "all" | "planned" | "big";

export function Outages({ zone, result, now, lang }: { zone: Zone; result: OutageResult | { state: "loading" } | null; now: number; lang: Lang }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [more, setMore] = useState(false);
  const umm = <a className="btn btn-small" href="https://umm.nordpoolgroup.com/" target="_blank" rel="noreferrer">{tr(lang, "openUmm")} ↗</a>;
  if (!result || result.state === "loading") return <p className="muted">{tr(lang, "loading")}</p>;
  if (result.state === "not_covered") return <p className="notice">{tr(lang, "outNotCovered")}</p>;
  if (result.state === "no_service") return (<><p className="notice">{tr(lang, "outNoService")}</p>{umm}</>);
  if (result.state === "error") return (<><p className="notice">{tr(lang, "outError")}: {result.detail}</p>{umm}</>);

  const all = result.feed.events;
  const live = unavailableByGroup(all, now);
  const liveTotal = FUEL_GROUPS.reduce((a, g) => a + live[g], 0);
  const pass = (e: Outage) => (filter === "planned" ? e.planned : filter === "big" ? e.maxUnavailable >= 100 : true);
  const ongoing = all.filter((e) => e.start <= now && e.end > now && pass(e)).sort((a, b) => unavailableAt(b, now) - unavailableAt(a, now));
  const upcoming = all.filter((e) => e.start > now && pass(e));
  const shown = more ? upcoming : upcoming.slice(0, 12);
  return (
    <div className="outages">
      <div className="stat-row">
        <div className="stat"><span className="stat-label">{tr(lang, "nowUnavailable")}</span><span className="stat-value">{fmtNum(liveTotal, lang)} <small>MW</small></span></div>
        <div className="stat"><span className="stat-label">{tr(lang, "messages")}</span><span className="stat-value">{fmtNum(all.length, lang)}</span></div>
      </div>
      <h3>{tr(lang, "outagesTitle")} <span className="muted">· {tr(lang, "next12")}</span></h3>
      <Chart events={all} now={now} lang={lang} />
      <div className="segmented" role="group">
        {(["all", "planned", "big"] as Filter[]).map((f) => (
          <button key={f} type="button" className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{tr(lang, f)}</button>
        ))}
      </div>
      <h3>{tr(lang, "ongoing")} <span className="muted">· {ongoing.length}</span></h3>
      {ongoing.length ? <ul className="outage-list">{ongoing.map((e) => <Card key={e.id + e.unitEic} e={e} now={now} lang={lang} />)}</ul> : <p className="muted">{tr(lang, "noOutages")}</p>}
      <h3>{tr(lang, "upcoming")} <span className="muted">· {upcoming.length}</span></h3>
      {shown.length ? <ul className="outage-list">{shown.map((e) => <Card key={e.id + e.unitEic} e={e} now={now} lang={lang} />)}</ul> : <p className="muted">{tr(lang, "noOutages")}</p>}
      {upcoming.length > shown.length ? <button type="button" className="btn btn-small" onClick={() => setMore(true)}>+ {upcoming.length - shown.length}</button> : null}
      <p className="muted small">{tr(lang, "source")}: <a href="https://umm.nordpoolgroup.com/" target="_blank" rel="noreferrer">Nord Pool REMIT UMM</a> · {zone.id} · {tr(lang, "updated")} {formatDate(result.feed.fetchedAt, lang, { hour: "2-digit", minute: "2-digit" })}</p>
    </div>
  );
}
