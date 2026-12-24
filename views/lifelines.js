Lab.view({
  id: "lifelines",
  name: "Lifelines",
  about: "One bar per life, to see who lived at the same time. A line that fades out has no known death date.",
  icon: "M4 6h9M7 12h11M12 18h8",
  options: {
    who: { label: "Show", choices: { ancestors: "Ancestors", all: "Everybody" }, value: "ancestors" },
    sort: { label: "Sort by", choices: { gen: "Generation", born: "Birth year" }, value: "gen" },
  },
  draw({ d3, tree, focus, options, width, color, hover, page, empty, soft, line, grid, surface }) {
    const gens = new Map(tree.ancestors(focus).map((a) => [a.person, a.gen]));
    const group = options.who === "all" ? tree.people : [...gens.keys()], rows = group.filter((p) => p.born);
    if (!rows.length) return empty("Nobody here has a birth year yet.");
    const byGen = options.sort === "gen" && options.who === "ancestors";
    rows.sort((a, b) => (byGen ? gens.get(a) - gens.get(b) : 0) || b.born - a.born);
    const STEP = 19, TOP = 44, now = new Date().getFullYear(), left = byGen ? 128 : 16;
    let y = TOP;
    const at = new Map(), heads = [];
    rows.forEach((p, i) => {
      if (byGen && (!i || gens.get(rows[i - 1]) !== gens.get(p))) { if (i) y += 12; heads.push([gens.get(p), y]); }
      at.set(p, y); y += STEP;
    });
    const height = y + 40, svg = page(height);
    const x = d3.scaleLinear([d3.min(rows, (p) => p.born), now], [left, width - (width > 700 ? 150 : 24)]);
    svg.append("g").selectAll("line").data(x.ticks(width / 90)).join("line").attr("x1", x).attr("x2", x).attr("y1", 30).attr("y2", height - 30).attr("stroke", grid);
    svg.append("g").selectAll("text").data(x.ticks(width / 90)).join("text").attr("x", x).attr("y", 20).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
    svg.selectAll(".h").data(heads).join("text").attr("x", 16).attr("y", (h) => h[1] + 12).attr("font-size", 13).style("fill", soft)
      .text(([n]) => ["", "Parents", "Grandparents", "Great-grandp."][n] ?? n + " generations");
    const defs = svg.append("defs"), row = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (p) => `translate(0,${at.get(p)})`);
    const until = (p) => p.died ?? (p.living ? now : Math.max(p.born + 30, ...p.families.map((f) => (f.marriage?.year || 0) + 8)));
    row.each(function (p, i) {
      if (p.died || p.living) return;
      const f = defs.append("linearGradient").attr("id", "fade" + i);
      f.append("stop").attr("stop-color", color(p)); f.append("stop").attr("offset", 1).attr("stop-color", color(p)).attr("stop-opacity", 0);
    });
    row.append("rect").attr("x", (p) => x(p.born)).attr("width", (p) => Math.max(3, x(until(p)) - x(p.born))).attr("y", 2).attr("height", STEP - 5).attr("rx", 4)
      .attr("fill", (p, i) => (p.died || p.living ? color(p) : `url(#fade${i})`));
    row.each(function (p) {
      d3.select(this).selectAll("circle").data(p.families.map((f) => f.marriage?.year).filter((v) => v)).join("circle").attr("cx", x).attr("cy", STEP / 2 - 0.5).attr("r", 3).attr("fill", surface);
    });
    row.append("text").attr("font-size", 13).attr("y", 14).text((p) => p.short).each(function (p) {
      const end = x(until(p)) + 6, w = this.getComputedTextLength(), fits = end + w < width - 14;
      this.setAttribute("x", fits ? end : x(p.born) - 6);
      if (!fits) this.setAttribute("text-anchor", "end");
    });
    // the whole row is the target, not only a thin bar
    const bar = row.append("rect").attr("x", left).attr("width", width - left).attr("height", STEP).attr("fill", "transparent");
    hover(bar, (p) => [p.name, p.dates, p.died && p.born ? `About ${p.died - p.born} years old` : ""], (p) => p);
    svg.append("text").attr("x", 16).attr("y", height - 8).attr("font-size", 13).style("fill", soft)
      .text(`White dots are marriages.${group.length > rows.length ? ` ${group.length - rows.length} people without a birth year are left out.` : ""}`);
  },
});
