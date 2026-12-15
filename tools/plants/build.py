"""Builds src/data/plants.json from the powerplantmatching table.

    python3 tools/plants/build.py /path/to/powerplants.csv

Source: PyPSA powerplantmatching, powerplants.csv (CC BY 4.0), which merges ENTSO-E, Global Energy
Monitor, the German Marktstammdatenregister, the JRC hydro database, Beyond Fossil Fuels and others.
What this script does with it is written in the "Power plants" section of the README.
"""
import json, math, re, sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from shapely.geometry import MultiPoint, Point, shape
from shapely.ops import nearest_points

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
YEAR = 2026
MIN_MW = 100
SOLAR_MW_PER_KM2 = 80

COUNTRY = {"Sweden": "SE", "Norway": "NO", "Denmark": "DK", "Finland": "FI", "Germany": "DE", "Poland": "PL", "Luxembourg": "LU"}
# zone prefixes a plant of each country may be put in
ZONES_OF = {"SE": ["SE1", "SE2", "SE3", "SE4"], "NO": ["NO1", "NO2", "NO3", "NO4", "NO5"], "DK": ["DK1", "DK2"], "FI": ["FI"], "DE": ["DE-LU"], "LU": ["DE-LU"], "PL": ["PL"]}
KIND = {"Hard Coal": "coal", "Lignite": "lignite", "Natural Gas": "gas", "Oil": "oil", "Solid Biomass": "bio", "Biogas": "bio",
        "Waste": "waste", "Other": "other", "Geothermal": "other", "Nuclear": "nuclear", "Hydro": "hydro", "Wind": "wind", "Solar": "sun"}
SKIP = {"Battery", "Heat Storage", "Hydrogen Storage"}
STRONG = {"ENTSOE", "MASTR", "OPSD", "JRC", "GHR"}


def sources(s):
    return set(re.findall(r"'([A-Z]+)':", str(s)))


def km(lat1, lon1, lat2, lon2):
    x = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
    y = math.radians(lat2 - lat1)
    return 6371 * math.hypot(x, y)


def xy(lat, lon):
    """Local metric coordinates in km, good enough for neighbour search inside one country."""
    lat = np.asarray(lat, float); lon = np.asarray(lon, float)
    return np.c_[np.radians(lon) * 6371 * np.cos(np.radians(lat)), np.radians(lat) * 6371]


def components(points, eps):
    """Labels of the connected groups of points closer than eps (km) to a neighbour."""
    tree = cKDTree(points)
    parent = np.arange(len(points))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b in tree.query_pairs(eps):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    return np.array([find(i) for i in range(len(points))])


GENERIC = re.compile(r"^(wea|wka|ge|nc|pv|windpark|wp|windenergieanlage|windkraftanlage|solarpark|anlage|enercon|vestas|nordex)\b", re.I)


def best_name(names):
    c = Counter(n for n in names if isinstance(n, str) and len(n) > 3 and not GENERIC.match(n.strip()))
    return c.most_common(1)[0][0] if c else None


def load(csv):
    df = pd.read_csv(csv, low_memory=False)
    df = df[df.Country.isin(COUNTRY) & ~df.Fueltype.isin(SKIP) & df.lat.notna() & df.lon.notna() & df.Capacity.notna()].copy()
    df["src"] = df.projectID.map(sources)
    df["cc"] = df.Country.map(COUNTRY)
    df["kind"] = df.Fueltype.map(KIND)
    return df


OLD = {"OPSD", "GPD", "GEO", "JRC", "GHR", "BEYONDCOAL", "EESI"}
BACKUP = re.compile(r"\b(nea|notstrom\w*|netzersatz\w*|generator|gen|agg|usv)\b", re.I)


