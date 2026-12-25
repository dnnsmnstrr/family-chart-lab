/* The timeline by decades follows the one in Kindred, https://github.com/abullard1/kindred (MIT License). */
Lab.view({
  id: "timeline",
  name: "Timeline",
  about: "Births, marriages and deaths by decade. Click a decade to list what happened in it, or choose the list for every event in the tree, one after the other.",
  icon: "M4 20V13M9 20V7M14 20V10M19 20V4M3 20h18",
  contents: (options) => options.view === "list",
  options: { view: { label: "View", choices: { chart: "Decades", list: "List" }, value: "chart" }, who: { label: "Show", choices: { ancestors: "Ancestors", all: "Everybody" }, value: "all" } },
  draw({ d3, tree, focus, options, width, height, el, make, color, series, hover, page, legend, empty, soft, grid, select, contents, setOption, surface, ink }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), types = ["Birth", "Marriage", "Death"], tint = d3.scaleOrdinal(types, series);
    if (options.view === "list") {
      // inside a year, "before 1850" comes first and "after 1850" last. Events without a year stand at the end
      const at = (e) => [e.year ?? 1e4, e.month || (/^before/.test(e.text) ? -1 : /^after/.test(e.text) ? 13 : 0), e.day || 0];
      const all = tree.events().filter((e) => options.who === "all" || own.has(e.person) || own.has(e.other)).map((e) => ({ e, k: at(e) }))
        .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || a.e.person.name.localeCompare(b.e.person.name)).map((x) => x.e);
      if (!all.length) return empty("No events here yet.");
      const WHAT = { Birth: "Born", Baptism: "Baptised", Marriage: "Married", Death: "Died", Burial: "Buried", Home: "Lived here" };
      const row = (e) => make("li", {}, make("time", { textContent: e.text || "" }),
        make("span", {}, e.what || WHAT[e.type] || e.type, e.proof === "q" ? make("small", { textContent: " (probable)" }) : ""),
        make("span", {}, make("i", { style: `background:${color(own.has(e.person) ? e.person : e.other || e.person)}` }), ...[e.person, e.other].filter(Boolean).flatMap((p, i) => [i ? " and " : "", make("button", { className: "link", textContent: p.name, onclick: () => select(p) })])),
        make("span", { textContent: e.place?.name || "", title: e.place?.full || "" }));
      const box = make("div", { className: "dated" }, make("p", { textContent: `${all.length.toLocaleString("en")} events, ${all.filter((e) => !e.year).length.toLocaleString("en")} of them without a date, at the end.` }));
      const parts = [];
      for (const [decade, list] of d3.group(all, (e) => (e.year ? Math.floor(e.year / 10) * 10 : null)))
        parts.push({ label: decade === null ? "No date" : decade + "s", note: list.length, el: make("section", { style: all.length > 5000 ? `content-visibility:auto;contain-intrinsic-size:auto ${list.length * 33 + 60}px` : "" }, make("h3", {}, decade === null ? "No date" : decade + "s", make("small", { textContent: list.length })), make("ul", {}, ...list.map(row))) });
      box.append(...parts.map((p) => p.el));
      el.append(box);
      contents(parts);
      return;
    }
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
