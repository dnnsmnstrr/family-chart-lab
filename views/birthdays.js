Lab.view({
  id: "birthdays",
  name: "Birthdays",
  about: "The year as a circle. Every dot is a birth with a full date: around the ring by day, outwards by year.",
  icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3v4M12 17v4M3 12h4M17 12h4M12 12l3-2",
  options: { event: { label: "Show", choices: { birth: "Births", death: "Deaths" }, value: "birth" } },
  draw({ d3, tree, options, color, hover, canvas, empty, soft, line, grid, surface }) {
    const list = tree.people.filter((p) => p[options.event]?.day && p[options.event].exact).map((person) => ({ person, e: person[options.event] }));
    if (!list.length) return empty("No full dates here yet.");
    const LEN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], NAMES = "January February March April May June July August September October November December".split(" ");
    const start = LEN.map((_, i) => d3.sum(LEN.slice(0, i))), turn = (m, d) => ((start[m - 1] + d - 0.5) / 366) * 2 * Math.PI;
    const r = d3.scaleLinear(d3.extent(list, (d) => d.e.year), [70, 330]).nice(), { g, fit } = canvas({ max: 8 });
    g.append("g").attr("fill", "none").attr("stroke", grid).selectAll("circle").data(r.ticks(5)).join("circle").attr("r", r);
    g.append("g").attr("stroke", grid).selectAll("line").data(start).join("line").each(function (s) { const a = (s / 366) * 2 * Math.PI; d3.select(this).attr("x1", 60 * Math.sin(a)).attr("y1", -60 * Math.cos(a)).attr("x2", 345 * Math.sin(a)).attr("y2", -345 * Math.cos(a)); });
    // each month's share as a band outside the ring
    const count = LEN.map((_, i) => list.filter((d) => d.e.month === i + 1).length), band = d3.scaleLinear([0, d3.max(count)], [0, 44]);
    const arc = d3.arc().innerRadius(350).outerRadius((c) => 350 + band(c)).startAngle((c, i) => (start[i] / 366) * 2 * Math.PI + 0.01).endAngle((c, i) => ((start[i] + LEN[i]) / 366) * 2 * Math.PI - 0.01).cornerRadius(3);
    const months = g.append("g").selectAll("path").data(count).join("path").attr("d", arc).attr("fill", soft).attr("fill-opacity", 0.45);
    g.append("g").attr("text-anchor", "middle").attr("font-size", 14).selectAll("text").data(NAMES).join("text").each(function (n, i) { const a = turn(i + 1, LEN[i] / 2); d3.select(this).attr("x", 440 * Math.sin(a)).attr("y", -412 * Math.cos(a) + 5).text(n); });
    const dot = g.append("g").selectAll("circle").data(list).join("circle").attr("cx", (d) => r(d.e.year) * Math.sin(turn(d.e.month, d.e.day))).attr("cy", (d) => -r(d.e.year) * Math.cos(turn(d.e.month, d.e.day))).attr("r", 4.5).attr("fill", (d) => color(d.person)).attr("stroke", surface);
    g.append("g").attr("font-size", 12).attr("text-anchor", "middle").attr("paint-order", "stroke").attr("stroke", surface).attr("stroke-width", 4).style("pointer-events", "none").selectAll("text").data(r.ticks(5)).join("text").attr("y", (d) => -r(d) + 4).style("fill", soft).text((d) => d);
    g.append("text").attr("text-anchor", "middle").attr("y", 2).attr("font-size", 26).attr("font-weight", 600).text(list.length);
    g.append("text").attr("text-anchor", "middle").attr("y", 22).attr("font-size", 13).style("fill", soft).text("full dates");
    hover(dot, (d) => [d.person.name, d.e.text], (d) => d.person);
    hover(months.data(count.map((n, i) => ({ n, i }))), (m) => [NAMES[m.i], `${m.n} of ${list.length}`]);
    fit();
  },
});
