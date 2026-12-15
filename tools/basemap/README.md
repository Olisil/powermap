# The neighbouring countries (`src/data/context.geo.json`)

Natural Earth 1:50m countries (public domain), taken from the npm package `world-atlas` 2.0.2.
Cut to the map's area, without the seven countries the bidding zones cover, simplified:

```bash
npm install world-atlas@2 mapshaper
npx mapshaper node_modules/world-atlas/countries-50m.json -target countries \
  -clip bbox=-16,42,48,75 \
  -filter '["Sweden","Norway","Denmark","Finland","Germany","Luxembourg","Poland","Åland"].indexOf(name) < 0' \
  -simplify 28% keep-shapes -filter-islands min-area=40km2 remove-empty -filter-fields name \
  -o precision=0.01 format=geojson src/data/context.geo.json
```
