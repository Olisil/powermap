import { ZONES, type ZoneId } from "../data/zones";
import type { Fx } from "../lib/fx";
import { tr, type Lang } from "../lib/i18n";
import type { ZonePrices } from "../lib/prices";
import { formatDate } from "../lib/time";

interface Props {
  lang: Lang;
  prices: Partial<Record<ZoneId, ZonePrices>>;
  fx: Fx;
  onClose: () => void;
}

const TEXT = {
  sv: {
    prices: "Spotpriser",
    pricesBody: "Day-ahead-priser från den gemensamma europeiska auktionen (SDAC), som avgörs i EUR/MWh dagen före leverans. Sverige i 15-minutersupplösning från Elpriset just nu.se, Norge per timme från Hva koster strømmen.no, Danmark och Tyskland–Luxemburg i 15-minutersupplösning från Bundesnetzagentur | SMARD.de (CC BY 4.0). Priserna hämtas direkt i din webbläsare och visas oförändrade.",
    fx: "Valuta",
    fxBody: "Svenska och norska priser visas i den lokala valuta som källan själv publicerar. All annan omräkning görs med ECB:s referenskurser via Frankfurter.",
    parts: "Skatter och avgifter",
    partsBody: "Lagstadgade delar (energiskatt, elavgift, Umlagen, systemtariffer, moms) är inlagda med datum och källa och visas under ”Vad ingår”. Elnätsavgift och elhandelspåslag är lokala respektive avtalsberoende: standardvärdet är ett publicerat genomsnitt eller exempel som du kan ersätta med ditt eget. Fasta månadsavgifter ingår bara där källan redan slagit ut dem per kWh.",
    outages: "Driftstopp",
    outagesBody: "Nord Pool REMIT UMM, den kanal där producenter enligt EU-förordningen REMIT måste offentliggöra otillgänglig kapacitet. Aktiva meddelanden upp till tre år framåt. Samma händelse som både producenten och stamnätsoperatörerna publicerat räknas en gång. Tyskland–Luxemburg ingår inte.",
    water: "Vattenmagasin",
    waterBody: "NVE:s magasinstatistikk per norskt elområde, veckovis, med lägsta, median och högsta för samma vecka under NVE:s referensperiod.",
    weather: "Väder",
    weatherBody: "Open-Meteo, 16 dygn, en representativ ort per elområde. Det är en väderprognos, inte en prisprognos.",
    map: "Karta",
    mapBody: "Elområdesgränser från entsoe-py (MIT), förenklade. De svenska gränserna är omritade för hand i källan och är ungefärliga. Bornholm saknas i underlaget.",
    limits: "Det här visas inte",
    limitsBody: "Appen gör ingen egen prisprognos. Terminspriser (Nasdaq/EEX), tyska anläggningsstopp och svenska magasinsnivåer per elområde kräver avtal eller API-nyckel och är inte inkopplade.",
    rate: "kurs",
  },
  en: {
    prices: "Spot prices",
    pricesBody: "Day-ahead prices from the single European auction (SDAC), settled in EUR/MWh the day before delivery. Sweden at 15-minute resolution from Elpriset just nu.se, Norway hourly from Hva koster strømmen.no, Denmark and Germany–Luxembourg at 15-minute resolution from Bundesnetzagentur | SMARD.de (CC BY 4.0). Prices are fetched straight into your browser and shown unchanged.",
    fx: "Currency",
    fxBody: "Swedish and Norwegian prices are shown in the local currency the source itself publishes. Every other conversion uses ECB reference rates through Frankfurter.",
    parts: "Taxes and fees",
    partsBody: "Statutory items (energy tax, elavgift, Umlagen, system tariffs, VAT) are entered with date and source and listed under “What's included”. Grid fees and supplier mark-ups are local or contractual: the default is a published average or example that you can replace with your own. Fixed monthly fees are included only where the source already spread them per kWh.",
    outages: "Outages",
    outagesBody: "Nord Pool REMIT UMM, the channel where producers must disclose unavailable capacity under the EU's REMIT regulation. Active messages up to three years ahead. An event published by both the producer and the grid operators is counted once. Germany–Luxembourg is not covered.",
    water: "Hydro reservoirs",
    waterBody: "NVE reservoir statistics per Norwegian price area, weekly, with the minimum, median and maximum for the same week over NVE's reference period.",
    weather: "Weather",
    weatherBody: "Open-Meteo, 16 days, one representative place per zone. It is a weather forecast, not a price forecast.",
    map: "Map",
    mapBody: "Bidding-zone borders from entsoe-py (MIT), simplified. The Swedish borders were redrawn by hand in the source and are approximate. Bornholm is missing from the source.",
    limits: "Not shown",
    limitsBody: "The app makes no price forecast of its own. Futures prices (Nasdaq/EEX), German outages and Swedish reservoir levels per zone need an agreement or an API key and are not connected.",
    rate: "rate",
  },
};

export function Sources({ lang, prices, fx, onClose }: Props) {
  const s = TEXT[lang];
  const link = (href: string, label: string) => <a href={href} target="_blank" rel="noreferrer">{label}</a>;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={tr(lang, "sources")} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{tr(lang, "sources")}</h2>
          <button type="button" className="btn btn-small" onClick={onClose}>{tr(lang, "close")}</button>
        </div>
        <h3>{s.prices}</h3>
        <p>{s.pricesBody} {link("https://www.elprisetjustnu.se/", "elprisetjustnu.se")} · {link("https://www.hvakosterstrommen.no/", "hvakosterstrommen.no")} · {link("https://www.smard.de/", "smard.de")}</p>
        <table className="lines">
          <thead><tr><th>{tr(lang, "zone")}</th><th>{tr(lang, "source")}</th><th className="num">{tr(lang, "updated")}</th></tr></thead>
          <tbody>
            {ZONES.map((z) => {
              const p = prices[z.id];
              return (
                <tr key={z.id}>
                  <td>{z.id}</td>
                  <td>{p?.source.name ?? "–"}{p?.error ? <span className="pill warn">{p.error}</span> : null}</td>
                  <td className="num">{p && !p.error ? formatDate(p.fetchedAt, lang, { hour: "2-digit", minute: "2-digit" }) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h3>{s.fx}</h3>
        <p>{s.fxBody} {link("https://frankfurter.dev/", "frankfurter.dev")}{fx.date ? ` · ${fx.date}: ` : ": "}
          {(["SEK", "NOK", "DKK"] as const).filter((c) => fx.rates[c]).map((c) => `1 EUR = ${fx.rates[c].toFixed(4)} ${c}${fx.origin[c] === "ecb" ? "" : fx.origin[c] === "source" ? ` (${s.rate}: ${lang === "sv" ? "priskällan" : "price source"})` : ` (ERM II)`}`).join(" · ")}
        </p>
        <h3>{s.parts}</h3><p>{s.partsBody}</p>
        <h3>{s.outages}</h3><p>{s.outagesBody} {link("https://umm.nordpoolgroup.com/", "umm.nordpoolgroup.com")}</p>
        <h3>{s.water}</h3><p>{s.waterBody} {link("https://www.nve.no/energi/analyser-og-statistikk/om-magasinstatistikken/", "nve.no")}</p>
        <h3>{s.weather}</h3><p>{s.weatherBody} {link("https://open-meteo.com/", "open-meteo.com")}</p>
        <h3>{s.map}</h3><p>{s.mapBody} {link("https://github.com/EnergieID/entsoe-py", "entsoe-py")}</p>
        <h3>{s.limits}</h3><p>{s.limitsBody}</p>
      </div>
    </div>
  );
}
