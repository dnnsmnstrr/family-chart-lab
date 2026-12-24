/* All relatives. The idea of showing every ancestor together with their other descendants comes from Topola,
   https://github.com/PeWu/topola. The code is our own.
   A block is a piece of the drawing with its width known row by row, so that blocks can be pushed close together. */
Lab.view({
  id: "relatives",
  name: "All relatives",
  about: "Ancestors with their brothers and sisters, and everybody who comes from them. Solid cards are the direct line. Dashed means only probable.",
  icon: "M9 3h6v4H9zM2 17h5v4H2zM9.5 17h5v4h-5zM17 17h5v4h-5zM12 7v10M4.5 17v-5h15v5",
  options: {
    up: { label: "Generations up", min: 1, max: 10, value: 3 },
    side: { label: "Include", choices: { all: "All descendants", siblings: "Only siblings", none: "Direct line" }, value: "all" },
  },
  draw({ d3, tree, focus, width, height, options, color, mix, inkOn, hover, canvas, surface, soft, ink }) {
    const W = 104, H = 60, ROW = 134, PAIR = W + 16, NEAR = 14, FAR = 40;
    const direct = new Set(tree.ancestors(focus, options.up + 1).map((a) => a.person)), seen = new Set();

    const block = () => ({ cards: [], lines: [], pairs: [], ext: new Map() });
    const put = (b, person, x, row, main) => {
      b.cards.push({ person, x, row, main });
      const e = b.ext.get(row) || [Infinity, -Infinity];
      b.ext.set(row, [Math.min(e[0], x - W / 2), Math.max(e[1], x + W / 2)]);
    };
    const move = (b, dx) => {
      for (const c of [...b.cards, ...b.pairs]) c.x += dx;
      for (const l of b.lines) { l.x1 += dx; l.x2 += dx; }
      for (const e of b.ext.values()) { e[0] += dx; e[1] += dx; }
      return b;
    };
    const join = (a, b) => {
      a.cards.push(...b.cards); a.lines.push(...b.lines); a.pairs.push(...b.pairs);
      for (const [row, [lo, hi]] of b.ext) { const e = a.ext.get(row) || [Infinity, -Infinity]; a.ext.set(row, [Math.min(e[0], lo), Math.max(e[1], hi)]); }
      return a;
    };
    // how far b has to move to stand right of a
    const apart = (a, b, gap) => d3.max([...b.ext].filter(([row]) => a.ext.has(row)), ([row, [lo]]) => a.ext.get(row)[1] - lo + gap) ?? -Infinity;

    // the children of one or more families, side by side under their parents: groups are {family, x, kids}
    function brood(b, groups, row) {
      const kids = block(), tops = [];
      groups.forEach(({ family, x, kids: list }, lane) => {
        for (const p of list) {
          const k = descend(p, row - 1), dx = apart(kids, k, NEAR);
          if (dx > -Infinity) move(k, dx);
          tops.push({ card: k.cards[0], x, lane, family });
          join(kids, k);
        }
      });
      if (!tops.length) return;
      move(kids, d3.mean(groups, (g) => g.x) - (tops[0].card.x + tops.at(-1).card.x) / 2);
      for (const t of tops) b.lines.push({ x1: t.x, x2: t.card.x, row, lane: t.lane, doubt: t.family.linkDoubt });
      join(b, kids);
    }
    // a person with partners, children, grandchildren and so on. The person is the first card
    function descend(p, row) {
      const b = block(), again = seen.has(p) || (direct.has(p) && p !== focus);
      put(b, p, 0, row, p === focus);
      if (again || (options.side !== "all" && p !== focus)) return b;
      seen.add(p);
      // the first partner stands to the right, the second to the left, any others further right
      let n = 0;
      const groups = p.families.map((family) => {
        const q = family.partners.find((o) => o !== p);
        if (!q) return { family, x: 0, kids: family.children };
        const x = [PAIR, -PAIR][n] ?? n * PAIR, near = n++ < 2;
        put(b, q, x, row);
        b.pairs.push({ x: near ? x / 2 : x - PAIR / 2, row });
        return { family, x: near ? x / 2 : x, kids: family.children };
      }).sort((a, c) => a.x - c.x);
      brood(b, groups, row);
      return b;
    }
    // a couple in the direct line, their other children, and their own parents to the left and right
    function ascend(family, child, row) {
      const b = block(), pair = family.partners, at = pair.map((_, i) => (i - (pair.length - 1) / 2) * PAIR), groups = [];
      const others = (list) => (options.side === "none" ? list.filter((p) => p === focus) : list.filter((p) => p !== child || p === focus));
      pair.forEach((p, i) => put(b, p, at[i], row, true));
      if (pair.length > 1) b.pairs.push({ x: 0, row, main: true });
      if (options.side === "all") pair.forEach((p, i) => {
        let x = at[i];
        for (const f of p.families) if (f !== family) {
          const q = f.partners.find((o) => o !== p);
          if (q) { const way = i || pair.length < 2 ? 1 : -1; x += way * PAIR; put(b, q, x, row); b.pairs.push({ x: x - way * PAIR / 2, row }); }
          groups.push({ family: f, x, kids: f.children });
        }
      });
      groups.push({ family, x: 0, kids: others(family.children) });
      groups.sort((a, c) => a.x - c.x);
      brood(b, groups.filter((g) => g.kids.length), row);
      b.x = 0;
      if (row < options.up) {
        const ups = pair.map((p) => (p.childOf[0]?.partners.length ? ascend(p.childOf[0], p, row + 1) : null));
        ups.forEach((u, i) => {
          if (!u) return;
          const left = !i && pair.length > 1, wish = at[i] - u.x + (pair.length < 2 || !ups[1 - i] ? 0 : left ? -W / 2 - 8 : W / 2 + 8);
          const dx = left ? Math.min(wish, -apart(u, b, FAR)) : Math.max(wish, apart(b, u, FAR));
          move(u, dx);
          b.lines.push({ x1: u.x + dx, x2: at[i], row: row + 1, main: true, doubt: pair[i].parentDoubt });
          join(b, u);
        });
      }
      return b;
    }

    const home = focus.childOf[0], all = home?.partners.length ? ascend(home, focus, 1) : descend(focus, 0);
    const { svg, g, zoom, fit } = canvas({ max: 40, onZoom: (k) => letters(k) }), y = (row) => -row * ROW, gap = ROW - H;
    // the direct line turns higher up than the others, so that lines that cross stay apart
    const path = (l) => { const top = y(l.row) + (l.main ? 0 : H / 2), bend = y(l.row) + H / 2 + (l.main ? gap * 0.28 : gap * 0.62 + (l.lane % 3) * 7); return `M${l.x1} ${top}V${bend}H${l.x2}V${y(l.row - 1) - H / 2}`; };
    const line = (list, stroke, width) => g.append("g").attr("fill", "none").attr("stroke-linejoin", "round").attr("stroke", stroke).attr("stroke-width", width).selectAll("path").data(list).join("path").attr("d", path);
    const side = all.lines.filter((l) => !l.main), main = all.lines.filter((l) => l.main), dash = (l) => (l.doubt ? "6 5" : null);
    line(side, mix(soft, surface, 0.45), 1.5).attr("stroke-dasharray", dash);
    line(main, surface, 8);
    line(main, ink, 2.6).attr("stroke-dasharray", dash);
    // a short bar joins partners
    g.append("g").selectAll("path").data(all.pairs).join("path").attr("d", (m) => `M${m.x - 10} ${y(m.row)}h20`).attr("stroke", (m) => (m.main ? ink : mix(soft, surface, 0.45))).attr("stroke-width", (m) => (m.main ? 2.6 : 1.5));
    const card = g.append("g").attr("text-anchor", "middle").selectAll("g").data(all.cards).join("g").attr("transform", (c) => `translate(${c.x},${y(c.row)})`);
    const fill = (c) => (c.main ? color(c.person) : mix(color(c.person), surface, 0.82));
    const box = card.append("rect").attr("x", -W / 2).attr("y", -H / 2).attr("width", W).attr("height", H).attr("rx", 8)
      .attr("fill", fill).attr("stroke", (c) => (c.person === focus ? ink : color(c.person))).attr("stroke-width", (c) => (c.person === focus ? 4 : 1.4))
      .attr("stroke-dasharray", (c) => (c.person.proof === "q" ? "5 4" : null));
    const words = card.append("g").style("pointer-events", "none");
    let was;
    function letters(k) {
      // far away there is only room for a first name, and further away for none
      const mode = k < 0.2 ? 0 : k < 0.6 ? 1 : 2;
      if (mode === was) return;
      was = mode;
      words.html("").each(function (c) {
        if (!mode) return;
        const p = c.person, t = d3.select(this), first = p.short.split(" ")[0], last = p.short.slice(first.length + 1), paint = c.main ? inkOn(fill(c)) : ink;
        const write = (text, y, most, quiet) => t.append("text").attr("y", y).attr("font-size", Math.min(most, (W - 10) / (text.length * 0.58))).attr("font-weight", quiet ? 400 : 600).style("fill", quiet && !c.main ? soft : paint).text(text);
        if (mode < 2) return write(first, 6, 18);
        write(first, last || p.years ? -11 : 5, 15);
        if (last) write(last, 6, 15);
        if (p.years) write(p.years, 21, 11, true);
      });
    }
    hover(box, (c) => c.person, (c) => c.person);
    // on a small screen the whole family would be too small to read, so start near the person
    if (fit() && width < 700 && d3.zoomTransform(svg.node()).k < 0.5) {
      const me = all.cards.find((c) => c.person === focus);
      svg.call(zoom.transform, d3.zoomIdentity.translate(width / 2, height * 0.68).scale(0.6).translate(-me.x, -y(me.row)));
    }
  },
});
