# PowerMap

Live electricity prices for the twelve bidding zones of Sweden, Norway, Denmark and
Germany–Luxembourg on one map, as a page on nassau.se. Switch between the spot price and what a
household pays, see what the price is made of, and for each zone the announced plant outages,
reservoir levels and a 16-day weather outlook.

Repository: `Olisil/powermap`. The header is the shared one of the Nassau apps (`HeaderNav`,
support panel and their styles are copied from `voyager_earth`). The logo in it is a
placeholder, a bolt on the signal-green tile plus the name in the heading face; replace
`AppMark` and `.app-wordmark` in `src/App.tsx` with a logo file like the other apps have, and
regenerate the icons in `public/` and `index.html` from it.

## Run locally

    npm install
    npm run dev        # http://localhost:5173
    npm test           # 28 tests on the parsers, the price build-up and the outage logic

Node 22+. The dev server answers `/api/umm` with the same code as the production worker.

## Deploy as a page under nassau.se (Webflow Cloud)

Same setup as the other Nassau apps (plain Vite + React, `webflow.json` pins `vite`), plus one
server file: `src/worker.ts`. Webflow Cloud picks it up on its own and runs it on Cloudflare
Workers. Don't set `base` in `vite.config.ts`.

1. The code lives in `Olisil/powermap` (contents at the repository root).
2. nassau.se site settings > Webflow Cloud > create a project from the repository, mount path
   `/powermap`.
3. Publish the site. Every push to the branch redeploys.
4. Open `/powermap/api/umm?zone=SE3`: it should answer JSON. If it answers the app's HTML, the
   worker is not running and the Outages tab says so.

No secrets or environment variables are needed. The version in the footer comes from
`package.json` (`0.1.0` shows as 0.1).

## Where the numbers come from

| What | Source | How |
| --- | --- | --- |
| Day-ahead prices SE1–SE4 | elprisetjustnu.se | browser, 15-minute |
| Day-ahead prices NO1–NO5 | hvakosterstrommen.no | browser, hourly |
| Day-ahead prices DK1, DK2, DE-LU | Bundesnetzagentur, SMARD.de (CC BY 4.0), filters 252, 253, 4169 | browser, 15-minute |
| Exchange rates | ECB reference rates via frankfurter.dev | browser |
| Outages | Nord Pool REMIT UMM (`ummapi.nordpoolgroup.com/messages`) | `src/worker.ts`, kept 10 min |
| Reservoirs NO1–NO5 | NVE magasinstatistikk (`biapi.nve.no`) | browser, weekly |
| Weather | Open-Meteo, one place per zone | browser |
| Taxes, levies, VAT | `src/data/tariffs.ts`, each with source and date | bundled |
| Zone borders | entsoe-py (MIT), simplified with mapshaper | bundled |

All the browser sources were checked to allow requests from `https://www.nassau.se`. Energi Data
Service, Energy-Charts and Nord Pool UMM do not send CORS headers, which is why UMM goes
through the worker and the other two are not used.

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

## What a household pays

`src/lib/consumer.ts` adds, per interval: supplier mark-up, grid fee, the national taxes and
levies, VAT on all of it, and for Norway strømstøtte (90% of the hourly price above 77 øre) or
Norgespris. Statutory rates live in `src/data/tariffs.ts` with `from` dates, a `status`
(`decided` or `proposed`) and `verifiedThrough`. After that date the app keeps the last rate and
flags the line as not verified, so **update the file each December**. Open items for 2027 when
this was written: Sweden's energy tax (36.0 öre in 2026; no 2027 rate published), Norway's
elavgift and Norgespris (budget proposals), Germany's Stromsteuer cut (awaiting the Bundesrat).

The grid fee and the supplier mark-up are not national figures. The grid default is a published
average (an example for Denmark, where the tariff varies by hour) and the mark-up starts at 0;
both are fields the visitor can overwrite, stored in their browser.

## Not included

- No price forecast of its own. Forward-looking content is what is published: tomorrow's
  prices, announced outages up to three years ahead, reservoir levels, weather.
- German plant outages (on EEX Transparency and ENTSO-E, not on Nord Pool UMM) and Swedish
  reservoir levels per zone (ENTSO-E). Both need an ENTSO-E API token, which is free on
  request; with one they can be added as another route in `src/server/api.ts`.
- Futures prices (Nasdaq, EEX): licensed data.
- Luxembourg's own taxes; the DE-LU breakdown is Germany's.

## Things to know

- Terms of use: elprisetjustnu.se and hvakosterstrommen.no ask for a visible link (in the
  footer). Open-Meteo's free tier is for non-commercial use. Nord Pool's terms for
  redistributing UMM data should be read before the page is promoted widely.
- The Swedish zone borders in the map source were redrawn by hand and are approximate.
  Bornholm is missing.
- The worker keeps each answer in memory for ten minutes, so UMM is asked about once per zone in that time.

## Code map

- `src/data/zones.ts`, `src/data/tariffs.ts`, `src/data/zones.geo.json`: zones, rates, map
- `src/lib/prices.ts`: the three price sources; `src/lib/fx.ts`: exchange rates
- `src/lib/consumer.ts`: price build-up; `src/lib/model.ts`: what each view shows
- `src/lib/umm.ts`: outage messages to events and daily totals; `src/server/api.ts` and
  `src/worker.ts`: the `/api/umm` route
- `src/lib/outlook.ts`: outages client, reservoirs, weather
- `src/components/`: map, legend, time bar, zone panel (price, breakdown, outages, outlook)
- `src/base.css` and `src/header.css`: Nassau tokens, components and the shared app header,
  copied from Voyager Earth; `src/styles.css`: this app. Light/dark follows nassau.se through `localStorage["dark-mode"]`.
