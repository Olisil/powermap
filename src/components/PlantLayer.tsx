import { memo } from "react";
import { fmtNum } from "../lib/format";
import type { TipState } from "../lib/hooks";
import { tr, type Key, type Lang } from "../lib/i18n";
import { AREA_STEP, clusterWidth, FAMILIES, GLYPH_OF, labelWidth, placed, PLANT_META, PLANTS, type Cluster, type Family, type Glyph, type Kind, type Plant } from "../lib/plants";

/* ---------- Symbols: drawn in a box of about 9 units round the origin ---------- */

const wedge = (deg: number) => {
  const p = (r: number, a: number) => `${(r * Math.cos((a * Math.PI) / 180)).toFixed(2)} ${(r * Math.sin((a * Math.PI) / 180)).toFixed(2)}`;
  return `M${p(1.7, deg - 28)}L${p(4.5, deg - 28)}A4.5 4.5 0 0 1 ${p(4.5, deg + 28)}L${p(1.7, deg + 28)}A1.7 1.7 0 0 0 ${p(1.7, deg - 28)}Z`;
};
const rays = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  return `M${(2.9 * Math.cos(a)).toFixed(2)} ${(2.9 * Math.sin(a)).toFixed(2)}L${(4.4 * Math.cos(a)).toFixed(2)} ${(4.4 * Math.sin(a)).toFixed(2)}`;
}).join("");

/** [filled path, stroked path] */
const GLYPHS: Record<Glyph, [string, string]> = {
  coal: ["M-4 1.4L-1.7 -3.6L2.6 -3.2L4.2 0.4L1.8 3.6L-2.8 3.6Z", ""],
  flame: ["M0.3 -4.5C3 -1.9 3.6 -0.2 3.6 1.2A3.6 3.5 0 0 1 -3.6 1.2C-3.6 0 -2.9 -1.1 -1.9 -2.1C-1.6 -0.9 -0.9 -0.4 -0.2 -0.4C0.4 -1.6 0.6 -3 0.3 -4.5Z", ""],
  leaf: ["M-3.8 3.8C-4.2 -1.2 -0.8 -4 4 -4C4.2 0.8 1.4 4.2 -3.8 3.8Z", ""],
  nuclear: [`${wedge(-90)}${wedge(30)}${wedge(150)}M0.9 0A0.9 0.9 0 1 1 -0.9 0A0.9 0.9 0 1 1 0.9 0Z`, ""],
  hydro: ["", "M-4.2 -1.6Q-2.1 -3.8 0 -1.6T4.2 -1.6M-4.2 2Q-2.1 -0.2 0 2T4.2 2"],
  wind: ["M1 0A1 1 0 1 1 -1 0A1 1 0 1 1 1 0Z", "M0 0L0 -4.5M0 0L3.9 2.25M0 0L-3.9 2.25"],
  sun: ["M2 0A2 2 0 1 1 -2 0A2 2 0 1 1 2 0Z", rays],
};

export function GlyphMark({ kind, scale = 1 }: { kind: Kind; scale?: number }) {
  const [fill, stroke] = GLYPHS[GLYPH_OF[kind]];
  return (
    <g className="plant-glyph" transform={scale === 1 ? undefined : `scale(${scale})`}>
      {fill ? <path className="gf" d={fill} /> : null}
      {stroke ? <path className="gs" d={stroke} /> : null}
    </g>
  );
}

/** The same box as on the map, for the legend and the lists. */
export function PlantTile({ kind, family, size = 16 }: { kind: Kind; family: Family; size?: number }) {
  return (
    <svg className={`plant-tile fam-${family}`} width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden>
      <rect className="plant-box" x={-size / 2 + 0.5} y={-size / 2 + 0.5} width={size - 1} height={size - 1} rx={3} />
      <GlyphMark kind={kind} scale={size / 15} />
    </svg>
  );
}

/* ---------- Words ---------- */

export function kindName(p: { kind: Kind; offshore?: boolean; pumped?: boolean }, lang: Lang): string {
  if (p.kind === "wind" && p.offshore) return tr(lang, "windOff");
  if (p.kind === "hydro" && p.pumped) return tr(lang, "hydroPumped");
  return tr(lang, `kind_${p.kind}` as Key);
}
export function unitsText(p: Plant, lang: Lang): string | null {
  if (p.units <= 1) return null;
  const n = fmtNum(p.units, lang);
  if (p.kind === "nuclear") return `${n} ${tr(lang, "uReactors")}`;
  if (p.kind === "wind" && p.grouped) return `${n} ${tr(lang, "uTurbines")}`;
  if (p.grouped) return `${n} ${tr(lang, "uParts")}`;
  return `${n} ${tr(lang, "uBlocks")}`;
}
export const plantName = (p: Plant, lang: Lang) => p.name ?? kindName(p, lang);
export const fmtPower = (mw: number, lang: Lang) => (mw >= 10000 ? `${fmtNum(mw / 1000, lang, 1)} GW` : `${fmtNum(mw, lang)} MW`);

