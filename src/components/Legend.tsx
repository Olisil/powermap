import type { Currency } from "../data/zones";
import { fmtNum, unitLabel } from "../lib/format";
import { tr, type Lang } from "../lib/i18n";
import { RAMP_DARK, RAMP_LIGHT, type Scale } from "../lib/scale";

/** The colour classes with their boundaries, in the display unit. */
export function Legend({ scale, dark, currency, lang }: { scale: Scale; dark: boolean; currency: Currency; lang: Lang }) {
  const ramp = dark ? RAMP_DARK : RAMP_LIGHT;
  const digits = Number.isInteger((scale.hi - scale.lo) / 7) ? 0 : 1;
  return (
    <div className="legend" aria-label={unitLabel(currency)}>
      <div className="legend-unit">{unitLabel(currency)} ({currency})</div>
      <div className="legend-ramp">
        {ramp.map((c, i) => (
          <span key={c} className="legend-swatch" style={{ background: c }}>
            <span className="legend-tick">{fmtNum(scale.breaks[i], lang, digits)}</span>
          </span>
        ))}
        <span className="legend-end">{fmtNum(scale.hi, lang, digits)}{scale.open ? "+" : ""}</span>
      </div>
      <div className="legend-nodata">
        <span className="legend-swatch hatch" /> {tr(lang, "noData")}
      </div>
    </div>
  );
}
