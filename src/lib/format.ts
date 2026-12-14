import type { Currency } from "../data/zones";
import type { Lang } from "./i18n";

export const MINOR: Record<Currency, string> = { SEK: "öre", NOK: "øre", DKK: "øre", EUR: "ct", PLN: "gr" };
export const unitLabel = (c: Currency) => `${MINOR[c]}/kWh`;

const loc = (lang: Lang) => (lang === "sv" ? "sv-SE" : "en-GB");

/** A price per kWh in minor units: one decimal below 100, none above. */
export function fmtPrice(v: number | null | undefined, lang: Lang): string {
  if (v == null || !Number.isFinite(v)) return "–";
  const digits = Math.abs(v) < 100 ? 1 : 0;
  return new Intl.NumberFormat(loc(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v).replace("-", "−");
}

export function fmtNum(v: number | null | undefined, lang: Lang, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return "–";
  return new Intl.NumberFormat(loc(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v).replace("-", "−");
}

export function fmtPct(v: number, lang: Lang, digits = 0): string {
  return `${fmtNum(v * 100, lang, digits)} %`;
}

export function fmtSigned(v: number, lang: Lang, digits = 1): string {
  return (v > 0 ? "+" : "") + fmtNum(v, lang, digits);
}
