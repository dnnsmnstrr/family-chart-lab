/* Given names, middle-name inheritance from ancestors, and surname-as-given crossovers.
   The idea of tracking first/middle/nickname uses and surname crossovers comes from
   Tracery Genealogy Toolkit, https://github.com/Tracery-Genealogy/genealogy-toolkit (MIT License).
   The sibling-to-ancestor name inheritance view and all code are our own. */
Lab.view({
  id: "names",
  name: "Given names",
  about: "First and middle names across the family: see which names were passed down from ancestors, browse all given names, or spot surnames used as given names.",
  icon: "M4 7h16M4 12h11M4 17h14M18 14l2 2-2 2",
  options: {
    view: { label: "View", choices: { inherited: "Passed down", all: "All given names", crossover: "Surnames as given" }, value: "inherited" },
    pos: { label: "Position", choices: { both: "First & middle", first: "First only", middle: "Middle only" }, value: "both" },
    who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" },
  },
  draw({ d3, tree, focus, options, width, el, make, color, series, hover, legend, select, empty, soft, line, grid, surface, panel }) {
    const TITLES = /^(prof|dr|dipl|med|phil|jur|rer|nat|h|c|ing|von|van|de|der|zu|und|geb)\.?$/i;
    const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    /* Extract [{ key, display, pos: 'first'|'middle' }] from a person's given name string.
       Hyphenated names emit each part so compound names still match ancestors. */
    function tokensOf(p) {
      if (!p.given) return [];
      const words = p.given.replace(/["'()]/g, " ").split(/\s+/).map((w) => w.replace(/^[.,;:]+|[.,;:]+$/g, "")).filter((w) => w.length > 1 && !TITLES.test(w));
      const out = [], seen = new Set();
      words.forEach((w, idx) => {
        const pos = idx === 0 ? "first" : "middle";
        const parts = w.includes("-") ? w.split("-").filter((x) => x.length > 1) : [w];
        for (const part of parts) {
          const key = norm(part);
          if (!key || seen.has(key + ":" + pos)) continue;
          seen.add(key + ":" + pos);
          out.push({ key, display: part, pos });
        }
      });
      return out;
    }

    const genLabel = (g) => (g === 1 ? "parent" : g === 2 ? "grandparent" : g === 3 ? "great-grandparent" : `${g - 2}\u00d7 great-grandparent`);
    const link = (p) => make("button", { className: "link", textContent: p.name, onclick: () => select(p) });
    const wrap = make("div", { className: "nums" });
    el.append(wrap);

    /* ---- Mode 1: Passed down (focus + siblings -> matching ancestors) ---- */
    if (options.view === "inherited") {
      legend([[series[0], "First name"], [series[1], "Middle name"]]);
      const group = [focus, ...focus.siblings].sort((a, b) => (a.born ?? 9999) - (b.born ?? 9999) || a.name.localeCompare(b.name));
      const ancs = tree.ancestors(focus).filter((a) => a.gen > 0);
      if (!ancs.length) return empty(`${focus.name} has no recorded ancestors to trace given names back to. Switch to "All given names" above.`);

      const ancByKey = new Map();
      for (const { person, gen } of ancs) {
        for (const tok of tokensOf(person)) {
          if (options.pos !== "both" && tok.pos !== options.pos) continue;
          const list = ancByKey.get(tok.key) || [];
          list.push({ person, gen, pos: tok.pos, display: tok.display });
          ancByKey.set(tok.key, list);
        }
      }

      const links = [], matchedAncs = new Map(), unmatched = [];
      const sibRows = group.map((p) => {
        const toks = tokensOf(p).filter((t) => options.pos === "both" || t.pos === options.pos);
        const hits = [];
        for (const t of toks) {
          const ms = ancByKey.get(t.key) || [];
          if (!ms.length) { unmatched.push({ person: p, tok: t }); continue; }
          hits.push({ tok: t, matches: ms });
          for (const m of ms) {
            links.push({ sib: p, anc: m.person, gen: m.gen, key: t.key, display: t.display, sibPos: t.pos, ancPos: m.pos });
            if (!matchedAncs.has(m.person.id)) matchedAncs.set(m.person.id, { person: m.person, gen: m.gen, names: new Set() });
            matchedAncs.get(m.person.id).names.add(t.display);
          }
        }
        return { person: p, toks, hits };
      });

      const ancList = [...matchedAncs.values()].sort((a, b) => a.gen - b.gen || (a.person.born ?? 9999) - (b.person.born ?? 9999));
      const sharedNames = new Set(links.map((l) => l.key));
      wrap.append(make("p", {
        className: "say",
        textContent: sharedNames.size
          ? `${sharedNames.size} given ${sharedNames.size === 1 ? "name" : "names"} in ${focus.short}'s ${group.length > 1 ? `sibling group (${group.length} people)` : "name"} ${sharedNames.size === 1 ? "matches" : "match"} ${ancList.length} ${ancList.length === 1 ? "ancestor" : "ancestors"}.`
          : `None of ${focus.short}'s ${group.length > 1 ? "sibling group's " : ""}given names match a recorded ancestor under this filter.`,
      }));

      if (links.length) {
        /* Clean bipartite SVG linking sibling group on left to matching ancestors on right */
        const W = Math.min(920, width - 32), small = W < 520;
        const leftX = small ? 0 : 16, rightX = small ? W * 0.52 : W - 260, midL = small ? W * 0.36 : 226, midR = rightX - 14;
        // on a phone a long name ends in dots; the full one is a tap away
        const cut = (room) => function () { while (this.getComputedTextLength() > room && this.textContent.length > 3) this.textContent = this.textContent.slice(0, -2) + "\u2026"; };
        const rowH = 34, topPad = 24;
        const H = Math.max(sibRows.length, ancList.length) * rowH + topPad + 20;
        const svg = d3.select(wrap).append("svg").attr("width", W).attr("height", H);

        const sibY = new Map(sibRows.map((r, i) => [r.person.id, topPad + (i + 0.5) * ((H - topPad - 12) / Math.max(1, sibRows.length))]));
        const ancY = new Map(ancList.map((a, i) => [a.person.id, topPad + (i + 0.5) * ((H - topPad - 12) / Math.max(1, ancList.length))]));

        svg.append("text").attr("x", leftX).attr("y", 14).attr("font-size", 12.5).style("fill", soft).text(group.length > 1 ? "Focus & siblings" : "Focus");
        svg.append("text").attr("x", rightX).attr("y", 14).attr("font-size", 12.5).style("fill", soft).text(small ? "Matching ancestors" : "Matching ancestors (nearest first)");

        const pathGen = d3.linkHorizontal().x((d) => d[0]).y((d) => d[1]);
        const edge = svg.append("g").attr("fill", "none").selectAll("path").data(links).join("path")
          .attr("d", (l) => pathGen({ source: [midL, sibY.get(l.sib.id)], target: [midR, ancY.get(l.anc.id)] }))
          .attr("stroke", (l) => (l.sibPos === "middle" ? series[1] : series[0]))
          .attr("stroke-width", 2).attr("stroke-opacity", 0.55)
          .attr("stroke-dasharray", (l) => (l.anc.proof === "q" ? "4 3" : null));
        hover(edge, (l) => [`"${l.display}"`, `${l.sib.short} (${l.sibPos} name)`, `${l.anc.name} (${genLabel(l.gen)}, ${l.ancPos} name)`], (l) => l.anc);

        const sNode = svg.append("g").selectAll("g").data(sibRows).join("g").attr("transform", (r) => `translate(${leftX},${sibY.get(r.person.id)})`);
        sNode.append("circle").attr("cx", midL - leftX).attr("r", 4.5).attr("fill", (r) => color(r.person)).attr("stroke", surface);
        sNode.append("text").attr("x", 0).attr("y", 4).attr("font-size", 13.5).attr("font-weight", (r) => (r.person === focus ? 650 : 400))
          .text((r) => r.person.given || r.person.name).each(cut(midL - leftX - 12));
        hover(sNode, (r) => [r.person.name, r.person.years || "No dates", r.hits.length ? "Shared: " + r.hits.map((h) => `${h.tok.display} (${h.tok.pos})`).join(", ") : "No matching ancestor name"], (r) => r.person);

        const aNode = svg.append("g").selectAll("g").data(ancList).join("g").attr("transform", (a) => `translate(${rightX},${ancY.get(a.person.id)})`);
        aNode.append("circle").attr("cx", -14).attr("r", 4.5).attr("fill", (a) => color(a.person)).attr("stroke", surface);
        aNode.append("text").attr("x", 0).attr("y", 4).attr("font-size", 13.5).text((a) => (small ? a.person.short : `${a.person.short} · ${[...a.names].join(", ")}`)).each(cut(W - rightX));
        hover(aNode, (a) => [a.person.name, `${genLabel(a.gen)}${a.person.years ? `, ${a.person.years}` : ""}`, "Shared: " + [...a.names].join(", ")], (a) => a.person);
      }

      /* Detailed breakdown by shared name */
      const byName = d3.groups(links, (l) => l.key).sort((a, b) => d3.min(a[1], (x) => x.gen) - d3.min(b[1], (x) => x.gen));
      if (byName.length) {
        const ul = make("ul", { style: "margin-top:18px;max-width:860px" });
        for (const [, items] of byName) {
          const disp = items[0].display;
          const sibs = [...new Map(items.map((x) => [x.sib.id, x])).values()];
          const ancsUnique = [...new Map(items.map((x) => [x.anc.id, x])).values()].sort((a, b) => a.gen - b.gen);
          ul.append(make("li", { style: "padding:8px 0;border-top:1px solid var(--grid)" },
            make("b", { textContent: disp, style: "margin-right:8px" }),
            make("span", {},
              ...sibs.flatMap((x, i) => [i ? ", " : "", link(x.sib), make("small", { textContent: ` (${x.sibPos})` })]),
              " \u2190 ",
              ...ancsUnique.flatMap((x, i) => [i ? ", " : "", link(x.anc), make("small", { textContent: ` (${genLabel(x.gen)}, ${x.ancPos}${x.anc.born ? ", b. " + x.anc.born : ""})` })]),
            ),
          ));
        }
        wrap.append(ul);
      }

      if (unmatched.length) {
        const uniq = [...new Set(unmatched.map((u) => u.tok.display))];
        wrap.append(make("p", { className: "note", textContent: `No recorded ancestor match for: ${uniq.join(", ")}.` }));
      }
      return;
    }

    /* ---- Build global given-name and surname indexes for Modes 2 & 3 ---- */
    const own = new Set(tree.ancestors(focus).map((a) => a.person));
    const people = tree.people.filter((p) => options.who === "all" || own.has(p));
    const surnameMap = new Map();
    for (const p of people) {
      if (!p.surname) continue;
      const k = norm(p.surname);
      if (!surnameMap.has(k)) surnameMap.set(k, { display: p.surname, people: [] });
      surnameMap.get(k).people.push(p);
    }
    const givenMap = new Map();
    for (const p of people) {
      for (const tok of tokensOf(p)) {
        if (options.pos !== "both" && tok.pos !== options.pos) continue;
        let entry = givenMap.get(tok.key);
        if (!entry) { entry = { key: tok.key, display: tok.display, first: 0, middle: 0, bearers: [] }; givenMap.set(tok.key, entry); }
        entry[tok.pos]++;
        entry.bearers.push({ person: p, pos: tok.pos });
      }
    }

    if (options.view === "crossover") {
      legend([]);
      const hits = [...givenMap.values()].filter((g) => surnameMap.has(g.key)).sort((a, b) => b.bearers.length - a.bearers.length || a.display.localeCompare(b.display));
      if (!hits.length) return empty("No family surname appears as a given or middle name in this selection.");
      wrap.append(make("p", { className: "say", textContent: `${hits.length} family ${hits.length === 1 ? "surname" : "surnames"} also used as a given or middle name — often a clue to a mother's maiden name or a godparent.` }));
      const ul = make("ul", { style: "max-width:860px" });
      for (const g of hits) {
        const s = surnameMap.get(g.key);
        ul.append(make("li", { style: "padding:10px 0;border-top:1px solid var(--grid)" },
          make("b", { textContent: g.display }),
          make("div", { style: "margin-top:4px" }, make("small", { textContent: "As given/middle name: " }), ...g.bearers.flatMap((b, i) => [i ? ", " : "", link(b.person), make("small", { textContent: ` (${b.pos}${b.person.born ? ", b. " + b.person.born : ""})` })])),
          make("div", { style: "margin-top:2px" }, make("small", { textContent: `As surname (${s.people.length}): ` }), ...s.people.slice(0, 12).flatMap((p, i) => [i ? ", " : "", link(p)]), s.people.length > 12 ? make("small", { textContent: ` and ${s.people.length - 12} more` }) : ""),
        ));
      }
      wrap.append(ul);
      return;
    }

    /* ---- Mode 2: All given names ---- */
    legend([[series[0], "First name"], [series[1], "Middle name"]]);
    const list = [...givenMap.values()].sort((a, b) => b.bearers.length - a.bearers.length || a.display.localeCompare(b.display));
    if (!list.length) return empty("No given names found in this selection.");
    const top = Math.max(1, list[0].bearers.length);
    wrap.append(make("p", { className: "say", textContent: `${list.length} distinct given names across ${people.length} people. Click any name to see everyone who carried it.` }));

    const box = make("section", { style: "max-width:780px" }, make("h4", { textContent: "Most common given names (first & middle)" }));
    for (const g of list.slice(0, 80)) {
      const detail = make("div", { className: "who" });
      const bar = make("span", { style: "display:flex;gap:2px;height:14px;width:100%" },
        g.first ? make("i", { style: `width:${(g.first / top) * 100}%;background:${series[0]};height:14px;border-radius:3px`, title: `${g.first} as first name` }) : "",
        g.middle ? make("i", { style: `width:${(g.middle / top) * 100}%;background:${series[1]};height:14px;border-radius:3px`, title: `${g.middle} as middle name` }) : "",
      );
      const isSur = surnameMap.has(g.key);
      const btn = make("button", { ariaExpanded: "false", style: "grid-template-columns:130px minmax(0,1fr) 88px" },
        make("span", {}, g.display, isSur ? make("small", { textContent: " *" , title: "Also a family surname" }) : ""),
        bar,
        make("b", { textContent: `${g.bearers.length}${g.middle && g.first ? ` (${g.first}+${g.middle})` : ""}`, style: "text-align:right" }),
      );
      btn.onclick = () => {
        const open = btn.ariaExpanded === "true";
        btn.ariaExpanded = String(!open);
        if (open) { detail.replaceChildren(); return; }
        const sorted = [...g.bearers].sort((a, b) => (a.person.born ?? 9999) - (b.person.born ?? 9999));
        detail.replaceChildren(
          ...sorted.flatMap((b, i) => [
            i ? ", " : "",
            make("span", {},
              make("i", { style: `display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:${color(b.person)}` }),
              link(b.person),
              make("small", { textContent: ` (${b.pos}${b.person.born ? ", " + b.person.born : ""})` }),
            ),
          ]),
          isSur ? make("div", { style: "margin-top:4px" }, make("small", { textContent: `Also a family surname (${surnameMap.get(g.key).people.length} people).` })) : "",
        );
      };
      box.append(btn, detail);
    }
    wrap.append(make("div", { className: "tally" }, box));
    if (list.length > 80) wrap.append(make("p", { className: "note", textContent: `Showing the top 80 of ${list.length} distinct given names. An asterisk (*) marks names that also appear as a family surname.` }));
  },
});
