/* Fan chart. Layout and label fitting ported from Kindred, https://github.com/abullard1/kindred
   (src/tree.js, MIT License, Copyright (c) 2026 Kindred contributors; see lib/kindred-LICENSE.txt). */
Lab.view({
  id: "fan",
  name: "Fan chart",
  about: "Ancestors in rings around one person. Zoom in to read the outer rings.",
  icon: "M3 18a9 9 0 0 1 18 0M8 18a4 4 0 0 1 8 0M12 9v5M5.6 11.6l3.5 3.5M18.4 11.6l-3.5 3.5",
  options: {
    depth: { label: "Generations", min: 2, max: 14, value: 7 },
    even: { label: "Same width for every line", value: false },
  },
  draw({ d3, tree, focus, options, color, inkOn, mix, hover, canvas, surface, ink, soft, panel }) {
    const RINGS = [65, 147, 135, 118, 92, 84, 78, 73, 68, 65, 62], rad = (a) => (a * Math.PI) / 180;
    const cells = [];
    // wide lines keep more room, but the thin ones never vanish
    const power = (gen) => (options.even ? 0 : gen === 0 ? 0.34 : gen === 1 ? 0.56 : 0.91);
    (function place(node, a, b, r) {
      const w = RINGS[node.gen] ?? 58;
      cells.push({ ...node, a, b, r, w, arc: rad(b - a) * (r + w * 0.45) });
      const weight = node.children.map((c) => c.mass ** power(node.gen)), sum = d3.sum(weight);
      let from = a;
      node.children.forEach((c, i) => { const to = from + ((b - a) * weight[i]) / sum; place(c, from, to, r + w); from = to; });
    })(tree.ancestry(focus, options.depth), -106, 106, 0);
    const [middle, ...rest] = cells;

    const { g, fit } = canvas({ max: 30, onZoom: (k) => letters(k) });
    const arc = d3.arc().innerRadius((c) => c.r).outerRadius((c) => c.r + c.w).startAngle((c) => rad(c.a)).endAngle((c) => rad(c.b));
    const fill = (c) => mix(color(c.person), surface, Math.min(0.5, 0.05 + c.gen * 0.045));
    const cell = g.selectAll("g").data(rest).join("g");
    const path = cell.append("path").attr("d", arc).attr("fill", fill).attr("stroke", surface).attr("stroke-width", 2);
    // somebody who is only probable gets a dashed edge
    cell.filter((c) => c.person.proof === "q").append("path").attr("d", (c) => arc({ ...c, r: c.r + 3, w: c.w - 6 })).attr("fill", "none").attr("stroke", ink).attr("stroke-opacity", 0.55).attr("stroke-dasharray", "4 4").style("pointer-events", "none");
    const words = cell.append("g").attr("text-anchor", "middle").style("pointer-events", "none")
      .attr("transform", (c) => { const m = (c.a + c.b) / 2, at = c.r + c.w / 2; return `translate(${at * Math.sin(rad(m))},${-at * Math.cos(rad(m))}) rotate(${m + (m < 0 ? 90 : -90)})`; });
    const core = g.append("circle").datum(middle).attr("r", 57).attr("fill", panel).attr("stroke", soft).attr("stroke-width", 1.5);
    g.append("text").attr("text-anchor", "middle").attr("y", 11).attr("font-size", 32).attr("font-weight", 600).style("pointer-events", "none").text(focus.short.split(" ").map((w) => w[0]).join(""));
    g.append("text").attr("text-anchor", "middle").attr("y", 88).attr("font-size", 20).attr("font-weight", 600).text(focus.short);

    function letters(k) {
      words.each(function (c) {
        const room = c.w - 14, name = c.person.short, colour = inkOn(fill(c));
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
    const about = (c) => [c.person.name, c.person.dates || "No dates yet", c.doubt && "Link to the parents is only probable"];
    hover(core, about, (c) => c.person);
    hover(path, about, (c) => c.person)
      // light up the way down to the middle
      .on("pointerenter", (e, c) => cell.style("opacity", (o) => (c.key.startsWith(o.key) ? 1 : 0.35)))
      .on("pointerleave", () => cell.style("opacity", null));
    fit();
  },
});