type Lines = TipState["lines"];
export function plantTip(p: Plant, lang: Lang): Lines {
  const type = [kindName(p, lang), unitsText(p, lang)].filter(Boolean).join(" · ");
  const lines: Lines = [type, [tr(lang, "plInstalled"), `${fmtNum(p.mw, lang)} MW`], [tr(lang, "plZone"), p.zone]];
  if (p.since) lines.push([tr(lang, "plSince"), String(p.since)]);
  if (p.area) lines.push([tr(lang, p.area.measured ? "plArea" : "plAreaEst"), `${p.area.measured ? "" : "≈ "}${fmtNum(p.area.km2, lang, p.area.km2 < 10 ? 1 : 0)} km²`]);
  if (p.chp) lines.push(tr(lang, "plChp"));
  if (p.grouped) lines.push(tr(lang, "plGrouped"));
  if (p.fixed) lines.push(tr(lang, "plFixed"));
  lines.push(`${tr(lang, "plAsOf")} ${PLANT_META.asOf}`);
  return lines;
}
function clusterTip(c: Cluster, lang: Lang): Lines {
  const lines: Lines = c.members.slice(0, 6).map((p) => [`${plantName(p, lang)} · ${kindName(p, lang)}`, `${fmtNum(p.mw, lang)} MW`] as [string, string]);
  if (c.members.length > 6) lines.push(`+ ${fmtNum(c.members.length - 6, lang)} ${tr(lang, "plMore")}`);
  lines.push(tr(lang, "plZoomHint"));
  return lines;
}

/* ---------- The layer ---------- */

interface Props {
  /** -1: gathered in the zone boxes. Otherwise the zoom step the layout is made for. */
  step: number;
  lang: Lang;
  show: (e: { clientX: number; clientY: number }, title: string, lines: Lines) => void;
  hide: () => void;
  onPlant: (p: Plant) => void;
  onCluster: (c: Cluster) => void;
}

/**
 * Every plant is one element that keeps its identity across zoom steps, so when a group opens the
 * boxes travel from the group to their own sites. Sizes stay the same on screen: the inner group is
 * scaled by --inv, which the map sets to 1 / zoom.
 */
export const PlantLayer = memo(function PlantLayer({ step, lang, show, hide, onPlant, onCluster }: Props) {
  const lay = placed(step);
  const freeIds = new Set(lay.free.map((p) => p.id));
  const majors = new Map(lay.clusters.filter((c) => c.major).map((c) => [c.lead.id, c]));
  return (
    <g className="plants" aria-label={tr(lang, "l_plants")}>
      {PLANTS.map((p) => {
        const [x, y] = lay.at.get(p.id)!;
        const group = majors.get(p.id);
        const out = freeIds.has(p.id) || !!group;
        const named = out && lay.labelled.has(p.id);
        const s = p.size;
        const extra = group ? group.members.length - 1 : 0;
        const tagW = labelWidth(p) + (extra ? 8 + String(extra).length * 6 : 0);
        return (
          <g
            key={p.id}
            className={`plant fam-${p.family}${out ? "" : " in"}${group ? " lead" : ""}`}
            style={{ transform: `translate(${x}px, ${y}px)` }}
            onPointerMove={out ? (e) => show(e, plantName(p, lang), group ? [...plantTip(p, lang), `+ ${fmtNum(extra, lang)} ${tr(lang, "plNear")}`, tr(lang, "plZoomHint")] : plantTip(p, lang)) : undefined}
            onPointerLeave={out ? hide : undefined}
            onClick={out ? () => (group ? onCluster(group) : onPlant(p)) : undefined}
          >
            {out && p.area && step >= AREA_STEP ? <path className="plant-area extent" d={p.area.d} /> : null}
            <g className="inv">
              {out && p.area && step >= AREA_STEP ? <circle className="plant-area halo" r={s / 2 + 5 + Math.sqrt(p.mw) / 3.2} /> : null}
              {named ? (
                <g className="plant-tag">
                  <rect x={s / 2 - 3} y={-8} width={tagW + 3} height={16} rx={3} />
                  <text x={s / 2 + 5} y={3.6}>
                    {p.name}
                    <tspan className="mw" dx={5}>{fmtNum(p.mw, lang)} MW</tspan>
                    {extra ? <tspan className="more" dx={6}>+{extra}</tspan> : null}
                  </text>
                </g>
              ) : null}
              <rect className="plant-box" x={-s / 2} y={-s / 2} width={s} height={s} rx={3} />
              <GlyphMark kind={p.kind} scale={s / 15} />
              {extra && !named ? (
                <g className="plant-more" transform={`translate(${s / 2 + 1},${-s / 2 - 1})`}>
                  <rect x={-2} y={-7} width={10 + String(extra).length * 5.6} height={12} rx={6} />
                  <text x={3 + String(extra).length * 2.8} y={2.4}>+{extra}</text>
                </g>
              ) : null}
            </g>
          </g>
        );
      })}
      {lay.clusters.filter((c) => !c.major).map((c) => {
        // A group is a small version of the zone box: how many plants, over a bar of what they are.
        const fams = FAMILIES.filter((f) => c.mix.by[f].n);
        const w = clusterWidth(c.members.length);
        const full = w - 6 - (fams.length - 1) * 1.5;
        let x = -w / 2 + 3;
        return (
          <g
            key={`c${c.lead.id}`}
            className="cluster"
            style={{ transform: `translate(${c.lead.x}px, ${c.lead.y}px)` }}
            onPointerMove={(e) => show(e, `${fmtNum(c.members.length, lang)} ${tr(lang, "plPlants")} · ${fmtPower(c.mix.total, lang)}`, clusterTip(c, lang))}
            onPointerLeave={hide}
            onClick={() => onCluster(c)}
          >
            <g className="inv">
              <rect className="cluster-ring" x={-w / 2} y={-10.5} width={w} height={21} rx={4} />
              <text className="cluster-n" y={1.6}>{c.members.length}</text>
              {fams.map((f) => {
                const bw = Math.max(2, (full * c.mix.by[f].mw) / c.mix.total);
                const el = <rect key={f} className={`zl-bar fam-${f}`} x={x} y={4.6} width={bw} height={3.4} rx={1} />;
                x += bw + 1.5;
                return el;
              })}
            </g>
          </g>
        );
      })}
    </g>
  );
});
