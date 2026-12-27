/* Lifespans. The idea of a dedicated longevity view with a minimum-age floor, era trends, sex split
   and an explicit unknown-age bucket comes from Tracery Genealogy Toolkit,
   https://github.com/Tracery-Genealogy/genealogy-toolkit (MIT License). The code is our own. */
Lab.view({
  id: "lifespans",
  name: "Lifespans",
  about: "How long people lived, by age group, half-century or sex, with a minimum-age filter to see how early deaths shift the average.",
  icon: "M4 18h16M6 18V12M10 18V7M14 18V9M18 18V14",
  options: {
    view: { label: "View", choices: { dist: "Age groups", era: "By era", sex: "By sex" }, value: "dist" },
    minAge: { label: "Min age", choices: { 0: "All ages", 15: "15+", 20: "20+", 30: "30+", 40: "40+", 50: "50+", 60: "60+" }, value: "0" },
    who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" },
  },
  draw({ d3, tree, focus, options, width, el, make, color, series, select, empty, legend, soft, grid, ink }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person));
    const scope = tree.people.filter((p) => !p.living && (options.who === "all" || own.has(p)));
    if (!scope.length) return empty("No non-living people in this selection.");

    const at = (e) => (e?.year ? e.year + (e.month ? (e.month - 1) / 12 + (e.day || 15) / 365 : 0.5) : null);
    const whole = (n) => Math.max(0, Math.floor(n + 0.02));
    const floor = +options.minAge || 0;
    const aged = [], unknown = [];
    for (const p of scope) {
      const b = at(p.birth), d = at(p.death);
      if (b !== null && d !== null && d >= b && d - b < 115) aged.push({ person: p, age: whole(d - b), exact: d - b, born: p.born });
      else unknown.push(p);
    }
    const list = aged.filter((d) => d.age >= floor);
    if (!list.length) return empty(`No one in this selection reached age ${floor} with known birth and death years.`);

    const wrap = make("div", { className: "nums" });
    el.append(wrap);
    const link = (p) => make("button", { className: "link", textContent: p.name, onclick: () => select(p) });
    const median = Math.round(d3.median(list, (d) => d.exact));
    const mean = d3.mean(list, (d) => d.exact).toFixed(1);
    const longest = d3.greatest(list, (d) => d.exact);
    const dropped = aged.length - list.length;

    const summary = [
      `${list.length} ${list.length === 1 ? "lifespan" : "lifespans"}`,
      ` · median ${median} · mean ${mean} · longest: `,
      link(longest.person),
      ` (${longest.age})`,
      dropped ? ` · ${dropped} under ${floor} filtered out` : "",
      unknown.length ? ` · ${unknown.length} without both dates` : "",
    ];
    wrap.append(make("p", { className: "say" }, ...summary));

    /* Interactive expandable rows using the lab's .tally pattern */
    function renderRows(title, rows, showSplit = false) {
      const top = Math.max(1, d3.max(rows, (r) => r.value));
      const box = make("section", { style: "max-width:760px" }, make("h4", { textContent: title }));
      for (const r of rows) {
        const detail = make("div", { className: "who" });
        const bar = showSplit
          ? make("span", { style: "display:flex;gap:2px;height:14px;width:100%" },
              r.m ? make("i", { style: `width:${(r.m / top) * 100}%;background:${series[0]};height:14px;border-radius:3px`, title: `${r.m} men` }) : "",
              r.f ? make("i", { style: `width:${(r.f / top) * 100}%;background:${series[3]};height:14px;border-radius:3px`, title: `${r.f} women` }) : "",
              r.u ? make("i", { style: `width:${(r.u / top) * 100}%;background:${soft};height:14px;border-radius:3px`, title: `${r.u} unknown` }) : "",
            )
          : make("i", { style: `width:${(r.value / top) * 100}%;background:${r.paint || series[0]}` });
        const btn = make("button", { ariaExpanded: "false", style: "grid-template-columns:110px minmax(0,1fr) 90px" },
          make("span", { textContent: r.label }),
          bar,
          make("b", { textContent: r.right, style: "text-align:right" }),
        );
        btn.onclick = () => {
          const open = btn.ariaExpanded === "true";
          btn.ariaExpanded = String(!open);
          if (open) { detail.replaceChildren(); return; }
          const sorted = [...r.items].sort((a, b) => (b.age ?? -1) - (a.age ?? -1) || (a.born ?? 9999) - (b.born ?? 9999));
          detail.replaceChildren(...sorted.flatMap((d, i) => [
            i ? ", " : "",
            make("span", { style: "white-space:nowrap" },
              make("i", { style: `display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:${color(d.person)}` }),
              link(d.person),
              d.age != null ? make("small", { textContent: ` (${d.age}, ${d.person.years})` }) : make("small", { textContent: d.person.years ? ` (${d.person.years})` : "" }),
            ),
          ]));
        };
        box.append(btn, detail);
      }
      wrap.append(make("div", { className: "tally" }, box));
    }

    if (options.view === "dist" || options.view === "sex") {
      if (options.view === "sex") {
        const men = list.filter((d) => d.person.sex === "M"), women = list.filter((d) => d.person.sex === "F");
        legend([[series[0], `Men (${men.length}${men.length ? `, median ${Math.round(d3.median(men, (d) => d.exact))}` : ""})`], [series[3], `Women (${women.length}${women.length ? `, median ${Math.round(d3.median(women, (d) => d.exact))}` : ""})`]]);
      } else {
        legend([]);
      }
      const bands = d3.range(0, 100, 10).map((lo) => {
        const hi = lo === 90 ? 120 : lo + 9;
        const items = list.filter((d) => d.age >= lo && d.age <= hi);
        const m = items.filter((d) => d.person.sex === "M").length;
        const f = items.filter((d) => d.person.sex === "F").length;
        const u = items.length - m - f;
        return {
          label: lo === 90 ? "90+" : `${lo}\u2013${hi}`,
          items, value: items.length, m, f, u,
          right: options.view === "sex" ? `${m}M · ${f}F` : String(items.length),
          paint: series[0],
        };
      }).filter((b) => b.items.length || +b.label.slice(0, 2) >= floor);
      renderRows(options.view === "sex" ? "Age at death, men and women (click a band)" : "Age at death by 10-year band (click a band)", bands, options.view === "sex");
    } else {
      legend([]);
      const eras = d3.sort(d3.groups(list, (d) => Math.floor(d.born / 50) * 50), (g) => g[0]).map(([start, items]) => {
        const med = Math.round(d3.median(items, (d) => d.exact));
        const avg = d3.mean(items, (d) => d.exact).toFixed(1);
        return {
          label: `${start}\u2013${start + 49}`,
          items, value: med,
          right: `med ${med} (n=${items.length})`,
          paint: series[1],
          avg,
        };
      });
      renderRows("Median age at death by half-century of birth (click an era)", eras, false);
    }

    if (unknown.length) {
      const box = make("section", { style: "max-width:760px;margin-top:20px" });
      const detail = make("div", { className: "who" });
      const btn = make("button", { ariaExpanded: "false", style: "grid-template-columns:160px minmax(0,1fr) 90px;color:var(--soft)" },
        make("span", { textContent: "Age unknown" }),
        make("span", { textContent: "missing birth or death year", style: "font-size:13.5px" }),
        make("b", { textContent: String(unknown.length), style: "text-align:right" }),
      );
      btn.onclick = () => {
        const open = btn.ariaExpanded === "true";
        btn.ariaExpanded = String(!open);
        if (open) { detail.replaceChildren(); return; }
        detail.replaceChildren(...unknown.slice(0, 120).flatMap((p, i) => [i ? ", " : "", link(p), p.years ? make("small", { textContent: ` (${p.years})` }) : ""]), unknown.length > 120 ? make("small", { textContent: ` and ${unknown.length - 120} more.` }) : "");
      };
      box.append(btn, detail);
      wrap.append(make("div", { className: "tally" }, box));
    }

    wrap.append(make("p", { className: "note", textContent: "Living people are left out. Because family trees mostly document direct ancestors—who by definition lived long enough to have children—these averages skew older than historical life expectancy. Raise \"Min age\" to see adult longevity without early deaths." }));
  },
});
