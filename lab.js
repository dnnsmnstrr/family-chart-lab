/* The shell around the charts: which person, which chart, what the colours mean, and who is selected.
   A chart registers itself with Lab.view({...}); HOW-TO-ADD-A-CHART.md describes everything it gets. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const HOST = window.LAB || {}, views = new Map();
  const store = {
    get(k, or) { try { return JSON.parse(localStorage.getItem("chartlab." + k)) ?? or; } catch { return or; } },
    set(k, v) { try { localStorage.setItem("chartlab." + k, JSON.stringify(v)); } catch { /* private window */ } },
  };
  // people's code, by chart id: {id: source}
  const mine = store.get("mine", {});
  const settings = store.get("options", {});
  let tree, home, notes = null, weather = null, wars = null, focus, chosen = null, view = null, cleanup = null, branches, owner = "built-in", caught = [], editing = null, first = "";
  // where the reader had zoomed to, kept while the same chart of the same person is redrawn
  let spot = null;

  const make = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter((k) => k != null && k !== ""));
    return n;
  };

  /* ---------- colours ---------- */
  const probe = make("i", { hidden: true });
  document.body.append(probe);
  const css = (name) => { probe.style.color = `var(--${name})`; return d3.color(getComputedStyle(probe).color).formatHex(); };
  const mix = (a, b, t) => d3.interpolateRgb(a, b)(t);
  const lum = (c) => { const { r, g, b } = d3.rgb(c), f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const inkOn = (c) => (lum(c) > 0.2 ? "#101218" : "#ffffff");
  const bornScale = () => d3.scaleSequential([1600, 2000], d3.interpolateRgb(css("p-r"), css("p-p"))).clamp(true);
  function colours() {
    const by = $("colour").value, none = css("none");
    if (by === "branch") {
      const c = [0, 1, 2, 3].map((i) => css("b" + i));
      const key = branches.heads.map((h) => [c[h.slot], h.person.surname || h.person.short]);
      return { of: (p) => c[branches.of.get(p)] || none, key: [...key, [none, "Several lines or none"]] };
    }
    if (by === "proof") {
      const c = Object.fromEntries("rikptq".split("").map((k) => [k, css("p-" + k)]));
      return { of: (p) => c[p.proof], key: Object.entries(Gedcom.PROOF).map(([k, t]) => [c[k], t]) };
    }
    if (by === "born") {
      const s = bornScale();
      return { of: (p) => (p.born ? s(p.born) : none), key: [...[1600, 1700, 1800, 1900, 2000].map((y) => [s(y), y === 1600 ? "1600 or before" : String(y)]), [none, "No year"]] };
    }
    return { of: () => css("b0"), key: [] };
  }

  /* ---------- tooltip ---------- */
  const lines = (x) => (Array.isArray(x) ? x : x?.name ? [x.name, x.dates || "No dates yet"] : [String(x)]);
  function tip(e, x) {
    const [first, ...rest] = lines(x), t = $("tip");
    t.replaceChildren(make("b", { textContent: first }), ...rest.filter(Boolean).map((r) => make("div", { textContent: r })));
    t.hidden = false;
    let { clientX: X, clientY: Y } = e;
    if (e.type === "focus") { const b = e.target.getBoundingClientRect(); X = b.x + b.width / 2; Y = b.y + b.height / 2; }
    t.style.left = Math.max(6, Math.min(innerWidth - t.offsetWidth - 8, X + 14)) + "px";
    t.style.top = Math.max(6, Y + 18 + t.offsetHeight > innerHeight ? Y - t.offsetHeight - 10 : Y + 18) + "px";
  }
  const untip = () => { $("tip").hidden = true; };

  /* ---------- the seasons since 1500 ---------- */
  let seasons = null, asked = null;
  /* the reader for climate/seasons.js, or null while it loads; the chart is then drawn again */
  function climate(quiet, ctx) {
    if (seasons) return seasons;
    if (asked !== "failed") asked ||= load("climate/seasons.js").then(() => { seasons = seasonReader(window.SEASONS); draw(); }, () => { asked = "failed"; if (!quiet) draw(); });
    if (!quiet) ctx.empty(asked === "failed" ? "The climate data could not be loaded. Check the connection and reload." : "Loading five centuries of seasons.");
    return null;
  }
  function seasonReader(S) {
    const bytes = Int8Array.from(atob(S.data), (c) => c.charCodeAt(0)), cells = new Map(S.land.map((c, i) => [c, i])), N = S.land.length;
    const value = (year, season, cell) => bytes[((year - S.from) * 4 + season) * N + cell] / S.scale;
    // the cell of a place, or the nearest one on land next to it
    const cellOf = (lat, lon) => {
      const y = (S.north - lat) / S.step - 0.5, x = (lon - S.west) / S.step - 0.5;
      let best = null, d = 1.6;
      for (let r = Math.floor(y) - 1; r <= y + 2; r++) for (let c = Math.floor(x) - 1; c <= x + 2; c++) { const i = c >= 0 && c < S.cols ? cells.get(r * S.cols + c) : undefined, far = Math.hypot(r - y, c - x); if (i !== undefined && far < d) { d = far; best = i; } }
      return best;
    };
    return {
      from: S.from, to: S.to, seasons: S.seasons, value,
      /* {season, year, cell, off, mean} for an event with a month and a place, or nothing. December belongs to the next year's winter */
      at(e) {
        if (!e?.year || !e.month || !e.exact || e.place?.lat == null) return null;
        const s = Math.floor((e.month % 12) / 3), year = e.year + (e.month === 12 ? 1 : 0), cell = year >= S.from && year <= S.to ? cellOf(e.place.lat, e.place.lon) : null;
        return cell === null ? null : { season: S.seasons[s], year, cell, off: value(year, s, cell), mean: S.mean[s][cell] };
      },
    };
  }

  /* ---------- world history ---------- */
  let world = null, worldAsked = null;
  function history(quiet, ctx) {
    if (world) return world;
    if (worldAsked !== "failed") worldAsked ||= load("history/events.js").then(() => { world = window.WORLD_HISTORY; draw(); }, () => { worldAsked = "failed"; if (!quiet) draw(); });
    if (!quiet) ctx.empty(worldAsked === "failed" ? "The world history data could not be loaded. Check the connection and reload." : "Loading world history.");
    return null;
  }

  /* ---------- while the reader waits ---------- */
  const later = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));
  // until the browser has shown the page as it is now. A hidden tab never does, so there is a limit
  const painted = () => Promise.race([new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))), later(120)]);
  let loading = 0;
  /* covers the chart with what is going on. part is how much is done, from 0 to 1, or nothing when that is not known */
  function busy(text, part = null) {
    const b = $("busy"), bar = $("done");
    if (b.hidden) b.style.top = $("stage").hidden ? "0" : $("stage").offsetTop + "px";
    b.hidden = false;
    if ($("doing").textContent !== text) $("doing").textContent = text;
    bar.classList.toggle("on", part !== null);
    bar.style.transform = `scaleX(${part ?? 0})`;
  }
  const ready = () => { if (!loading) $("busy").hidden = true; };

  /* ---------- what a chart gets ---------- */
  const RAIL = 176, listed = () => { const c = view?.contents, on = typeof c === "function" ? c(settings[view.id]) : c; return !!on && $("stage").clientWidth >= 760; };
  function context() {
    const el = $("stage"), col = colours(), used = { key: col.key };
    const ctx = {
      el, d3, tree, focus, width: el.clientWidth - (listed() ? RAIL : 0), height: el.clientHeight, options: settings[view.id] || {},
      color: col.of, inkOn, mix, proofWords: Gedcom.PROOF, proofColor: (k) => css("p-" + k),
      ink: css("ink"), soft: css("soft"), line: css("line"), grid: css("grid"), surface: css("bg"), panel: css("panel"), series: [0, 1, 2, 3].map((i) => css("b" + i)), css,
      select, setFocus, openScan,
      // for charts drawn on a canvas: who is open in the side panel, a call when that changes, and the middle of what the panel leaves free
      chosen: () => chosen, onSelect(f) { ctx._select = f; },
      middle() {
        const a = el.getBoundingClientRect(), b = $("side").getBoundingClientRect(), over = !$("side").hidden && b.left < a.right - 1 && b.top < a.bottom;
        return !over ? [ctx.width / 2, ctx.height / 2] : b.left <= a.left ? [ctx.width / 2, Math.max(60, b.top - a.top) / 2] : [(b.left - a.left) / 2, ctx.height / 2];
      }, make, headline: Gedcom.headline, legend(items) { used.key = items; },
      // the research notes belong to the family that came with the page
      notes: tree === home ? notes : null,
      // measured weather by person id, made by tools/make_weather.py
      weather: tree === home ? weather : null,
      // what is known about soldiers in the world wars, beyond the events in the tree
      wars: tree === home ? wars : null,
      climate(quiet) { return climate(quiet === "quiet", ctx); },
      history(quiet) { return history(quiet === "quiet", ctx); },
      redraw: draw,
      /* lets a d3 simulation find its places, then calls done. A long one shows how far it is and leaves the page usable */
      settle(sim, ticks, done) {
        const mine = turn;
        let at = 0;
        const some = (ms) => { const end = performance.now() + ms; while (at < ticks && performance.now() < end) { sim.tick(); at++; } return at >= ticks; };
        const finish = () => { try { done(); mark(); } catch (e) { console.error(e); fail(e, BROKEN); } };
        sim.stop();
        if (some(200)) return done();
        ctx._waiting = true;
        const step = () => { if (mine !== turn) return; if (some(30)) { ready(); finish(); } else { if (!loading) busy("Finding a place for everybody", at / ticks); setTimeout(step); } };
        busy("Finding a place for everybody", at / ticks);
        setTimeout(step);
      },
      setOption(k, v) { (settings[view.id] ??= {})[k] = v; store.set("options", settings); draw(); },
      /* tooltip, click and keyboard on marks. text(d) gives a person or a list of lines, person(d) who opens on a click */
      hover(marks, text = (d) => d, person = (d) => (d?.name && d?.parents ? d : null)) {
        marks.classed("hit", true).attr("tabindex", 0).attr("role", "button").attr("aria-label", (d) => lines(text(d)).join(", "))
          .on("pointermove.lab", (e, d) => { if (!e.buttons) tip(e, text(d)); }).on("focus.lab", function (e, d) { if (this.matches(":focus-visible")) tip(e, text(d)); })
          .on("pointerleave.lab blur.lab", untip)
          .on("click.lab", (e, d) => { const p = person(d); if (p) select(p); })
          .on("keydown.lab", function (e, d) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
        return marks;
      },
      /* a drawing that fills the stage and can be dragged and zoomed. fit() frames what has been drawn */
      canvas({ min = 0.2, max = 24, onZoom } = {}) {
        const svg = d3.select(el).append("svg").attr("width", ctx.width).attr("height", ctx.height).style("touch-action", "none");
        const g = svg.append("g");
        let base = 1;
        const zoom = d3.zoom().scaleExtent([min / 10, max]).on("zoom", (e) => { if (e.sourceEvent) spot = { view, focus, at: e.transform }; untip(); g.attr("transform", e.transform); onZoom?.(e.transform.k, e.transform.k / base); });
        svg.call(zoom).on("dblclick.zoom", null);
        const fit = (box = g.node().getBBox(), pad = 24) => {
          const k = Math.min((ctx.width - 2 * pad) / (box.width || 1), (ctx.height - 2 * pad) / (box.height || 1), 1.6);
          base = k;
          zoom.scaleExtent([k * min, Math.max(max * k, 2)]);
          if (spot?.view === view && spot.focus === focus) { svg.call(zoom.transform, spot.at); return false; }
          svg.call(zoom.transform, d3.zoomIdentity.translate(ctx.width / 2, ctx.height / 2).scale(k).translate(-box.x - box.width / 2, -box.y - box.height / 2));
          return true;
        };
        const b = make("button", { className: "btn fit", textContent: "Fit to screen" });
        let last = [];
        b.onclick = () => { spot = null; fit(...last); };
        el.append(b);
        return { svg, g, zoom, fit: (...a) => { last = a; return fit(...a); } };
      },
      /* a drawing with a fixed height, which scrolls when it is taller than the stage */
      page(height) { return d3.select(el).append("svg").attr("width", ctx.width).attr("height", Math.max(height, 10)); },
      /* a table of contents for a long page: [{ label, note, el }]. It stands beside the page, or above it on a small screen */
      contents(entries) {
        if (entries.length < 3) return;
        const beside = listed(), nav = make("div", { className: "toc", role: "navigation", ariaLabel: "Contents" }), body = make("div");
        const links = entries.map((e) => make("button", { onclick: () => {
          // sections that were never on screen get their real height on the way there
          const go = () => { el.scrollTop += e.el.getBoundingClientRect().top - el.getBoundingClientRect().top - (beside ? 0 : nav.offsetHeight) - (e.gap || 0); };
          go(); requestAnimationFrame(() => { go(); requestAnimationFrame(() => { go(); follow(e); }); });
        } }, e.label, e.note != null ? make("small", { textContent: e.note }) : ""));
        body.append(...el.childNodes);
        nav.append(...links);
        if (beside) nav.style.maxHeight = el.clientHeight + "px";
        el.append(make("div", { className: "read" + (beside ? " beside" : "") }, nav, body));
        let now = null;
        const follow = (to) => {
          const top = el.getBoundingClientRect().top + (beside ? 0 : nav.offsetHeight) + 40;
          // sections side by side in columns have no order to follow
          const tops = entries.map((e) => e.el.getBoundingClientRect().top);
          if (!to && tops.some((t, i) => i && t < tops[i - 1])) { links.forEach((b) => b.removeAttribute("aria-current")); now = null; return; }
          const at = to || (el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2 ? entries.at(-1) : entries.findLast((e, i) => tops[i] <= top)) || entries[0];
          if (at === now) return;
          now = at;
          links.forEach((b, i) => (entries[i] === at ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
          // only the contents scroll here, not the page
          const b = links[entries.indexOf(at)];
          if (beside) nav.scrollTop = b.offsetTop - nav.clientHeight / 2; else nav.scrollLeft = b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2;
        };
        let held = 0, due = 0;
        el.onscroll = () => { if (!due) due = requestAnimationFrame(() => { due = 0; keep(); if (performance.now() > held) follow(); }); };
        for (const b of links) b.addEventListener("click", () => { held = performance.now() + 150; });
        requestAnimationFrame(() => follow());
        // when the page is drawn again in another width, the reader stays in the same place: [entry, how far through it]
        const line = () => el.getBoundingClientRect().top + (beside ? 0 : nav.offsetHeight), tall = (i) => (entries[i + 1]?.el.getBoundingClientRect().top ?? body.getBoundingClientRect().bottom) - entries[i].el.getBoundingClientRect().top;
        const wide = el.clientWidth;
        const keep = () => {
          if (el.clientWidth !== wide) return; // the rows have already moved
          const i = entries.findLastIndex((e) => e.el.getBoundingClientRect().top <= line() + 1);
          ctx._place = i < 0 ? null : [entries[i].label, (line() - entries[i].el.getBoundingClientRect().top) / (tall(i) || 1)];
        };
        ctx._return = ([label, part]) => {
          const i = entries.findIndex((e) => e.label === label);
          if (i >= 0) el.scrollTop += entries[i].el.getBoundingClientRect().top - line() + part * tall(i);
        };
      },
      /* a sentence in place of a chart that has nothing to show */
      empty(text) { el.replaceChildren(make("div", { className: "msg", textContent: text })); },
      _used: used,
    };
    return ctx;
  }

  function fail(e, where) {
    $("key").replaceChildren();
    $("stage").replaceChildren(make("div", { className: "msg" }, make("p", { textContent: where }), make("pre", { textContent: String(e?.stack || e).slice(0, 900) })));
  }

  const BROKEN = "This chart stopped with an error. The other charts still work.";
  let turn = 0, drawn = null;
  /* a large tree can keep the browser busy, so the reader is told first */
  function draw() {
    if (!view || !tree || loading) return; // a file being opened draws once it is there
    const mine = ++turn;
    if (tree.people.length < 2000) return drawNow();
    busy("Drawing the chart");
    painted().then(() => { if (mine === turn) drawNow(); });
  }
  function drawNow() {
    untip();
    try { cleanup?.(); } catch { /* a chart's own clean-up */ }
    cleanup = null;
    const scrolled = $("stage").scrollTop, place = drawn?._view === view && scrolled ? drawn._place : null;
    $("stage").onscroll = null;
    $("stage").replaceChildren();
    $("stage").classList.toggle("bleed", !!view.bleed);
    const opt = (settings[view.id] ??= {});
    for (const [k, o] of Object.entries(view.options || {})) {
      if (o.person) { if (!tree.get(opt[k]) || (opt[k] === focus.id && !o.self)) opt[k] = o.person(tree, focus)?.id || ""; continue; }
      const known = o.choices ? Object.keys(o.choices).includes(String(opt[k])) : typeof opt[k] === typeof o.value;
      if (!known) opt[k] = o.value;
    }
    controls();
    size = $("stage").clientWidth + "x" + $("stage").clientHeight; // drawn for this size, see the observer below
    const ctx = drawn = context();
    ctx._view = view;
    try {
      const done = view.draw(ctx);
      if (typeof done === "function") cleanup = done;
      $("key").replaceChildren(...ctx._used.key.map(([c, t]) => { const i = make("i"); i.style.background = c; if (c === "transparent") i.style.boxShadow = "inset 0 0 0 1px currentColor"; return make("span", {}, i, t); }));
      mark();
      $("stage").scrollTop = scrolled;
      if (place) ctx._return?.(place);
    } catch (e) { console.error(e); fail(e, BROKEN); }
    if (!ctx._waiting) ready();
  }

  let shownFor = null;
  function controls() {
    if (shownFor === view) {
      for (const [k, o] of Object.entries(view.options || {})) if (o.person && document.activeElement !== $("o-" + k)) $("o-" + k).value = tree.get(settings[view.id][k])?.name || "";
      return;
    }
    shownFor = view;
    $("opts").replaceChildren(...Object.entries(view.options || {}).map(([k, o]) => {
      const name = () => make("span", { className: "t", textContent: o.label });
      const now = settings[view.id][k], save = (v, wait) => { settings[view.id][k] = v; store.set("options", settings); clearTimeout(save.t); save.t = setTimeout(draw, wait ? 60 : 0); };
      if (o.person) {
        const q = make("input", { type: "search", id: "o-" + k, ariaLabel: o.label, ariaExpanded: "false", autocomplete: "off", placeholder: "Search a name", value: tree.get(now)?.name || "" }), list = make("ul", { id: "l-" + k, className: "hits", role: "listbox", hidden: true });
        q.setAttribute("role", "combobox"); q.setAttribute("aria-controls", list.id);
        finder(q, list, () => tree.get(settings[view.id][k]), (p) => save(p.id));
        return make("label", { className: "f who" }, name(), q, list);
      }
      if (o.choices) {
        const s = make("select", { id: "o-" + k, ariaLabel: o.label }, ...Object.entries(o.choices).map(([v, t]) => new Option(t, v)));
        s.value = now; s.onchange = () => save(s.value);
        return make("label", { className: "f" }, name(), s);
      }
      if (typeof o.value === "boolean") {
        const c = make("input", { type: "checkbox", id: "o-" + k, checked: now });
        c.onchange = () => save(c.checked);
        return make("label", { className: "f check" }, c, o.label);
      }
      const out = make("output", { textContent: now }), r = make("input", { type: "range", id: "o-" + k, min: o.min, max: o.max, step: o.step || 1 });
      r.value = now; r.oninput = () => { out.textContent = r.value; save(+r.value, true); };
      return make("label", { className: "f" }, name(), make("span", { className: "rng" }, r, out));
    }));
  }

  /* ---------- the person panel ---------- */
  function mark() {
    d3.select("#stage").selectAll(".hit").classed("chosen", (d) => chosen && (d === chosen || d?.person === chosen));
  }
  function select(p) {
    chosen = p;
    const side = $("side"), before = side.hidden;
    side.hidden = !p;
    if (p) {
      const who = (q) => make("li", {}, make("button", { className: "link", textContent: q.name, onclick: () => select(q) }), " ", make("small", { textContent: q.years }));
      const list = (title, items) => (items.length ? [make("h4", { textContent: title }), make("ul", {}, ...items)] : []);
      const up = tree.ancestors(focus).find((a) => a.person === p);
      const facts = p.events.map((e) => [e, e.type]).concat(p.families.filter((f) => f.marriage).map((f) => [f.marriage, "Married " + (f.partners.find((q) => q !== p)?.name || "")]));
      const seen = new Set(), ways = tree.paths(focus, p), pics = tree.scans().filter((s) => s.people.includes(p));
      const src = p.sources.filter((s) => { const k = s.title + s.page + s.url; return !seen.has(k) && seen.add(k); });
      side.replaceChildren(
        make("button", { id: "shut", ariaLabel: "Close", textContent: "×", onclick: () => select(null) }),
        make("h3", { textContent: p.name }),
        make("p", { textContent: up?.gen ? `${focus.first}'s ${Gedcom.kinship(up.gen, p.sex)}` : "" }),
        make("p", {}, make("small", { textContent: Gedcom.PROOF[p.proof] })),
        ...(p.doubt || p.birth?.doubt || p.death?.doubt ? [make("p", {}, make("small", { textContent: p.doubt || p.birth?.doubt || p.death?.doubt }))] : []),
        p === focus ? "" : make("button", { className: "btn", textContent: "Show this person's family", onclick: () => setFocus(p), style: "margin-top:10px" }),
        p === focus || !views.has("connection") || (view?.id === "connection" && settings.connection?.to === p.id) ? "" : make("button", { className: "btn", textContent: `Connect with ${focus.first}`, onclick: () => openWith("connection", "to", p), style: "margin-top:8px" }),
        p.living || !views.has("booklet") || (view?.id === "booklet" && settings.booklet?.of === p.id) ? "" : make("button", { className: "btn", textContent: "Open the booklet", onclick: () => openWith("booklet", "of", p), style: "margin-top:8px" }),
        ...(ways.length > 1 ? [make("details", { style: "margin-top:10px" }, make("summary", { textContent: `${ways.length} family lines lead here` }), ...ways.map((w) => make("p", { style: "margin-top:6px" }, make("small", { textContent: w.slice(1).map((q) => q.short).join(", ") }))))] : []),
        ...(pics.length ? [make("h4", { textContent: pics.length === 1 ? "Scan" : `${pics.length} scans` }), make("div", { className: "strip" }, ...pics.map((s) => make("button", { ariaLabel: s.headline, title: s.headline, onclick: () => openScan(s, pics) }, make("img", { src: s.small, alt: "", loading: "lazy" }))))] : []),
        ...list("Life", facts.map(([e, t]) => make("li", {}, [t, e.what].filter(Boolean).join(": "), " ", make("small", { textContent: [e.text, e.place?.name].filter(Boolean).join(", ") })))),
        ...list("Work", p.jobs.map((j) => make("li", { textContent: j }))),
        ...list("Parents" + (p.parentDoubt ? " (only probable)" : ""), p.parents.map(who)),
        ...list("Husbands, wives and partners", p.partners.map(who)),
        ...list("Children", p.children.map(who)),
        ...list("Brothers and sisters", p.siblings.map(who)),
        ...list("Sources", src.map((s) => make("li", {}, s.url ? make("a", { href: s.url, target: "_blank", rel: "noopener", textContent: s.title, style: "color:inherit" }) : s.title, " ", make("small", { textContent: s.page })))),
      );
      side.scrollTop = 0;
    }
    if (before === side.hidden || innerWidth <= 1000) mark();
    try { drawn?._select?.(p); } catch (e) { console.error(e); }
  }
  /* opens a chart that is about a second person */
  function openWith(id, option, p) {
    (settings[id] ??= {})[option] = p.id;
    store.set("options", settings);
    if (innerWidth <= 1000 || id === "booklet") select(null);
    if (view?.id === id) { draw(); if (chosen) select(chosen); } else location.hash = id;
  }
  /* ---------- the scan viewer ---------- */
  function openScan(s, list = tree.scans()) {
    const box = $("scan"), at = list.indexOf(s), go = (n) => openScan(list[(at + n + list.length) % list.length], list);
    const img = make("img", { src: s.file, alt: s.title, draggable: false }), pic = make("div", { className: "pic" }, img);
    const zoom = d3.zoom().on("zoom", (e) => { img.style.transform = `translate(${e.transform.x}px,${e.transform.y}px) scale(${e.transform.k})`; });
    const fit = () => {
      const { naturalWidth: w, naturalHeight: h } = img, W = pic.clientWidth, H = pic.clientHeight;
      if (!w) return;
      const k = Math.min((W - 32) / w, (H - 32) / h);
      zoom.scaleExtent([k * 0.8, Math.max(k * 12, 3)]).extent([[0, 0], [W, H]]);
      d3.select(pic).call(zoom.transform, d3.zoomIdentity.translate((W - w * k) / 2, (H - h * k) / 2).scale(k));
    };
    img.onload = fit;
    img.onerror = () => pic.replaceChildren(make("p", { textContent: "This picture could not be loaded. Check the connection and open it again.", style: "padding:24px" }));
    const button = (text, label, act) => make("button", { className: "btn", textContent: text, ariaLabel: label, title: label, onclick: act });
    const by = d3.groups(s.facts, (f) => f.person);
    const say = (f) => [f.type === "Marriage" ? `Marriage to ${f.other?.short || "somebody unknown"}` : f.type === "Event" ? f.what : f.type, [f.text, f.place?.name].filter(Boolean).join(", ")].filter(Boolean).join(": ");
    const person = (p) => make("button", { className: "link", textContent: p.name, onclick: () => { box.close(); select(p); } });
    box.replaceChildren(pic, make("div", { className: "txt" },
      make("div", { className: "bar" }, make("span", { textContent: `${at + 1} of ${list.length}` }), button("‹", "Previous scan", () => go(-1)), button("›", "Next scan", () => go(1)), button("Fit", "Show the whole page", fit), button("×", "Close", () => box.close())),
      make("h3", { textContent: s.headline }), make("p", {}, make("small", { textContent: s.year || "" })),
      make("h4", { textContent: "What we took from this page" }),
      make("ul", {}, ...by.map(([p, facts]) => make("li", {}, person(p), ...facts.filter((f) => f.type !== "Named").map((f) => make("div", {}, make("small", { textContent: say(f) + (f.proof === "q" ? " (probable)" : "") }))), facts.every((f) => f.type === "Named") ? make("div", {}, make("small", { textContent: "Named here" })) : ""))),
      make("h4", { textContent: "Source" }),
      make("ul", {}, ...s.sources.map((o) => make("li", {}, o.url ? make("a", { href: o.url, target: "_blank", rel: "noopener", textContent: o.title, style: "color:inherit" }) : o.title, " ", make("small", { textContent: o.page }))))));
    d3.select(pic).call(zoom).on("dblclick.zoom", null);
    box.onkeydown = (e) => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); go(n); } };
    untip();
    if (!box.open) box.showModal();
    box.querySelector('[aria-label="Next scan"]').focus({ preventScroll: true });
  }
  function setFocus(p) {
    focus = p;
    branches = tree.branches(p);
    $("q").value = p.name;
    if (tree === home) store.set("focus", p.id);
    if (chosen) select(chosen);
    draw();
  }

  /* ---------- search ---------- */
  const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
  /* a search field that offers people. now() gives who is chosen, pick(person) is called with a new choice */
  function finder(q, list, now, pick) {
    let hits = [], at = 0;
    const close = () => { list.hidden = true; q.ariaExpanded = "false"; };
    const take = (p) => { close(); q.blur(); if (p) pick(p); };
    function search(all) {
      const words = plain(all ? "" : q.value).split(/\s+/).filter(Boolean);
      hits = tree.people.filter((p) => { const n = plain(p.name + " " + p.years); return words.every((w) => n.includes(w)); }).sort((a, b) => (b.born || 0) - (a.born || 0)).slice(0, 40);
      at = 0;
      list.replaceChildren(...(hits.length ? hits.map((p, i) => make("li", { id: list.id + i, role: "option", ariaSelected: String(i === at), onpointerdown: (e) => { e.preventDefault(); take(p); } }, p.name, make("small", { textContent: p.years || "No dates" }))) : [make("li", { textContent: "Nobody by that name" })]));
      list.hidden = false;
      q.ariaExpanded = "true";
    }
    q.onfocus = () => { q.select(); search(true); };
    q.oninput = () => search();
    q.onblur = () => { close(); q.value = now()?.name || ""; };
    q.onkeydown = (e) => {
      if (e.key === "Escape") return q.blur();
      if (e.key === "Enter") { e.preventDefault(); return hits[at] && take(hits[at]); }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step || !hits.length) return;
      e.preventDefault();
      list.children[at].ariaSelected = "false";
      at = (at + step + hits.length) % hits.length;
      const li = list.children[at];
      li.ariaSelected = "true"; li.scrollIntoView({ block: "nearest" }); q.setAttribute("aria-activedescendant", li.id);
    };
  }
  finder($("q"), $("hits"), () => focus, (p) => { setFocus(p); if (chosen) select(p); });

  /* ---------- charts and their list ---------- */
  function register(v) {
    if (!/^[a-z][a-z0-9-]*$/.test(v?.id || "")) throw new Error('A chart needs an id in small letters, such as id: "bubbles".');
    if (typeof v.draw !== "function") throw new Error("A chart needs a draw(ctx) function.");
    if (v.id === "new" || (owner === "mine" && views.has(v.id) && !views.get(v.id).mine)) throw new Error(`The id "${v.id}" belongs to a chart that is built in. Choose another id.`);
    views.set(v.id, { name: v.id, about: "", ...v, mine: owner === "mine" });
    register.last = v.id;
  }
  const PLUS = "M12 5v14M5 12h14", STAR = "M4 19V9M10 19V4M16 19v-7M21 19H3";
  // other people's tools that open the same kind of file
  const ELSEWHERE = [["Life Threads", "https://anttiluode.github.io/LifeThreads/", "The family in 3D, by Antti Luode. Opens in a new tab, then open your GEDCOM file there."], ["Topola Viewer", "https://pewu.github.io/topola-viewer/", "Classic family tree charts, by Przemek Więch. Opens in a new tab, then open your GEDCOM file there."]];
  $("else").replaceChildren("Other tools that open a GEDCOM file: ", ...ELSEWHERE.flatMap(([name, href, title], i) => [i ? " and " : "", make("a", { href, title, target: "_blank", rel: "noopener", textContent: name })]), ".");
  function menu() {
    const item = (id, name, d) => {
      const b = make("button", { onclick: () => { if (location.hash === "#" + id) route(); else location.hash = id; } });
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>';
      b.querySelector("path").setAttribute("d", d);
      b.append(name);
      if (location.hash.slice(1) === id || (view?.id === id && !editing)) b.setAttribute("aria-current", "page");
      return b;
    };
    const list = [...views.values()], own = list.filter((v) => v.mine);
    $("nav").replaceChildren(...list.filter((v) => !v.mine && !v.extra).map((v) => item(v.id, v.name, v.icon || STAR)), make("hr"), ...own.map((v) => item(v.id, v.name, v.icon || STAR)), item("new", "Add a chart", PLUS), make("hr"), ...list.filter((v) => v.extra).map((v) => item(v.id, v.name, v.icon)), ...ELSEWHERE.map(([name, href, title]) => make("a", { href, title, target: "_blank", rel: "noopener", textContent: name })), ...(HOST.code ? [make("a", { href: HOST.code, target: "_blank", rel: "noopener", textContent: "Source code" })] : []));
    // on a phone the list is a menu that stands in for the title
    $("pick").replaceChildren(...list.map((v) => new Option(v.name, v.id)), new Option("Add a chart", "new"));
    $("pick").value = editing ? (editing.mine ? editing.id : "new") : view?.id || "";
    $("title").className = "on";
    $("main").classList.toggle("edit", !!editing);
    $("nav").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  $("pick").onchange = () => { location.hash = $("pick").value; };
  const setNav = (collapsed) => {
    document.body.classList.toggle("nav-collapsed", collapsed);
    const b = $("toggle-nav");
    if (b) { b.ariaExpanded = String(!collapsed); b.title = collapsed ? "Show sidebar" : "Hide sidebar"; }
  };
  setNav(!!store.get("navCollapsed", false));
  if ($("toggle-nav")) $("toggle-nav").onclick = () => { const c = !document.body.classList.contains("nav-collapsed"); setNav(c); store.set("navCollapsed", c); };
  function route() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id === "new") return openEditor(null);
    show(views.get(id) || views.get(store.get("view")) || views.values().next().value);
  }
  function show(v) {
    editing = null;
    view = v;
    store.set("view", v.id);
    $("editor").hidden = true; $("stage").hidden = $("key").hidden = $("opts").hidden = false;
    $("title").textContent = v.name;
    $("about").replaceChildren(v.about, " ", v.extra ? "" : make("button", { className: "link", textContent: v.mine ? "Edit the code" : "Copy it into a new chart", onclick: () => openEditor(v) }));
    menu();
    $("stage").scrollTop = 0;
    draw();
    if (chosen) select(chosen);
  }

  /* ---------- your own charts ---------- */
  const TEMPLATE = `Lab.view({
  id: "ages",
  name: "Age at death",
  about: "One dot for everybody whose birth and death years are known.",
  options: { size: { label: "Dot size", min: 2, max: 10, value: 5 } },

  draw({ d3, tree, width, height, options, color, hover, page, soft }) {
    const people = tree.people.filter((p) => p.born && p.died);
    const svg = page(height);
    const x = d3.scaleLinear(d3.extent(people, (p) => p.born), [50, width - 30]).nice();
    const y = d3.scaleLinear([0, 100], [height - 40, 20]);
    svg.append("g").attr("transform", \`translate(0,\${height - 40})\`).call(d3.axisBottom(x).tickFormat(d3.format("d")));
    svg.append("g").attr("transform", "translate(50,0)").call(d3.axisLeft(y));
    svg.append("text").attr("x", 60).attr("y", 24).style("fill", soft).text("Age in years");
    const dots = svg.selectAll("circle").data(people).join("circle")
      .attr("cx", (p) => x(p.born)).attr("cy", (p) => y(p.died - p.born))
      .attr("r", options.size).attr("fill", color).attr("fill-opacity", 0.8);
    hover(dots, (p) => [p.name, p.dates, \`About \${p.died - p.born} years old\`]);
  },
});
`;
  const say = (t) => { $("said").textContent = t; };
  async function openEditor(v) {
    editing = v || { id: "new" };
    $("editor").hidden = false; $("stage").hidden = $("key").hidden = $("opts").hidden = true; untip();
    $("title").textContent = v?.mine ? "Edit " + v.name : "Add a chart";
    $("about").textContent = "Charts you add are kept in this browser. To keep one for good, ask Claude to add its code to the lab.";
    $("del").hidden = !v?.mine;
    $("from").replaceChildren(new Option("Start from…", ""), new Option("The short example", "*"), ...[...views.values()].filter((x) => !x.extra).map((x) => new Option(x.name, x.id)));
    say("");
    menu();
    if (!v) $("code").value = store.get("draft", "") || TEMPLATE;
    else $("code").value = await source(v);
    $("code").scrollTop = 0;
  }
  async function source(v) {
    if (v.mine) return mine[v.id];
    try {
      const r = await fetch(`views/${v.file || v.id}.js`);
      if (!r.ok) throw 0;
      // a copy needs an id of its own
      return (await r.text()).replace(`id: "${v.id}"`, `id: "my-${v.id}"`).replace(`name: "${v.name}"`, `name: "My ${v.name.toLowerCase()}"`);
    } catch { say("That chart's code could not be loaded. Check the connection and try again."); return $("code").value; }
  }
  /* returns the id of the chart, or throws what went wrong */
  function runCode(code) {
    owner = "mine"; caught = []; register.last = null;
    const s = document.createElement("script");
    s.textContent = "{\n" + code + "\n}";
    document.head.append(s); s.remove();
    owner = "built-in";
    if (caught.length) throw new Error(caught[0]);
    if (!register.last) throw new Error("The code ran but added no chart. It has to call Lab.view({ id, name, draw }).");
    return register.last;
  }
  addEventListener("error", (e) => { if (owner === "mine") { caught.push(e.message.replace(/^Uncaught (\w*Error: )?(Failed to execute .*?: )?/, "") + (e.lineno > 1 && !/lab\.js/.test(e.filename) ? ` (line ${e.lineno - 1})` : "")); e.preventDefault(); } });
  $("run").onclick = () => {
    const code = $("code").value;
    try {
      const id = runCode(code);
      if (editing.mine && editing.id !== id) { views.delete(editing.id); delete mine[editing.id]; }
      mine[id] = code; store.set("mine", mine); if (editing.id === "new") store.set("draft", "");
      shownFor = null; editing = null;
      if (location.hash === "#" + id) show(views.get(id)); else location.hash = id;
    } catch (e) { say(e.message); }
  };
  $("code").oninput = () => { if (editing?.id === "new") store.set("draft", $("code").value); };
  $("code").onkeydown = (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("run").click(); } };
  $("from").onchange = async () => { const id = $("from").value; $("from").value = ""; if (id) { $("code").value = id === "*" ? TEMPLATE : await source(views.get(id)); $("code").oninput(); } };
  let sure = 0;
  $("del").onclick = () => {
    if (Date.now() - sure > 4000) { sure = Date.now(); return say("Press Delete again to remove this chart."); }
    views.delete(editing.id); delete mine[editing.id]; store.set("mine", mine); view = null; location.hash = "new";
  };
  const clip = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say("The browser did not allow copying. Select the text and copy it by hand."); } };
  $("copy").onclick = () => clip($("code").value, "Code copied.");
  const guide = fetch("HOW-TO-ADD-A-CHART.md").then((r) => (r.ok ? r.text() : Promise.reject())).catch(() => "");
  let brief = "";
  guide.then((t) => { brief = t && "Write a chart for my family chart lab, like the one I am sending with this. Answer with one complete Lab.view({...}) call and nothing else.\n\n" + t; });
  $("brief").onclick = () => (brief ? clip(brief, "Brief copied. Paste it to Claude with a link or a picture of the chart you want.") : say("The brief could not be loaded. Check the connection and reload."));

  /* ---------- files ---------- */
  function use(t) {
    tree = t;
    $("hint").textContent = HOST.hint || ""; $("hint").hidden = t !== home || !HOST.hint;
    chosen = null; $("side").hidden = true;
    const same = focus && t.people.find((p) => p.name === focus.name && p.born === focus.born);
    const start = (t === home && (t.get(store.get("focus", "")) || t.get(first))) || same || t.deepest();
    setFocus(start);
  }
  async function openFile(f) {
    const mine = ++openFile.n;
    let error;
    loading = mine;
    try {
      busy("Reading " + f.name, 0);
      const text = await f.text(), work = Gedcom.reading(text);
      for (let step; ; ) {
        const end = performance.now() + 30;
        do step = work.next(); while (!step.done && performance.now() < end);
        if (step.done) { busy("Working out the family lines"); await painted(); }
        if (mine !== openFile.n) return; // another file was opened meanwhile
        if (step.done) { use(step.value); break; }
        busy(`Reading ${f.name}, ${Math.round(step.value * 100)}%`, step.value);
        await later();
      }
      $("open").textContent = "Showing " + f.name;
    } catch (e) { error = e; if (mine !== openFile.n) return; }
    loading = 0;
    if (error) { ready(); if (editing) say(error.message); else { turn++; fail(error.message, "That file could not be opened."); } }
    else if (editing) location.hash = [...views.keys()][0];
    else draw();
  }
  openFile.n = 0;
  $("open").onclick = () => $("file").click();
  $("file").onchange = () => { if ($("file").files[0]) openFile($("file").files[0]); $("file").value = ""; };
  addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); document.body.classList.add("drop"); } });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
  addEventListener("drop", (e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); document.body.classList.remove("drop"); openFile(e.dataTransfer.files[0]); } });

  /* ---------- start ---------- */
  const load = (src) => new Promise((ok, no) => { const s = make("script", { src, onload: ok, onerror: () => no(new Error("Could not load " + src)) }); document.head.append(s); });
  async function start(files) {
    files = [...files, ...(HOST.also || [])];
    first = HOST.start || "";
    try {
      const get = (file, how, or) => fetch(file).then((r) => (r.ok ? r[how]() : or)).catch(() => or);
      const [text, found, measured, served] = await Promise.all([get(HOST.tree, "text", ""), HOST.notes ? get(HOST.notes, "json", null) : null, HOST.weather ? get(HOST.weather, "json", null) : null, HOST.wars ? get(HOST.wars, "json", null) : null, ...files.map((f) => load(`views/${f}.js`))]);
      // scripts arrive in any order; the list decides
      for (const f of files) if (views.has(f)) { const v = views.get(f); views.delete(f); views.set(f, { ...v, file: f }); }
      for (const [id, code] of Object.entries(mine)) try { runCode(code); } catch (e) { console.warn("Your chart " + id + " did not load:", e.message); owner = "built-in"; }
      $("colour").value = store.get("colour", "branch");
      menu();
      if (!text) { $("title").textContent = "Open a family tree"; return fail("Choose a GEDCOM file, or drop one on this page.", "No tree came with this page."); }
      home = Gedcom.read(text);
      notes = found;
      weather = measured;
      wars = served;
      use(home);
      route();
    } catch (e) { console.error(e); $("title").textContent = "The lab did not start"; fail(e, "Reload the page to try again."); }
  }
  $("colour").onchange = () => { store.set("colour", $("colour").value); draw(); };
  addEventListener("hashchange", route);
  let size = "";
  new ResizeObserver(() => { const s = $("stage").clientWidth + "x" + $("stage").clientHeight; if (s !== size && !$("stage").hidden) { size = s; clearTimeout(draw.t); draw.t = setTimeout(draw, 80); } }).observe($("stage"));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  window.Lab = { view: register, start, load };
})();
