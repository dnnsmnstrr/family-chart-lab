/* Pedigree. Card layout ported from Kindred, https://github.com/abullard1/kindred
   (src/tree.js, MIT License, Copyright (c) 2026 Kindred contributors; see lib/kindred-LICENSE.txt). */
Lab.view({
  id: "pedigree",
  name: "Pedigree",
  about: "Each generation is one column, parents to the right of their child. Dashed means only probable.",
  icon: "M3 10h5v4H3zM16 4h5v4h-5zM16 16h5v4h-5zM8 12h4M12 6v12M12 6h4M12 18h4",
  options: { depth: { label: "Generations", min: 2, max: 14, value: 5 } },
  draw({ d3, tree, focus, options, color, mix, hover, canvas, surface, soft }) {
    const root = d3.hierarchy(tree.ancestry(focus, options.depth));
    d3.tree().nodeSize([74, 236]).separation(() => 1)(root);
    const { g, fit } = canvas({ max: 12, onZoom: (k) => letters(k) });
    const W = 190, H = 58;
    g.append("g").attr("fill", "none").attr("stroke", soft).attr("stroke-opacity", 0.6).attr("stroke-width", 1.6).selectAll("path").data(root.links()).join("path")
      .attr("d", ({ source: s, target: t }) => `M${s.y + W / 2} ${s.x}h${(236 - W) / 2}V${t.x}h${(236 - W) / 2}`)
      .attr("stroke-dasharray", ({ source: s }) => (s.data.doubt ? "5 5" : null));
    const card = g.append("g").attr("text-anchor", "middle").selectAll("g").data(root.descendants()).join("g").attr("transform", (d) => `translate(${d.y},${d.x})`);
    const box = card.append("rect").attr("x", -W / 2).attr("y", -H / 2).attr("width", W).attr("height", H).attr("rx", 9)
      .attr("fill", (d) => mix(color(d.data.person), surface, 0.85)).attr("stroke", (d) => color(d.data.person)).attr("stroke-width", 1.5)
      .attr("stroke-dasharray", (d) => (d.data.person.proof === "q" ? "5 4" : null));
    const words = card.append("g").style("pointer-events", "none");
    let was;
    function letters(k) {
      // far away only a first name fits
      const mode = k < 0.4 ? 0 : k < 0.55 ? 1 : 2;
      if (mode === was) return;
      was = mode;
      words.html("").each(function (d) {
        const p = d.data.person, t = d3.select(this), name = mode < 2 ? p.short.split(" ")[0] : p.short;
        const size = Math.min(mode ? (mode < 2 ? 22 : 17) : 30, (W - 16) / (name.length * 0.56)), years = mode === 2 && p.years;
        t.append("text").attr("font-size", size).attr("font-weight", 600).attr("y", years ? -3 : size * 0.35).text(name);
        if (years) t.append("text").attr("font-size", 12.5).attr("y", 16).style("fill", soft).text(years);
      });
    }
    hover(box, (d) => d.data.person, (d) => d.data.person);
    fit();
  },
});
