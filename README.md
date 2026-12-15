# PowerMap

Live electricity prices for the fourteen bidding zones of Sweden, Norway, Denmark, Finland,
Germany–Luxembourg and Poland on one map, as a page on nassau.se. Switch between the spot price
and what a household pays, see what the price is made of, and for each zone the announced plant
outages, reservoir levels and a 16-day weather outlook. The map zooms and pans, and has layers
for the cross-border interconnectors with their live flow direction, wind and sun.

The larger power plants (100 MW and up) are a layer of their own. Zoomed out they sit in each
zone's box as installed power and a bar of four colours; zoomed in they move out to their sites
as small boxes, grouped where they would overlap. The edge between the map and the panel can be
dragged, or moved with the arrow keys when it has focus.

Repository: `Olisil/powermap`. The header is the shared one of the Nassau apps (`HeaderNav`,
support panel and their styles are copied from `voyager_earth`). The logo in it is a
placeholder, a bolt on the signal-green tile plus the name in the heading face; replace
`AppMark` and `.app-wordmark` in `src/App.tsx` with a logo file like the other apps have, and
regenerate the icons in `public/` and `index.html` from it.

## Run locally

    npm install
    npm run dev        # http://localhost:5173
    npm test           # 51 tests on the parsers, the price build-up, flows, outages and the plant layer

Node 22+. The dev server answers `/api/*` with the same code as the production worker.

## Deploy as a page under nassau.se (Webflow Cloud)

Same setup as the other Nassau apps (plain Vite + React, `webflow.json` pins `vite`), plus one
server file: `src/worker.ts`. Webflow Cloud picks it up on its own and runs it on Cloudflare
Workers. Don't set `base` in `vite.config.ts`.

1. The code lives in `Olisil/powermap` (contents at the repository root).
2. nassau.se site settings > Webflow Cloud > create a project from the repository, mount path
   `/powermap`.
3. Publish the site. Every push to the branch redeploys.
4. Open `/powermap/api/umm?zone=SE3`, `/powermap/api/prices?zone=FI` and `/powermap/api/flows`:
   each should answer JSON. If one answers the app's HTML, the worker is not running; the
   Outages tab, Finland's prices and the flow arrows then say so and the rest keeps working.

No secrets or environment variables are needed. The version in the footer comes from
`package.json` (`0.4.0` shows as 0.4).

## Where the numbers come from

| What | Source | How |
| --- | --- | --- |
| Day-ahead prices SE1–SE4 | elprisetjustnu.se | browser, 15-minute |
| Day-ahead prices NO1–NO5 | hvakosterstrommen.no | browser, hourly |
| Day-ahead prices DK1, DK2, DE-LU, PL | Bundesnetzagentur, SMARD.de (CC BY 4.0), filters 252, 253, 4169, 257 | browser, 15-minute |
| Day-ahead prices FI | Elering (`dashboard.elering.ee/api/nps/price`) | `src/worker.ts`, 15-minute |
| Flows, Nordic interconnectors and the cables to Estonia, Lithuania, the Netherlands and Great Britain | Statnett driftsdata (`PhysicalFlowMap/GetFlow`) | `src/worker.ts`, kept 2 min |
| Flow Germany–Poland | Energy-Charts (`cbpf?country=de`, ENTSO-E data), a couple of hours behind; asked twice, and the last reading (up to 6 h old) is reused when it does not answer | `src/worker.ts` |
| Wind and sun layers | Open-Meteo, hourly, a grid of about 100 points | browser, when a layer is on |
| Exchange rates | ECB reference rates via frankfurter.dev | browser |
| Outages | Nord Pool REMIT UMM (`ummapi.nordpoolgroup.com/messages`) | `src/worker.ts`, kept 10 min |
| Reservoirs NO1–NO5 | NVE magasinstatistikk (`biapi.nve.no`) | browser, weekly |
| Weather | Open-Meteo, one place per zone | browser |
| Taxes, levies, VAT | `src/data/tariffs.ts`, each with source and date | bundled |
| Zone borders | entsoe-py (MIT), simplified with mapshaper | bundled |

All the browser sources were checked to allow requests from `https://www.nassau.se`. Nord Pool
UMM, Elering, Statnett and Energy-Charts send no CORS headers, which is why they go through the
worker (`src/server/api.ts`: `/api/umm`, `/api/prices`, `/api/flows`).

