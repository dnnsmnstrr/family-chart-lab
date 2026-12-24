Lab.view({
  id: "surnames",
  name: "Surnames",
  about: "One dot per person at their birth year, in a row for each surname. Shows when a name enters the family and how far back it goes.",
  icon: "M4 6h.01M9 6h.01M15 6h.01M7 12h.01M12 12h.01M17 12h.01M13 18h.01M17 18h.01M20 18h.01",
  options: {
    least: { label: "People per name, at least", min: 1, max: 12, value: 3 },
    sort: { label: "Sort by", choices: { first: "Earliest", count: "Most people", name: "Name" }, value: "first" },
  },
  draw({ d3, tree, options, width, color, hover, page, empty, soft, grid, surface }) {
    const rows = d3.groups(tree.people.filter((p) => p.surname && p.born), (p) => p.surname).filter(([, v]) => v.length >= options.least).map(([name, v]) => ({ name, people: d3.sort(v, (p) => p.born) }));
    if (!rows.length) return empty("No surname has that many people with a birth year. Lower the number above.");
    rows.sort({ first: (a, b) => a.people[0].born - b.people[0].born, count: (a, b) => b.people.length - a.people.length, name: (a, b) => a.name.localeCompare(b.name) }[options.sort]);
    const left = Math.min(170, width * 0.32), x = d3.scaleLinear([d3.min(rows, (r) => r.people[0].born), d3.max(rows, (r) => r.people.at(-1).born)], [left, width - 26]).nice(), R = 5;
    // people born close together stack up, so that nobody is hidden
    let y = 40;
    for (const r of rows) {
      const lanes = [];
      for (const p of r.people) { let l = lanes.findIndex((e) => x(p.born) - e >= 2 * R + 1); if (l < 0) l = lanes.length; lanes[l] = x(p.born); r[p.id] = l; }
      r.h = Math.max(26, lanes.length * 11 + 14); r.y = y; y += r.h;
    }
    const svg = page(y + 36), ticks = x.ticks(width / 100);
    svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", x).attr("x2", x).attr("y1", 32).attr("y2", y).attr("stroke", grid);
    svg.append("g").selectAll("text").data(ticks).join("text").attr("x", x).attr("y", 20).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
    const row = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(0,${r.y})`);
    row.append("line").attr("x1", 16).attr("x2", width - 16).attr("stroke", grid);
    row.append("text").attr("x", 16).attr("y", 18).attr("font-size", 14).attr("font-weight", 550).text((r) => r.name).append("tspan").attr("dx", 6).attr("font-weight", 400).style("fill", soft).text((r) => r.people.length);
    const dot = row.selectAll("circle").data((r) => r.people.map((person) => ({ person, lane: r[person.id] }))).join("circle").attr("cx", (d) => x(d.person.born)).attr("cy", (d) => 13 + d.lane * 11).attr("r", R).attr("fill", (d) => color(d.person)).attr("stroke", surface);
    hover(dot, (d) => d.person, (d) => d.person);
    svg.append("text").attr("x", 16).attr("y", y + 24).attr("font-size", 13).style("fill", soft).text(`${tree.people.filter((p) => !p.born).length} people without a birth year are left out.`);
  },
});
