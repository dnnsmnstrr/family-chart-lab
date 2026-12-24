Lab.view({
  id: "documents",
  name: "Documents",
  about: "Starts from the paper instead of the people. Each row is a source, each dot an entry in it about someone in the tree.",
  icon: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  options: { by: { label: "One row for each", choices: { place: "Place", book: "Book or record" }, value: "place" }, who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" } },
  draw({ d3, tree, focus, options, width, color, hover, page, empty, soft, grid, surface }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), books = new Map();
    const entries = tree.events().filter((e) => options.who === "all" || own.has(e.person) || own.has(e.other)).flatMap((e) => e.sources.map((s) => ({ ...e, source: s })));
    if (!entries.length) return empty("No event in this file names its source.");
    for (const e of entries) {
      // titles read "Flensburg, Lutheran parish: baptisms, book 7"
      const t = e.source.title, index = /^Index of (?:the (.+) church books|.*church books in ([^:]+))/.exec(t);
      const key = options.by === "book" ? t : index ? index[1] || index[2] + " (index)" : /parish/i.test(t) ? t.split(/[,:]/)[0] : "Other records";
      if (!books.has(key)) books.set(key, { name: key, all: [], titles: new Set() });
      books.get(key).all.push(e); books.get(key).titles.add(t);
    }
    const rows = [...books.values()].map((b) => ({ ...b, dated: d3.sort(b.all.filter((e) => e.year), (e) => e.year) })).filter((b) => b.dated.length);
    rows.sort((a, b) => (a.name === "Other records") - (b.name === "Other records") || a.dated[0].year - b.dated[0].year);
    const left = options.by === "book" ? Math.min(330, width * 0.4) : Math.min(210, width * 0.36), R = 5, x = d3.scaleLinear([d3.min(rows, (r) => r.dated[0].year), d3.max(rows, (r) => r.dated.at(-1).year)], [left, width - 24]);
    let y = 40;
    for (const r of rows) {
      const lanes = [];
      for (const e of r.dated) { let l = lanes.findIndex((v) => x(e.year) - v >= 2 * R + 1); if (l < 0) l = lanes.length; lanes[l] = x(e.year); e.lane = l; }
      r.y = y; y += Math.max(28, lanes.length * 11 + 15);
    }
    const svg = page(y + 36), ticks = x.ticks(width / 100);
    svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", x).attr("x2", x).attr("y1", 32).attr("y2", y).attr("stroke", grid);
    svg.append("g").selectAll("text").data(ticks).join("text").attr("x", x).attr("y", 20).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
    const row = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(0,${r.y})`);
    row.append("line").attr("x1", 16).attr("x2", width - 16).attr("stroke", grid);
    row.append("text").attr("x", 16).attr("y", 18).attr("font-size", 14).attr("font-weight", 550).text((r) => r.name).each(function () { while (this.getComputedTextLength() > left - 62 && this.textContent.length > 4) this.textContent = this.textContent.slice(0, -2) + "…"; })
      .append("tspan").attr("dx", 6).attr("font-weight", 400).style("fill", soft).text((r) => r.all.length);
    row.append("title").text((r) => [...r.titles].join("\n"));
    const dot = row.selectAll("circle").data((r) => r.dated).join("circle").attr("cx", (e) => x(e.year)).attr("cy", (e) => 13 + e.lane * 11).attr("r", R).attr("fill", (e) => color(e.person)).attr("stroke", surface);
    hover(dot, (e) => [e.other ? `${e.person.short} and ${e.other.short}` : e.person.name, `${e.type}, ${e.text}`, e.source.title, e.source.page], (e) => e.person);
    const lost = entries.filter((e) => !e.year).length;
    svg.append("text").attr("x", 16).attr("y", y + 24).attr("font-size", 13).style("fill", soft).text(`${entries.length} entries in ${new Set(entries.map((e) => e.source.title)).size} sources.${lost ? ` ${lost} without a year are not drawn.` : ""}`);
  },
});
