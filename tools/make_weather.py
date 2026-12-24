"""Look up the weather that was measured on the days the people of a family were born.

  python3 tools/make_weather.py <family.ged> <weather.json>

Then name the result in config.js as "weather". It reads NOAA's public archive of old weather stations (GHCN-Daily).
Only the numbers of whole stations go out, each with all its years: no name, no date and no place of the family.
Someone counts when the birth has a full, exact date and a place with coordinates, and when a station within
50 km was measuring that day. In much of Europe that starts between 1870 and 1890.
"""
import gzip, json, math, re, sys, tempfile, urllib.request
from pathlib import Path

URL = "https://noaa-ghcn-pds.s3.amazonaws.com/"
CACHE = Path(tempfile.gettempdir()) / "ghcn"
MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()
FAR = 50


def fetch(name):
    file = CACHE / name.replace("/", "_")
    if not file.exists():
        CACHE.mkdir(exist_ok=True)
        with urllib.request.urlopen(URL + name, timeout=300) as r: file.write_bytes(r.read())
    return file.read_bytes()


def births(text):
    """{id: (day as 18990131, lat, lon)} of everybody whose first birth entry is complete"""
    out = {}
    for record in re.split(r"\n(?=0 )", text.replace("\r\n", "\n")):
        who = re.match(r"0 @([^@]+)@ INDI", record)
        birth = who and re.search(r"^1 BIRT.*\n(?:[2-9] .*\n?)*", record, re.M)
        if not birth or re.search(r"^2 NOTE Probable", birth[0], re.M): continue
        date = re.search(r"^2 DATE (\d{1,2}) ([A-Z]{3}) (\d{4})\s*$", birth[0], re.M)
        lat, lon = (re.search(rf"^\d {tag} ([NSEW])([\d.]+)", birth[0], re.M) for tag in ("LATI", "LONG"))
        if date and lat and lon and date[2] in MONTHS:
            sign = lambda m: float(m[2]) * (-1 if m[1] in "SW" else 1)
            out[who[1]] = (f"{date[3]}{MONTHS.index(date[2]) + 1:02}{int(date[1]):02}", sign(lat), sign(lon))
    return out


def km(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    return 12742 * math.asin(math.sqrt(math.sin((c - a) / 2) ** 2 + math.cos(a) * math.cos(c) * math.sin((d - b) / 2) ** 2))


def main():
    people = births(Path(sys.argv[1]).read_text("utf-8-sig"))
    names = {l[:11]: re.sub(r"\s+", " ", l[41:71]).strip().title() for l in fetch("ghcnd-stations.txt").decode("latin1").splitlines()}
    stations = [(l[:11], float(l[12:20]), float(l[21:30]), int(l[36:40]), int(l[41:45])) for l in fetch("ghcnd-inventory.txt").decode("latin1").splitlines() if l[31:35] == "TMAX"]
    wanted = {}
    for who, (day, lat, lon) in people.items():
        near = sorted((km(lat, lon, s[1], s[2]), s[0]) for s in stations if s[3] <= int(day[:4]) <= s[4] and abs(s[1] - lat) < 1 and abs(s[2] - lon) < 2)
        wanted[who] = [(d, s) for d, s in near if d <= FAR][:3]
    days, found = {day for day, *_ in people.values()}, {}
    for s in sorted({s for near in wanted.values() for _, s in near}):
        print("reading", names.get(s, s))
        for line in gzip.decompress(fetch(f"csv.gz/by_station/{s}.csv.gz")).decode().splitlines():
            c = line.split(",")
            # the sixth field marks values that failed NOAA's own checks
            if c[1] in days and c[2] in ("TMAX", "TMIN", "PRCP", "SNWD") and not c[5]: found.setdefault((s, c[1]), {})[c[2]] = int(c[3])
    out = {}
    for who, (day, *_) in people.items():
        for d, s in wanted[who]:
            v = found.get((s, day), {})
            if "TMAX" not in v or "TMIN" not in v: continue
            out[who] = {"station": names.get(s, s), "km": round(d), "min": v["TMIN"] / 10, "max": v["TMAX"] / 10}
            if "PRCP" in v: out[who]["rain"] = v["PRCP"] / 10
            if v.get("SNWD"): out[who]["snow"] = round(v["SNWD"] / 10)
            break
    Path(sys.argv[2]).write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"{len(out)} of {len(people)} complete births have measured weather")


main()
