"""Write the invented sample family into sample/: a GEDCOM file, research notes and drawn record pages.

Run from anywhere:  python3 tools/make_sample.py
Every person, date, source and record here is made up. The result is always the same, and tools/check.py
runs this again before each publish, so nothing but this invented family can end up in sample/.
"""
import json, random, sys
from pathlib import Path

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent.parent / "sample"
R = random.Random(41)
MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()
PLACES = {"Flensburg": (54.7819, 9.4367, "Germany"), "Husum": (54.4769, 9.0511, "Germany"), "Bremen": (53.0793, 8.8017, "Germany"),
          "Groningen": (53.2194, 6.5665, "Netherlands"), "Aarhus": (56.1629, 10.2039, "Denmark"), "Odense": (55.4038, 10.4024, "Denmark"),
          "Göteborg": (57.7089, 11.9746, "Sweden"), "Bergen": (60.3913, 5.3221, "Norway"), "Boston": (42.3601, -71.0589, "United States")}
HOME = {"Halvorsen": "Bergen", "Brinkhus": "Bremen", "Tidemand": "Aarhus", "Oltmers": "Husum", "Veenstra": "Groningen", "Lindqvist": "Göteborg",
        "Rasmussen": "Odense", "Petersen": "Flensburg", "Nygaard": "Aarhus", "Dijkhuis": "Groningen", "Solberg": "Bergen", "Ekdahl": "Göteborg",
        "Hinrichsen": "Husum", "Mortensen": "Odense", "Wiebking": "Bremen", "Boysen": "Flensburg"}
MEN = "Joris Sören Lasse Henrik Mads Sven Tjark Olaf Nils Jesper Rune Gunnar Wiebe Harm Anders Kjell Leif Eske Boye Detlef".split()
WOMEN = "Femke Ingeborg Silje Maren Astrid Greetje Kirsten Solveig Wiebke Antje Birgit Tjorven Hedda Signe Elin Ragnhild Frauke Aafke Gesche Dagny".split()
JOBS = "Ship's carpenter|Sailmaker|Teacher|Baker|Fisherman|Bookbinder|Miller|Harbour pilot|Weaver|Clockmaker|Farmer|Cooper".split("|")

people, families, sources, scans = [], [], [], []


def person(sex, surname, born, place, given=None):
    p = {"id": f"I{len(people) + 1}", "sex": sex, "name": given or R.choice(MEN if sex == "M" else WOMEN), "surname": surname, "born": born, "place": place,
         "famc": None, "fams": [], "events": [], "job": R.choice(JOBS) if sex == "M" or R.random() < .3 else "", "note": ""}
    people.append(p)
    return p


def source(title):
    if title not in sources: sources.append(title)
    return f"@S{sources.index(title) + 1}@"


def day(year): return f"{R.randint(1, 28)} {R.choice(MONTHS)} {year}"


def cite(kind, year, place):
    """a citation, or none: the older the event, the thinner the evidence"""
    if year > 1925 or R.random() < .16: return None
    luck = R.random()
    if luck < .62: return source(f"{place}, Lutheran parish: {kind}, book {1 + (year - 1600) // 40}"), f"p. {R.randint(3, 240)}, no. {R.randint(1, 60)}", 3
    if luck < .76: return source(f"Index of the {place} church books"), f"entry {R.randint(100, 9000)}", 2
    if luck < .9: return source(f"{place} town archive: residents' lists"), f"sheet {R.randint(1, 400)}", 2
    return source("Family notes, written down around 1950"), "", 1


def event(tag, year, place, kind, full=.8):
    luck = R.random()
    text = day(year) if luck < full else str(year) if luck < .93 else f"ABT {year}"
    return {"tag": tag, "date": text, "year": year, "place": place, "cite": cite(kind, year, place), "note": "", "scan": None}


def life(p, dead=None):
    p["events"].append(event("BIRT", p["born"], p["place"], "baptisms", 1 if p["born"] > 1925 else .8))
    if p["born"] > 1925:
        p["events"][0]["date"] = str(p["born"]); p["events"][0]["place"] = None
        return
    if dead is None: dead = p["born"] + R.choice([1, 4, 31, 44, 52, 58, 63, 67, 70, 72, 75, 79, 83, 88])
    if R.random() < .85: p["events"].append(event("DEAT", dead, p.get("moved") or p["place"], "burials"))
    else: p["events"].append({"tag": "DEAT", "date": "", "place": None, "cite": None, "note": "", "scan": None, "year": None})


