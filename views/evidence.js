Lab.view({
  id: "evidence",
  name: "Evidence",
  about: "What is known about each ancestor and how well it is proven. Empty squares are the gaps still to research.",
  icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6zM15.5 7l1.2 1.2L19 6",
  contents: true,
  options: {
    depth: { label: "Generations", min: 2, max: 14, value: 7 },
    gaps: { label: "Only people with gaps", value: false },
  },
  draw({ d3, tree, focus, options, width, hover, page, legend, proofColor, proofWords, soft, line, surface, contents }) {
    const cols = [["Birth", (p) => p.birth?.year && p.birth], ["Birthplace", (p) => p.birth?.place && p.birth], ["Parents", (p) => (p.parents.length === 2 ? { proof: p.parentDoubt ? "q" : d3.greatest(p.parents, (q) => "rikptq".indexOf(q.proof)).proof, text: p.parents.map((q) => q.short).join(" and ") } : null)],
      ["Marriage", (p) => p.families.map((f) => f.marriage).find((m) => m?.year)], ["Death", (p) => p.death?.year && p.death], ["Death place", (p) => p.death?.place && p.death]];
    legend([...Object.entries(proofWords).map(([k, t]) => [proofColor(k), t]), ["transparent", "Not known"]]);
    // the living are left out: there is nothing to prove, and their dates stay private
    const all = tree.ancestors(focus, options.depth).filter((a) => a.gen && !a.person.living).map((a) => ({ ...a, cells: cols.map(([name, get]) => ({ name, fact: get(a.person) || null, person: a.person })) }));
    const rows = all.filter((a) => !options.gaps || a.cells.some((c) => !c.fact)), left = Math.min(210, width * 0.36), W = Math.min(150, (width - left - 13) / cols.length), narrow = W < 70, STEP = 24, TOP = narrow ? 92 : 40;
    let y = TOP;
    const at = new Map(), heads = [];
    rows.forEach((a, i) => { if (!i || rows[i - 1].gen !== a.gen) { y += i ? 14 : 0; heads.push({ gen: a.gen, y }); y += 26; } at.set(a, y); y += STEP; });
    const svg = page(y + 30);
    svg.append("g").selectAll("text").data(cols).join("text").attr("font-size", 13).style("fill", soft).attr("transform", (c, i) => `translate(${left + i * W + (narrow ? W / 2 + 4 : 0)},${TOP - 14})${narrow ? "rotate(-90)" : ""}`).text((c) => c[0]);
    const word = (n) => ["", "Parents", "Grandparents", "Great-grandparents"][n] || `${n} generations back`;
    const marks = svg.append("g").selectAll("text").data(heads).join("text").attr("x", 16).attr("y", (h) => h.y + 16).attr("font-size", 13).style("fill", soft)
      .text((h) => { const n = tree.ancestors(focus, options.depth).filter((a) => a.gen === h.gen).length; return `${word(h.gen)}: ${n} of ${2 ** h.gen} known`; });
    const row = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (a) => `translate(0,${at.get(a)})`);
    row.append("text").attr("x", 16).attr("y", 16).attr("font-size", 14).text((a) => a.person.short).each(function () { while (this.getComputedTextLength() > left - 24 && this.textContent.length > 3) this.textContent = this.textContent.slice(0, -2) + "…"; });
    const name = row.append("rect").attr("width", left - 6).attr("height", STEP).attr("fill", "transparent");
    hover(name, (a) => a.person, (a) => a.person);
    const cell = row.append("g").attr("transform", `translate(${left},0)`).selectAll("rect").data((a) => a.cells).join("rect").attr("x", (c, i) => i * W).attr("y", 2).attr("width", W - 3).attr("height", STEP - 4).attr("rx", 4)
      .attr("fill", (c) => (c.fact ? proofColor(c.fact.proof) : "transparent")).attr("stroke", (c) => (c.fact ? "none" : line));
    hover(cell, (c) => [c.person.name, c.name + ": " + (c.fact ? (/place/i.test(c.name) ? c.fact.place.full : c.fact.text) : "not known"), c.fact && proofWords[c.fact.proof] + (c.name === "Parents" ? " (the less certain of the two)" : "")], (c) => c.person);
    contents(marks.nodes().map((n, i) => ({ label: word(heads[i].gen), note: rows.filter((a) => a.gen === heads[i].gen).length, el: n, gap: 6 })));
  },
});
