"""Builds src/data/context.geo.json: the countries round the bidding zones, drawn in grey for bearings.

    npm install world-atlas@2 mapshaper
    npx mapshaper node_modules/world-atlas/countries-50m.json -target countries -o format=geojson /tmp/all.json
    python3 tools/basemap/build.py cut /tmp/all.json /tmp/cut.json
    npx mapshaper /tmp/cut.json -simplify 22% keep-shapes -filter-islands min-area=60km2 remove-empty \
        -o precision=0.01 format=geojson /tmp/simple.json
    python3 tools/basemap/build.py finish /tmp/simple.json src/data/context.geo.json

Source: Natural Earth 1:50m admin-0 countries (public domain), from the npm package world-atlas 2.0.2.
"""
import json, sys
from shapely import transform
from shapely.geometry import box, mapping, shape

AREA = box(-35, 40, 62, 82)  # well outside what the map shows; the edges are faded out long before
# Covered by the bidding zones (their own outlines are drawn instead), or outside the picture.
SKIP = {"Sweden", "Norway", "Finland", "Germany", "Luxembourg", "Poland", "Denmark", "Åland", "Greenland",
        "Kazakhstan", "Turkmenistan", "Uzbekistan", "Armenia", "Azerbaijan", "Georgia", "Turkey", "Greece", "Portugal", "Spain",
        "Vatican", "San Marino", "Monaco", "Andorra", "Jersey", "Guernsey", "Iran", "Iraq", "Syria", "Cyprus", "N. Cyprus", "Malta",
        "Morocco", "Algeria", "Tunisia"}


def unwrap(coords):
    out = coords.copy()
    out[out[:, 0] < -100, 0] += 360
    return out


def cut(src, dst):
    out = []
    for f in json.load(open(src))["features"]:
        name = f["properties"]["name"]
        if name in SKIP or not f["geometry"]:
            continue
        g = shape(f["geometry"])
        if name == "Russia":
            # The source stores Russia across the date line, with its far-eastern tip at negative longitudes.
            # Cut as it is, that leaves bands right across the map. Moved east by 360° the outline is whole.
            g = transform(g, unwrap)
        g = g.buffer(0).intersection(AREA)
        if not g.is_empty:
            out.append({"type": "Feature", "properties": {"name": name}, "geometry": mapping(g)})
    json.dump({"type": "FeatureCollection", "features": out}, open(dst, "w"))
    print(len(out), "countries")


def parts(geometry):
    return geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]


def finish(src, dst):
    feats = {f["properties"]["name"]: f for f in json.load(open(src))["features"] if f["geometry"]}
    # Natural Earth draws Crimea with Russia (it maps who controls an area). It is shown here with Ukraine.
    crimea = [c for c in parts(feats["Russia"]["geometry"]) if shape({"type": "Polygon", "coordinates": c}).within(box(32, 44, 37, 46.6))]
    assert len(crimea) == 1, len(crimea)
    feats["Russia"]["geometry"] = {"type": "MultiPolygon", "coordinates": [c for c in parts(feats["Russia"]["geometry"]) if c not in crimea]}
    feats["Ukraine"]["geometry"] = {"type": "MultiPolygon", "coordinates": parts(feats["Ukraine"]["geometry"]) + crimea}
    json.dump({"type": "FeatureCollection", "features": list(feats.values())}, open(dst, "w"), separators=(",", ":"), ensure_ascii=False)
    print(len(feats), "countries written")


if __name__ == "__main__":
    {"cut": cut, "finish": finish}[sys.argv[1]](sys.argv[2], sys.argv[3])