def marry(a, b, year, place):
    f = {"id": f"F{len(families) + 1}", "h": a, "w": b, "kids": [], "marr": event("MARR", year, place, "marriages"), "note": ""}
    if year > 1925: f["marr"].update(date=str(year), place=None)
    families.append(f); a["fams"].append(f); b["fams"].append(f)
    return f


def child(f, p): f["kids"].append(p); p["famc"] = f


def offspring(p, year, depth):
    """partner, children and grandchildren of somebody beside the direct line"""
    if depth < 1 or R.random() < .35: return
    other = person("F" if p["sex"] == "M" else "M", R.choice(list(HOME)), year - R.randint(24, 30), p["place"])
    life(other, other["born"] + R.randint(50, 85))
    f = marry(p, other, year, p["place"]) if p["sex"] == "M" else marry(other, p, year, p["place"])
    for i in range(R.randint(1, 3)):
        c = person(R.choice("MF"), f["h"]["surname"], year + 1 + 3 * i, p["place"])
        child(f, c); life(c, c["born"] + R.randint(40, 85)); offspring(c, c["born"] + R.randint(25, 31), depth - 1)


names = list(HOME)


def ancestry(p, gen, number):
    """parents, brothers and sisters, and so on upwards. number counts like an ancestor table"""
    if gen > 7 or (gen > 3 and R.random() < .1 * (gen - 2)): return
    year = p["born"] - R.randint(1, 7)
    mother = names[number % len(names)] if gen <= 4 else R.choice(names)
    here, there = HOME[p["surname"]], HOME[mother]
    a = person("M", p["surname"], year - R.randint(25, 34), here if gen > 1 else "Bremen")
    b = person("F", mother, year - R.randint(21, 29), there if gen > 1 else "Aarhus")
    for q in (a, b): life(q, max(year + 9, q["born"] + R.randint(46, 88)))
    f = marry(a, b, year, p["place"])
    kids = [p]
    for i in range(R.randint(0, 2) if gen < 3 else R.randint(0, 4)):
        c = person(R.choice("MF"), p["surname"], p["born"] + 2 * (i + 1), p["place"])
        life(c); kids.append(c)
        if len(c["events"]) < 2 or not c["events"][1]["year"] or c["events"][1]["year"] - c["born"] > 40: offspring(c, c["born"] + R.randint(24, 32), min(2, gen - 1))
    for c in kids: child(f, c)
    ancestry(a, gen + 1, number * 2)
    ancestry(b, gen + 1, number * 2 + 1)


me = person("F", "Halvorsen", 1988, "Bremen", "Tjorven")
life(me)
ancestry(me, 1, 1)

# one journey overseas
rover = next(p for p in people if p["famc"] and not p["fams"] and 1860 < p["born"] < 1900 and p["events"][-1]["year"] and p["events"][-1]["year"] - p["born"] > 40)
rover["events"].insert(1, {"tag": "EVEN", "what": "Arrived in Boston on the steamer Nordstjernen", "date": f"14 MAY {rover['born'] + 24}", "year": rover["born"] + 24, "place": "Boston", "cite": (source("Boston arrivals, passenger lists"), "list 88, line 12", 2), "note": "", "scan": None})
rover["events"][-1].update(place="Boston", cite=None)

# a few things that are only probable
old = [p for p in people if p["born"] < 1860 and p["famc"]]
for p in R.sample(old, 4):
    p["famc"]["note"] = f"Probable: {p['name']} is only probably a child of this couple. The entry gives no house number."
for p in R.sample([q for q in people if q["born"] < 1850 and not q["famc"]], 4):
    p["note"] = f"Probable: another {p['name']} {p['surname']} was baptised in the same year."


