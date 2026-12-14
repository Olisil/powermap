import type { TipState } from "../lib/hooks";

/** Floating tooltip. Text wears the text tokens; values sit in a two-column grid. */
export function Tip({ tip }: { tip: TipState | null }) {
  if (!tip) return null;
  const right = tip.x > window.innerWidth - 240;
  const low = tip.y > window.innerHeight - 160;
  return (
    <div
      className="tip"
      role="status"
      style={{ left: right ? undefined : tip.x + 14, right: right ? window.innerWidth - tip.x + 14 : undefined, top: low ? undefined : tip.y + 14, bottom: low ? window.innerHeight - tip.y + 14 : undefined }}
    >
      {tip.title && <div className="tip-title">{tip.title}</div>}
      <dl>
        {tip.lines.map((l, i) =>
          typeof l === "string" ? (
            <div className="tip-note" key={i}>{l}</div>
          ) : (
            <div className="tip-row" key={i}>
              <dt>{l[0]}</dt>
              <dd>{l[1]}</dd>
            </div>
          ),
        )}
      </dl>
    </div>
  );
}
