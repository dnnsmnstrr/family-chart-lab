/* Weather at birth. The idea and the packed climate data come from Storigin, https://github.com/etienne0101/storigin
   (Apache License 2.0, see lib/storigin-LICENSE.txt). The code is our own. */
Lab.view({
  id: "weather",
  name: "Weather at birth",
  about: "Was it a cold winter or a warm summer? Each stripe is one year where the family lived, each dot is somebody born in that season.",
  icon: "M7 18h9a4 4 0 0 0 .6-7.9A6 6 0 0 0 5 9.6 4.3 4.3 0 0 0 7 18zM17 3v1.5M21.5 7.5H20M20.2 4.3l-1 1",
  options: { who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" } },
  draw(ctx) {
    const { d3, tree, focus, options, width, el, make, color, hover, css, mix, soft, ink, grid, surface, empty, select, weather, legend } = ctx;
    const C = ctx.climate();
    if (!C) return;
    const own = new Set(tree.ancestors(focus).map((a) => a.person));
    const group = tree.people.filter((p) => !p.living && (options.who === "all" || own.has(p)));
    const born = group.map((person) => ({ person, ...C.at(person.birth) })).filter((d) => d.season);
    const wrap = make("div", { className: "nums" });
    el.append(wrap);
    const text = (tag, t, className = "") => make(tag, { textContent: t, className });
    if (!born.length) return empty("Nobody here has a birth with a month and a place in Europe since 1500. The seasons before thermometers are only known for Europe.");

    /* ---- four rows of stripes, one for each season ---- */
    const warm = (n) => `${Math.abs(n).toFixed(1)}° ${n < 0 ? "colder" : "warmer"} than usual`, name = { winter: "Winter", spring: "Spring", summer: "Summer", autumn: "Autumn" };
    const cold = d3.least(born, (d) => d.off), hot = d3.greatest(born, (d) => d.off), who = (d) => make("button", { className: "link", textContent: d.person.short, onclick: () => select(d.person) });
    const lead = make("p", { className: "say" });
    if (born.length > 1) lead.append("The coldest start: ", who(cold), `, in the ${cold.season} of ${cold.year}, ${warm(cold.off)}. The warmest: `, who(hot), `, in the ${hot.season} of ${hot.year}, ${warm(hot.off)}.`);
    wrap.append(lead);
    const W = width - 32, H = 104, GAP = 36, L = 34, from = Math.max(C.from, Math.floor(d3.min(born, (d) => d.year) / 50) * 50), to = C.to;
    const x = d3.scaleLinear([from, to + 1], [L, W]), y = d3.scaleLinear([-6, 6], [H, 0]).clamp(true);
    const tone = d3.scaleLinear([-5, -1.5, 0, 1.5, 5], [css("cold"), mix(css("cold"), surface, 0.55), surface, mix(css("warm"), surface, 0.55), css("warm")]).clamp(true);
    const svg = d3.select(wrap).append("svg").attr("width", W).attr("height", 4 * (H + GAP) + 20).attr("role", "img").attr("aria-label", "The temperature of each season by year, with the births of the family");
    const cells = d3.rollup(born, (v) => v.length, (d) => d.cell), all = d3.sum(cells.values());
    C.seasons.forEach((season, s) => {
      const g = svg.append("g").attr("transform", `translate(0,${s * (H + GAP) + 24})`), here = born.filter((d) => d.season === season);
      g.append("text").attr("x", 0).attr("y", -8).attr("font-size", 15).attr("font-weight", 600).text(name[season]).append("tspan").attr("dx", 8).attr("font-weight", 400).attr("font-size", 13).style("fill", soft).text(`${here.length} born`);
      const years = d3.range(from, to + 1).map((year) => ({ year, off: d3.sum(cells, ([c, n]) => C.value(year, s, c) * n) / all }));
      g.append("g").attr("shape-rendering", "crispEdges").selectAll("rect").data(years).join("rect").attr("x", (d) => x(d.year)).attr("width", x(from + 1) - x(from) + 0.5).attr("height", H).attr("fill", (d) => tone(d.off));
      g.append("line").attr("x1", L).attr("x2", W).attr("y1", H / 2).attr("y2", H / 2).attr("stroke", soft).attr("stroke-opacity", 0.5);
      for (const v of [-4, 4]) g.append("text").attr("x", L - 6).attr("y", y(v) + 4).attr("text-anchor", "end").attr("font-size", 12).style("fill", soft).text((v > 0 ? "+" : "−") + Math.abs(v) + "°");
      hover(g.append("g").selectAll("circle").data(here).join("circle").attr("cx", (d) => x(d.year + 0.5)).attr("cy", (d) => y(d.off)).attr("r", 5).attr("fill", (d) => color(d.person)).attr("stroke", surface).attr("stroke-width", 1.6),
        (d) => [d.person.name, `Born ${d.person.birth.text} in ${d.person.birth.place.name}`, `${name[season]} of ${d.year}: about ${(d.mean + d.off).toFixed(1)} °C, ${warm(d.off)}`], (d) => d.person);
    });
    svg.append("g").selectAll("text").data(x.ticks(W / 80)).join("text").attr("x", (d) => x(d)).attr("y", 4 * (H + GAP) + 8).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
    wrap.append(text("p", `Blue stripes were colder than the average of the 20th century, red ones warmer. A dot shows the season at the birthplace itself. These temperatures are worked out from early thermometers, harvest dates and archives, so the further back, the less certain. ${group.length - born.length} people have no birth with a month and a place in Europe.`, "note"));

    /* ---- the days that a station measured ---- */
    const days = weather ? group.filter((p) => weather[p.id]).map((person) => ({ person, ...weather[person.id] })).sort((a, b) => a.max + a.min - b.max - b.min) : [];
    if (days.length) {
      wrap.append(text("h3", "Measured on the day itself"), text("p", `For ${days.length} births a weather station within 50 km was already keeping a record. From the coldest day to the warmest.`, "say"));
      const narrow = W < 620, A = narrow ? 0 : 190, B = narrow ? 0 : 250, row = narrow ? 62 : 34, t = d3.scaleLinear([Math.min(-10, d3.min(days, (d) => d.min)), Math.max(30, d3.max(days, (d) => d.max))], [A + 34, W - B - 34]);
      const s = d3.select(wrap).append("svg").attr("width", W).attr("height", days.length * row + 34).attr("role", "img").attr("aria-label", "Lowest and highest temperature on the day of birth");
      s.append("g").selectAll("line").data(t.ticks(6)).join("line").attr("x1", t).attr("x2", t).attr("y1", 22).attr("y2", days.length * row + 28).attr("stroke", (d) => (d ? grid : soft));
      s.append("g").selectAll("text").data(t.ticks(6)).join("text").attr("x", t).attr("y", 12).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => `${d}°`.replace("-", "−"));
      const deg = (n) => Math.round(n).toString().replace("-", "−") + "°", g = s.append("g").selectAll("g").data(days).join("g").attr("transform", (d, i) => `translate(0,${28 + i * row})`), mid = narrow ? 44 : row / 2;
      const sky = (d) => [d.snow ? `${d.snow} cm of snow` : "", d.rain > 0 ? `${d.rain} mm of ${d.max <= 0 ? "snow" : "rain"}` : d.rain === 0 ? "dry" : ""].filter(Boolean).join(", ");
      g.append("text").attr("y", narrow ? 16 : mid + 5).attr("font-size", 14).attr("font-weight", 600).text((d) => d.person.short).append("tspan").attr("font-weight", 400).attr("dx", 6).attr("font-size", 13).style("fill", soft).text((d) => d.person.born);
      g.append("text").attr("x", narrow ? W : W - B + 14).attr("y", narrow ? 16 : mid + 5).attr("text-anchor", narrow ? "end" : "start").attr("font-size", 13).style("fill", soft).text((d) => (narrow ? sky(d) : [sky(d), d.station.replace(/ \(.*/, "")].filter(Boolean).join(", ")));
      // the names stand clear of the lines behind them
      g.selectAll("text").attr("paint-order", "stroke").attr("stroke", surface).attr("stroke-width", 5);
      const bar = g.append("rect").attr("x", (d) => t(d.min)).attr("width", (d) => Math.max(8, t(d.max) - t(d.min))).attr("y", mid - 6).attr("height", 12).attr("rx", 6).attr("fill", (d) => color(d.person));
      g.append("text").attr("x", (d) => t(d.min) - 6).attr("y", mid + 4).attr("text-anchor", "end").attr("font-size", 12.5).text((d) => deg(d.min));
      g.append("text").attr("x", (d) => Math.max(t(d.min) + 8, t(d.max)) + 6).attr("y", mid + 4).attr("font-size", 12.5).text((d) => deg(d.max));
      hover(bar, (d) => [d.person.name, `Born ${d.person.birth.text} in ${d.person.birth.place.name}`, `${deg(d.min)} to ${deg(d.max)}${sky(d) ? ", " + sky(d) : ""}`, `Measured in ${d.station}, ${d.km} km away`], (d) => d.person);
      wrap.append(text("p", "Measurements: Global Historical Climatology Network, NOAA.", "note"));
    }
    wrap.append(text("p", "Seasons: Luterbacher and others 2004, Xoplaki and others 2005, from NOAA's public climate archive, packed by Storigin.", "note"));
  },
});
