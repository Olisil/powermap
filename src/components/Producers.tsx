import { useState } from "react";
import type { Zone } from "../data/zones";
import { fmtNum, fmtPct } from "../lib/format";
import { tr, type Key, type Lang } from "../lib/i18n";
import { FAMILIES, PLANT_META, plantsOf, ZONE_MIX, type Family, type Kind } from "../lib/plants";
import { fmtPower, kindName, plantName, PlantTile, unitsText } from "./PlantLayer";

const SAMPLE: Record<Family, Kind[]> = { coal: ["coal"], thermal: ["gas", "bio"], firm: ["nuclear", "hydro"], weather: ["wind", "sun"] };
const SHORT = 12;

/** The share bar: one segment per colour, in the fixed order, with a gap of the surface between them. */
export function MixBar({ mix, className = "" }: { mix: { total: number; by: Record<Family, { mw: number }> }; className?: string }) {
  if (!mix.total) return null;
  return (
    <span className={`mixbar ${className}`} aria-hidden>
      {FAMILIES.filter((f) => mix.by[f].mw > 0).map((f) => (
        <span key={f} className={`fam-${f}`} style={{ flexGrow: mix.by[f].mw }} />
      ))}
    </span>
  );
}

/** A zone's larger plants: what they add up to, then each one. This is also the table behind the map layer. */
export function Producers({ zone, lang }: { zone: Zone; lang: Lang }) {
  const [all, setAll] = useState(false);
  const plants = plantsOf(zone.id);
  const mix = ZONE_MIX[zone.id];
  const shown = all ? plants : plants.slice(0, SHORT);
  return (
    <div className="producers">
      <h3>{tr(lang, "prTitle")} <span className="muted">· {fmtNum(PLANT_META.minMW, lang)} MW {tr(lang, "prAndUp")}</span></h3>
      {plants.length ? (
        <>
          <div className="stat-row two">
            <div className="stat"><span className="stat-label">{tr(lang, "prInstalled")}</span><span className="stat-value">{fmtPower(mix.total, lang)}</span></div>
            <div className="stat"><span className="stat-label">{tr(lang, "prCount")}</span><span className="stat-value">{fmtNum(mix.count, lang)}</span></div>
          </div>
          <MixBar mix={mix} className="large" />
          <table className="mix-table">
            <tbody>
              {FAMILIES.filter((f) => mix.by[f].n).map((f) => (
                <tr key={f}>
                  <th scope="row">
                    <span className="tiles">{SAMPLE[f].map((k) => <PlantTile key={k} kind={k} family={f} size={16} />)}</span>
                    {tr(lang, `fam_${f}` as Key)}
                  </th>
                  <td>{fmtNum(mix.by[f].n, lang)} {tr(lang, "plShort")}</td>
                  <td>{fmtPower(mix.by[f].mw, lang)}</td>
                  <td className="muted">{fmtPct(mix.by[f].mw / mix.total, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>{tr(lang, "prList")}</h3>
          <ul className="plant-list">
            {shown.map((p) => (
              <li key={p.id}>
                <PlantTile kind={p.kind} family={p.family} size={18} />
                <span className="pl-name">
                  {plantName(p, lang)}
                  <span className="muted small"> {[p.name ? kindName(p, lang) : null, unitsText(p, lang), p.since ? `${tr(lang, "plSinceShort")} ${p.since}` : null].filter(Boolean).join(" · ")}{p.fixed ? " *" : ""}</span>
                </span>
                <span className="pl-mw">{fmtNum(p.mw, lang)} MW</span>
              </li>
            ))}
          </ul>
          {plants.length > SHORT ? (
            <button type="button" className="btn btn-link" onClick={() => setAll((v) => !v)}>
              {all ? tr(lang, "prFewer") : `${tr(lang, "prAll")} (${fmtNum(plants.length, lang)})`}
            </button>
          ) : null}
        </>
      ) : (
        <p className="muted">{tr(lang, "prNone")}</p>
      )}
      <p className="muted small">{tr(lang, "prNote")} {plants.some((p) => p.fixed) ? `* ${tr(lang, "plFixed")}. ` : ""}{tr(lang, "source")}: <a href="https://github.com/PyPSA/powerplantmatching" target="_blank" rel="noreferrer">powerplantmatching</a> (CC BY 4.0), {tr(lang, "plAsOf").toLowerCase()} {PLANT_META.asOf}.</p>
    </div>
  );
}
