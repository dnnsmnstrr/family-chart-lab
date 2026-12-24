Lab.view({
  id: "network",
  name: "Network",
  about: "Everybody at once. Small rings are couples, joined to their children. Drag a person to pull things apart.",
  icon: "M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 6.4l8 1.2M7 8l2.4 8M16.6 9.6l-5.2 6.8",
  options: { names: { label: "Show names", value: false }, near: { label: "Steps from the person", min: 2, max: 30, value: 30 } },
  draw({ d3, tree, focus, options, color, hover, canvas, soft, surface, ink, settle, el, make }) {
    // how many parent, child or marriage steps away everybody is
    const steps = new Map([[focus, 0]]);
    const MOST = 3000, all = options.near >= 30 && tree.people.length <= MOST;
    for (const [p, n] of steps) if (n < options.near || options.near >= 30) for (const q of [...p.parents, ...p.children, ...p.partners]) if (!steps.has(q)) steps.set(q, n + 1);
    // the nearest come first, and more than this many dots would only be a blur
    const people = all ? tree.people : [...steps.keys()].slice(0, MOST), nodes = people.map((person, i) => ({ person, x: 30 * Math.cos(i), y: 30 * Math.sin(i) })), of = new Map(nodes.map((n) => [n.person, n])), links = [];
    for (const f of tree.families) {
      const couple = f.partners.filter((p) => of.has(p)), kids = f.children.filter((p) => of.has(p));
      if (couple.length + kids.length < 2) continue;
      const hub = { family: f, x: of.get(couple[0] || kids[0]).x, y: of.get(couple[0] || kids[0]).y };
      nodes.push(hub);
      for (const p of couple) links.push({ source: of.get(p), target: hub, couple: true });
      for (const c of kids) links.push({ source: hub, target: of.get(c), doubt: f.linkDoubt });
    }
    const sim = d3.forceSimulation(nodes).force("link", d3.forceLink(links).distance((l) => (l.couple ? 14 : 34)).strength(0.9)).force("push", d3.forceManyBody().strength(-70).distanceMax(500)).force("x", d3.forceX().strength(0.025)).force("y", d3.forceY().strength(0.035)).stop();
    settle(sim, 260, () => {
      const { g, fit } = canvas({ max: 20, onZoom: (k) => names?.attr("font-size", Math.min(options.names ? 14 : 30, 13 / k)).attr("display", (n) => (n.person === focus || options.names || k > 1.5 ? null : "none")) });
      let names;
      const line = g.append("g").attr("stroke", soft).attr("stroke-opacity", 0.5).selectAll("line").data(links).join("line").attr("stroke-dasharray", (l) => (l.doubt ? "3 3" : null)).attr("stroke-width", (l) => (l.couple ? 1.8 : 1));
      const hub = g.append("g").attr("fill", surface).attr("stroke", soft).selectAll("circle").data(nodes.filter((n) => n.family)).join("circle").attr("r", 2.5);
      const dot = g.append("g").selectAll("circle").data(nodes.filter((n) => n.person)).join("circle").attr("r", (n) => (n.person === focus ? 11 : 5.5)).attr("fill", (n) => color(n.person)).attr("stroke", (n) => (n.person === focus ? ink : surface)).attr("stroke-width", (n) => (n.person === focus ? 2.5 : 1.2));
      names = g.append("g").style("pointer-events", "none").attr("paint-order", "stroke").attr("stroke", surface).attr("stroke-width", 3).selectAll("text").data(nodes.filter((n) => n.person)).join("text").text((n) => n.person.short);
      const place = () => {
        line.attr("x1", (l) => l.source.x).attr("y1", (l) => l.source.y).attr("x2", (l) => l.target.x).attr("y2", (l) => l.target.y);
        for (const s of [hub, dot]) s.attr("cx", (n) => n.x).attr("cy", (n) => n.y);
        names.attr("x", (n) => n.x + (n.person === focus ? 14 : 8)).attr("y", (n) => n.y + 4);
      };
      place();
      hover(dot, (n) => n.person, (n) => n.person).call(d3.drag().on("start", (e) => { sim.alphaTarget(0.15).restart(); e.subject.fx = e.x; e.subject.fy = e.y; }).on("drag", (e) => { e.subject.fx = e.x; e.subject.fy = e.y; }).on("end", (e) => { sim.alphaTarget(0); e.subject.fx = e.subject.fy = null; }));
      sim.on("tick", place);
      fit();
      if (people.length === MOST) el.append(make("p", { textContent: `The ${MOST.toLocaleString("en")} people closest to ${focus.short}, of ${tree.people.length.toLocaleString("en")} in the tree.`, style: "position:absolute;left:16px;bottom:16px;max-width:calc(100% - 170px);font-size:13px;color:var(--soft)" }));
    });
    return () => sim.stop();
  },
});
