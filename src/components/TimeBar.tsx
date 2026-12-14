import { useEffect, useState } from "react";
import { tr, type Lang } from "../lib/i18n";
import type { Selection } from "../lib/model";
import type { PriceWindow } from "../lib/prices";
import { clock, formatDate } from "../lib/time";

const STEP = 15 * 60000;
export const floorSlot = (t: number) => Math.floor(t / STEP) * STEP;

interface Props {
  sel: Selection;
  onChange: (s: Selection) => void;
  win: PriceWindow;
  /** Start of the last slot that has a price somewhere. */
  lastSlot: number;
  hasTomorrow: boolean;
  now: number;
  lang: Lang;
}

export function describe(sel: Selection, win: PriceWindow, lang: Lang): string {
  if (sel.kind === "day") return `${tr(lang, sel.day === 0 ? "avgToday" : "avgTomorrow")} · ${formatDate(sel.day === 0 ? win.start : win.mid, lang, { weekday: "short", day: "numeric", month: "short" })}`;
  return `${formatDate(sel.t, lang, { weekday: "short", day: "numeric", month: "short" })} ${clock(sel.t)}–${clock(sel.t + STEP)}`;
}

export function TimeBar({ sel, onChange, win, lastSlot, hasTomorrow, now, lang }: Props) {
  const [playing, setPlaying] = useState(false);
  const t = sel.kind === "slot" ? sel.t : sel.day === 0 ? floorSlot(now) : win.mid;
  const max = Math.max(win.start, lastSlot);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      onChange({ kind: "slot", t: t + 3600000 > max ? win.start : Math.floor((t + 3600000) / 3600000) * 3600000 });
    }, 700);
    return () => window.clearInterval(id);
  }, [playing, t, max, win.start, onChange]);

  const isNow = sel.kind === "slot" && sel.t === floorSlot(now);
  return (
    <div className="timebar">
      <div className="timebar-row">
        <div className="segmented" role="group" aria-label={tr(lang, "time")}>
          <button type="button" className={isNow ? "on" : ""} onClick={() => { setPlaying(false); onChange({ kind: "slot", t: floorSlot(now) }); }}>{tr(lang, "now")}</button>
          <button type="button" className={sel.kind === "day" && sel.day === 0 ? "on" : ""} onClick={() => { setPlaying(false); onChange({ kind: "day", day: 0 }); }}>{tr(lang, "avgToday")}</button>
          <button type="button" className={sel.kind === "day" && sel.day === 1 ? "on" : ""} disabled={!hasTomorrow} title={hasTomorrow ? undefined : tr(lang, "tomorrowAt13")} onClick={() => { setPlaying(false); onChange({ kind: "day", day: 1 }); }}>{tr(lang, "avgTomorrow")}</button>
        </div>
        <button type="button" className="btn btn-small" aria-pressed={playing} onClick={() => setPlaying((p) => !p)}>
          {playing ? "❚❚" : "▶"} <span className="hide-narrow">{tr(lang, playing ? "pause" : "play")}</span>
        </button>
      </div>
      <div className="timebar-when" aria-live="polite">{describe(sel, win, lang)}</div>
      <input
        className="slider"
        type="range"
        min={win.start}
        max={max}
        step={STEP}
        value={Math.min(t, max)}
        aria-label={tr(lang, "time")}
        aria-valuetext={describe({ kind: "slot", t }, win, lang)}
        onChange={(e) => { setPlaying(false); onChange({ kind: "slot", t: Number(e.target.value) }); }}
      />
      <div className="slider-scale" aria-hidden>
        <span>{tr(lang, "today")} 00</span>
        <span>12</span>
        {max >= win.mid ? (<><span>{tr(lang, "tomorrow")} 00</span><span>12</span></>) : null}
        <span>24</span>
      </div>
    </div>
  );
}
