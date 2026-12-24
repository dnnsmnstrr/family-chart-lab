/* The timeline by decades follows the one in Kindred, https://github.com/abullard1/kindred (MIT License). */
Lab.view({
  id: "timeline",
  name: "Timeline",
  about: "Births, marriages and deaths by decade. Click a decade to list what happened in it.",
  icon: "M4 20V13M9 20V7M14 20V10M19 20V4M3 20h18",
  options: { who: { label: "Show", choices: { ancestors: "Ancestors", all: "Everybody" }, value: "all" } },
  draw({ d3, tree, focus, options, width, height, el, series, hover, page, legend, empty, soft, grid, select, setOption, surface, ink }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), types = ["Birth", "Marriage", "Death"], tint = d3.scaleOrdinal(types, series);
    const events = tree.events().filter((e) => types.includes(e.type) && e.year && (options.who === "all" || own.has(e.person)));
    if (!events.length) return empty("No dated events here yet.");
    legend(types.map((t) => [tint(t), t + "s"]));
    const decades = d3.range(Math.floor(d3.min(events, (e) => e.year) / 10) * 10, d3.max(events, (e) => e.year) + 1, 10);
    const stacks = d3.stack().keys(types)(decades.map((d) => ({ d, ...Object.fromEntries(types.map((t) => [t, events.filter((e) => e.type === t && e.year >= d && e.year < d + 10).length])) })));
    const picked = decades.includes(options.decade) ? options.decade : null, H = Math.max(230, picked ? Math.min(300, height * 0.45) : height - 10);
    const x = d3.scaleBand(decades, [44, width - 16]).paddingInner(0.14), y = d3.scaleLinear([0, d3.max(stacks.at(-1), (s) => s[1])], [H - 30, 14]).nice();
    const svg = page(H);
    svg.append("g").selectAll("line").data(y.ticks(4)).join("line").attr("x1", 44).attr("x2", width - 16).attr("y1", y).attr("y2", y).attr("stroke", grid);
    svg.append("g").selectAll("text").data(y.ticks(4)).join("text").attr("x", 16).attr("y", (d) => y(d) + 4).attr("font-size", 13).style("fill", soft).text((d) => d);
    const every = [10, 20, 50, 100].find((n) => (x.step() * n) / 10 > 44) || 100;
    svg.append("g").selectAll("text").data(decades.filter((d) => d % every === 0)).join("text").attr("x", (d) => x(d) + x.bandwidth() / 2).attr("y", H - 10).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
    svg.append("g").selectAll("g").data(stacks).join("g").attr("fill", (s) => tint(s.key)).selectAll("rect").data((s) => s.filter((v) => v[1] > v[0])).join("rect")
      .attr("x", (v) => x(v.data.d)).attr("width", x.bandwidth()).attr("y", (v) => y(v[1])).attr("height", (v) => Math.max(1, y(v[0]) - y(v[1]) - 1.5)).attr("rx", Math.min(3, x.bandwidth() / 4))
      .attr("opacity", (v) => (picked && v.data.d !== picked ? 0.35 : 1));
    const col = svg.append("g").selectAll("rect").data(stacks[0].map((s) => s.data).filter((s) => types.some((t) => s[t]))).join("rect").attr("x", (s) => x(s.d) - 1).attr("width", x.step()).attr("y", 10).attr("height", H - 38).attr("fill", "transparent");
    hover(col, (s) => [s.d + "s", ...types.map((t) => `${s[t]} ${(t + (s[t] === 1 ? "" : "s")).toLowerCase()}`)]).on("click", (e, s) => setOption("decade", s.d === picked ? 0 : s.d));
    if (picked === null) return;
    const list = d3.select(el).append("div").style("padding", "4px 16px 24px").style("columns", "300px").style("column-gap", "28px");
    const item = list.selectAll("div").data(events.filter((e) => e.year >= picked && e.year < picked + 10).sort((a, b) => a.year - b.year || (a.month || 0) - (b.month || 0))).join("div")
      .style("break-inside", "avoid").style("padding", "5px 0").style("display", "flex").style("gap", "10px");
    item.append("span").style("width", "40px").style("flex", "none").style("color", soft).text((e) => e.year);
    item.append("i").style("width", "9px").style("height", "9px").style("flex", "none").style("margin-top", "7px").style("border-radius", "3px").style("background", (e) => tint(e.type));
    const text = item.append("div");
    text.append("button").attr("class", "link").text((e) => (e.other ? `${e.person.short} and ${e.other.short}` : e.person.name)).on("click", (ev, e) => select(e.person));
    text.append("div").style("color", soft).style("font-size", "13px").text((e) => [e.type, e.place?.name].filter(Boolean).join(" in "));
  },
});