def active(df):
    """In operation at the end of 2025.

    The table also holds plants under construction and planned ones, with their expected first year or none.
    A plant is kept when it has no closing year (or a later one) and either started by 2025, or is on
    ENTSO-E's unit list for 2025, or has no start year but is known from one of the older inventories.
    """
    open_ = df.DateOut.isna() | (df.DateOut > YEAR)
    entsoe = df.src.map(lambda x: "ENTSOE" in x)
    known = df.DateIn.isna() & df.src.map(lambda x: bool(x & OLD))
    df = df[open_ & ((df.DateIn <= YEAR - 1) | entsoe | known)]
    # Emergency generator sets of data centres and factories are registered as oil engines; they are not power plants.
    backup = (df.Fueltype == "Oil") & ((df.Technology == "Combustion Engine") | df.Name.map(lambda n: bool(BACKUP.search(str(n)))))
    return df[~backup].copy()


COMPANY = re.compile(r"\b(gmbh|mbh|co|kg|ug|ag|eg|gbr|windpark|burgerwindpark|buergerwindpark|bwp|wp|wka|wea|uw|repowering|onshore|erste|zweite|dritte|vierte|drei|zwei|nr|ba|"
                     r"energie|wind|windtaler|umweltgerechte|uge|wikom|mlk|westfalenwind|pva|pv|solarpark|photovoltaikkraftwerk|trafo|tg|eeg|kwp|feld|ase|silux|park|grune|halle)\b", re.I)


def place(names):
    """A place name out of the register names of the units, when one is left after company words are taken away."""
    c = Counter()
    for n in names:
        if isinstance(n, str):
            t = re.sub(r"\s+", " ", COMPANY.sub(" ", n)).strip()
            if len(t) > 3 and not re.search(r"\d", t):
                c[t] += 1
    return c.most_common(1)[0][0] if c else None


def group_units(df, eps, kind, tech=None, by_name=False, margin=0.25):
    """Turbines or panels registered one by one (German register): joined into parks by distance.

    Offshore parks stand next to each other, so there the registered park name keeps them apart.
    """
    pts = xy(df.lat.values, df.lon.values)
    lab = components(pts, eps)
    keys = [df.Name.fillna("").values, lab] if by_name else [lab]
    out = []
    for _, g in df.groupby(keys):
        mw = g.Capacity.sum()
        w = g.Capacity.values
        hull, km2 = outline(g.lat.values, g.lon.values, margin)
        out.append(dict(name=(g.Name.iloc[0] if by_name else place(g.Name)), kind=kind, mw=float(mw), lat=float(np.average(g.lat, weights=w)), lon=float(np.average(g.lon, weights=w)),
                        cc="DE", n=int(len(g)), year=int(g.DateIn.max()) if g.DateIn.notna().any() else None, first=int(g.DateIn.min()) if g.DateIn.notna().any() else None,
                        tech=tech, src={"MASTR"}, grouped=True, hull=hull, km2=km2))
    return out


def outline(lats, lons, margin):
    """The ground a park covers: the hull round its registered units, with a margin of about half the spacing between them.

    Returns the outline as [lon, lat] points and its area in km2, or (None, None) for fewer than three units.
    """
    if len(lats) < 3:
        return None, None
    lat0, lon0 = float(np.mean(lats)), float(np.mean(lons))
    kx, ky = 111.32 * math.cos(math.radians(lat0)), 110.57
    pts = MultiPoint([((lo - lon0) * kx, (la - lat0) * ky) for la, lo in zip(lats, lons)])
    shape_km = pts.convex_hull.buffer(margin).simplify(margin / 3)
    if shape_km.is_empty or shape_km.geom_type != "Polygon":
        return None, None
    ring = [[round(lon0 + x / kx, 3), round(lat0 + y / ky, 3)] for x, y in shape_km.exterior.coords]
    return ring, round(shape_km.area, 1)


