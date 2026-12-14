/**
 * One-hue sequential ramp for price (more is stronger). Each mode has its own steps: on the
 * light surface the ramp runs light to dark, on the dark surface dark to bright, so the
 * lowest class always sits closest to the page.
 */
export const RAMP_LIGHT = ["#f6e3cf", "#f2c9a0", "#eeae73", "#e8924a", "#dc7426", "#bd5712", "#8f3d08"];
export const RAMP_DARK = ["#3d2812", "#55300f", "#7a4210", "#a25713", "#c96f1b", "#ea8c33", "#ffb169"];
export const CLASSES = RAMP_LIGHT.length;

export interface Scale {
  lo: number;
  hi: number;
  /** Class boundaries, CLASSES + 1 values from lo to hi. */
  breaks: number[];
}

const NICE = [1, 2, 2.5, 5, 10];
function niceStep(raw: number): number {
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / pow;
  return (NICE.find((n) => n >= m - 1e-9) ?? 10) * pow;
}

/** Seven even classes covering the values, starting at zero (or below it for negative prices). */
export function makeScale(values: number[]): Scale {
  const finite = values.filter(Number.isFinite);
  const max = finite.length ? Math.max(...finite) : 1;
  const min = finite.length ? Math.min(...finite) : 0;
  const step = niceStep(Math.max(max - Math.min(min, 0), 1e-6) / CLASSES);
  const lo = min < 0 ? Math.floor(min / step) * step : 0;
  const breaks = Array.from({ length: CLASSES + 1 }, (_, i) => lo + i * step);
  return { lo, hi: breaks[CLASSES], breaks };
}

export function classOf(scale: Scale, v: number): number {
  if (!Number.isFinite(v)) return -1;
  const step = (scale.hi - scale.lo) / CLASSES;
  return Math.max(0, Math.min(CLASSES - 1, Math.floor((v - scale.lo) / step)));
}

export function colorOf(scale: Scale, v: number, dark: boolean): string | null {
  const c = classOf(scale, v);
  return c < 0 ? null : (dark ? RAMP_DARK : RAMP_LIGHT)[c];
}
