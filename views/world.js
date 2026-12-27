/* World history beside the family. The idea and the curated events in history/events.js come from
   Tracery Genealogy Toolkit, https://github.com/Tracery-Genealogy/genealogy-toolkit (MIT License: lib/tracery-LICENSE.txt). */
Lab.view({
  id: "world",
  name: "World history",
  about: "Historical events and record-keeping milestones beside one person's life, or interleaved with the whole family.",
  icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18",
  contents: (options) => options.view === "family",
  options: {
    view: { label: "View", choices: { life: "In their lifetime", family: "Whole family" }, value: "life" },
    lane: { label: "Topic", choices: { all: "All topics", politics: "Politics & wars", migration: "Migration", records: "Records", life: "Daily life" }, value: "all" },
  },
  draw(ctx) {
    const events = ctx.history();
    if (!events) return;
    const { d3, tree, focus, options, setOption, width, el, make, color, series, hover, legend, empty, select, contents, ink, soft, line, grid, surface, panel } = ctx;
    const LANES = { politics: ["Politics & wars", series[0]], migration: ["Migration", series[1]], records: ["Records", series[2]], life: ["Daily life", series[3]] };
    legend(Object.values(LANES).map(([label, c]) => [c, label]));

    /* Dynamic country / region filter built from history/events.js (no hardcoded country list) */
    const KNOWN = new Set(events.flatMap((e) => e.places || []));
    const LOWER = new Map([...KNOWN].map((p) => [p.toLowerCase(), p]));
    const REGIONS = new Set(["World", "Europe", "Scandinavia", "British Isles", "New England"]);
    const countries = [...KNOWN].filter((p) => !REGIONS.has(p) && p.length > 2).sort((a, b) => a.localeCompare(b));
    const regions = [...KNOWN].filter((p) => REGIONS.has(p) && p !== "World").sort((a, b) => a.localeCompare(b));
    const placeFilter = options.country || "matched";

    function countryPicker(matchedTags) {
      const inTree = countries.filter((c) => matchedTags.has(c));
      const others = countries.filter((c) => !matchedTags.has(c));
      const sel = make("select", { ariaLabel: "Country or region" },
        make("option", { value: "matched", textContent: "Matched to places in tree" }),
        make("option", { value: "all", textContent: "All countries & regions" }),
        make("option", { value: "World", textContent: "Global events only" }),
        inTree.length ? make("optgroup", { label: "Countries in this tree" }, ...inTree.map((c) => make("option", { value: c, textContent: c }))) : "",
        make("optgroup", { label: "Regions" }, ...regions.map((r) => make("option", { value: r, textContent: r }))),
        make("optgroup", { label: inTree.length ? "Other countries" : "Countries" }, ...others.map((c) => make("option", { value: c, textContent: c }))),
      );
      sel.value = placeFilter;
      sel.onchange = () => setOption("country", sel.value);
      return make("div", { style: "display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:14px" },
        make("label", { className: "f" }, make("span", { textContent: "Country / region" }), sel),
      );
    }
    const BOXES = window.WORLD_BOXES || [];
    function tagsOf(people) {
      const tags = new Set(["World"]);
      for (const p of people) {
        if (p.living) continue;
        for (const ev of p.events) {
          const pl = ev.place;
          if (!pl) continue;
          if (pl.full) {
            for (const part of pl.full.split(",").map((s) => s.trim())) {
              if (KNOWN.has(part)) tags.add(part);
              const hit = LOWER.get(part.toLowerCase());
              if (hit) tags.add(hit);
            }
          }
          if (pl.lat != null && pl.lon != null) {
            for (const [tag, s, n, w, e] of BOXES) {
              if (pl.lat >= s && pl.lat <= n && pl.lon >= w && pl.lon <= e) tags.add(tag);
            }
          }
        }
      }
      return tags;
    }
    const match = (ev, tags) => {
      if (options.lane !== "all" && ev.lane !== options.lane) return false;
      const ps = ev.places || [];
      if (placeFilter === "all") return true;
      if (placeFilter === "matched") return ps.some((p) => tags.has(p));
      if (placeFilter === "World") return ps.includes("World");
      return ps.includes(placeFilter) || ps.includes("World");
    };

    const treeTags = tagsOf(tree.people);

    if (options.view === "life") {
      const wrap = make("div", { className: "nums" });
      el.append(wrap);
      wrap.append(countryPicker(treeTags));
      if (focus.living) {
        if (!focus.born) {
          wrap.append(make("p", { className: "say", textContent: `${focus.name} is marked as living with no birth year. Switch to "Whole family" or choose an earlier ancestor.` }));
          return;
        }
      } else if (!focus.born || !focus.died) {
        wrap.append(make("p", { className: "say", textContent: `${focus.name} needs both a birth year and a death year to draw a lifetime bar. Switch to "Whole family" above to browse world history beside the tree.` }));
        return;
      }
      const by = focus.born, dy = focus.living ? new Date().getFullYear() : focus.died, span = Math.max(1, dy - by);
      const tags = tagsOf([focus]);
      const matched = events.filter((ev) => match(ev, tags) && (ev.end ?? ev.year) >= by && ev.year <= dy).sort((a, b) => a.year - b.year || (b.weight || 1) - (a.weight || 1));
      const placeList = [...tags].filter((t) => !REGIONS.has(t));
      const scopeNote = placeFilter === "all"
        ? "across all countries"
        : placeFilter === "World"
          ? "worldwide"
          : placeFilter !== "matched"
            ? `in ${placeFilter} and worldwide`
            : placeList.length ? `in ${placeList.join(", ")} and the wider world` : "worldwide";
      wrap.append(
        make("h3", {}, make("button", { className: "link", textContent: focus.name, onclick: () => select(focus) }), focus.living ? ` (born ${by})` : ` (${by}\u2013${dy})`),
        make("p", { className: "say", textContent: `${matched.length} historical ${matched.length === 1 ? "milestone" : "milestones"} ${focus.living ? `since ${by}` : `during their ${span}-year life`} ${scopeNote}.` }),
      );
      if (!matched.length) {
        wrap.append(make("p", { className: "note", textContent: "No events match these filters. Try switching Country / region to \"All countries & regions\" or Topic to \"All topics\"." }));
        return;
      }

      /* Proportional lifespan bar with ticks for world events and own life events */
      const W = Math.max(260, Math.min(880, width - 32)), H = 84, pad = 28;
      const x = d3.scaleLinear([by, dy], [pad, W - pad]);
      const svg = d3.select(wrap).append("svg").attr("width", W).attr("height", H);
      svg.append("rect").attr("x", pad).attr("y", 34).attr("width", W - 2 * pad).attr("height", 12).attr("rx", 6).attr("fill", panel).attr("stroke", line);
      const ticks = x.ticks(Math.min(8, Math.max(3, Math.floor(W / 90))));
      svg.append("g").selectAll("text").data(ticks).join("text").attr("x", x).attr("y", 68).attr("text-anchor", "middle").attr("font-size", 12.5).style("fill", soft).text((d) => d);
      const marks = svg.append("g").selectAll("line").data(matched).join("line")
        .attr("x1", (e) => x(Math.max(by, e.year))).attr("x2", (e) => x(Math.max(by, e.year)))
        .attr("y1", 18).attr("y2", 52).attr("stroke", (e) => LANES[e.lane]?.[1] || ink).attr("stroke-width", (e) => (e.weight >= 3 ? 3 : 2)).attr("stroke-linecap", "round");
      hover(marks, (e) => [e.title, e.end ? `${e.year}\u2013${e.end}` : String(e.year), e.year < by ? "Born during this event" : `Age ${e.year - by}`, e.note || ""]);

      /* Chronological event list */
      const ul = make("ul", { style: "margin-top:16px;max-width:880px" });
      for (const e of matched) {
        const yr = e.end ? `${e.year}\u2013${e.end}` : String(e.year);
        const age = e.year < by ? "born during" : `age ${e.year - by}`;
        const c = LANES[e.lane]?.[1] || soft;
        const titleEl = e.source && /^https:\/\//.test(e.source)
          ? make("a", { href: e.source, target: "_blank", rel: "noopener noreferrer", textContent: e.title, style: "color:inherit;font-weight:600;text-decoration-color:var(--line);text-underline-offset:3px" })
          : make("b", { textContent: e.title });
        ul.append(make("li", { style: "display:grid;grid-template-columns:86px 96px minmax(0,1fr);gap:2px 14px;padding:7px 0;border-top:1px solid var(--grid);align-items:baseline" },
          make("span", { textContent: yr, style: "color:var(--soft);font-variant-numeric:tabular-nums" }),
          make("span", { textContent: age, style: "color:var(--soft);font-size:13.5px" }),
          make("div", {},
            make("i", { style: `display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:8px;background:${c}` }),
            titleEl,
            e.note ? make("div", { textContent: e.note, style: "color:var(--soft);font-size:14px;margin-top:2px" }) : "",
          ),
        ));
      }
      wrap.append(ul);
      wrap.append(make("p", { className: "note", textContent: placeFilter === "matched" && !placeList.length ? "No places are recorded on this person's events, so only global events are shown. Pick a country above to filter directly." : "Pick any country or region above to focus on its history alongside global milestones." }));
      return;
    }

    /* Whole family timeline interleaved with world history */
    const tags = treeTags;
    const famEvents = tree.events().filter((e) => e.year && !e.person.living && (!e.other || !e.other.living));
    if (!famEvents.length) return empty("No dated family events here yet.");
    const [minY, maxY] = d3.extent(famEvents, (e) => e.year);
    const hist = events.filter((ev) => match(ev, tags) && (ev.end ?? ev.year) >= minY - 10 && ev.year <= Math.max(maxY + 10, new Date().getFullYear()));
    const rows = [
      ...famEvents.map((e) => ({ kind: "fam", year: e.year, month: e.month || 0, day: e.day || 0, e })),
      ...hist.map((h) => ({ kind: "hist", year: h.year, month: 0, day: 0, h })),
    ].sort((a, b) => a.year - b.year || (a.kind === "hist" ? -1 : 1) - (b.kind === "hist" ? -1 : 1) || a.month - b.month || a.day - b.day);

    const WHAT = { Birth: "Born", Baptism: "Baptised", Marriage: "Married", Death: "Died", Burial: "Buried", Home: "Lived here" };
    const box = make("div", { className: "dated" },
      countryPicker(treeTags),
      make("p", { textContent: `${hist.length} historical ${hist.length === 1 ? "milestone" : "milestones"} beside ${famEvents.length.toLocaleString("en")} family events (${minY}\u2013${maxY}). Living people and undated events are left out.` }),
    );
    const parts = [];
    for (const [decade, list] of d3.group(rows, (r) => Math.floor(r.year / 10) * 10)) {
      const items = list.map((r) => {
        if (r.kind === "hist") {
          const h = r.h, c = LANES[h.lane]?.[1] || soft;
          const titleEl = h.source && /^https:\/\//.test(h.source)
            ? make("a", { href: h.source, target: "_blank", rel: "noopener noreferrer", textContent: h.title, style: "color:inherit;font-weight:600;text-decoration-color:var(--line);text-underline-offset:3px" })
            : make("b", { textContent: h.title });
          return make("li", { style: `background:var(--panel);border-radius:6px;padding:6px 10px;margin:3px -10px` },
            make("time", { textContent: h.end ? `${h.year}\u2013${h.end}` : String(h.year) }),
            make("span", {}, make("i", { style: `background:${c}` }), LANES[h.lane]?.[0] || h.lane),
            make("span", {}, titleEl, h.note ? make("small", { textContent: " \u2014 " + h.note }) : ""),
            make("span", { textContent: (h.places || []).slice(0, 3).join(", ") }),
          );
        }
        const e = r.e;
        return make("li", {},
          make("time", { textContent: e.text || String(e.year) }),
          make("span", {}, e.what || WHAT[e.type] || e.type, e.proof === "q" ? make("small", { textContent: " (probable)" }) : ""),
          make("span", {}, make("i", { style: `background:${color(e.person)}` }), ...[e.person, e.other].filter(Boolean).flatMap((p, i) => [i ? " and " : "", make("button", { className: "link", textContent: p.name, onclick: () => select(p) })])),
          make("span", { textContent: e.place?.name || "", title: e.place?.full || "" }),
        );
      });
      parts.push({
        label: decade + "s",
        note: list.filter((r) => r.kind === "fam").length,
        el: make("section", {}, make("h3", {}, decade + "s", make("small", { textContent: `${list.filter((r) => r.kind === "hist").length} world · ${list.filter((r) => r.kind === "fam").length} family` })), make("ul", {}, ...items)),
      });
    }
    box.append(...parts.map((p) => p.el));
    el.append(box);
    contents(parts);
  },
});
