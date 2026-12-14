/**
 * What a household pays on top of the day-ahead price, per country.
 *
 * Every figure is per kWh, excluding VAT, in the country's own currency (öre, øre, ct).
 * Statutory items carry the public source they were read from and the date through which
 * that source was checked (`verifiedThrough`). Past that date the app keeps using the last
 * known rate and flags the line, so update this file when a new year's rates are decided.
 *
 * Grid fees are set by each local grid company and supplier mark-ups by each contract; the
 * defaults here are published averages or examples, shown as editable fields in the app.
 */
import type { Country, ZoneId } from "./zones";

export type Status = "decided" | "proposed";
export interface Text {
  sv: string;
  en: string;
}
export interface Source {
  name: string;
  url: string;
}
export interface Rate {
  /** First day the rate applies, YYYY-MM-DD. */
  from: string;
  value: number;
  status: Status;
}
export interface Statutory {
  key: string;
  label: Text;
  note?: Text;
  rates: Rate[];
  verifiedThrough: string;
  source: Source;
}
export interface GridDefault {
  value: number;
  basis: Text;
  source: Source;
}
export interface CountryTariffs {
  minorUnit: string;
  vat: Statutory;
  levies: Statutory[];
  grid: Partial<Record<ZoneId, GridDefault>> & { default: GridDefault };
}

const skv: Source = { name: "Skatteverket", url: "https://www.skatteverket.se/foretag/skatterochavdrag/punktskatter/energiskatter/skattpael" };
const boio = (v: number): GridDefault => ({
  value: v,
  basis: {
    sv: "Mittenvärde för villa med elvärme (20 A, 20 000 kWh/år) i elområdet, fast avgift utslagen per kWh, Ei:s nätavgifter 1 januari 2026",
    en: "Median for an electrically heated house (20 A, 20,000 kWh/yr) in the zone, fixed fee spread per kWh, Ei grid tariffs 1 January 2026",
  },
  source: { name: "boio.se (data: Energimarknadsinspektionen)", url: "https://boio.se/el/elnat?bostad=villa" },
});
const ssbGrid: GridDefault = {
  value: 32.6,
  basis: {
    sv: "Genomsnittlig nätavgift för hushåll exkl. avgifter, hela Norge, kvartal 1 2026",
    en: "Average household grid rent excl. taxes, all of Norway, Q1 2026",
  },
  source: { name: "SSB Elektrisitetspriser", url: "https://www.ssb.no/energi-og-industri/energi/statistikk/elektrisitetspriser/artikler/hoy-strompris-dempet-av-stromstotte" },
};
const dkGrid: GridDefault = {
  value: 29.29,
  basis: {
    sv: "Exempel, inte ett snitt: Radius höglast vinter (36,61 øre inkl. moms, prislista 1 okt 2025). Danska nättariffer varierar per timme och nätbolag",
    en: "An example, not an average: Radius high-load winter rate (36.61 øre incl. VAT, price list 1 Oct 2025). Danish grid tariffs vary by hour and grid company",
  },
  source: { name: "Bolius (källa: Radius)", url: "https://www.bolius.dk/hoejere-afgift-om-vinteren-dyrere-at-lave-mad-om-aftenen-98479" },
};
const bdew: Source = { name: "BDEW Strompreisanalyse 08/2026", url: "https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_082026.pdf" };

