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
    pricesBody: "Day-ahead-priser från den gemensamma europeiska auktionen (SDAC), som avgörs i EUR/MWh dagen före leverans. Sverige i 15-minutersupplösning från Elpriset just nu.se, Norge per timme från Hva koster strømmen.no, Danmark, Tyskland–Luxemburg och Polen i 15-minutersupplösning från Bundesnetzagentur | SMARD.de (CC BY 4.0), Finland i 15-minutersupplösning från Elering via appens egen datatjänst. Priserna visas oförändrade.",
    fx: "Valuta",
    fxBody: "Svenska och norska priser visas i den lokala valuta som källan själv publicerar. All annan omräkning görs med ECB:s referenskurser via Frankfurter.",
    parts: "Skatter och avgifter",
    partsBody: "Lagstadgade delar (energiskatt, elavgift, Umlagen, systemtariffer, moms) är inlagda med datum och källa och visas under ”Vad ingår”. Elnätsavgift och elhandelspåslag är lokala respektive avtalsberoende: standardvärdet är ett publicerat genomsnitt eller exempel som du kan ersätta med ditt eget. Fasta månadsavgifter ingår bara där källan redan slagit ut dem per kWh.",
    outages: "Driftstopp",
    outagesBody: "Nord Pool REMIT UMM, den kanal där producenter enligt EU-förordningen REMIT måste offentliggöra otillgänglig kapacitet. Aktiva meddelanden upp till tre år framåt. Samma händelse som både producenten och stamnätsoperatörerna publicerat räknas en gång. Tyskland–Luxemburg och Polen ingår inte.",
    flows: "Förbindelser",
    flowsBody: "Fysiskt kraftflöde på de största utlandsförbindelserna. Nordiska förbindelser från Statnetts driftsdata, uppdaterat varannan minut; där finns också kablarna till Estland, Litauen, Nederländerna och Storbritannien, länder som bara är ritade i grått. Tyskland–Polen från Energy-Charts (Fraunhofer ISE, data från ENTSO-E), som ligger ett par timmar efter. Linjerna är schematiskt dragna mellan anslutningspunkterna. Flödet visas alltid för nuläget, oavsett vald tid.",
    plants: "Kraftverk",
    plantsBody: "Anläggningar på 100 MW och uppåt som var i drift vid utgången av 2025, ur den öppna sammanställningen powerplantmatching (PyPSA, CC BY 4.0). Den väger samman ENTSO-E:s anläggningslista, Global Energy Monitors register, det tyska Marktstammdatenregister, JRC:s vattenkraftsdatabas och Beyond Fossil Fuels. Block på samma plats är hopslagna till en anläggning. Tysk vind- och solkraft registreras verk för verk och är här sammanräknad till parker. Kärnkraft och kol är granskade för hand; rättningarna står med källa i appens källkod. Gas, olja och biobränsle visas som sammanställningen anger dem. Batterier ingår inte. Effekten är installerad effekt, inte aktuell produktion. Inzoomat ritas vind- och solparker som mjuka fält: fältets storlek följer effekten, och under det ligger parkens verkliga yta, som för tyska parker är konturen runt de registrerade verken och för övriga är uppskattad ur effekten (13 MW per km² för landbaserad vind och 7 för havsbaserad, medianen bland de tyska parkerna; 80 för sol).",
    water: "Vattenmagasin",
    waterBody: "NVE:s magasinstatistikk per norskt elområde, veckovis, med lägsta, median och högsta för samma vecka under NVE:s referensperiod.",
    weather: "Väder",
    weatherBody: "Open-Meteo, 16 dygn, en representativ ort per elområde. Kartans vind- och sollager visar prognosen per timme i ett rutnät av punkter: vind på 100 m höjd och global solinstrålning. Det är väderprognoser, inte prisprognoser eller uppmätt produktion.",
    map: "Karta",
    mapBody: "Elområdesgränser från entsoe-py (MIT), förenklade. De svenska gränserna är omritade för hand i källan och är ungefärliga. Grannländerna i grått är Natural Earth 1:50 m (fri att använda), förenklade, och tonas ut med avståndet. Bornholm är hämtat därifrån och lagt till DK2.",
    limits: "Det här visas inte",
    limitsBody: "Appen gör ingen egen prisprognos. Terminspriser (Nasdaq/EEX), tyska och polska anläggningsstopp samt svenska och finska magasinsnivåer kräver avtal eller API-nyckel och är inte inkopplade. Tysklands och Polens landförbindelser söderut och västerut (Nederländerna, Belgien, Frankrike, Schweiz, Österrike, Tjeckien, Slovakien, Ukraina) visas inte, och inte heller flödena mellan elområden inom ett land.",
    rate: "kurs",
  },
  en: {
    prices: "Spot prices",
    pricesBody: "Day-ahead prices from the single European auction (SDAC), settled in EUR/MWh the day before delivery. Sweden at 15-minute resolution from Elpriset just nu.se, Norway hourly from Hva koster strømmen.no, Denmark, Germany–Luxembourg and Poland at 15-minute resolution from Bundesnetzagentur | SMARD.de (CC BY 4.0), Finland at 15-minute resolution from Elering through the app's own data route. Prices are shown unchanged.",
    fx: "Currency",
    fxBody: "Swedish and Norwegian prices are shown in the local currency the source itself publishes. Every other conversion uses ECB reference rates through Frankfurter.",
    parts: "Taxes and fees",
    partsBody: "Statutory items (energy tax, elavgift, Umlagen, system tariffs, VAT) are entered with date and source and listed under “What's included”. Grid fees and supplier mark-ups are local or contractual: the default is a published average or example that you can replace with your own. Fixed monthly fees are included only where the source already spread them per kWh.",
    outages: "Outages",
    outagesBody: "Nord Pool REMIT UMM, the channel where producers must disclose unavailable capacity under the EU's REMIT regulation. Active messages up to three years ahead. An event published by both the producer and the grid operators is counted once. Germany–Luxembourg and Poland are not covered.",
    flows: "Interconnectors",
    flowsBody: "Physical power flow on the main cross-border links. Nordic links from Statnett's operational data, refreshed every two minutes; it also has the cables to Estonia, Lithuania, the Netherlands and Great Britain, countries that are only drawn in grey. Germany–Poland from Energy-Charts (Fraunhofer ISE, ENTSO-E data), which runs a couple of hours behind. The lines are drawn schematically between the landing points. The flow always shows the present, whatever time is selected.",
    plants: "Power plants",
    plantsBody: "Plants of 100 MW and up that were in operation at the end of 2025, from the open compilation powerplantmatching (PyPSA, CC BY 4.0). It merges ENTSO-E's unit list, Global Energy Monitor's trackers, the German Marktstammdatenregister, the JRC hydro database and Beyond Fossil Fuels. Units on one site are joined into one plant. German wind and solar are registered unit by unit and are added up into parks here. Nuclear and coal were checked by hand; the corrections are in the app's source code with their sources. Gas, oil and biomass are shown as the compilation has them. Batteries are left out. The figure is installed capacity, not current output. Zoomed in, wind and solar parks are drawn as soft fields: the size of the field follows the capacity, and under it lies the ground the park really covers, which for German parks is the outline round the registered units and for the others is estimated from the capacity (13 MW per km² for onshore wind and 7 for offshore, the medians among the German parks; 80 for solar).",
    water: "Hydro reservoirs",
    waterBody: "NVE reservoir statistics per Norwegian price area, weekly, with the minimum, median and maximum for the same week over NVE's reference period.",
    weather: "Weather",
    weatherBody: "Open-Meteo, 16 days, one representative place per zone. The map's wind and sun layers show the hourly forecast on a grid of points: wind at 100 m and global solar irradiance. These are weather forecasts, not price forecasts or measured generation.",
    map: "Map",
    mapBody: "Bidding-zone borders from entsoe-py (MIT), simplified. The Swedish borders were redrawn by hand in the source and are approximate. The neighbouring countries in grey are Natural Earth 1:50m (public domain), simplified, and fade out with distance. Bornholm was taken from there and added to DK2.",
    limits: "Not shown",
    limitsBody: "The app makes no price forecast of its own. Futures prices (Nasdaq/EEX), German and Polish outages and Swedish and Finnish reservoir levels need an agreement or an API key and are not connected. Germany's and Poland's land borders to the south and west (the Netherlands, Belgium, France, Switzerland, Austria, Czechia, Slovakia, Ukraine) are not shown, nor are the flows between zones inside one country.",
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
        <p>{s.pricesBody} {link("https://www.elprisetjustnu.se/", "elprisetjustnu.se")} · {link("https://www.hvakosterstrommen.no/", "hvakosterstrommen.no")} · {link("https://www.smard.de/", "smard.de")} · {link("https://dashboard.elering.ee/", "elering.ee")}</p>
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
          {(["SEK", "NOK", "DKK", "PLN"] as const).filter((c) => fx.rates[c]).map((c) => `1 EUR = ${fx.rates[c].toFixed(4)} ${c}${fx.origin[c] === "ecb" ? "" : fx.origin[c] === "source" ? ` (${s.rate}: ${lang === "sv" ? "priskällan" : "price source"})` : ` (ERM II)`}`).join(" · ")}
        </p>
        <h3>{s.parts}</h3><p>{s.partsBody}</p>
        <h3>{s.outages}</h3><p>{s.outagesBody} {link("https://umm.nordpoolgroup.com/", "umm.nordpoolgroup.com")}</p>
        <h3>{s.flows}</h3><p>{s.flowsBody} {link("https://www.statnett.no/", "statnett.no")} · {link("https://www.energy-charts.info/", "energy-charts.info")}</p>
        <h3>{s.plants}</h3><p>{s.plantsBody} {link("https://github.com/PyPSA/powerplantmatching", "powerplantmatching")}</p>
        <h3>{s.water}</h3><p>{s.waterBody} {link("https://www.nve.no/energi/analyser-og-statistikk/om-magasinstatistikken/", "nve.no")}</p>
        <h3>{s.weather}</h3><p>{s.weatherBody} {link("https://open-meteo.com/", "open-meteo.com")}</p>
        <h3>{s.map}</h3><p>{s.mapBody} {link("https://github.com/EnergieID/entsoe-py", "entsoe-py")}</p>
        <h3>{s.limits}</h3><p>{s.limitsBody}</p>
      </div>
    </div>
  );
}
