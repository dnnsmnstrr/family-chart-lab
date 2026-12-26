/* Moving dots. The idea of one set of dots that travels between the views comes from a video by Samuel Spike,
   https://x.com/samspike_/status/2135941034236621101. The code is our own. Coastlines: Natural Earth, public domain. */
Lab.view({
  id: "dots",
  name: "Moving dots",
  about: "Everybody is one dot. Change the arrangement and watch where each of them goes. Click a dot to follow that person.",
  icon: "M6 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM18 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM12 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM6 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM18 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  options: {
    as: { label: "Arrange", choices: { tree: "Around one person", years: "By birth year", lives: "One line per life", map: "By birthplace", names: "By surname" }, value: "tree" },
    who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" },
  },
  draw(ctx) {
    const { d3, tree, focus, options, width, height, color, hover, canvas, css, surface, soft, ink, line, grid, chosen, onSelect, empty } = ctx;
    if (options.as === "map" && !window.MAPDATA) { empty("Loading the map."); Lab.load("map-data.js").then(ctx.redraw, () => empty("The map could not be loaded. Check the connection and reload.")); return; }
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), people = options.who === "all" ? tree.people : [...own], n = people.length;
    let zoom = 1, name;
    const W = width, R = Math.max(1.8, Math.min(8, Math.sqrt((W * height) / n) * 0.15));
    // whoever has no place in an arrangement waits in rows at the bottom, beside the button
    const [has, lack] = { tree: [() => true, "not connected"], years: [(p) => p.born, "without a birth year"], lives: [(p) => p.born, "without a birth year"], map: [(p) => p.birth?.place?.lat != null, "without a known birthplace"], names: [(p) => p.surname, "without a surname"] }[options.as];
    const per = Math.max(1, Math.floor((W - 170) / (R * 2.4))), rows = Math.ceil(people.filter((p) => !has(p)).length / per), TEXT = options.as === "years" || options.as === "names" ? 1 : W < 700 ? 3 : 1;
    const TOP = 34, FOOT = Math.max(56, TEXT * 17 + 16 + Math.max(rows * R * 2.4, W < 700 ? 48 : 0)), H = height - TOP - FOOT;
    const at = new Map(), labels = [], now = new Date().getFullYear();
    const { g, fit } = canvas({ max: 30, min: 0.5, onZoom: (k) => { zoom = k; size(); } });
    let note = "", under = () => {};
    const back = g.append("g").style("pointer-events", "none");
    const GOLD = Math.PI * (3 - Math.sqrt(5)), swarm = (list, x, y, gap) => list.forEach((p, i) => { const a = i * GOLD, r = gap * Math.sqrt(i); at.set(p, [x + r * Math.cos(a), y + r * Math.sin(a)]); });
    const years = () => { const known = people.filter(has); return [known, d3.scaleLinear(d3.extent(known, (p) => p.born), [40, W - 40])]; };
    const axis = (x) => under = () => { for (const t of x.ticks(W / 90)) { back.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", TOP).attr("y2", TOP + H).attr("stroke", grid); back.append("text").attr("x", x(t)).attr("y", 22).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text(t); } };

    const arrange = {
      /* rings of parents, children and partners around the person in the middle */
      tree() {
        const from = new Map([[focus, null]]), allowed = new Set(people), steps = new Map([[focus, 0]]);
        for (const [p] of from) for (const q of [...p.parents, ...p.children, ...p.partners]) if (allowed.has(q) && !from.has(q)) { from.set(q, p); steps.set(q, steps.get(p) + 1); }
        const root = d3.stratify().id((p) => p.id).parentId((p) => from.get(p)?.id)([...from.keys()]);
        const deep = root.height || 1, far = Math.min(W, H) / 2 - 8;
        d3.tree().size([2 * Math.PI, 1]).separation((a, b) => (a.parent === b.parent ? 1 : 1.6) / Math.max(1, a.depth))(root);
        // the outer rings are crowded, so the inner ones move closer together
        root.each((d) => { const r = far * (d.depth / deep) ** 0.8; at.set(d.data, [W / 2 + r * Math.sin(d.x), TOP + H / 2 - r * Math.cos(d.x)]); });
        under = () => {
          for (let i = 1; i <= deep; i++) back.append("circle").attr("cx", W / 2).attr("cy", TOP + H / 2).attr("r", far * (i / deep) ** 0.8).attr("fill", "none").attr("stroke", grid);
          back.append("path").attr("fill", "none").attr("stroke", line).attr("vector-effect", "non-scaling-stroke").attr("d", root.links().map(({ source: s, target: t }) => `M${at.get(s.data)}L${at.get(t.data)}`).join(""));
        };
        note = `Each ring is one step further from ${focus.short}: a parent, a child or a partner.`;
      },
      years() {
        const [known, x] = years(), bin = d3.group(d3.sort(known, (p) => p.born), (p) => Math.round(x(p.born) / (R * 2.3))), most = d3.max(bin.values(), (l) => l.length) || 1, step = Math.min(R * 2.3, H / most);
        for (const [b, list] of bin) list.forEach((p, i) => at.set(p, [b * R * 2.3, TOP + H / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step]));
        axis(x);
      },
      lives() {
        const [known] = years(), x = d3.scaleLinear([d3.min(known, (p) => p.born), now], [40, W - 40]), rows = d3.sort(known, (p) => p.born), step = H / rows.length;
        rows.forEach((p, i) => at.set(p, [x(p.born), TOP + (i + 0.5) * step]));
        axis(x);
        const years_ = under;
        under = () => { years_(); back.append("g").attr("stroke-width", Math.max(0.7, Math.min(4, step * 0.55))).selectAll("line").data(rows.filter((p) => p.died || p.living)).join("line").attr("x1", (p) => at.get(p)[0]).attr("x2", (p) => x(p.died ?? now)).attr("y1", (p) => at.get(p)[1]).attr("y2", (p) => at.get(p)[1]).attr("stroke", color).attr("stroke-opacity", 0.55); };
        note = "The line ends with the death. A dot without a line has no known death date.";
      },
      map() {
        const M = window.MAPDATA, xy = (p) => [p.lon * 100, -100 * (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360))];
        const known = people.filter((p) => p.birth?.place?.lat != null), spots = d3.groups(known, (p) => xy(p.birth.place).map(Math.round).join()).map(([, list]) => ({ list, at: xy(list[0].birth.place), name: list[0].birth.place.name }));
        // the frame holds nearly everybody; the few born far away are outside it
        const edge = (i, q) => d3.quantile(d3.sort(known.map((p) => xy(p.birth.place)[i])), q) ?? 0, [x0, x1, y0, y1] = [edge(0, 0.04), edge(0, 0.96), edge(1, 0.04), edge(1, 0.96)];
        const k = Math.min((W * 0.8) / Math.max(60, x1 - x0), (H * 0.86) / Math.max(60, y1 - y0)), put = ([x, y]) => [W / 2 + (x - (x0 + x1) / 2) * k, TOP + H / 2 + (y - (y0 + y1) / 2) * k];
        for (const s of spots) { const [x, y] = put(s.at); swarm(s.list, x, y, R * 1.15); labels.push({ x, y: y + R * 1.15 * Math.sqrt(s.list.length) + R + 3, text: s.name, n: s.list.length }); }
        under = () => {
          const [ox, oy] = put([0, 0]), land = back.append("g").attr("transform", `translate(${ox},${oy}) scale(${k / 10})`), draw = (d, stroke, fill) => land.append("path").attr("d", [].concat(d).join("")).attr("fill", fill).attr("stroke", stroke).attr("vector-effect", "non-scaling-stroke").attr("stroke-width", 0.8);
          draw(M.land, css("water"), css("land")); draw(M.states, css("water"), "none"); draw(M.rivers, css("water"), "none");
        };
        const out = known.filter((p) => { const [x, y] = at.get(p); return x < 0 || x > W || y < TOP || y > TOP + H; }).length;
        note = out ? `${out} were born outside this part of the map. Zoom out to see them.` : "";
      },
      names() {
        const known = people.filter((p) => p.surname), groups = d3.sort(d3.groups(known, (p) => p.surname), (d) => -d[1].length);
        const root = d3.pack().size([W - 24, H]).padding(16)(d3.hierarchy({ groups }, (d) => d.groups).sum((d) => (d[1] ? d[1].length + 1 : 0))), dense = d3.min(root.leaves(), (d) => d.r / Math.sqrt(d.data[1].length)) ?? 1;
        for (const d of root.leaves()) { swarm(d3.sort(d.data[1], (p) => p.born ?? 9999), d.x + 12, d.y + TOP, Math.min(R * 2, dense * 0.8)); labels.push({ x: d.x + 12, y: d.y + TOP + d.r + 2, text: d.data[0], n: d.data[1].length }); }
      },
    };
    arrange[options.as]();
    const missing = people.filter((p) => !at.has(p));
    missing.forEach((p, i) => at.set(p, [16 + R + (i % per) * R * 2.4, TOP + H + 12 + TEXT * 17 + R + Math.floor(i / per) * R * 2.4]));

    under();
    const words = g.append("g").style("pointer-events", "none"); name = words.selectAll("text").data(d3.sort(labels, (l) => -l.n)).join("text").attr("text-anchor", "middle").attr("font-weight", 550).attr("paint-order", "stroke").attr("stroke", options.as === "map" ? css("land") : surface).attr("stroke-linejoin", "round").attr("x", (l) => l.x).attr("y", (l) => l.y).text((l) => l.text);
    if (options.as === "map") g.append("rect").attr("x", -W).attr("width", 3 * W).attr("y", TOP + H).attr("height", FOOT + height).attr("fill", surface);
    const caption = [missing.length && `${missing.length} ${lack}.`, note].filter(Boolean).join(" "), rowsOf = [""];
    for (const w of caption.split(" ")) { if ((rowsOf.at(-1) + w).length * 6.7 > W - 32) rowsOf.push(""); rowsOf[rowsOf.length - 1] += w + " "; }
    g.append("text").attr("font-size", 13).style("fill", soft).selectAll("tspan").data(rowsOf).join("tspan").attr("x", 16).attr("y", (d, i) => TOP + H + 18 + i * 17).text((d) => d);
    const dots = g.append("g").selectAll("circle").data(people).join("circle").attr("fill", color).attr("stroke", surface).attr("stroke-width", R > 3 ? 1 : 0.4);
    hover(dots, (p) => p, (p) => p);

    /* ---- from where they were to where they belong ---- */
    const same = this.of === tree && this.was, was = same || new Map(), home = [W / 2, TOP + H / 2];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || n > 4000, moved = same && this.as !== options.as + focus.id + options.who;
    const put = (s) => s.attr("cx", (p) => at.get(p)[0]).attr("cy", (p) => at.get(p)[1]);
    if (moved && !calm) {
      dots.attr("cx", (p) => (was.get(p) || home)[0]).attr("cy", (p) => (was.get(p) || home)[1]);
      put(dots.transition().duration(1100).delay((p) => Math.min(500, Math.abs((p.born ?? 1700) - 1700) * 1.4)).ease(d3.easeCubicInOut));
      for (const layer of [back, words]) layer.style("opacity", 0).transition().delay(900).duration(600).style("opacity", 1);
    } else put(dots);
    words.raise();
    this.of = tree; this.was = at; this.as = options.as + focus.id + options.who;

    // the person who is open keeps a ring, through every arrangement
    const mark = () => dots.attr("stroke", (p) => (p === chosen() ? ink : surface)).attr("stroke-width", (p) => (p === chosen() ? Math.max(2, R * 0.6) : R > 3 ? 1 : 0.4)).attr("r", (p) => (p === chosen() || p === focus ? Math.max(5, R * 1.7) : R)).filter((p) => p === chosen()).raise();
    onSelect(mark); mark();

    function size() {
      const taken = [];
      name?.attr("font-size", 13 / zoom).attr("stroke-width", 3 / zoom).attr("dy", 12 / zoom).attr("display", (l) => {
        // the small groups name themselves once there is room
        if (l.n < (options.as === "names" ? 4 : 2) / zoom) return "none";
        const w = l.text.length * 7.2 + 8, x = l.x * zoom, y = l.y * zoom, b = [x - w / 2, y, x + w / 2, y + 17];
        if (taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return "none";
        taken.push(b);
        return null;
      });
    }
    fit({ x: 0, y: 0, width: W, height }, 0);
  },
});
