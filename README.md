# PowerMap

Live electricity prices for the fourteen bidding zones of Sweden, Norway, Denmark, Finland,
Germany–Luxembourg and Poland on one map, as a page on nassau.se. Switch between the spot price
and what a household pays, see what the price is made of, and for each zone the announced plant
outages, reservoir levels and a 16-day weather outlook. The map zooms and pans, and has layers
for the cross-border interconnectors with their live flow direction, wind and sun.

Repository: `Olisil/powermap`. The header is the shared one of the Nassau apps (`HeaderNav`,
support panel and their styles are copied from `voyager_earth`). The logo in it is a
placeholder, a bolt on the signal-green tile plus the name in the heading face; replace
`AppMark` and `.app-wordmark` in `src/App.tsx` with a logo file like the other apps have, and
regenerate the icons in `public/` and `index.html` from it.

## Run locally

    npm install
    npm run dev        # http://localhost:5173
    npm test           # 40 tests on the parsers, the price build-up, flows and the outage logic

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
`package.json` (`0.2.0` shows as 0.2).

## Where the numbers come from

| What | Source | How |
| --- | --- | --- |
| Day-ahead prices SE1–SE4 | elprisetjustnu.se | browser, 15-minute |
| Day-ahead prices NO1–NO5 | hvakosterstrommen.no | browser, hourly |
| Day-ahead prices DK1, DK2, DE-LU, PL | Bundesnetzagentur, SMARD.de (CC BY 4.0), filters 252, 253, 4169, 257 | browser, 15-minute |
| Day-ahead prices FI | Elering (`dashboard.elering.ee/api/nps/price`) | `src/worker.ts`, 15-minute |
| Flows, Nordic interconnectors | Statnett driftsdata (`PhysicalFlowMap/GetFlow`) | `src/worker.ts`, kept 2 min |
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
- Interconnectors to countries outside the map (NL, GB, the Baltics and others), interconnector
  outages, and measured wind and solar generation: the wind and sun layers are weather
  forecasts.
- Futures prices (Nasdaq, EEX): licensed data.
- Luxembourg's own taxes; the DE-LU breakdown is Germany's.

## Things to know

- Terms of use: elprisetjustnu.se and hvakosterstrommen.no ask for a visible link (in the
  footer). Open-Meteo's free tier is for non-commercial use. Nord Pool's terms for
  redistributing UMM data should be read before the page is promoted widely.
- The Swedish zone borders in the map source were redrawn by hand and are approximate.
  Bornholm is missing. Interconnector routes are schematic lines between the landing points.
- The colour scale ends at the 97th percentile when a few prices are far above the rest (shown
  as "700+"), so one zone's price spike does not flatten the others.
- Flows always show the present, whatever time the slider is on; the wind and sun layers follow
  the slider.
- The worker keeps each answer in memory for ten minutes, so UMM is asked about once per zone in that time.

## Code map

- `src/data/zones.ts`, `src/data/tariffs.ts`, `src/data/zones.geo.json`: zones, rates, map
- `src/data/links.ts`: the interconnectors; `src/lib/flows.ts`: their live flows
- `src/lib/geo.ts`: projection, link routes and the weather grid
- `src/lib/prices.ts`: the three price sources; `src/lib/fx.ts`: exchange rates
- `src/lib/consumer.ts`: price build-up; `src/lib/model.ts`: what each view shows
- `src/lib/umm.ts`: outage messages to events and daily totals; `src/server/api.ts` and
  `src/worker.ts`: the `/api/*` routes
- `src/lib/outlook.ts`: outages client, reservoirs, weather
- `src/components/`: map, legend, time bar, zone panel (price, breakdown, outages, outlook)
- `src/base.css` and `src/header.css`: Nassau tokens, components and the shared app header,
  copied from Voyager Earth; `src/styles.css`: this app. Light/dark follows nassau.se through `localStorage["dark-mode"]`.
