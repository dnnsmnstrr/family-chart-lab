/* Reads a GEDCOM file (5.5.1 or 7) into people and families that the charts can use.
   Works in the page and in Node. GEDCOM is the only data format: nothing is converted or saved elsewhere. */
(function (root) {
  "use strict";
  const MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
  const WORDS = { ABT: "about", EST: "about", CAL: "about", BEF: "before", AFT: "after", BET: "between", AND: "and", FROM: "from", TO: "to" };
  const PROOF = {
    r: "Read in a church book",
    i: "Found in a church book index",
    k: "Found in another record",
    p: "Published, not checked",
    t: "From the tree, no record yet",
    q: "Probable, not proven",
  };

  // reading a large file takes seconds, so the work stops now and then to say how far it is (0 to 1)
  function* records(text) {
    const out = [], stack = [], LINE = /[^\r\n]+/g;
    text = text.replace(/^\uFEFF/, "");
    for (let found, n = 1; (found = LINE.exec(text)); n++) {
      if (n % 1000 === 0) yield 0.6 * (LINE.lastIndex / text.length);
      const line = found[0], m = /^\s*(\d+) +(?:(@[^@]+@) +)?(\S+)(?: (.*))?$/.exec(line);
      if (!m) continue;
      const level = +m[1], node = { id: m[2] || "", t: m[3], v: m[4] || "", c: [] };
      stack.length = Math.min(stack.length, level);
      if (!level) out.push(node);
      else if (stack[level - 1]) {
        if (node.t === "CONT" || node.t === "CONC") stack[level - 1].v += (node.t === "CONT" ? "\n" : "") + node.v;
        else stack[level - 1].c.push(node);
      }
      stack[level] = node;
    }
    return out;
  }
  const all = (n, t) => n.c.filter((c) => c.t === t);
  const one = (n, t) => n.c.find((c) => c.t === t);
  const val = (n, t) => one(n, t)?.v || "";

  function date(raw) {
    const text = raw.replace(/@#D[^@]*@\s*/g, "").trim();
    const year = /\b(\d{3,4})\b/.exec(text), md = /\b(?:(\d{1,2}) )?([A-Z]{3}) \d{3,4}/.exec(text);
    const month = md ? MONTHS.indexOf(md[2]) + 1 : 0;
    return {
      year: year ? +year[1] : null,
      month: month || null,
      day: month && md[1] ? +md[1] : null,
      exact: !/^(ABT|EST|CAL|BEF|AFT|BET|FROM|TO)\b/.test(text),
      text: text.replace(/\b[A-Z]{2,4}\b/g, (w) => (MONTHS.includes(w) ? w[0] + w.slice(1).toLowerCase() : WORDS[w] || w)),
    };
  }
  function place(node) {
    if (!node) return null;
    const parts = node.v.split(",").map((s) => s.trim()).filter(Boolean), map = one(node, "MAP");
    if (!parts.length) return null;
    const deg = (s) => (s ? (/^[SW]/.test(s) ? -1 : 1) * parseFloat(s.replace(/^[NSEW]/, "")) : NaN);
    const lat = map ? deg(val(map, "LATI")) : NaN, lon = map ? deg(val(map, "LONG")) : NaN;
    const ok = Number.isFinite(lat) && Number.isFinite(lon);
    return { name: parts[0], full: parts.join(", "), lat: ok ? lat : null, lon: ok ? lon : null };
  }

  function* reading(text) {
    const recs = yield* records(text), people = new Map(), families = new Map();
    const titles = new Map(recs.filter((r) => r.t === "SOUR").map((r) => [r.id, val(r, "TITL")]));
    const pictures = new Map(recs.filter((r) => r.t === "OBJE").map((r) => { const f = one(r, "FILE"); return [r.id, { file: f?.v || "", title: (f && val(f, "TITL")) || val(r, "TITL") }]; }));
    const cites = (n) => all(n, "SOUR").map((s) => {
      const page = val(s, "PAGE"), url = /https?:\/\/[^\s;,]+/.exec(page);
      return { title: titles.get(s.v) || s.v, page: page.replace(/(,|\s+and)?\s*https?:\/\/[^\s;]+/g, "").trim(), url: url ? url[0] : "", sure: val(s, "QUAY") === "" ? -1 : +val(s, "QUAY"), pictures: all(s, "OBJE").map((o) => pictures.get(o.v)).filter((o) => o?.file) };
    });
    // the same ladder as the family tree page
    const level = (cs) => {
      const good = cs.filter((c) => c.sure >= 2).map((c) => c.title), index = good.filter((t) => /index of/i.test(t));
      if (good.some((t) => t.includes("parish") && !index.includes(t))) return "r";
      return index.length ? "i" : good.length ? "k" : cs.some((c) => c.sure >= 0) ? "p" : "t";
    };
    const doubt = (n) => all(n, "NOTE").map((x) => x.v).find((v) => v.startsWith("Probable"));
    const event = (n, type) => {
      const c = cites(n), why = doubt(n);
      return { type, ...date(val(n, "DATE")), place: place(one(n, "PLAC")), what: /^Y$/.test(n.v) ? "" : n.v, sources: c, proof: why ? "q" : level(c), doubt: why || "" };
    };

    let n = 0;
    for (const r of recs) {
      if (++n % 200 === 0) yield 0.6 + 0.3 * (n / recs.length);
      if (r.t !== "INDI") continue;
      const nm = one(r, "NAME"), m = /^(.*?)\s*\/(.*?)\/\s*(.*)$/.exec(nm?.v || "");
      const given = (m ? m[1] + " " + m[3] : nm?.v || "").trim().replace(/\S+/g, (w) => (w.length > 2 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
      const p = { id: r.id.replace(/@/g, ""), given, surname: m ? m[2].trim() : "", sex: val(r, "SEX"), parents: [], partners: [], children: [], siblings: [], families: [], childOf: [] };
      p.name = [p.given, p.surname].filter(Boolean).join(" ") || "Name unknown";
      // titles are not names
      const forename = p.given.replace(/^((Prof|Dr|Dipl|med|phil|jur|rer|nat|h|c)\.? |(Dr|Dipl)\.?-Ing\.? )+/, "").split(" ")[0];
      p.short = [forename, p.surname].filter(Boolean).join(" ") || "Unknown";
      p.first = forename || p.short;
      const list = [["BIRT", "Birth"], ["CHR", "Baptism"], ["DEAT", "Death"], ["BURI", "Burial"], ["RESI", "Home"], ["EVEN", "Event"]]
        .flatMap(([t, type]) => all(r, t).map((n) => event(n, type)));
      const first = (t) => list.find((e) => e.type === t);
      p.birth = first("Birth") || null;
      p.death = first("Death") || null;
      p.jobs = all(r, "OCCU").map((o) => o.v.trim()).filter(Boolean);
      p.events = list;
      p.born = p.birth?.year ?? null;
      p.died = p.death?.year ?? null;
      p.living = !p.death && p.born > 1916;
      const own = [...cites(r), ...(nm ? cites(nm) : []), ...all(r, "OCCU").flatMap(cites)];
      p.doubt = all(r, "NOTE").map((x) => x.v).find((v) => v.startsWith("Probable:")) || "";
      // a date that is only probable does not count for the person, unless nothing better names them
      const solid = list.filter((e) => !e.doubt).flatMap((e) => e.sources), loose = list.flatMap((e) => (e.doubt ? e.sources : []));
      p.named = own;
      p.sources = [...own, ...solid, ...loose];
      p.proof = p.doubt || (loose.length && !own.length && !solid.length && !loose.some((c) => c.sure >= 2)) ? "q" : level([...own, ...solid]);
      p.dates = p.living ? "born " + p.born : [p.birth?.text && "born " + p.birth.text, p.death?.text && "died " + p.death.text].filter(Boolean).join(", ");
      p.years = p.living ? "born " + p.born : p.born || p.died ? (p.born ?? "?") + "\u2013" + (p.died ?? (p.death ? "?" : "")) : "";
      people.set(p.id, p);
    }
    n = 0;
    for (const r of recs) {
      if (++n % 200 === 0) yield 0.9 + 0.08 * (n / recs.length);
      if (r.t !== "FAM") continue;
      const get = (t) => all(r, t).map((n) => people.get(n.v.replace(/@/g, ""))).filter(Boolean);
      const partners = [...get("HUSB"), ...get("WIFE")], children = get("CHIL"), marr = one(r, "MARR"), notes = all(r, "NOTE").map((n) => n.v);
      const f = { id: r.id.replace(/@/g, ""), partners, children, marriage: marr ? event(marr, "Marriage") : null };
      if (f.marriage && notes.some((n) => n.startsWith("Probable:"))) f.marriage.proof = "q";
      // the couple is known, but not whether the child is theirs
      f.linkDoubt = notes.find((n) => /.\bProbable:|^Probable: \w+ is only probably/.test(n)) || "";
      families.set(f.id, f);
      for (const p of partners) {
        p.families.push(f);
        for (const q of partners) if (q !== p) p.partners.push(q);
        p.children.push(...children);
      }
      for (const c of children) { c.childOf.push(f); c.siblings.push(...children.filter((x) => x !== c)); }
    }
    for (const p of people.values()) {
      // parents that are certain come first
      p.childOf.sort((a, b) => !!a.linkDoubt - !!b.linkDoubt);
      p.parents = p.childOf[0]?.partners || [];
      p.parentDoubt = p.childOf[0]?.linkDoubt || "";
      p.children.sort((a, b) => (a.born ?? 9999) - (b.born ?? 9999));
      p.partners = [...new Set(p.partners)];
      p.siblings = [...new Set(p.siblings)];
    }
    if (!people.size) throw new Error("This file has no people in it. Choose a GEDCOM file, which usually ends in .ged.");
    return new Tree(people, families);
  }
  /* the same in one go */
  function read(text) {
    const work = reading(text);
    for (;;) { const step = work.next(); if (step.done) return step.value; }
  }

  class Tree {
    constructor(people, families) { this.byId = people; this.people = [...people.values()]; this.families = [...families.values()]; }
    get(id) { return this.byId.get(id); }

    /* Ancestors of a person as nested nodes: {person, gen, key, children, depth, mass}.
       Someone who is an ancestor on two sides appears twice, with different keys. */
    ancestry(person, depth = 99, gen = 0, key = "r", path = []) {
      const children = gen + 1 < depth ? person.parents.filter((q) => !path.includes(q)).map((q) => this.ancestry(q, depth, gen + 1, key + (q.sex === "F" ? 1 : 0), [...path, person])) : [];
      return { person, gen, key, children, doubt: person.parentDoubt, depth: 1 + Math.max(0, ...children.map((c) => c.depth)), mass: children.reduce((s, c) => s + c.mass, 0) || 1 };
    }
    /* Each ancestor once: [{person, gen}], nearest first, the person included as generation 0. */
    ancestors(person, depth = 99) {
      const seen = new Map([[person, 0]]);
      for (const [p, gen] of seen) if (gen + 1 < depth) for (const q of p.parents) if (!seen.has(q)) seen.set(q, gen + 1);
      return [...seen].map(([p, gen]) => ({ person: p, gen }));
    }
    /* Who has the most ancestors in the tree. Counting everybody's takes long in a large tree, so a quick count,
       which is never too low, decides who is worth counting properly. */
    deepest() {
      const most = new Map(), count = (p) => {
        if (!most.has(p)) { most.set(p, 1); most.set(p, 1 + p.parents.reduce((s, q) => s + count(q), 0)); }
        return most.get(p);
      };
      this.people.forEach(count);
      let best = null, n = 0, tries = 0;
      for (const p of [...this.people].sort((a, b) => most.get(b) - most.get(a))) {
        if (most.get(p) <= n || ++tries > 300) break;
        const own = this.ancestors(p).length;
        if (own > n) { n = own; best = p; }
      }
      return best;
    }
    /* Which of the four grandparents' sides everybody belongs to: Map person -> 0..3, or -1 for both sides. */
    branches(person) {
      const heads = person.parents.flatMap((q) => {
        const g = q.parents.length ? q.parents : [q], side = q.sex === "F" ? 2 : 0;
        return g.map((h) => ({ person: h, slot: side + (h !== q && h.sex === "F" ? 1 : 0) }));
      });
      const stop = new Set([person, ...person.siblings, ...person.parents.filter((q) => q.parents.length)]);
      const best = new Map();
      for (const { person: head, slot } of heads) {
        const dist = new Map([[head, 0]]);
        for (const { person: a } of this.ancestors(head)) dist.set(a, 0);
        for (const [p, d] of dist) for (const q of [...p.parents, ...p.children, ...p.partners]) if (!dist.has(q) && !stop.has(q) && !heads.some((h) => h.person === q)) dist.set(q, d + 1);
        for (const [p, d] of dist) {
          const b = best.get(p);
          if (!b || d < b.d) best.set(p, { d, slot });
          else if (d === b.d && b.slot !== slot) b.slot = -1;
        }
      }
      return { of: new Map([...best].map(([p, b]) => [p, b.slot])), heads };
    }
    /* Everything with a date or a place: {person, other, type, year, place, ...}. */
    events() {
      const out = this.people.flatMap((p) => p.events.map((e) => ({ ...e, person: p })));
      for (const f of this.families) if (f.marriage && f.partners[0]) out.push({ ...f.marriage, person: f.partners[0], other: f.partners[1] });
      return out;
    }
  }

  /* Every way from a person up to an ancestor: lists of people, the person first. */
  Tree.prototype.paths = function (person, ancestor) {
    const above = new Set(this.ancestors(person).map((a) => a.person));
    if (person === ancestor || !above.has(ancestor)) return [];
    const walk = (p, path) => (p === ancestor ? [path] : p.parents.filter((q) => above.has(q) && !path.includes(q)).flatMap((q) => walk(q, [...path, q])));
    return walk(person, [person]);
  };

  /* Saved pictures of source pages, each once: {file, small, title, year, headline, main, facts, people, sources}.
     facts are {person, other, type, text, proof, ...}; type "Named" means that the page only names the person. */
  Tree.prototype.scans = function () {
    if (this._scans) return this._scans;
    const byFile = new Map();
    const add = (source, fact) => {
      for (const pic of source.pictures) {
        if (!byFile.has(pic.file)) byFile.set(pic.file, { file: pic.file, small: pic.file.replace(/([^/]+)$/, "small/$1"), title: pic.title || source.title, facts: [], sources: [] });
        const s = byFile.get(pic.file);
        if (!s.facts.some((f) => f.person === fact.person && f.type === fact.type && f.text === fact.text && f.what === fact.what)) s.facts.push(fact);
        if (!s.sources.some((o) => o.title === source.title && o.page === source.page)) s.sources.push(source);
      }
    };
    for (const e of this.events()) for (const s of e.sources) add(s, e);
    for (const p of this.people) for (const s of p.named) add(s, { person: p, type: "Named", text: "", year: null, proof: p.proof });
    const ORDER = ["Marriage", "Birth", "Baptism", "Death", "Burial", "Event", "Home"];
    for (const s of byFile.values()) {
      // a marriage entry also gives birth dates, so the kind of book decides which date is the page's own
      const book = s.sources[0].title, only = /baptisms/i.test(book) && !/marriages/i.test(book) ? ["Birth", "Baptism"] : /marriages/i.test(book) && !/baptisms|births/i.test(book) ? ["Marriage"] : ORDER;
      const dated = s.facts.filter((f) => f.year && f.type !== "Named"), own = dated.filter((f) => only.includes(f.type)), pool = own.length ? own : dated;
      s.year = pool.length ? Math.max(...pool.map((f) => f.year)) : +/(?<![-\d])1[5-9]\d\d(?![-\d])/.exec(s.title.split(", ").slice(2).join(", "))?.[0] || null;
      const same = pool.filter((f) => f.year === s.year), kind = ORDER.find((t) => same.some((f) => f.type === t));
      s.main = same.filter((f) => f.type === kind);
      s.headline = headline(s.main) || s.title;
      s.people = [...new Set([...s.main, ...s.facts].flatMap((f) => [f.person, f.other]).filter(Boolean))];
    }
    return (this._scans = [...byFile.values()].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999)));
  };

  /* A few words for one or more events of the same kind, such as "Joris Halvorsen marries Femke Brinkhus". */
  function headline(events) {
    const e = events[0];
    if (!e) return "";
    if (e.type === "Marriage") return e.other ? `${e.person.short} marries ${e.other.short}` : `${e.person.short} marries`;
    const names = [...new Set(events.map((x) => x.person.short))], who = names.length > 2 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names.join(" and "), many = names.length > 1;
    const verb = { Birth: many ? "are born" : "is born", Baptism: many ? "are baptised" : "is baptised", Death: many ? "die" : "dies", Burial: many ? "are buried" : "is buried" }[e.type];
    return verb ? `${who} ${verb}` : `${who}: ${e.what || "living in " + (e.place?.name || "an unknown place")}`;
  }

  /* "father", "great-grandmother", "4 times great-grandfather" for a number of generations back. */
  function kinship(gen, sex) {
    const end = { M: "father", F: "mother" }[sex] || "parent";
    if (gen < 1) return "";
    return gen === 1 ? end : gen === 2 ? "grand" + end : gen === 3 ? "great-grand" + end : `${gen - 2} times great-grand${end}`;
  }

  const api = { read, reading, PROOF, headline, kinship };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Gedcom = api;
})(globalThis);
