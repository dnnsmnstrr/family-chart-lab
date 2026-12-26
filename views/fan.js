/* Fan chart. Layout and label fitting ported from Kindred, https://github.com/abullard1/kindred
   (src/tree.js, MIT License, Copyright (c) 2026 Kindred contributors; see lib/kindred-LICENSE.txt).
   The ideas for hatching, "?" places and counts come from proegerfamily.com, the brothers and sisters from Family Folio. */
Lab.view({
  id: "fan",
  name: "Fan chart",
  about: "Ancestors in rings around one person. The better proven, the stronger the colour; hatched means only probable. Zoom in to read the outer rings.",
  icon: "M3 18a9 9 0 0 1 18 0M8 18a4 4 0 0 1 8 0M12 9v5M5.6 11.6l3.5 3.5M18.4 11.6l-3.5 3.5",
  options: {
    depth: { label: "Generations", min: 2, max: 14, value: 7 },
    even: { label: "Same width for every line", value: false },
    sure: { label: "How sure we are", value: true },
    gaps: { label: "Unknown parents", value: true },
    siblings: { label: "Brothers and sisters", value: false },
  },
  draw({ d3, tree, focus, options, color, inkOn, mix, hover, canvas, surface, ink, soft, line, panel, proofWords }) {
    const RINGS = [65, 147, 135, 118, 92, 84, 78, 73, 68, 65, 62], rad = (a) => (a * Math.PI) / 180;
    const cells = [], gaps = [], STRIP = options.siblings ? 46 : 0;
    // everybody known, and a "?" where a parent is missing. One "?" stands for both parents
    const above = (node) => {
      const known = node.person.parents, open = !options.gaps || node.gen + 1 >= options.depth || known.length > 1 || node.person.living ? [] : [{ gap: true, gen: node.gen + 1, person: node.person, key: node.key + (known[0]?.sex === "F" ? 0 : 1) + "?", children: [], mass: 0.55, both: !known.length }];
      // father first, as in the rest of the ring
      return known[0]?.sex === "F" ? [...open, ...node.children] : [...node.children, ...open];
    };
    // wide lines keep more room, but the thin ones never vanish
    const power = (gen) => (options.even ? 0 : gen === 0 ? 0.34 : gen === 1 ? 0.56 : 0.91);
    (function place(node, a, b, r, loose) {
      const w = (RINGS[node.gen] ?? 58) + (node.gen ? STRIP : 0), kin = above(node), weak = loose || node.person.proof === "q";
      (node.gap ? gaps : cells).push({ ...node, a, b, r, w, weak, loose, arc: rad(b - a) * (r + w * 0.45) });
      const weight = kin.map((c) => c.mass ** power(node.gen)), sum = d3.sum(weight);
      let from = a;
      // whatever stands on a probable link is itself only probably an ancestor
      kin.forEach((c, i) => { const to = from + ((b - a) * weight[i]) / sum; place(c, from, to, r + w, !c.gap && (weak || !!node.person.parentDoubt)); from = to; });
    })(tree.ancestry(focus, options.depth), -106, 106, 0, false);
    const [middle, ...rest] = cells;

    const { svg, g, fit } = canvas({ max: 30, onZoom: (k) => letters(k) });
    const arc = d3.arc().innerRadius((c) => c.r).outerRadius((c) => c.r + c.w).startAngle((c) => rad(c.a)).endAngle((c) => rad(c.b));
    // how much of the colour is left, by how well the person is proven
    const PALE = { r: 0, i: 0.1, k: 0.1, p: 0.4, t: 0.62, q: 0.62 }, plain = (c) => mix(color(c.person), surface, Math.min(0.5, 0.05 + c.gen * 0.045));
    const fill = (c) => (options.sure ? mix(color(c.person), surface, c.weak ? PALE.q : c.person.living ? 0.1 : PALE[c.person.proof] ?? 0.4) : plain(c));
    const defs = svg.insert("defs", ":first-child"), hatches = new Map();
    const hatch = (c) => {
      const paint = color(c.person);
      if (!hatches.has(paint)) {
        const id = "hatch" + hatches.size, p = defs.append("pattern").attr("id", id).attr("width", 9).attr("height", 9).attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
        p.append("rect").attr("width", 9).attr("height", 9).attr("fill", mix(paint, surface, 0.8));
        p.append("rect").attr("width", 3).attr("height", 9).attr("fill", mix(paint, surface, 0.5));
        hatches.set(paint, `url(#${id})`);
      }
      return hatches.get(paint);
    };
    const cell = g.selectAll("g").data(rest).join("g");
    const path = cell.append("path").attr("d", arc).attr("fill", (c) => (options.sure && c.weak ? hatch(c) : fill(c))).attr("stroke", surface).attr("stroke-width", 2);
    // without the hatching somebody who is only probable gets a dashed edge
    cell.filter((c) => !options.sure && c.person.proof === "q").append("path").attr("d", (c) => arc({ ...c, r: c.r + 3, w: c.w - 6 })).attr("fill", "none").attr("stroke", ink).attr("stroke-opacity", 0.55).attr("stroke-dasharray", "4 4").style("pointer-events", "none");
    const words = cell.append("g").attr("text-anchor", "middle").style("pointer-events", "none")
      .attr("transform", (c) => { const m = (c.a + c.b) / 2, at = c.r + STRIP + (c.w - STRIP) / 2; return `translate(${at * Math.sin(rad(m))},${-at * Math.cos(rad(m))}) rotate(${m + (m < 0 ? 90 : -90)})`; });

    /* ---- places for the parents nobody has found yet ---- */
    const open = g.append("g").selectAll("g").data(gaps).join("g");
    const blank = open.append("path").attr("d", (c) => arc({ ...c, r: c.r + 3, w: c.w - 6, a: c.a + 0.15, b: c.b - 0.15 })).attr("fill", "transparent").attr("stroke", soft).attr("stroke-opacity", 0.7).attr("stroke-dasharray", "5 5");
    open.append("text").attr("text-anchor", "middle").style("pointer-events", "none").style("fill", soft).attr("font-weight", 600).attr("font-size", (c) => Math.min(30, c.arc * 0.6)).attr("dy", ".35em").text("?")
      .attr("transform", (c) => { const m = rad((c.a + c.b) / 2), at = c.r + c.w / 2; return `translate(${at * Math.sin(m)},${-at * Math.cos(m)})`; });
    hover(blank, (c) => [c.both ? `The parents of ${c.person.name} are not known yet` : `${c.person.parents[0].sex === "F" ? "The father" : "The mother"} of ${c.person.name} is not known yet`], (c) => c.person);

    /* ---- brothers and sisters, on the inner edge of the ancestor's place ---- */
    const tiles = !STRIP ? [] : rest.flatMap((c) => { const list = d3.sort(c.person.siblings, (p) => p.born ?? 9999), step = Math.min((c.b - c.a) / (list.length || 1), 40 / rad(c.r)); return list.map((person, i) => ({ person, of: c, r: c.r + 2, w: STRIP - 8, a: c.a + step * i + 0.1, b: c.a + step * (i + 1) - 0.1 })); });
    const tile = g.append("g").selectAll("g").data(tiles).join("g");
    const slab = tile.append("path").attr("d", arc).attr("fill", panel).attr("stroke", line);
    const first = tile.append("text").attr("text-anchor", "middle").attr("dy", ".35em").style("pointer-events", "none").attr("transform", (t) => { const m = (t.a + t.b) / 2, at = t.r + t.w / 2; return `translate(${at * Math.sin(rad(m))},${-at * Math.cos(rad(m))}) rotate(${m + (m < 0 ? 90 : -90)})`; })
      .attr("font-size", (t) => (t.size = Math.min(12, rad(t.b - t.a) * t.r * 0.7, (t.w - 6) / (t.person.first.length * 0.58)))).text((t) => t.person.first);
    hover(slab, (t) => [t.person.name, t.person.dates, `${{ M: "Brother", F: "Sister" }[t.person.sex] || "Brother or sister"} of ${t.of.person.short}`], (t) => t.person);

    /* ---- how many of each generation are known, at the end of its ring ---- */
    const rings = d3.groups(rest, (c) => c.gen).map(([gen, list]) => ({ gen, n: list.length, r: list[0].r, w: list[0].w, text: `${list.length}/${2 ** gen}` }));
    const count = g.append("g").attr("text-anchor", "middle").style("pointer-events", "none").selectAll("text").data(options.gaps ? rings : []).join("text").attr("font-weight", 600).style("fill", (d) => (d.n === 2 ** d.gen ? ink : soft))
      .attr("x", (d) => (d.r + d.w / 2) * Math.sin(rad(106))).attr("y", (d) => -(d.r + d.w / 2) * Math.cos(rad(106)) + 26).text((d) => d.text);

    const core = g.append("circle").datum(middle).attr("r", 57).attr("fill", panel).attr("stroke", soft).attr("stroke-width", 1.5);
    g.append("text").attr("text-anchor", "middle").attr("y", 11).attr("font-size", 32).attr("font-weight", 600).style("pointer-events", "none").text(focus.short.split(" ").map((w) => w[0]).join(""));
    g.append("text").attr("text-anchor", "middle").attr("y", 88).attr("font-size", 20).attr("font-weight", 600).text(focus.short);

    function letters(k) {
      first.attr("display", (t) => (t.size * k < 6.5 ? "none" : null));
      count.each(function (d) { const size = Math.min(20, Math.max(15, 12 / k), (d.w - 6) / (d.text.length * 0.56)); this.setAttribute("font-size", size); this.setAttribute("display", size * k < 7 ? "none" : "inline"); });
      words.each(function (c) {
        const room = c.w - STRIP - 14, name = c.person.short, colour = options.sure && c.weak ? ink : inkOn(fill(c));
        const size = Math.min(c.arc * 0.42, c.gen < 4 ? 24 : 19, Math.max(11, 13 / k), (room / (name.length * 0.54)));
        let text = name, big = size;
        if (size * k < 8.5) {
          text = name.split(" ")[0];
          big = Math.min(c.arc * 0.42, 24, Math.max(11, 11 / k), room / (text.length * 0.56));
          if (big * k < 7.2) {
            // the inner rings keep initials when there is no room for a name
            text = c.gen < 4 ? name.split(" ").map((w) => w[0]).join("") : "";
            big = Math.min(c.arc * 0.42, 60, 11 / k);
          }
        }
        const years = text === name && c.person.years && c.arc > big * 2.7 && big * k > 10 ? c.person.years : "";
        const key = text + years + big.toFixed(1);
        if (this.dataset.now === key) return;
        this.dataset.now = key;
        const t = d3.select(this).html("");
        if (text) t.append("text").attr("font-size", big).attr("font-weight", 550).attr("y", years ? -big * 0.1 : big * 0.35).style("fill", colour).text(text);
        if (years) t.append("text").attr("font-size", Math.min(big * 0.78, room / (years.length * 0.54))).attr("y", big * 0.95).style("fill", colour).style("opacity", 0.8).text(years);
      });
    }
    const about = (c) => [c.person.name, c.person.dates || "No dates yet", !c.person.living && c.gen && proofWords[c.person.proof], c.loose && "Only probably an ancestor: a link on the way is not proven", c.doubt && "Link to the parents is only probable"];
    hover(core, about, (c) => c.person);
    hover(path, about, (c) => c.person)
      // light up the way down to the middle
      .on("pointerenter", (e, c) => cell.style("opacity", (o) => (c.key.startsWith(o.key) ? 1 : 0.35)))
      .on("pointerleave", () => cell.style("opacity", null));
    fit();
  },
});