def picture(e, title, lines):
    """draws a page that looks a little like a register. It is an SVG, and says that it is invented"""
    name = f"page-{len(scans) + 1:02}.svg"
    r, out = random.Random(len(scans)), []
    for row in range(9):
        y = 190 + row * 88
        if row == 4:
            out += [f'<text x="{150 if i else 120}" y="{y + 26 * i}">{t}</text>' for i, t in enumerate(lines)]
            continue
        for i in range(r.randint(2, 3)):
            x, d = 120, []
            while x < r.randint(560, 800):
                d.append(f"M{x} {y + 26 * i}" + "".join(f"q{r.randint(3, 6)} {r.randint(-15, -5)} {r.randint(6, 10)} 0" for _ in range(r.randint(3, 8))))
                x += r.randint(60, 105)
            out.append(f'<path d="{"".join(d)}"/>')
    rules = "".join(f"M70 {160 + 88 * i}H830" for i in range(10))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1080" viewBox="0 0 900 1080"><rect width="900" height="1080" fill="#eadfc6"/>'
           f'<path d="{rules}M105 110V952M700 110V952" stroke="#a48d68" fill="none"/><g fill="none" stroke="#57432e" stroke-width="1.8" stroke-linecap="round">{"".join(o for o in out if o[1] == "p")}</g>'
           f'<g fill="#3a2a1a" font-family="Snell Roundhand,Segoe Script,URW Chancery L,cursive" font-size="25">{"".join(o for o in out if o[1] == "t")}<text x="450" y="80" text-anchor="middle" font-size="34">{title}</text></g>'
           '<text x="450" y="1022" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#7a6443">Invented sample page, not a real record</text></svg>\n')
    scans.append((name, title, svg))
    e["scan"] = f"@O{len(scans)}@"


# the direct line, for the pages and the notes
line, todo = [], [me]
while todo:
    p = todo.pop(0); line.append(p)
    if p["famc"]: todo += [p["famc"]["h"], p["famc"]["w"]]
def spoken(date): return " ".join(w[0] + w[1:].lower() for w in date.split())
for p in line[3:]:
    if len(scans) >= 14: break
    for e in p["events"][:1] + ([p["fams"][0]["marr"]] if p["sex"] == "M" else []):
        if not e["cite"] or e["cite"][2] != 3 or e["scan"] or R.random() < .35: continue
        f, book = p["famc"], sources[int(e["cite"][0][2:-1]) - 1]
        if e["tag"] == "MARR": rows = [f"{p['name']} {p['surname']} and", f"{p['fams'][0]['w']['name']} {p['fams'][0]['w']['surname']}", spoken(e["date"])]
        else: rows = [f"{p['name']} {p['surname']}", spoken(e["date"])] + ([f"Parents {f['h']['name']} and {f['w']['name']}"] if f else [])
        picture(e, f"{book.split(',')[0]}, {book.split(': ')[1]}", rows)

# a few soldiers and one civilian for "World wars". Nothing here is drawn by chance, so the rest of the sample stays as it was
PLACES.update({"Bucharest": (44.4268, 26.1025, "Romania"), "Riga": (56.9496, 24.1052, "Latvia"), "Narvik": (68.4385, 17.4272, "Norway")})


def soldier(name, born, *moments, fell=None, book="Muster rolls, home regiment"):
    p = next(q for q in people if (q["name"], q["surname"]) == tuple(name.split()) and q["born"] == born)
    roll = lambda page: (source(book), f"p. {page}", 2)
    for i, (date, what, place) in enumerate(moments):
        p["events"].insert(1 + i, {"tag": "EVEN", "what": what, "date": date, "year": int(date[-4:]), "place": place, "cite": roll(born % 100 + i), "note": "", "scan": None})
    if fell: next(e for e in p["events"] if e["tag"] == "DEAT").update(date=fell[0], year=int(fell[0][-4:]), place=fell[1], cite=roll(born % 100 + 9))


soldier("Olaf Oltmers", 1894, ("9 AUG 1914", "Soldier, infantry regiment", "Husum"), ("DEC 1916", "Soldier at the front", "Bucharest"), ("1918", "Prisoner of war", None))
soldier("Boye Boysen", 1875, ("3 MAR 1915", "Soldier, reserve infantry", "Flensburg"), fell=("3 SEP 1917", "Riga"))
soldier("Henrik Brinkhus", 1895, ("1 OCT 1916", "Served on a minesweeper of the navy", "Riga"))
soldier("Detlef Petersen", 1909, ("2 SEP 1940", "Soldier, coastal artillery", "Narvik"), ("AUG 1944", "Missing since the retreat", "Riga"))
soldier("Leif Tidemand", 1925, ("15 JAN 1943", "Called up to the navy", "Flensburg"), ("MAY 1945", "Prisoner of war", "Bremen"))
soldier("Antje Wiebking", 1868, ("21 FEB 1943", "Killed in an air raid", "Bremen"), book="Bremen town archive: air raid victims")