def sites(df):
    """Units and phases of one plant (same kind, a few hundred metres apart) become one site."""
    out = []
    for kind, g in df.groupby("kind"):
        eps = {"nuclear": 1.0, "wind": 0.01, "sun": 0.01, "hydro": 0.3}.get(kind, 0.6)
        lab = components(xy(g.lat.values, g.lon.values), eps)
        for _, s in g.groupby(lab):
            s = s.sort_values("Capacity", ascending=False)
            # The same plant listed twice by trackers that were not matched to the register entry.
            if len(s) > 1 and kind not in ("nuclear", "hydro"):
                strong = s[s.src.map(lambda x: bool(x & STRONG))]
                if len(strong):
                    s = strong
                else:
                    s = s.iloc[:1]
            mw = float(s.Capacity.sum())
            top = s.iloc[0]
            name = top.Name
            if kind == "nuclear":
                name = re.sub(r"\s*\d+$", "", name)
            techs = [t for t in s.Technology.dropna().unique()]
            out.append(dict(name=name, kind=kind, mw=mw, lat=float(top.lat), lon=float(top.lon), cc=top.cc, n=int(len(s)),
                            year=int(s.DateIn.max()) if s.DateIn.notna().any() else None, first=int(s.DateIn.min()) if s.DateIn.notna().any() else None,
                            tech=techs[0] if techs else None, chp=bool((s.Set == "CHP").any()), out=int(s.DateOut.max()) if s.DateOut.notna().all() else None,
                            src=set().union(*s.src), grouped=False, names=list(s.Name)))
    return out


SUFFIX = re.compile(r"\s+(Offshore Wind Farm|Wind Farm|Solar Farm|Solar|Phase|Chp|Timepoint)$")
FAMILY = {"coal": "coal", "lignite": "coal", "gas": "thermal", "oil": "thermal", "bio": "thermal", "waste": "thermal", "other": "thermal",
          "nuclear": "firm", "hydro": "firm", "wind": "weather", "sun": "weather"}


def nice(name, names):
    if not name:
        return None
    base = SUFFIX.sub("", name.strip())
    for key in (name.strip(), base):
        if key in names:
            return names[key]
    return base


def zone_of(p, zones):
    pt = Point(p["lon"], p["lat"])
    allowed = [z for z in ZONES_OF[p["cc"]] if z in zones]
    for z in allowed:
        if zones[z].contains(pt):
            return z
    # Offshore parks and plants on the simplified coastline: the nearest zone of the same country.
    best = min(allowed, key=lambda z: zones[z].distance(pt))
    return best if zones[best].distance(pt) < 2.5 else None


