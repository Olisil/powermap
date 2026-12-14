/** Exchange rates: ECB euro reference rates through the Frankfurter API. */
import type { Currency } from "../data/zones";
import type { ZonePrices } from "./prices";

export interface Fx {
  /** Units of currency per EUR. */
  rates: Record<Currency, number>;
  date: string;
  /** Where each rate came from, for the sources panel. */
  origin: Record<Currency, "ecb" | "source" | "parity">;
}

/** ERM II central rate, used only if no live DKK rate can be loaded. */
const DKK_CENTRAL = 7.46038;

export async function fetchFx(signal?: AbortSignal): Promise<{ date: string; rates: Partial<Record<Currency, number>> } | null> {
  try {
    const r = await fetch("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=SEK,NOK,DKK,PLN", { signal });
    if (!r.ok) return null;
    const j = (await r.json()) as { date: string; rates: Record<string, number> };
    return { date: j.date, rates: j.rates };
  } catch {
    return null;
  }
}

/** Combine ECB rates with the rates the price sources themselves used, as a fallback. */
export function resolveFx(ecb: Awaited<ReturnType<typeof fetchFx>>, prices: ZonePrices[]): Fx {
  const fromSource = (prefix: string) => prices.find((p) => p.zone.startsWith(prefix) && p.intervals[0]?.exr)?.intervals[0].exr;
  const rates = { EUR: 1 } as Record<Currency, number>;
  const origin = { EUR: "ecb" } as Fx["origin"];
  const pick = (c: Currency, fallback: number | undefined, kind: "source" | "parity") => {
    const v = ecb?.rates[c];
    if (typeof v === "number" && v > 0) {
      rates[c] = v;
      origin[c] = "ecb";
    } else if (fallback) {
      rates[c] = fallback;
      origin[c] = kind;
    }
  };
  pick("SEK", fromSource("SE"), "source");
  pick("NOK", fromSource("NO"), "source");
  pick("DKK", DKK_CENTRAL, "parity");
  pick("PLN", undefined, "source");
  return { rates, date: ecb?.date ?? "", origin };
}

/** Convert an amount between currencies through EUR. */
export function convert(amount: number, from: Currency, to: Currency, fx: Fx): number {
  if (from === to) return amount;
  return (amount / fx.rates[from]) * fx.rates[to];
}
