"""Make map-data.js: coastlines, borders, rivers, lakes and towns for the family map.

Data: Natural Earth (public domain), https://github.com/nvkelso/natural-earth-vector, folder geojson.
Run:  python3 make_map.py <folder with the ne_*.json files>
Units: Web Mercator with 100 units per degree of longitude, y down; paths are delta coded in tenths.
"""
import json, math, sys
from pathlib import Path

SRC = Path(sys.argv[1])
EUROPE = {"DEU", "AUT", "CHE", "POL", "CZE", "NLD", "BEL", "LUX", "FRA", "DNK", "LTU", "LVA", "EST", "ITA", "SVN",
          "HRV", "HUN", "SVK", "LIE", "BLR"}


def xy(lon, lat):
    lat = max(-60, min(83, lat))
    return lon * 100, -100 * math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))


def simplify(p, tol):
    """Douglas-Peucker, without recursion"""
    if len(p) < 3: return p
    keep, stack = {0, len(p) - 1}, [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = p[a], p[b]
        dx, dy = x2 - x1, y2 - y1
        n, best, at = math.hypot(dx, dy), 0, None
        for i in range(a + 1, b):
            x, y = p[i]
            d = abs(dy * (x - x1) - dx * (y - y1)) / n if n else math.hypot(x - x1, y - y1)
            if d > best: best, at = d, i
        if at and best > tol:
            keep.add(at); stack += [(a, at), (at, b)]
    return [p[i] for i in sorted(keep)]


def path(points, tol, close=False, least=0):
    pts = [xy(*q[:2]) for q in points]
    if close and max(max(a[i] for a in pts) - min(a[i] for a in pts) for i in (0, 1)) < least: return ""
    if close and len(pts) > 6:                       # split rings, so that the ends are far apart
        m = len(pts) // 2
        pts = simplify(pts[:m + 1], tol)[:-1] + simplify(pts[m:], tol)
    else: pts = simplify(pts, tol)
    ints = [(round(x * 10), round(y * 10)) for x, y in pts]
    out, last = f"M{ints[0][0]} {ints[0][1]}l", ints[0]
    steps = []
    for q in ints[1:]:
        if q != last: steps.append(f"{q[0] - last[0]} {q[1] - last[1]}".replace(" -", "-")); last = q
    if len(steps) < (3 if close else 1): return ""
    return out + " ".join(steps).replace(" -", "-") + ("z" if close else "")


def load(name): return json.loads((SRC / f"{name}.json").read_text())["features"]
def polys(g): return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []
def lines(g): return [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
def near(points): return any(3 < q[0] < 27 and 45 < q[1] < 57 for q in points)
def prop(f, *keys): return next((f["properties"][k] for k in keys if f["properties"].get(k) is not None), None)


land = []
for name, europe in (("ne_10m_admin_0_countries", True), ("ne_50m_admin_0_countries", False)):
    for f in load(name):
        code = prop(f, "ADM0_A3", "adm0_a3")
        if code == "ATA" or (code in EUROPE) != europe: continue
        d = "".join(path(r, 1.1 if europe else 4, True, 4 if europe else 14) for p in polys(f["geometry"]) for r in p)
        if d: land.append(d)
states = "".join(path(r, 1.6, True, 6) for f in load("ne_10m_admin_1_states_provinces")
                 if prop(f, "adm0_a3") in ("DEU", "AUT") for p in polys(f["geometry"]) for r in p)
rivers = [["", 0], ["", 0]]
for f in load("ne_10m_rivers_lake_centerlines"):
    if not f["geometry"]: continue
    rank = prop(f, "scalerank") or 0
    for l in lines(f["geometry"]):
        if near(l): rivers[0 if rank <= 6 else 1][0] += path(l, 1.2)
        elif rank <= 3: rivers[0][0] += path(l, 6)
lakes = "".join(path(r, 1 if near(p[0]) else 5, True, 1.5 if near(p[0]) else 40) for f in load("ne_10m_lakes")
                for p in polys(f["geometry"]) for r in p[:1] if near(p[0]) or (prop(f, "scalerank") or 9) <= 2)
towns = []
for f in load("ne_10m_populated_places"):
    lon, lat = f["geometry"]["coordinates"][:2]
    rank = prop(f, "SCALERANK", "scalerank")
    if (near([(lon, lat)]) and rank <= 8) or rank <= 2:
        x, y = xy(lon, lat)
        towns.append([prop(f, "NAME_DE", "name_de") or prop(f, "NAME", "name"), round(x), round(y), rank])
towns.sort(key=lambda t: t[3])
data = {"land": land, "states": states, "rivers": [r[0] for r in rivers], "lakes": lakes, "towns": towns}
out = Path(__file__).parent.parent / "map-data.js"
out.write_text("// Natural Earth, public domain. Made by map/make_map.py.\nwindow.MAPDATA=" +
               json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('","', '",\n"') + ";\n", "utf-8")
print({k: len(json.dumps(v)) // 1024 for k, v in data.items()}, "KB;", len(towns), "towns")
