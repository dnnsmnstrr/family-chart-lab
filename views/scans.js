Lab.view({
  id: "scans",
  name: "Scans",
  about: "The pages themselves. Open one to read it up close and see which people and facts came from it.",
  icon: "M4 4h7v9H4zM14 4h6v6h-6zM14 13h6v7h-6zM4 16h7v4H4z",
  options: { who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" }, sort: { label: "Sort by", choices: { year: "Year", book: "Book" }, value: "year" } },
  draw({ d3, tree, focus, options, el, make, openScan, legend, empty }) {
    legend([]);
    const own = new Set(tree.ancestors(focus).map((a) => a.person));
    let list = tree.scans().filter((s) => options.who === "all" || s.people.some((p) => own.has(p)));
    if (!list.length) return empty(tree.scans().length ? "No saved page names an ancestor of this person." : "This file has no scans attached. In GEDCOM they are OBJE records that a source citation points to.");
    if (options.sort === "book") list = d3.sort(list, (s) => s.title);
    el.append(make("div", { className: "wall" }, ...list.map((s) => make("button", { onclick: () => openScan(s, list) }, make("img", { src: s.small, alt: "", loading: "lazy" }), make("span", {}, make("b", { textContent: s.headline }), make("small", { textContent: [s.year, s.title.split(",")[0]].filter(Boolean).join(", ") }))))));
  },
});