export const TARIFFS: Record<Country, CountryTariffs> = {
  SE: {
    minorUnit: "öre",
    vat: {
      key: "vat",
      label: { sv: "Moms 25 %", en: "VAT 25%" },
      rates: [{ from: "1991-01-01", value: 25, status: "decided" }],
      verifiedThrough: "2026-12-31",
      source: { name: "Ekonomifakta", url: "https://www.ekonomifakta.se/fakta/energi/styrmedel/konsumtionsskatter-pa-el" },
    },
    levies: [
      {
        key: "energiskatt",
        label: { sv: "Energiskatt på el", en: "Energy tax on electricity" },
        rates: [
          { from: "2025-01-01", value: 43.9, status: "decided" },
          { from: "2026-01-01", value: 36.0, status: "decided" },
        ],
        verifiedThrough: "2026-12-31",
        source: skv,
      },
    ],
    grid: { default: boio(46.0), SE1: boio(40.5), SE2: boio(43.9), SE3: boio(46.0), SE4: boio(47.5) },
  },
  NO: {
    minorUnit: "øre",
    vat: {
      key: "vat",
      label: { sv: "Moms (mva) 25 %", en: "VAT (mva) 25%" },
      rates: [{ from: "2005-01-01", value: 25, status: "decided" }],
      verifiedThrough: "2027-12-31",
      source: { name: "Regjeringen, avgiftssatser 2026–2027", url: "https://www.regjeringen.no/no/tema/okonomi-og-budsjett/skatter-og-avgifter/avgiftssatser-2027/id3173439/" },
    },
    levies: [
      {
        key: "elavgift",
        label: { sv: "Elavgift (forbruksavgift)", en: "Electricity tax (elavgift)" },
        rates: [
          { from: "2026-01-01", value: 7.13, status: "decided" },
          { from: "2027-01-01", value: 7.32, status: "proposed" },
        ],
        verifiedThrough: "2026-12-31",
        source: { name: "Skatteetaten", url: "https://www.skatteetaten.no/bedrift-og-organisasjon/avgifter/saravgifter/om/elektrisk-kraft/" },
      },
      {
        key: "enova",
        label: { sv: "Enova-avgift", en: "Enova levy" },
        rates: [{ from: "2021-01-01", value: 1.0, status: "decided" }],
        verifiedThrough: "2026-12-31",
        source: { name: "SSB", url: "https://www.ssb.no/en/energi-og-industri/energi/statistikk/elektrisitetspriser" },
      },
    ],
    grid: { default: ssbGrid },
  },
  DK: {
    minorUnit: "øre",
    vat: {
      key: "vat",
      label: { sv: "Moms 25 %", en: "VAT 25%" },
      rates: [{ from: "1992-01-01", value: 25, status: "decided" }],
      verifiedThrough: "2026-12-31",
      source: { name: "Tænk", url: "https://taenk.dk/forbrugerliv/bolig/nettariffer-betydning-for-samlet-elpris" },
    },
    levies: [
      {
        key: "elafgift",
        label: { sv: "Elafgift (tillfälligt sänkt till EU:s miniminivå)", en: "Electricity duty (temporarily cut to the EU minimum)" },
        rates: [{ from: "2026-01-01", value: 0.8, status: "decided" }],
        verifiedThrough: "2027-12-31",
        source: { name: "Skattestyrelsen", url: "https://skat.dk/erhverv/afgifter-paa-varer-og-ydelser-punktafgifter/nyhedsbrev-afgifter/midlertidig-nedsaettelse-af-elafgiften-i-2026-og-2027" },
      },
      {
        key: "systemtarif",
        label: { sv: "Energinet systemtarif", en: "Energinet system tariff" },
        rates: [
          { from: "2026-01-01", value: 7.2, status: "decided" },
          { from: "2027-01-01", value: 4.9, status: "decided" },
        ],
        verifiedThrough: "2027-12-31",
        source: { name: "Energinet tarifkatalog 2026 / pressmeddelande 2027", url: "https://www.energinet.dk/media/ikylsqle/energinets-tarifkatalog-2026.pdf" },
      },
      {
        key: "nettarif_tso",
        label: { sv: "Energinet nettarif (transmission)", en: "Energinet grid tariff (transmission)" },
        rates: [
          { from: "2026-01-01", value: 4.3, status: "decided" },
          { from: "2027-01-01", value: 5.6, status: "decided" },
        ],
        verifiedThrough: "2027-12-31",
        source: { name: "Energinet tarifkatalog 2026 / pressmeddelande 2027", url: "https://via.ritzau.dk/pressemeddelelse/15138077/energinet-saenker-elforbrugernes-tariffer-yderligere" },
      },
    ],
    grid: { default: dkGrid },
  },
  DE: {
    minorUnit: "ct",
    vat: {
      key: "vat",
      label: { sv: "Moms (MwSt) 19 %", en: "VAT (MwSt) 19%" },
      rates: [{ from: "2007-01-01", value: 19, status: "decided" }],
      verifiedThrough: "2026-12-31",
      source: bdew,
    },
    levies: [
      {
        key: "stromsteuer",
        label: { sv: "Stromsteuer (elskatt)", en: "Stromsteuer (electricity tax)" },
        note: {
          sv: "2027: förbundsdagen har beslutat om sänkning till 0,10 ct, förbundsrådets godkännande återstod vid kontroll",
          en: "2027: the Bundestag has voted a cut to 0.10 ct; Bundesrat approval was pending when checked",
        },
        rates: [
          { from: "2003-01-01", value: 2.05, status: "decided" },
          { from: "2027-01-01", value: 0.1, status: "proposed" },
        ],
        verifiedThrough: "2026-12-31",
        source: { name: "BDEW / Vattenfall Steuern und Umlagen 2027", url: "https://www.vattenfall.de/geschaeftskunden/ves/magazin/energie/umlagen-strom-und-gas-2027" },
      },
      {
        key: "kwkg",
        label: { sv: "KWKG-Umlage", en: "KWKG levy" },
        rates: [
          { from: "2026-01-01", value: 0.446, status: "decided" },
          { from: "2027-01-01", value: 0.451, status: "decided" },
        ],
        verifiedThrough: "2027-12-31",
        source: { name: "netztransparenz.de", url: "https://www.netztransparenz.de/de-de/Erneuerbare-Energien-und-Umlagen/KWKG/KWKG-Umlage" },
      },
      {
        key: "offshore",
        label: { sv: "Offshore-Netzumlage", en: "Offshore grid levy" },
        rates: [
          { from: "2026-01-01", value: 0.941, status: "decided" },
          { from: "2027-01-01", value: 1.143, status: "decided" },
        ],
        verifiedThrough: "2027-12-31",
        source: { name: "netztransparenz.de", url: "https://www.netztransparenz.de/de-de/Erneuerbare-Energien-und-Umlagen/Sonstige-Umlagen/Offshore-Netzumlage" },
      },
      {
        key: "par19",
        label: { sv: "Aufschlag für besondere Netznutzung (§ 19 StromNEV)", en: "Surcharge for special grid use (§ 19 StromNEV)" },
        rates: [
          { from: "2026-01-01", value: 1.559, status: "decided" },
          { from: "2027-01-01", value: 2.027, status: "decided" },
        ],
        verifiedThrough: "2027-12-31",
        source: { name: "netztransparenz.de", url: "https://www.netztransparenz.de/de-de/Erneuerbare-Energien-und-Umlagen/Sonstige-Umlagen/Aufschlag-f%C3%BCr-besondere-Netznutzung-19-StromNEV-Umlage" },
      },
      {
        key: "konzession",
        label: { sv: "Konzessionsabgabe (riksgenomsnitt)", en: "Concession fee (national average)" },
        note: { sv: "Beror på kommunen; här BDEW:s genomsnitt för hushåll", en: "Depends on the municipality; BDEW's household average is used" },
        rates: [{ from: "2026-01-01", value: 1.666, status: "decided" }],
        verifiedThrough: "2026-12-31",
        source: bdew,
      },
    ],
    grid: {
      default: {
        value: 9.24,
        basis: {
          sv: "Genomsnittligt nätavgift (Netzentgelt) för hushåll med 3 500 kWh/år, 2026",
          en: "Average grid fee (Netzentgelt) for a 3,500 kWh/yr household, 2026",
        },
        source: bdew,
      },
    },
  },
  FI: {
    minorUnit: "ct",
    vat: {
      key: "vat",
      label: { sv: "Moms (alv) 25,5 %", en: "VAT (alv) 25.5%" },
      rates: [{ from: "2024-09-01", value: 25.5, status: "decided" }],
      verifiedThrough: "2026-12-31",
      source: { name: "Oulun Energia, verkkopalveluhinnasto 2026", url: "https://production.oulunenergia.fi/globalassets/tiedostot/sahkoverkot/oes_hinnasto_01012026.pdf" },
    },
    levies: [
      {
        key: "sahkovero",
        label: { sv: "Sähkövero (elskatt klass I, inkl. försörjningsberedskapsavgift)", en: "Sähkövero (electricity tax class I, incl. strategic stockpile fee)" },
        rates: [
          { from: "2021-01-01", value: 2.253, status: "decided" },
          { from: "2026-04-01", value: 2.325, status: "decided" },
        ],
        verifiedThrough: "2026-12-31",
        source: { name: "Verohallinto, verotaulukot", url: "https://vero.fi/yritykset-ja-yhteisot/verot-ja-maksut/valmisteverotus/sahkovero/verotaulukot/" },
      },
    ],
    grid: {
      default: {
        value: 4.145,
        basis: {
          sv: "Exempel, inte ett snitt: Savon Voima Verkko, yleissiirto 8,12 snt/kWh inkl. elskatt och moms (prislista 1 april 2026), här utan skatt och moms",
          en: "An example, not an average: Savon Voima Verkko, general transmission 8.12 c/kWh incl. electricity tax and VAT (price list 1 April 2026), shown here without tax and VAT",
        },
        source: { name: "Savon Voima Verkko", url: "https://savonvoima.fi/wp-content/uploads/2025/11/Sahkon_verkkopalveluhinnat_01042026.pdf" },
      },
    },
  },
  PL: {
    minorUnit: "gr",
    vat: {
      key: "vat",
      label: { sv: "Moms (VAT) 23 %", en: "VAT 23%" },
      rates: [{ from: "2011-01-01", value: 23, status: "decided" }],
      verifiedThrough: "2026-12-31",
      source: { name: "Murator Dom", url: "https://muratordom.pl/prawo/finanse/ile-zaplacisz-za-prad-w-2026-r-aa-1t2X-FBQU-t5cM.html" },
    },
    levies: [
      {
        key: "akcyza",
        label: { sv: "Akcyza (punktskatt)", en: "Akcyza (excise duty)" },
        rates: [{ from: "2023-01-01", value: 0.5, status: "decided" }],
        verifiedThrough: "2026-12-31",
        source: { name: "Murator Dom", url: "https://muratordom.pl/prawo/finanse/ile-zaplacisz-za-prad-w-2026-r-aa-1t2X-FBQU-t5cM.html" },
      },
      {
        key: "oze",
        label: { sv: "Opłata OZE (förnybart)", en: "Opłata OZE (renewables levy)" },
        rates: [
          { from: "2026-01-01", value: 0.73, status: "decided" },
          { from: "2027-01-01", value: 0.64, status: "decided" },
        ],
        verifiedThrough: "2027-12-31",
        source: { name: "Gramwzielone.pl (beslut av URE)", url: "https://www.gramwzielone.pl/?p=20384914" },
      },
      {
        key: "kogeneracyjna",
        label: { sv: "Opłata kogeneracyjna (kraftvärme)", en: "Opłata kogeneracyjna (cogeneration levy)" },
        note: { sv: "Höjs 2027; den nya satsen är inte inlagd", en: "Rises in 2027; the new rate is not entered" },
        rates: [{ from: "2025-01-01", value: 0.3, status: "decided" }],
        verifiedThrough: "2026-12-31",
        source: { name: "Gazeta Prawna", url: "https://www.gazetaprawna.pl/biznes/energetyka/artykuly/11241958,rachunki-za-prad-taryfy-energia-elektryczna-30-kwietnia.html" },
      },
      {
        key: "jakosciowa",
        label: { sv: "Stawka jakościowa (systemavgift till PSE)", en: "Stawka jakościowa (system fee to PSE)" },
        rates: [{ from: "2026-01-01", value: 3.31, status: "decided" }],
        verifiedThrough: "2026-12-31",
        source: { name: "Globenergia", url: "https://globenergia.pl/podwyzka-kosztow-dystrybucji-energii-ile-zaplacisz-w-2026-roku/" },
      },
    ],
    grid: {
      default: {
        value: 0,
        basis: {
          sv: "Ingen genomsnittssiffra inlagd: ange din rörliga distributionsavgift. Kapacitetsavgiften (opłata mocowa) är en fast månadsavgift och ingår inte",
          en: "No average entered: type in your variable distribution rate. The capacity fee (opłata mocowa) is a fixed monthly charge and is not included",
        },
        source: { name: "URE", url: "https://www.ure.gov.pl/" },
      },
    },
  },
};

