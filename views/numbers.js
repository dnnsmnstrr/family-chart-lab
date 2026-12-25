/* In numbers. The idea comes from Storigin, https://github.com/etienne0101/storigin, and the statistics page of geni.com. The code is our own. */
Lab.view({
  id: "numbers",
  name: "In numbers",
  about: "How old they grew, how old they were as parents, how far apart couples were born, how many children they had, the months of births, weddings and deaths, and the favourite first names.",
  icon: "M4 20V4M4 20h16M8 15v1M11 9v1M14 12v1M17 6v1",
  contents: true,
  options: { who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" } },
  draw({ d3, tree, focus, options, width, el, make, color, series, hover, ink, soft, grid, surface, select, contents }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), ok = (p) => options.who === "all" || own.has(p);
    // living people stay out: nothing is worked out about them
    const people = tree.people.filter((p) => !p.living && ok(p)), W = width - 32, L = 34, wrap = make("div", { className: "nums" });
    el.append(wrap);
    const parts = [], part = (title, ...text) => wrap.append(parts[parts.push({ label: title, el: make("h3", { textContent: title }) }) - 1].el, make("p", { className: "say" }, ...text)), note = (t) => wrap.append(make("p", { className: "note", textContent: t }));
    const link = (p) => make("button", { className: "link", textContent: p.short, onclick: () => select(p) });
    const at = (e) => (e?.year && e.exact ? e.year + (e.month ? (e.month - 1) / 12 + (e.day || 15) / 365 : 0.5) : null), whole = (n) => Math.max(0, Math.floor(n + 0.02));
    const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
    /* rows of bars. A click on one lists the people behind it: [{ label, items, paint }], where tell(item) gives what to list */
    function bars(title, rows, tell) {
      const top = d3.max(rows, (r) => r.items.length), list = make("div", { className: "who" }), buttons = rows.map((r) => {
        const b = make("button", { ariaExpanded: "false" }, make("span", { textContent: r.label }), make("i", { style: `width:${(r.items.length / top) * 100}%;background:${r.paint}` }), make("b", { textContent: r.items.length }));
        b.onclick = () => {
          const open = b.ariaExpanded === "true";
          for (const other of buttons) other.ariaExpanded = "false";
          b.ariaExpanded = String(!open);
          list.replaceChildren(...(open ? [] : r.items.flatMap((d, i) => [i ? ", " : "", ...tell(d)])));
        };
        return b;
      });
      return make("section", {}, make("h4", { textContent: title }), ...buttons, list);
    }
    /* a field of dots with years below, and a median for every fifty years that has enough people */
    function field(dots, { max, step, unit = "", line, tell, y, H = 300 }) {
      const x = d3.scaleLinear(d3.extent(dots, (d) => d.x), [L + 8, W - 10]).nice(), up = y || d3.scaleLinear([0, max], [H - 28, 12]);
      const svg = d3.select(wrap).append("svg").attr("width", W).attr("height", H);
      svg.append("g").selectAll("line").data(step).join("line").attr("x1", L).attr("x2", W).attr("y1", up).attr("y2", up).attr("stroke", grid);
      svg.append("g").selectAll("text").data(step).join("text").attr("x", L - 6).attr("y", (d) => up(d) + 4).attr("text-anchor", "end").attr("font-size", 13).style("fill", soft).text((d) => d + unit);
      svg.append("g").selectAll("text").data(x.ticks(W / 90)).join("text").attr("x", x).attr("y", H - 6).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
      const mark = svg.append("g").selectAll("circle").data(dots).join("circle").attr("cx", (d) => x(d.x)).attr("cy", (d) => up(d.y)).attr("r", 4.2).attr("fill", (d) => (d.hollow ? surface : color(d.person))).attr("stroke", (d) => color(d.person)).attr("stroke-width", 1.8).attr("fill-opacity", 0.85);
      if (line) for (const [from, v] of d3.sort(d3.groups(dots.filter(line), (d) => Math.floor(d.x / 50) * 50), (g) => g[0])) {
        const [a, b] = [Math.max(x(from), L), Math.min(x(from + 50), W)];
        if (v.length < 6 || b - a < 20) continue;
        const m = d3.median(v, (d) => d.y);
        svg.append("line").attr("x1", a + 2).attr("x2", b - 2).attr("y1", up(m)).attr("y2", up(m)).attr("stroke", ink).attr("stroke-width", 2.5).style("pointer-events", "none");
        svg.append("text").attr("x", (a + b) / 2).attr("y", up(m) - 7).attr("text-anchor", "middle").attr("font-size", 14).attr("font-weight", 650).attr("paint-order", "stroke").attr("stroke", surface).attr("stroke-width", 4).style("pointer-events", "none").text(Math.round(m) + unit);
      }
      hover(mark, tell, (d) => d.person);
    }

    /* ---- how long they lived ---- */
    const lives = people.map((person) => ({ person, x: at(person.birth), y: at(person.death) - at(person.birth), hollow: person.sex === "F" })).filter((d) => d.x && at(d.person.death) && d.y >= 0 && d.y < 112), grown = lives.filter((d) => d.y >= 20);
    if (grown.length > 4) {
      const old = d3.sort(lives, (d) => -d.y).slice(0, 5);
      part("How long they lived", `Half of those who turned 20 reached ${Math.round(d3.median(grown, (d) => d.y))}. The longest lives: `, ...old.flatMap((d, i) => [i ? ", " : "", link(d.person), ` (${whole(d.y)})`]), ".");
      field(lives, { max: 105, step: [0, 20, 40, 60, 80, 100], line: (d) => d.y >= 20, tell: (d) => [d.person.name, d.person.years, `${whole(d.y)} years old`] });
      note(`Filled dots are men, hollow ones women. The bars are the median age of those who turned 20, for each fifty years of birth. This is not the life expectancy of the time: children who died young are often missing from a tree.`);
    }

    /* ---- how old the parents were ---- */
    const kids = [];
    for (const f of tree.families) if (!f.linkDoubt) for (const c of f.children) if (!c.living) for (const q of f.partners) if (!q.living && ok(q) && at(c.birth) && at(q.birth)) kids.push({ person: q, child: c, x: at(c.birth), y: at(c.birth) - at(q.birth), hollow: q.sex === "F" });
    if (kids.length > 4) {
      const odd = kids.filter((d) => d.y < 15 || d.y > (d.hollow ? 50 : 75)), shown = kids.filter((d) => d.y >= 0 && d.y <= 90), mid = (h) => Math.round(d3.median(shown.filter((d) => d.hollow === h), (d) => d.y) ?? 0), text = [];
      if (mid(false) && mid(true)) text.push(`At the birth of a child, half of the fathers were under ${mid(false)} and half of the mothers under ${mid(true)}. `);
      if (odd.length) text.push("Worth checking, because the ages are unusual: ", ...odd.slice(0, 6).flatMap((d, i) => [i ? ", " : "", link(d.person), ` (${Math.round(d.y)} at the birth of ${d.child.short})`]), odd.length > 6 ? ` and ${odd.length - 6} more.` : ".");
      else text.push("No parent is unusually young or old, which speaks for the dates.");
      part("How old the parents were", ...text);
      field(shown, { max: 80, step: [0, 20, 40, 60, 80], tell: (d) => [d.person.name, `${whole(d.y)} at the birth of ${d.child.short}, ${d.child.born}`] });
      note("Every dot is a parent at the birth of one child. Filled dots are fathers, hollow ones mothers. A dot far from the others is often a wrong date or a wrong link.");
    }

    /* ---- how far apart couples were born ---- */
    const rad = Math.PI / 180, km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2));
    const pairs = tree.families.filter((f) => f.partners.length === 2 && f.partners.every((p) => !p.living && p.birth?.place?.lat != null) && f.partners.some(ok)).map((f) => { const [a, b] = f.partners, x = f.marriage?.year || (a.born && a.born + 27) || (b.born && b.born + 25); return { person: ok(a) ? a : b, a, b, x, y: km(a.birth.place, b.birth.place) }; }).filter((d) => d.x);
    if (pairs.length > 4) {
      const far = d3.greatest(pairs, (d) => d.y), same = pairs.filter((d) => d.y < 1).length, top = Math.max(100, far.y * 1.3);
      part("How far they looked for love", `Half of the couples were born less than ${Math.max(1, Math.ceil(d3.median(pairs, (d) => d.y)))} km apart, and ${same} of ${pairs.length} in the same place. The furthest are `, link(far.a), " and ", link(far.b), `, ${d3.format(",")(Math.round(far.y))} km.`);
      field(pairs, { y: d3.scaleSymlog([0, top], [272, 12]).constant(3), step: [0, 3, 10, 30, 100, 300, 1000, 3000, 10000].filter((v) => v < top), line: () => true, tell: (d) => [`${d.a.short} and ${d.b.short}`, d.y < 1 ? `Both born in ${d.a.birth.place.name}` : `Born in ${d.a.birth.place.name} and ${d.b.birth.place.name}, ${Math.round(d.y)} km apart`] });
      note("Kilometres between the two birthplaces, by the year of the wedding. The scale is stretched for short distances. Couples without two known birthplaces are left out.");
    }

    /* ---- how many children they had ---- */
    const homes = tree.families.filter((f) => f.children.length && f.partners.length && f.partners.every((p) => !p.living) && f.partners.some(ok));
    if (homes.length > 4) {
      const size = d3.group(homes, (f) => f.children.length), most = d3.max(size.keys()), couple = (f) => f.partners.flatMap((p, i) => [i ? " and " : "", link(p)]);
      part("How many children they had", `The largest ${size.get(most).length === 1 ? "family is that of " : "families are those of "}`, ...size.get(most).slice(0, 3).flatMap((f, i) => [i ? "; " : "", ...couple(f)]), `, with ${many(most, "child", "children")}.`);
      wrap.append(make("div", { className: "tally" }, bars("Couples by number of children", d3.range(1, most + 1).filter((n) => size.has(n)).map((n) => ({ label: many(n, "child", "children"), items: size.get(n), paint: series[0] })), couple)));
      note("Click a bar to see who they are. Only children in the tree are counted. Many couples show one child only because nobody has looked for the others yet.");
    }

    /* ---- the months ---- */
    const some = (list) => { const n = new Array(12).fill(0); for (const e of list) if (e?.month && e.exact) n[e.month - 1]++; return n; };
    const weddings = tree.families.filter((f) => f.partners.every((p) => !p.living) && f.partners.some(ok)).map((f) => f.marriage), sets = [["Births", some(people.map((p) => p.birth)), series[0]], ["Weddings", some(weddings), series[1]], ["Deaths", some(people.map((p) => p.death)), series[2]]].filter(([, v]) => d3.sum(v) > 11);
    if (sets.length) {
      const M = "January February March April May June July August September October November December".split(" "), wed = sets.find(([n]) => n === "Weddings")?.[1], total = wed ? d3.sum(wed) : 0, rare = [[2, "March", "Lent"], [11, "December", "Advent"]].filter(([i]) => total > 40 && wed[i] < total / 36);
      part("Month by month", ...sets.flatMap(([n, v], i) => [`${i ? " " : ""}Most ${n.toLowerCase()} fell in ${M[d3.maxIndex(v)]}.`]), rare.length ? ` There were hardly any weddings in ${rare.map((r) => r[1]).join(" and ")}: the Church kept ${rare.map((r) => r[2]).join(" and ")} free of them.` : "");
      const box = make("div", { className: "trio" }), w = W < 620 ? W : (W - 64) / 3;
      wrap.append(box);
      for (const [n, v, paint] of sets) {
        const x = d3.scaleBand(d3.range(12), [0, w]).padding(0.16), y = d3.scaleLinear([0, d3.max(v)], [0, 104]), svg = d3.select(box).append("svg").attr("width", w).attr("height", 160);
        svg.append("text").attr("y", 14).attr("font-size", 14).attr("font-weight", 600).text(n).append("tspan").attr("dx", 6).attr("font-weight", 400).attr("font-size", 13).style("fill", soft).text(d3.sum(v));
        hover(svg.append("g").selectAll("rect").data(v.map((c, i) => ({ c, i }))).join("rect").attr("x", (d) => x(d.i)).attr("width", x.bandwidth()).attr("y", (d) => 138 - Math.max(1, y(d.c))).attr("height", (d) => Math.max(1, y(d.c))).attr("rx", 3).attr("fill", paint), (d) => [M[d.i], many(d.c, n.toLowerCase().slice(0, -1), n.toLowerCase())], () => null);
        svg.append("g").selectAll("text").data(M).join("text").attr("x", (d, i) => x(i) + x.bandwidth() / 2).attr("y", 154).attr("text-anchor", "middle").attr("font-size", 12.5).style("fill", soft).text((d) => d[0]);
      }
    }

    /* ---- first names ---- */
    // spellings that sound the same are one name, shown in the one that is used most
    const named = people.filter((p) => p.given), sound = (p) => p.first.toLowerCase().replace(/ph/g, "f").replace(/th/g, "t").replace(/c(?!h)/g, "k");
    if (named.length > 11) {
      const sides = [["Men", "M", series[0]], ["Women", "F", series[1]]].map(([title, sex, paint]) => {
        const all = named.filter((p) => p.sex === sex), rows = d3.sort(d3.groups(all, sound), ([, v]) => -v.length).filter(([, v]) => v.length > 1).slice(0, 10);
        return { title, all, rows: rows.map(([, v]) => ({ label: d3.greatest(d3.rollup(v, (g) => g.length, (p) => p.first), (d) => d[1])[0], items: d3.sort(v, (p) => p.born ?? 9999), paint })) };
      }).filter((s) => s.rows.length);
      if (sides.length) {
        part("Favourite first names", ...sides.map((s, i) => `${i ? " " : ""}Of ${s.all.length} ${s.title.toLowerCase()}, ${s.rows[0].items.length} are called ${s.rows[0].label}.`));
        wrap.append(make("div", { className: "tally" }, ...sides.map((s) => bars(s.title, s.rows, (p) => [link(p), p.years ? ` ${p.years}` : ""]))));
        note("Click a name to see who had it. Only the first of several forenames counts, and spellings that sound the same are counted together.");
      }
    }
    if (!wrap.children.length) wrap.append(make("p", { className: "say", textContent: "There are too few dates here to say anything. Show everybody, or open a larger tree." }));
    else note("Living people are left out of everything on this page.");
    contents(parts);
  },
});
