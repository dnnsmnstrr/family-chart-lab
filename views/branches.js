Lab.view({
  id: "branches",
  name: "Research by branch",
  about: "What has been searched for each line of the family, what turned up nothing, and what comes next.",
  icon: "M6 4v16M6 9h6a4 4 0 0 0 4-4M6 15h6a4 4 0 0 1 4 4M16 5V3M16 19v2",
  options: {
    split: { label: "One row for each", choices: { 2: "Grandparent", 3: "Great-grandparent", 4: "Great-great-grandparent" }, value: "3" },
    sort: { label: "Start with", choices: { least: "Least searched", most: "Most searched", family: "Family order" }, value: "least" },
  },
  draw({ d3, tree, focus, options, el, make, notes, color, mix, surface, line, select, legend, empty }) {
    if (!notes) return empty("The research notes belong to the family that comes with this page. Reload the page to see them.");
    const level = +options.split, own = new Map(tree.ancestors(focus).map((a) => [a.person, a.gen]));

    // one row for each ancestor at the chosen level, or for the last one known when a line ends before it
    const rows = [];
    (function walk(p, gen) {
      if (gen === level || (gen && !p.parents.length)) { if (!rows.some((r) => r.head === p)) rows.push({ head: p, line: new Set(tree.ancestors(p).map((a) => a.person)) }); }
      else p.parents.forEach((q) => walk(q, gen + 1));
    })(focus, 0);
    if (!rows.length) return empty("No parents are known for this person.");

    // a note about a brother or an uncle counts for the nearest direct ancestor
    const near = (person) => {
      const seen = new Set([person]);
      for (let ring = [person]; ring.length; ) {
        const hit = ring.filter((p) => own.has(p));
        if (hit.length) return hit;
        ring = [...new Set(ring.flatMap((p) => [...p.parents, ...p.partners, ...p.children]))].filter((p) => !seen.has(p));
        ring.forEach((p) => seen.add(p));
      }
      return [];
    };
    const reach = d3.rollup([...new Set([...notes.searched, ...notes.leads].flatMap((n) => n.people))].map((id) => tree.get(id)).filter(Boolean), (g) => near(g[0]), (p) => p.id);
    const about = (list, row) => list.filter((n) => n.people.some((id) => reach.get(id)?.some((p) => row.line.has(p))));
    const none = (s) => s.state === "Read, nothing found", waiting = (s) => /^(To search|Not checked|Needs )/.test(s.state);

    for (const r of rows) {
      const all = about(notes.searched, r);
      r.empty = all.filter(none);
      r.later = all.filter(waiting);
      r.published = all.filter((s) => s.state === "Published research");
      r.read = all.filter((s) => /^(Read|Probable match|Possible match)$/.test(s.state));
      r.ends = [...r.line].filter((p) => p.parents.length < 2 && !p.living);
      // first what could add another generation
      const longer = new Set(r.ends.map((p) => p.id));
      r.leads = d3.sort(about(notes.leads, r), (l) => (l.people.some((id) => longer.has(id)) ? 0 : 10) + ["now", "next", "check", "idea"].indexOf(l.status));
      r.total = r.read.length + r.published.length + r.empty.length;
      r.oldest = d3.min(r.line, (p) => p.born ?? undefined);
    }
    if (options.sort !== "family") rows.sort((a, b) => (options.sort === "least" ? 1 : -1) * (a.total - b.total));
    const most = d3.max(rows, (r) => r.total) || 1, count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
    legend([]);

    const item = (title, link, ...rest) => make("li", {}, link ? make("a", { href: link, target: "_blank", rel: "noopener", textContent: title }) : make("span", { textContent: title }), ...rest.filter(Boolean).map((t) => make("small", { textContent: t })));
    // long lists show their first few, the rest on request
    const listing = (items, or) => {
      if (!items.length) return [make("p", {}, make("small", { textContent: or }))];
      const ul = make("ul", {}, ...items.slice(0, 6));
      if (items.length <= 7) { ul.append(...items.slice(6)); return [ul]; }
      const more = make("button", { className: "btn more", textContent: `Show ${items.length - 6} more`, onclick: () => { ul.append(...items.slice(6)); more.remove(); } });
      return [ul, more];
    };
    const names = (people) => people.flatMap((p, i) => [i ? ", " : "", make("button", { className: "link", textContent: p.short, onclick: () => select(p) })]);

    function details(r) {
      const seen = [...r.read.map((s) => item(s.title, s.link, s.text, s.state === "Read" ? "" : s.state)), ...r.published.map((s) => item(s.title, s.link, s.text, "Somebody else's research"))];
      const step = { now: "Under way", next: "Next", check: "To check", idea: "Idea" };
      const byText = d3.groups(r.ends.filter((p) => notes.ends[p.id]), (p) => notes.ends[p.id]), silent = r.ends.filter((p) => !notes.ends[p.id]);
      const next = [
        ...r.leads.map((l) => item(l.title, l.link, `${step[l.status] || l.status}: ${l.next}`, l.why)),
        ...r.later.map((s) => item(s.title, s.link, `${s.state}. ${s.text}`)),
        ...byText.map(([text, people]) => make("li", {}, "Parents of ", ...names(people), make("small", { textContent: text }))),
        ...(silent.length ? [make("li", {}, "Parents of ", ...names(silent), make("small", { textContent: "No record has been named for these yet." }))] : []),
      ];
      return make("div", { className: "cols" },
        make("section", {}, make("h3", { textContent: "Searched" }), ...listing(seen, "No record has been read for this line yet.")),
        make("section", {}, make("h3", { textContent: "Turned up nothing" }), ...listing(r.empty.map((s) => item(s.title, s.link, s.kind === "Search" ? s.place : "", s.text)), "No failed search is written down.")),
        make("section", {}, make("h3", { textContent: "Comes next" }), ...listing(next, "Nothing is planned.")));
    }

    el.append(make("div", { className: "prog" }, ...rows.map((r, i) => {
      const c = color(r.head), part = (n, css) => (n ? make("i", { style: `width:${(n / most) * 100}%;${css}` }) : "");
      const row = make("details", { open: !i }, make("summary", {},
        make("span", {}, make("b", { textContent: r.head.short }), make("small", { textContent: [count(r.line.size, "person", "people") + " in this line", r.oldest && `back to ${r.oldest}`].filter(Boolean).join(", ") })),
        make("span", {}, make("span", { className: "bars" }, part(r.read.length, `background:${c}`), part(r.published.length, `background:${mix(surface, c, 0.4)}`), part(r.empty.length, `border:1.5px solid ${c}`)),
          make("small", { textContent: [count(r.read.length, "record") + " read", r.published.length && `${r.published.length} published by others`, r.empty.length && `${count(r.empty.length, "search", "searches")} without a result`].filter(Boolean).join(", ") })),
        make("span", {}, make("b", { textContent: r.leads[0] ? r.leads[0].title : r.ends.length ? "Find the next parents" : "Nothing planned" }), make("small", { textContent: `${count(r.ends.length, "open end")}, ${count(r.leads.length, "lead")}` }))));
      const fill = () => { if (row.open && row.children.length === 1) row.append(details(r)); };
      row.addEventListener("toggle", fill);
      fill();
      return row;
    }), make("p", { style: "margin-top:14px" }, make("small", { textContent: `Notes as of ${new Date(notes.updated + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Notes about brothers, sisters and other relatives count for the nearest direct ancestor. Some name people in several lines and count in each.` }))));
  },
});
