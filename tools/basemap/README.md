# The neighbouring countries (`src/data/context.geo.json`)

Natural Earth 1:50m countries (public domain), from the npm package `world-atlas` 2.0.2: cut to the
map's surroundings, without the countries the bidding zones cover, and simplified. The steps are at
the top of `build.py`. Two things are done on purpose:

- Russia is stored across the date line in the source. It is moved to one side before cutting;
  otherwise the cut leaves bands across the whole map.
- Crimea, which the source draws with Russia, is shown with Ukraine.

Bornholm, which the bidding-zone file lacks, was taken from the same source and added to DK2 in
`src/data/zones.geo.json`.