/** Sweden: lower energy tax in the northern municipalities listed by Skatteverket. */
export const SE_NORTH = {
  reduction: 9.6,
  verifiedThrough: "2026-12-31",
  source: skv,
  note: {
    sv: "Avdrag 9,6 öre/kWh för hushåll i Norrbottens, Västerbottens och Jämtlands län samt Sollefteå, Ånge, Örnsköldsvik, Ljusdal, Malung-Sälen, Mora, Orsa, Älvdalen och Torsby",
    en: "9.6 öre/kWh relief for households in Norrbotten, Västerbotten and Jämtland counties plus Sollefteå, Ånge, Örnsköldsvik, Ljusdal, Malung-Sälen, Mora, Orsa, Älvdalen and Torsby",
  },
  /** Zones where the relief is on by default (every municipality in SE1 qualifies). */
  defaultOn: ["SE1"] as ZoneId[],
  zones: ["SE1", "SE2", "SE3"] as ZoneId[],
};

/** Norway: household support schemes and the northern exemptions. */
export const NO_RULES = {
  /** Households in Nordland, Troms and Finnmark pay no VAT on electricity; that is price area NO4. */
  vatExemptZones: ["NO4"] as ZoneId[],
  vatExemptNote: {
    sv: "Hushåll i Nordland, Troms och Finnmark (NO4) betalar ingen moms på el",
    en: "Households in Nordland, Troms and Finnmark (NO4) pay no VAT on electricity",
  },
  vatExemptSource: { name: "SSB", url: "https://www.ssb.no/en/energi-og-industri/energi/statistikk/elektrisitetspriser" },
  /** Finnmark and Nord-Troms (tiltakssonen) are also exempt from elavgift. */
  tiltakssoneZones: ["NO4"] as ZoneId[],
  tiltakssoneNote: {
    sv: "Åtgärdszonen (Finnmark och Nord-Troms) är befriad från elavgift",
    en: "The action zone (Finnmark and Nord-Troms) is exempt from the electricity tax",
  },
  stromstotte: {
    share: 0.9,
    /** øre/kWh excl. VAT; the state covers `share` of the hourly spot price above this. */
    threshold: [{ from: "2026-01-01", value: 77, status: "decided" }] as Rate[],
    verifiedThrough: "2026-12-31",
    source: { name: "Regjeringen, Prop. 16 S (2026–2027)", url: "https://www.regjeringen.no/no/dokumenter/prop.-16-s-20262027/id3193339/?ch=2" },
  },
  norgespris: {
    /** Fixed øre/kWh excl. VAT that replaces the spot price for households that chose it. */
    price: [
      { from: "2025-10-01", value: 40, status: "decided" },
      { from: "2027-01-01", value: 45, status: "proposed" },
    ] as Rate[],
    verifiedThrough: "2026-12-31",
    source: { name: "Regjeringen", url: "https://www.regjeringen.no/no/aktuelt/regjeringa-vil-loyva-164-milliardar-kroner-til-noregspris-og-straumstonad/id3174255/" },
  },
};

/** The rate in force on `date` (YYYY-MM-DD): the latest entry that has started. */
export function rateAt(rates: Rate[], date: string): Rate {
  let best = rates[0];
  for (const r of rates) if (r.from <= date && r.from >= best.from) best = r;
  return best;
}