def main(csv):
    fix = json.load(open(HERE / "corrections.json"))
    names = json.load(open(HERE / "names.json"))
    raw = load(csv)
    df = active(raw)
    de_wind = df[(df.cc == "DE") & (df.kind == "wind")]
    de_sun = df[(df.cc == "DE") & (df.kind == "sun")]
    rest = df[~df.index.isin(de_wind.index) & ~df.index.isin(de_sun.index)]
    plants = sites(rest[rest.Capacity >= 5])
    plants += group_units(de_wind[de_wind.Technology == "Offshore"], 6.0, "wind", "Offshore", by_name=True, margin=0.5)
    plants += group_units(de_wind[de_wind.Technology != "Offshore"], 0.9, "wind", "Onshore")
    plants += group_units(de_sun, 0.6, "sun", "PV")

    def find(match, kind):
        return [p for p in plants if p["kind"] == kind and (p["name"] == match or match in p.get("names", []))]

    for d in fix["drop"]:
        hit = find(d["match"], d["kind"])
        assert hit, ("drop: not found", d)
        for p in hit:
            plants.remove(p)
    for c in fix["set"]:
        hit = find(c["match"], c["kind"])
        assert len(hit) == 1, ("set: expected one", c, [h["name"] for h in hit])
        hit[0].update(mw=float(c["mw"]), fixed=True, **({"n": c["units"]} if "units" in c else {}))
    for a in fix["add"]:
        src = raw[(raw.Name == a["from"]) & (raw.kind == a["kind"])]
        assert len(src) == 1, ("add: expected one row", a, len(src))
        r = src.iloc[0]
        plants.append(dict(name=r.Name, kind=a["kind"], mw=float(a["mw"]), lat=float(r.lat), lon=float(r.lon), cc=r.cc, n=1,
                           year=None, first=int(r.DateIn) if pd.notna(r.DateIn) else None, tech=None, chp=False, out=None, src=r.src, grouped=False, fixed=True))

    # How much ground a park takes, measured on the German parks whose units are registered one by one.
    # The medians stand in for the parks elsewhere, where only a point and a capacity are known.
    def density(rows):
        v = sorted(r["mw"] / r["km2"] for r in rows if r.get("km2") and r["n"] >= 12 and r["mw"] >= MIN_MW)
        return v[len(v) // 2] if v else None
    grouped = [p for p in plants if p.get("grouped")]
    dens = {"onshore": density([p for p in grouped if p["kind"] == "wind" and p["tech"] != "Offshore"]),
            "offshore": density([p for p in grouped if p["kind"] == "wind" and p["tech"] == "Offshore"])}
    print("MW per km2 on German parks:", {k: round(v, 1) for k, v in dens.items()})
    for p in plants:
        if p["kind"] not in ("wind", "sun") or p.get("hull"):
            continue
        # Solar: about 1.25 hectares per MW for ground-mounted parks, a common planning figure.
        per_km2 = SOLAR_MW_PER_KM2 if p["kind"] == "sun" else dens["offshore" if p.get("tech") == "Offshore" else "onshore"]
        p["radius"] = round(math.sqrt(p["mw"] / per_km2 / math.pi), 2)

    zones = {re.sub(r"^(SE|NO|DK)_", r"\1", f["properties"]["zoneName"]).replace("DE_LU", "DE-LU"): shape(f["geometry"]).buffer(0) for f in json.load(open(ROOT / "src/data/zones.geo.json"))["features"]}
    out, lost = [], []
    for p in plants:
        if p["mw"] < MIN_MW:
            continue
        z = zone_of(p, zones)
        if not z:
            lost.append(p)
            continue
        name = nice(p["name"], names)
        out.append(dict(p, zone=z, label=name))
    out.sort(key=lambda p: (-p["mw"], p["label"] or ""))
    return out, lost


def compact(p, i):
    """[id, name, kind, MW, lat, lon, zone, units, first year, flags, area?]  flags: o offshore, p pumped storage, h heat and power, g grouped from single units, c corrected by hand"""
    flags = ("o" if p.get("tech") == "Offshore" else "") + ("p" if p.get("tech") == "Pumped Storage" else "") + ("h" if p.get("chp") else "") + ("g" if p.get("grouped") else "") + ("c" if p.get("fixed") else "")
    row = [i, p["label"], p["kind"], round(p["mw"]), round(p["lat"], 3), round(p["lon"], 3), p["zone"], p["n"], p.get("first"), flags]
    # Wind and solar only: the park's outline from the register, or else the radius in km of a circle of its estimated area.
    if p.get("hull"):
        row.append(p["hull"])
    elif p.get("radius"):
        row.append(p["radius"])
    return row


if __name__ == "__main__":
    ps, lost = main(sys.argv[1])
    data = {
        "source": "powerplantmatching (PyPSA), powerplants.csv, CC BY 4.0",
        "version": sys.argv[2] if len(sys.argv) > 2 else "",
        "asOf": f"{YEAR - 1}-12-31",
        "minMW": MIN_MW,
        "fields": ["id", "name", "kind", "mw", "lat", "lon", "zone", "units", "since", "flags", "area"],
        "plants": [compact(p, i) for i, p in enumerate(ps)],
    }
    (ROOT / "src/data/plants.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(len(ps), "plants;", Counter(p["kind"] for p in ps))
    print("outside the map:", [(p["name"], p["cc"], round(p["mw"])) for p in lost])
    by = defaultdict(lambda: defaultdict(float))
    for p in ps:
        by[p["zone"]][FAMILY[p["kind"]]] += p["mw"] / 1000
    for z in sorted(by):
        print(z, {k: round(v, 1) for k, v in by[z].items()})
    import pickle
    pickle.dump(ps, open("/tmp/sites.pkl", "wb"))
