Lab.view({
  id: "chronicle",
  name: "Chronicle",
  about: "The family's history from top to bottom, with the page it was found on. The sentences are written from the facts in the tree.",
  icon: "M5 4v16M5 7h.01M9 6h11M9 10h7M9 15h11M9 19h7",
  contents: true,
  options: {
    what: { label: "Show", choices: { scans: "With scan", marriages: "Marriages", all: "Everything" }, value: "scans" },
    who: { label: "Of", choices: { ancestors: "Ancestors", all: "Everybody" }, value: "ancestors" },
    order: { label: "Start with", choices: { old: "Oldest", "new": "Newest" }, value: "old" },
  },
  draw({ d3, tree, focus, options, el, make, color, select, openScan, headline, contents, empty }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), ok = (e) => options.who === "all" || own.has(e.person) || own.has(e.other);
    const scans = tree.scans(), of = (e) => scans.find((s) => s.main.some((m) => m.person === e.person && m.type === e.type && m.text === e.text));
    const kinds = options.what === "marriages" ? ["Marriage"] : ["Marriage", "Birth", "Death", "Event"];
    let events = tree.events().filter((e) => e.year && !e.person.living && kinds.includes(e.type) && ok(e)).map((e) => ({ ...e, scan: of(e) }));
    if (options.what === "scans") events = events.filter((e) => e.scan);
    events = d3.sort(events, (a, b) => a.year - b.year || (a.month || 0) - (b.month || 0) || (a.day || 0) - (b.day || 0));
    if (options.order === "new") events.reverse();
    if (!events.length) return empty("Nothing to tell for this choice. Show more people or more events above.");
    // only what the tree says, in one or two sentences
    const names = (list) => list.map((p) => p.short).join(" and ");
    const child = (p) => (p.parents.length ? `${{ M: "son", F: "daughter" }[p.sex] || "child"} of ${names(p.parents)}${p.parentDoubt ? " (probably)" : ""}` : "");
    const when = (e) => (e.exact && e.day ? `On ${e.text}` : e.exact && e.month ? `In ${e.text}` : e.exact ? `In ${e.year}` : e.text[0].toUpperCase() + e.text.slice(1)) + (e.place ? ` in ${e.place.name}` : "");
    const about = (p) => [p.short, child(p)].filter(Boolean).join(", ");
    function tell(e) {
      const p = e.person, sure = e.proof === "q" ? " This is probable, not proven." : "";
      if (e.type === "Marriage") return `${when(e)}. ${[p, e.other].filter((q) => q && child(q)).map((q) => about(q) + ".").join(" ")}${sure}`;
      if (e.type === "Birth") return `${when(e)}${p.parents.length ? `, ${child(p)}` : ""}.${p.jobs.length ? ` Later: ${p.jobs[0]}.` : ""}${sure}`;
      if (e.type === "Death") { const n = p.born && e.exact ? e.year - p.born : null; return `${when(e)}${n > 1 ? `, about ${n} years old` : ""}.${p.children.length ? ` ${p.children.length === 1 ? "One child is" : p.children.length + " children are"} in the tree.` : ""}${sure}`; }
      return `${when(e)}.${sure}`;
    }
    let last = null;
    const decades = new Map();
    el.append(make("div", { className: "chron" }, ...events.map((e) => {
      const people = [e.person, e.other].filter(Boolean), text = make("div", { className: "t" + (e.scan ? "" : " none") }, make("h3", { textContent: headline([e]) }), make("p", { textContent: tell(e) }),
        make("small", {}, ...people.flatMap((p, i) => [i ? ", " : "", make("button", { className: "link", textContent: p.name, onclick: () => select(p) }), p.years ? " " + p.years : ""])));
      const row = make("section", {}, make("div", { className: "y", textContent: e.year === last ? "" : e.year }), e.scan ? make("button", { className: "p", ariaLabel: "Open the scan", onclick: () => openScan(e.scan) }, make("img", { src: e.scan.small, alt: "", loading: "lazy" })) : "", text);
      row.style.setProperty("--dot", color(own.has(e.person) ? e.person : e.other || e.person));
      last = e.year;
      const d = Math.floor(e.year / 10) * 10;
      if (!decades.has(d)) decades.set(d, { label: d + "s", note: 0, el: row });
      decades.get(d).note++;
      return row;
    })));
    contents([...decades.values()]);
  },
});