Flow signs: Statnett gives one figure per pair of areas, positive from its "out" area to its "in"
area. That was checked against the same service's country balances (Finland and Norway, 14 Dec
2026). Energy-Charts gives Germany's exchange per neighbour, negative when Germany exports.

Prices are the results of the single European day-ahead auction and are shown unchanged. In a
zone's own currency the app shows the local price the source publishes; in any other currency
it converts the EUR auction price at the ECB rate.

### Checked against a second publisher (14 Dec 2026)

| Zone | App's source | Second source | Daily mean, EUR/MWh |
| --- | --- | --- | --- |
| SE4 | elprisetjustnu.se | SMARD filter 258 | 247.01 = 247.01 |
| NO2 | hvakosterstrommen.no | SMARD filter 4997 | 201.12 vs 201.11 |
| DK1 | SMARD 252 | Energinet, Energi Data Service | 201.69 = 201.69 |
| DK2 | SMARD 253 | Energinet, Energi Data Service | 247.53 = 247.53 |
| DE-LU | SMARD 4169 | aWATTar | 200.34 = 200.34 |
| FI | Elering | Nord Pool data portal | 224.64 = 224.64 |
| PL | SMARD 257 | Nord Pool data portal | 366.33 = 366.33 |

## Power plants

`src/data/plants.json` is built by `tools/plants/build.py` from the open table
[powerplantmatching](https://github.com/PyPSA/powerplantmatching) (`powerplants.csv`, CC BY 4.0,
commit b56b431 of 11 Dec 2026). That table merges ENTSO-E's unit list for 2025, Global Energy
Monitor's trackers (2026 editions), the German Marktstammdatenregister, the JRC hydro database,
Beyond Fossil Fuels and older inventories.

```bash
git clone --depth 1 https://github.com/PyPSA/powerplantmatching /tmp/ppm
pip install pandas scipy shapely
python3 tools/plants/build.py /tmp/ppm/powerplants.csv "b56b431 (2026-12-11)"
```

What the script does:

- Keeps Sweden, Norway, Denmark, Finland, Germany, Luxembourg and Poland; leaves out batteries and
  heat storage, and the emergency generator sets that are registered as oil engines.
- Keeps a plant when it has no closing year (or one after 2026) and it either started by 2025, or
  is on ENTSO-E's 2025 unit list, or has no start year but is known from an older inventory. The
  table also holds plants under construction, which this leaves out.
- Joins units of one kind that stand within a few hundred metres into one site (Forsmark 1 to 3
  become Forsmark). Where a tracker lists a plant a second time without a register match, the
  duplicate is dropped.
- German wind and solar are registered unit by unit. Offshore turbines are added up by park name,
  onshore turbines and solar panels by distance (0.9 km and 0.6 km to the nearest neighbour).
- Shows sites of 100 MW and up, puts each in a bidding zone with the map's own zone shapes, and
  gives the Nordic, German and Polish names their letters back (`names.json`).
- Applies `corrections.json`: every entry names its source.

The table's closing years are wrong for some multi-unit coal plants (Opole, Turów and Połaniec
are marked closed; several German lignite sites still count closed blocks). Nuclear and coal were
therefore checked one site at a time and corrected where a source was found; gas, oil and biomass
are as the table has them. Capacities are mostly gross. This is the least certain data in the
app: it is a picture of what is installed, as of the end of 2025.

Wind and solar parks also carry the ground they cover. For German parks it is the hull round the
registered units; for the others it is a circle of the area estimated from the capacity, at the
median density of the German parks (13 MW per km2 onshore, 7 offshore) or 80 MW per km2 for solar.
On the map this true extent lies under a soft field whose size follows the capacity, because most
parks are smaller than their own symbol until the closest zooms.

Colours (`--fam-*` in `styles.css`): turquoise for coal, a muted teal for other thermal plants,
the darker blue for nuclear and hydro, the light blue for wind and sun. Each pair was checked for
colour-vision deficiency and for plain difference on both page surfaces; the muted teal and the
spread in lightness are by choice. The symbol in each box and the names carry the kind as well.

## What a household pays

