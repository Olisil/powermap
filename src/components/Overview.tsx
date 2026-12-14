import { ZONES, type Currency, type ZoneId } from "../data/zones";
import { fmtPrice, unitLabel } from "../lib/format";
import { tr, type Lang } from "../lib/i18n";
import { colorOf, type Scale } from "../lib/scale";
import type { ZoneValue } from "./MapView";

interface Props {
  values: Partial<Record<ZoneId, ZoneValue | null>>;
  scale: Scale;
  dark: boolean;
  lang: Lang;
  currency: Currency;
  when: string;
  onSelect: (z: ZoneId) => void;
  errors: Partial<Record<ZoneId, string>>;
  loading: boolean;
}

/** Every zone ranked by price: the table view of the map. */
export function Overview({ values, scale, dark, lang, currency, when, onSelect, errors, loading }: Props) {
  const rows = ZONES.map((z) => ({ z, v: values[z.id] ?? null })).sort((a, b) => (b.v?.value ?? -Infinity) - (a.v?.value ?? -Infinity));
  const max = Math.max(1e-9, ...rows.map((r) => r.v?.value ?? 0));
  return (
    <div className="overview">
      <h2>{tr(lang, "allZones")}</h2>
      <p className="muted">{when} · {unitLabel(currency)}</p>
      <table className="rank">
        <thead className="sr-only">
          <tr><th>{tr(lang, "zone")}</th><th>{tr(lang, "price")}</th></tr>
        </thead>
        <tbody>
          {rows.map(({ z, v }) => (
            <tr key={z.id} tabIndex={0} role="button" onClick={() => onSelect(z.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(z.id); } }}>
              <th scope="row">
                <span className="rank-code">{z.id}</span>
                <span className="rank-name">{z.name}</span>
              </th>
              <td>
                <span className="rank-bar-track">
                  {v ? <span className="rank-bar" style={{ width: `${Math.max(0, (v.value / max) * 100)}%`, background: colorOf(scale, v.value, dark) ?? undefined }} /> : null}
                </span>
                <span className="rank-value">{v ? fmtPrice(v.value, lang) : loading ? "…" : errors[z.id] ? tr(lang, "failed") : "–"}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted hint">{tr(lang, "pickZone")}</p>
    </div>
  );
}
