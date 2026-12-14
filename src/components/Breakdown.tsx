import type { Zone } from "../data/zones";
import { SE_NORTH, NO_RULES, TARIFFS } from "../data/tariffs";
import { GROUPS, type BuildUp, type Group, type Layers, type ZoneSettings } from "../lib/consumer";
import { fmtNum, fmtPct, fmtPrice, unitLabel } from "../lib/format";
import { pick, tr, type Key, type Lang } from "../lib/i18n";

interface Props {
  zone: Zone;
  b: BuildUp | null;
  layers: Layers;
  settings: ZoneSettings;
  onSettings: (s: ZoneSettings) => void;
  onReset: () => void;
  lang: Lang;
  when: string;
  /** The total in the display currency, when that differs from the zone's own. */
  converted: string | null;
}

const groupKey = (g: Group): Key => `g_${g}` as Key;

function NumberField({ label, value, placeholder, unit, onChange }: { label: string; value: number | null; placeholder: string; unit: string; onChange: (v: number | null) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-input">
        <input
          className="input" type="number" inputMode="decimal" step="0.1" min="0" placeholder={placeholder}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? null : Math.max(0, Number(e.target.value)))}
        />
        <span className="field-unit">{unit}</span>
      </span>
    </label>
  );
}

/** What the selected price is made of: one bar, then every line with its source. */
export function Breakdown({ zone, b, layers, settings, onSettings, onReset, lang, when, converted }: Props) {
  const unit = unitLabel(zone.currency);
  const t = TARIFFS[zone.country];
  const gridDefault = (t.grid[zone.id] ?? t.grid.default).value;
  const anyLayer = layers.markup || layers.grid || layers.taxes || layers.vat;
  if (!b) return <p className="muted">{tr(lang, "notPublished")}</p>;
  const positive = GROUPS.filter((g) => b.byGroup[g] > 0);
  const sum = positive.reduce((a, g) => a + b.byGroup[g], 0);
  return (
    <div className="breakdown">
      <p className="muted">{tr(lang, "partsFor")} · {when}</p>
      <div className="stack" role="img" aria-label={positive.map((g) => `${tr(lang, groupKey(g))} ${fmtPct(b.byGroup[g] / sum, lang)}`).join(", ")}>
        {positive.map((g) => (
          <span key={g} className={`seg seg-${g}`} style={{ flexGrow: b.byGroup[g] }} title={`${tr(lang, groupKey(g))}: ${fmtPrice(b.byGroup[g], lang)} ${unit}`} />
        ))}
      </div>
      <ul className="stack-legend">
        {GROUPS.filter((g) => b.byGroup[g] !== 0).map((g) => (
          <li key={g}><span className={`dot seg-${g}`} />{tr(lang, groupKey(g))} <b>{b.byGroup[g] > 0 ? fmtPct(b.byGroup[g] / sum, lang) : `${fmtPrice(b.byGroup[g], lang)}`}</b></li>
        ))}
      </ul>

      <table className="lines">
        <thead>
          <tr><th>{tr(lang, "component")}</th><th className="num">{unit}</th></tr>
        </thead>
        <tbody>
          {b.lines.map((l) => (
            <tr key={l.key}>
              <td>
                <span className={`dot seg-${l.group}`} />
                <span className="line-label">{pick(lang, l.label)}</span>
                {l.status === "proposed" ? <span className="pill warn">{tr(lang, "proposed")}</span> : null}
                {l.stale ? <span className="pill warn">{tr(lang, "stale")}</span> : null}
                {(l.note || l.source) && (
                  <span className="line-note">
                    {l.note ? pick(lang, l.note) : null}
                    {l.note && l.source ? " · " : null}
                    {l.source ? <a href={l.source.url} target="_blank" rel="noreferrer">{l.source.name}</a> : null}
                  </span>
                )}
              </td>
              <td className="num">{fmtNum(l.value, lang, 2)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th>{tr(lang, "total")}</th><th className="num">{fmtNum(b.total, lang, 2)}</th></tr>
        </tfoot>
      </table>
      {converted ? <p className="muted small">{converted}</p> : null}
      {!anyLayer ? <p className="muted small">{tr(lang, "layersOffHint")}</p> : null}
      {zone.id === "DE-LU" ? <p className="muted small">{tr(lang, "deLuNote")}</p> : null}
      {zone.id === "PL" ? <p className="muted small">{tr(lang, "plNote")}</p> : null}

      <div className="settings">
        <NumberField label={tr(lang, "yourGrid")} unit={unit} value={settings.grid} placeholder={fmtNum(gridDefault, lang, 1)} onChange={(v) => onSettings({ ...settings, grid: v })} />
        <NumberField label={tr(lang, "yourMarkup")} unit={unit} value={settings.markup || null} placeholder="0" onChange={(v) => onSettings({ ...settings, markup: v ?? 0 })} />
        {zone.country === "SE" && SE_NORTH.zones.includes(zone.id) ? (
          <label className="check"><input type="checkbox" checked={settings.seNorth} onChange={(e) => onSettings({ ...settings, seNorth: e.target.checked })} /> {tr(lang, "seNorth")}</label>
        ) : null}
        {zone.country === "NO" && NO_RULES.tiltakssoneZones.includes(zone.id) ? (
          <label className="check"><input type="checkbox" checked={settings.noTiltakssone} onChange={(e) => onSettings({ ...settings, noTiltakssone: e.target.checked })} /> {tr(lang, "noZone")}</label>
        ) : null}
        {zone.country === "NO" ? (
          <div className="field">
            <span>{tr(lang, "noScheme")}</span>
            <div className="segmented" role="group" aria-label={tr(lang, "noScheme")}>
              <button type="button" className={settings.noScheme === "stromstotte" ? "on" : ""} onClick={() => onSettings({ ...settings, noScheme: "stromstotte" })}>{tr(lang, "stromstotte")}</button>
              <button type="button" className={settings.noScheme === "norgespris" ? "on" : ""} onClick={() => onSettings({ ...settings, noScheme: "norgespris" })}>{tr(lang, "norgespris")}</button>
            </div>
          </div>
        ) : null}
        <button type="button" className="btn btn-link" onClick={onReset}>{tr(lang, "reset")}</button>
      </div>
    </div>
  );
}