g = ["0 HEAD", "1 GEDC", "2 VERS 7.0", "1 NOTE Invented sample family. Every person, date and source in this file is made up."]


def write(e, value=""):
    g.append(f"1 {e['tag']}{value}" + (" Y" if not e["date"] and not value else ""))
    if e["date"]: g.append(f"2 DATE {e['date']}")
    if e["place"]:
        lat, lon, land = PLACES[e["place"]]
        g.extend([f"2 PLAC {e['place']}, , , {land}", "3 MAP", f"4 LATI N{lat}", f"4 LONG {'E' if lon > 0 else 'W'}{abs(lon)}"])
    if e["cite"]:
        g.append(f"2 SOUR {e['cite'][0]}")
        if e["cite"][1]: g.append(f"3 PAGE {e['cite'][1]}")
        g.append(f"3 QUAY {e['cite'][2]}")
        if e["scan"]: g.append(f"3 OBJE {e['scan']}")


for p in people:
    g += [f"0 @{p['id']}@ INDI", f"1 NAME {p['name']} /{p['surname']}/", f"1 SEX {p['sex']}"]
    for e in p["events"]: write(e, f" {e['what']}" if "what" in e else "")
    if p["job"] and p["born"] <= 1925: g.append(f"1 OCCU {p['job']}")
    if p["note"]: g.append(f"1 NOTE {p['note']}")
    if p["famc"]: g.append(f"1 FAMC @{p['famc']['id']}@")
    g += [f"1 FAMS @{f['id']}@" for f in p["fams"]]
for f in families:
    g += [f"0 @{f['id']}@ FAM", f"1 HUSB @{f['h']['id']}@", f"1 WIFE @{f['w']['id']}@"] + [f"1 CHIL @{c['id']}@" for c in f["kids"]]
    write(f["marr"])
    if f["note"]: g.append(f"1 NOTE {f['note']}")
for i, t in enumerate(sources): g += [f"0 @S{i + 1}@ SOUR", f"1 TITL {t}"]
for i, (name, title, _) in enumerate(scans): g += [f"0 @O{i + 1}@ OBJE", f"1 FILE sample/pages/{name}", "2 FORM image/svg+xml", f"2 TITL {title}"]
g.append("0 TRLR")

# research notes for "Research by branch"
searched, leads, ends = [], [], {}
for p in line:
    for e in p["events"][:1]:
        if e["cite"] and e["cite"][2] > 1:
            title = sources[int(e["cite"][0][2:-1]) - 1]
            searched.append({"kind": "Church book", "state": "Read", "title": f"{title}, {e['cite'][1]}", "place": e["place"], "text": f"Birth of {p['name']} {p['surname']}.", "link": "", "people": [p["id"]]})
    if p["famc"] or p["born"] > 1900: continue
    luck = R.random()
    if luck < .3: searched.append({"kind": "Church book", "state": "Read, nothing found", "title": f"{p['place']} baptisms {p['born'] - 3}-{p['born'] + 3}", "place": p["place"], "text": f"No {p['name']} {p['surname']} in these years.", "link": "", "people": [p["id"]]})
    elif luck < .55: leads.append({"status": R.choice(["now", "next", "check", "idea"]), "title": f"Find the parents of {p['name']} {p['surname']}", "why": "The marriage entry should name them.", "next": f"Read the {p['place']} marriages.", "link": "", "people": [p["id"]]})
    elif luck < .75: ends[p["id"]] = f"The {p['place']} church book that would name them starts later."
notes = {"updated": "2026-12-24", "searched": searched, "leads": leads, "ends": ends}

(OUT / "pages" / "small").mkdir(parents=True, exist_ok=True)
(OUT / "family.ged").write_text("\n".join(g) + "\n", "utf-8")
(OUT / "notes.json").write_text(json.dumps(notes, ensure_ascii=False, indent=1) + "\n", "utf-8")
for name, _, svg in scans:
    for folder in ("pages", "pages/small"): (OUT / folder / name).write_text(svg, "utf-8")
print(len(people), "people,", len(families), "families,", len(sources), "sources,", len(scans), "pages")
