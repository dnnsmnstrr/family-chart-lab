/* Map data: Natural Earth, public domain (map-data.js, made by map/make_map.py). */
Lab.view({
  id: "map",
  name: "Map",
  about: "Where things happened, up to the year you choose. Lines run from a parent's birthplace to the child's.",
  icon: "M12 21s6-5.6 6-11a6 6 0 0 0-12 0c0 5.4 6 11 6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  bleed: true, // reaches the edges of the page
  options: {
    year: { label: "Up to", min: 1600, max: 2025, step: 5, value: 2025 },
    who: { label: "Show", choices: { ancestors: "Ancestors", all: "Everybody" }, value: "ancestors" },
    lines: { label: "Lines", value: true },
  },
  draw(ctx) {
    const { d3, tree, focus, options, color, hover, canvas, css, legend, soft, surface, ink, el, select } = ctx;
    if (!window.MAPDATA) { ctx.empty("Loading the map."); Lab.load("map-data.js").then(ctx.redraw, () => ctx.empty("The map could not be loaded. Check the connection and reload.")); return; }
    const M = window.MAPDATA, own = new Set(tree.ancestors(focus).map((a) => a.person)), ok = (p) => options.who === "all" || own.has(p);
    // the units of map-data.js: Mercator, 100 to a degree of longitude
    const xy = (p) => [p.lon * 100, -100 * (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360))];
    const events = tree.events().filter((e) => e.place?.lat != null && ok(e.person)), shown = events.filter((e) => (e.year ? e.year <= options.year : options.year >= 2025));
    const places = [...d3.group(shown, (e) => e.place.lat.toFixed(3) + "," + e.place.lon.toFixed(3)).values()].map((list) => ({ list, name: list[0].place.name, at: xy(list[0].place), people: [...new Set(list.map((e) => e.person))] })).sort((a, b) => b.list.length - a.list.length);
    for (const p of places) p.color = color(d3.greatest(d3.rollup(p.people, (v) => v.length, color), (d) => d[1])[0] && p.people.find((q) => color(q) === d3.greatest(d3.rollup(p.people, (v) => v.length, color), (d) => d[1])[0]));
    const box0 = [css("sea"), css("land"), css("water")];
    let k = 1;
    const { svg, g, fit } = canvas({ max: 60, min: 0.02, onZoom: (now) => { k = now; size(); } });
    svg.style("background", box0[0]);
    const base = g.append("g").attr("transform", "scale(.1)").attr("stroke-linejoin", "round").style("pointer-events", "none");
    const line = (d, stroke, fill, w) => base.append("path").attr("d", d).attr("fill", fill).attr("stroke", stroke).attr("stroke-width", w).attr("vector-effect", "non-scaling-stroke");
    line([].concat(M.land).join(""), box0[2], box0[1], 0.8); line([].concat(M.states).join(""), box0[2], "none", 0.8);
    line([].concat(M.rivers).join(""), box0[2], "none", 0.7); line([].concat(M.lakes).join(""), "none", box0[0], 0);
    const near = (p) => p.birth?.place?.lat != null && p.birth;
    const moves = !options.lines ? [] : tree.people.filter((c) => ok(c) && near(c) && (c.born ? c.born <= options.year : options.year >= 2025)).flatMap((c) => c.parents.filter(near).map((p) => ({ c, p, a: xy(p.birth.place), b: xy(c.birth.place) }))).filter((m) => Math.hypot(m.a[0] - m.b[0], m.a[1] - m.b[1]) > 3);
    const way = g.append("g").attr("fill", "none").attr("stroke-width", 1.4).attr("stroke-opacity", 0.6).selectAll("path").data(moves).join("path").attr("stroke", (m) => color(m.c)).attr("vector-effect", "non-scaling-stroke")
      .attr("stroke-dasharray", (m) => (m.c.parentDoubt ? "4 4" : null))
      .attr("d", ({ a, b }) => `M${a}Q${(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.18} ${(a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.18} ${b}`);
    const dot = g.append("g").selectAll("circle").data(places).join("circle").attr("cx", (p) => p.at[0]).attr("cy", (p) => p.at[1]).attr("fill", (p) => p.color).attr("fill-opacity", 0.85).attr("stroke", surface).attr("vector-effect", "non-scaling-stroke").attr("stroke-width", 1.5);
    const label = g.append("g").style("pointer-events", "none").selectAll("text").data(places).join("text").attr("font-weight", 550).attr("paint-order", "stroke").attr("stroke", box0[1]).attr("stroke-linejoin", "round").text((p) => p.name);
    const R = d3.scaleSqrt([1, 40], [4.5, 15]);
    function size() {
      dot.attr("r", (p) => R(p.list.length) / k);
      // bigger places name themselves first; a name that would run into another stays off until there is room
      const taken = [];
      label.attr("font-size", 13 / k).attr("stroke-width", 3 / k).attr("x", (p) => p.at[0] + (R(p.list.length) + 4) / k).attr("y", (p) => p.at[1] + 4.5 / k).attr("display", (p) => {
        const X = p.at[0] * k + R(p.list.length), Y = p.at[1] * k, b = [X, Y - 9, X + p.name.length * 7.2 + 8, Y + 9];
        if (taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return "none";
        taken.push(b);
        return null;
      });
    }
    hover(dot, (p) => [p.name, ...p.people.slice(0, 6).map((q) => q.name + (q.years ? ", " + q.years : "")), p.people.length > 6 ? `and ${p.people.length - 6} more` : ""]).on("click", (e, p) => list(p));
    let panel;
    function list(p) {
      if (p.people.length === 1) return select(p.people[0]);
      panel?.remove();
      panel = d3.select(el).append("div").attr("style", "position:absolute;left:var(--in);top:16px;max-height:calc(100% - 32px);width:260px;overflow:auto;background:var(--raise);border:1px solid var(--line);border-radius:10px;padding:12px 14px;z-index:4");
      panel.append("b").text(p.name);
      panel.selectAll("div").data(p.people.sort((a, b) => (a.born || 9999) - (b.born || 9999))).join("div").style("padding", "4px 0").append("button").attr("class", "link").text((q) => q.name + (q.years ? ", " + q.years : "")).on("click", (e, q) => select(q));
      panel.append("button").attr("class", "btn").style("margin-top", "8px").text("Close").on("click", () => panel.remove());
    }
    // frame the middle of the family, not the one journey overseas; keep the frame while the year moves
    const all = events.map((e) => xy(e.place));
    if (!all.length) { fit({ x: 500, y: -6300, width: 1000, height: 900 }); return; }
    const q = (i, t) => d3.quantile(all.map((a) => a[i]), t), x0 = q(0, 0.03), x1 = q(0, 0.95), y0 = q(1, 0.04), y1 = q(1, 0.97);
    fit({ x: x0, y: y0, width: Math.max(60, x1 - x0), height: Math.max(60, y1 - y0) }, 50);
    const lost = tree.events().filter((e) => ok(e.person) && e.year && !(e.place?.lat != null)).length;
    d3.select(el).append("div").attr("style", "position:absolute;left:var(--in);bottom:16px;max-width:calc(100% - 170px);font-size:13px;pointer-events:none;color:var(--soft);background:var(--bg);padding:4px 8px;border-radius:6px").text(`${shown.length} events in ${places.length} places. ${lost} dated events have no place on the map. Coastlines from Natural Earth.`);
  },
});