`src/lib/consumer.ts` adds, per interval: supplier mark-up, grid fee, the national taxes and
levies, VAT on all of it, and for Norway strømstøtte (90% of the hourly price above 77 øre) or
Norgespris. Statutory rates live in `src/data/tariffs.ts` with `from` dates, a `status`
(`decided` or `proposed`) and `verifiedThrough`. After that date the app keeps the last rate and
flags the line as not verified, so **update the file each December**. Open items for 2027 when
this was written: Sweden's energy tax (36.0 öre in 2026; no 2027 rate published), Norway's
elavgift and Norgespris (budget proposals), Germany's Stromsteuer cut (awaiting the Bundesrat),
Poland's cogeneration levy (rises in 2027, new rate not entered).

Finland and Poland: Finland's electricity tax and VAT are entered; its grid default is one
company's price list as an example. Poland has the excise duty and the three per-kWh levies; the
capacity fee is a fixed monthly charge and is left out, and no grid default is entered. Most
Polish households are on a regulated tariff rather than spot prices, which the app says.

The grid fee and the supplier mark-up are not national figures. The grid default is a published
average (an example for Denmark, where the tariff varies by hour) and the mark-up starts at 0;
both are fields the visitor can overwrite, stored in their browser.

## Not included

- No price forecast of its own. Forward-looking content is what is published: tomorrow's
  prices, announced outages up to three years ahead, reservoir levels, weather.
- German and Polish plant outages (on ENTSO-E, not on Nord Pool UMM) and Swedish and Finnish
  reservoir levels per zone. They need an ENTSO-E API token, which is free on request; with one
  they can be added as another route in `src/server/api.ts`.
- Germany's and Poland's land borders to the continent (NL, BE, FR, CH, AT, CZ, SK, UA), flows between
  zones inside one country (Statnett's feed has them), interconnector outages, and measured wind and
  solar generation: the wind and sun layers are weather forecasts.
- Futures prices (Nasdaq, EEX): licensed data.
- Luxembourg's own taxes; the DE-LU breakdown is Germany's.

## Things to know

- Terms of use: elprisetjustnu.se and hvakosterstrommen.no ask for a visible link (in the
  footer). Open-Meteo's free tier is for non-commercial use. Nord Pool's terms for
  redistributing UMM data should be read before the page is promoted widely.
- The Swedish zone borders in the map source were redrawn by hand and are approximate.
  Bornholm was added to DK2 from Natural Earth. Interconnector routes are schematic lines between the
  landing points.
- The colour scale ends at the 97th percentile when a few prices are far above the rest (shown
  as "700+"), so one zone's price spike does not flatten the others.
- Flows always show the present, whatever time the slider is on; the wind and sun layers follow
  the slider.
- An arrow on a link with a flow changes size slowly, to show that it is live; with reduced motion
  set in the system it stands still.
- The plant layer shows installed capacity, not output. Measured output per plant, and outages
  marked on the plants, would need ENTSO-E's API.
- A plant close to a zone border can land in the neighbouring zone, because the map's zone shapes
  are simplified.
- The worker keeps each answer in memory for ten minutes, so UMM is asked about once per zone in that time.

## Code map

- `src/data/zones.ts`, `src/data/tariffs.ts`, `src/data/zones.geo.json`: zones, rates, map
- `src/data/links.ts`: the interconnectors; `src/lib/flows.ts`: their live flows
- `src/data/plants.json`, `tools/plants/`: the power plants and the script that builds them
- `src/data/context.geo.json`, `tools/basemap/`: the neighbouring countries drawn in grey (Natural Earth,
  public domain), for bearings only
- `src/lib/plants.ts`: families, zone totals and what is drawn at each zoom step;
  `src/components/PlantLayer.tsx`, `Producers.tsx`: the map layer and the panel tab
- `src/components/Splitter.tsx`: the draggable edge between map and panel
- `src/lib/geo.ts`: projection, link routes and the weather grid
- `src/lib/prices.ts`: the three price sources; `src/lib/fx.ts`: exchange rates
- `src/lib/consumer.ts`: price build-up; `src/lib/model.ts`: what each view shows
- `src/lib/umm.ts`: outage messages to events and daily totals; `src/server/api.ts` and
  `src/worker.ts`: the `/api/*` routes
- `src/lib/outlook.ts`: outages client, reservoirs, weather
- `src/components/`: map, legend, time bar, zone panel (price, breakdown, outages, outlook)
- `src/base.css` and `src/header.css`: Nassau tokens, components and the shared app header,
  copied from Voyager Earth; `src/styles.css`: this app. Light/dark follows nassau.se through `localStorage["dark-mode"]`.
