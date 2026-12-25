/* The world wars. Map data: Natural Earth, public domain (map-data.js).
   A step marked "guess" says only where the man's army was at that time, not where he was himself. */
Lab.view({
  id: "wars",
  name: "World wars",
  about: "Who of the family was a soldier in the two world wars, who did not come back, who died as a civilian, and about whom nothing is known.",
  icon: "M5 21V4M5 5h12l-3 4 3 4H5",
  options: { war: { label: "War", choices: { 1: "First, 1914 to 1918", 2: "Second, 1939 to 1945" }, value: "1" }, who: { label: "Show", choices: { soldiers: "Soldiers", civilians: "Civilians", both: "Both" }, value: "soldiers" } },
  draw(ctx) {
    const this_ = this;
    const { d3, tree, options, width, el, make, color, css, hover, select, wars, legend, ink, soft, grid, surface } = ctx;
    if (!window.MAPDATA) { ctx.empty("Loading the map."); Lab.load("map-data.js").then(ctx.redraw, () => ctx.empty("The map could not be loaded. Check the connection and reload.")); return; }
    const n = +options.war, WAR = n === 1 ? { name: "First World War", from: "1914-07-28", to: "1918-11-11" } : { name: "Second World War", from: "1939-09-01", to: "1945-05-08" };
    const first = +WAR.from.slice(0, 4), last = +WAR.to.slice(0, 4), many = (k, one, more = one + "s") => `${k} ${k === 1 ? one : more}`;

    /* dates are "1915", "1915-08" or "1915-08-07". A short one covers the whole year or month */
    const start = (s) => { const [y, m = 1, d = 1] = s.split("-").map(Number); return new Date(y, m - 1, d); };
    const end = (s) => { const [y, m, d] = s.split("-").map(Number); return d ? new Date(y, m - 1, d + 1) : m ? new Date(y, m, 1) : new Date(y + 1, 0, 1); };
    const MONTH = "January February March April May June July August September October November December".split(" ");
    const date = (s) => { const [y, m, d] = s.split("-").map(Number); return [d, m && MONTH[m - 1], y].filter(Boolean).join(" "); };
    const when = (s) => (s.loose ? "Around " : "") + (s.to ? `${date(s.from)} to ${date(s.to)}` : date(s.from));

    /* ---- who is known ---- */
    // without notes the tree itself is read: events that sound like a soldier's life, in English or German
    const SOLDIER = /soldier|infantry|regiment|\bnavy\b|\barmy\b|air force|minesweeper|prisoner of war|killed in action|missing (in action|since)|\bsoldat|gefallen|vermisst|kriegsgefangen|wehrmacht|luftwaffe/i;
    const RAID = /air raid|bombing|bombed|luftangriff|bombenangriff|fliegerangriff/i;
    const stamp = (e) => [e.year, e.month, e.month && e.day].filter(Boolean).map((v) => String(v).padStart(2, "0")).join("-");
    const spot = (e) => (e.place ? { place: e.place.name, lat: e.place.lat, lon: e.place.lon } : {});
    const read = () => tree.people.filter((p) => !p.living).flatMap((p) => {
      const found = p.events.filter((e) => e.type === "Event" && e.year >= first && e.year <= last + 5 && SOLDIER.test(e.what));
      if (!found.length) {
        const raid = p.died >= first && p.died <= last && p.events.find((e) => e.type === "Event" && e.year === p.died && RAID.test(e.what));
        return raid ? [{ id: p.id, civilian: true, end: "died", doubt: raid.doubt || "", home: p.birth?.place?.lat != null ? spot(p.birth) : null, steps: [{ from: stamp(raid), text: raid.what, source: raid.sources[0]?.title || "No source in the tree", loose: !raid.exact, end: true, ...spot(raid) }] }] : [];
      }
      const fell = p.death && p.died >= first && p.died <= last ? p.death : null, title = (e) => e.sources[0]?.title || "No source in the tree";
      const steps = found.map((e) => ({ from: stamp(e), text: e.what, source: title(e), loose: !e.exact, ...spot(e) }));
      if (fell) steps.push({ from: stamp(fell), text: "Died during the war", source: title(fell), end: true, ...spot(fell) });
      const lost = found.find((e) => /missing|vermisst/i.test(e.what));
      if (lost && !fell) steps[found.indexOf(lost)].end = true;
      return [{ id: p.id, end: fell ? "died" : lost ? "missing" : p.died > last ? "home" : "open", doubt: found.map((e) => e.doubt).find(Boolean) || "", home: p.birth?.place?.lat != null ? spot(p.birth) : null, steps: d3.sort(steps, (s) => start(s.from)) }];
    });
    const all = (wars ? wars.people.filter((m) => m.war === n) : read()).map((m) => {
      const person = tree.get(m.id) || null, kin = person || tree.get(m.like);
      return { ...m, person, name: m.name || person?.short, paint: kin ? color(kin) : soft, a: start(m.steps[0].from), b: d3.max(m.steps, (s) => (s.to ? end(s.to) : start(s.from))) };
    }).filter((m) => m.name);
    all.sort((p, q) => !!p.civilian - !!q.civilian || p.a - q.a || p.b - q.b);
    const army = options.who === "civilians" ? [] : all.filter((m) => !m.civilian), others = options.who === "soldiers" ? [] : all.filter((m) => m.civilian), men = [...army, ...others];
    const fell = army.filter((m) => m.end === "died"), missing = army.filter((m) => m.end === "missing"), home = army.filter((m) => m.end === "home"), lost = army.filter((m) => m.end === "open");

    /* ---- who could have been called up ---- */
    const known = new Set(all.map((m) => m.person)), YOUNG = 17, OLD = 45;
    const open = options.who === "civilians" ? [] : d3.sort(tree.people.filter((p) => p.sex === "M" && !p.living && p.born && !known.has(p) && last - p.born >= YOUNG && first - p.born <= OLD && !(p.died && p.died < first)), (p) => p.born);

    legend([]);
    const wrap = make("div", { className: "nums wars" });
    el.append(wrap);
    if (!men.length && !open.length && options.who !== "civilians") return ctx.empty(`Nobody in this tree is known to have been of age for the ${WAR.name}.`);
    const say = [], cap = (t) => t[0].toUpperCase() + t.slice(1);
    if (army.length) {
      const parts = [fell.length && `${fell.length} died`, missing.length && `${missing.length} went missing`, home.length && `${home.length} came home`, lost.length && `the tree does not say what became of ${lost.length}`].filter(Boolean), end = parts.pop();
      say.push(`${army.length === 1 ? "One man" : army.length + " men"} of the family ${army.length === 1 ? "is" : "are"} known to have been caught up in the ${WAR.name} as soldiers.`, cap(`${parts.length ? parts.join(", ") + " and " : ""}${end}.`));
    } else if (options.who !== "civilians") say.push(`The tree does not say who was a soldier in the ${WAR.name}.`);
    if (others.length) say.push(`${many(others.length, "civilian")} of the family ${others.length === 1 ? "is" : "are"} known to have died because of the war.`);
    else if (options.who !== "soldiers") say.push(`No civilian of the family is known to have died because of the ${WAR.name}.`);
    wrap.append(make("p", { className: "say", textContent: say.join(" ") }));

    if (men.length) {
      const W = width - 32, wide = W >= 900, LW = wide ? Math.round(W * 0.56) : W, MW = wide ? W - LW - 28 : W;
      const board = make("div", { className: "board" + (wide ? " wide" : "") }), left = make("div"), right = make("div"), story = make("div", { className: "story" });
      story.setAttribute("aria-live", "polite");
      left.append(story); board.append(left, right); wrap.append(board);

      /* ---- the years, one line for each person ---- */
      const ROW = 46, TOP = 44, GAP = army.length && others.length ? 34 : 0, top = (i) => TOP + i * ROW + (i >= army.length ? GAP : 0), H = top(men.length - 1) + ROW + 8, name = wide ? 158 : 0;
      const x = d3.scaleTime([new Date(first, 0, 1), d3.max([new Date(last, 11 + (n === 1 ? 2 : 0), 28), d3.max(men, (m) => m.b)])], [name + 4, LW - 12]), y = (i) => top(i) + (wide ? 23 : 31);
      const svg = d3.create("svg").attr("width", LW).attr("height", H);
      left.prepend(svg.node());
      const from = start(WAR.from), to = end(WAR.to);
      svg.append("rect").attr("x", x(from)).attr("width", x(to) - x(from)).attr("y", 24).attr("height", H - 28).attr("rx", 4).attr("fill", grid).attr("fill-opacity", 0.55);
      const years = d3.timeYear.range(new Date(first, 0, 1), d3.timeYear.offset(x.domain()[1], 1)).filter((d) => x(d) > name && x(d) < LW - 26);
      svg.append("g").selectAll("line").data(years).join("line").attr("x1", x).attr("x2", x).attr("y1", 24).attr("y2", H - 4).attr("stroke", surface).attr("stroke-width", 2);
      svg.append("g").selectAll("text").data(years).join("text").attr("x", (d) => x(d) + 4).attr("y", 16).attr("font-size", 13).style("fill", soft).text((d) => (x(years[1] || years[0]) - x(years[0]) < 38 ? "’" + String(d.getFullYear()).slice(2) : d.getFullYear()));
      // a death that could have been in any of several years gets words, not a cross in one of them
      const vague = (m) => m.civilian && m.steps.some((s) => s.end && s.loose && s.to && end(s.to) - start(s.from) > 5e10);
      const row = svg.append("g").selectAll("g").data(men).join("g");
      if (GAP) svg.append("text").attr("x", 6).attr("y", top(army.length) - 9).attr("font-size", 13).style("fill", soft).text("Civilians");
      const back = row.append("rect").attr("x", 0).attr("y", (m, i) => top(i)).attr("width", LW).attr("height", ROW - 2).attr("rx", 6).attr("fill", ink).attr("fill-opacity", 0);
      row.append("text").attr("x", 6).attr("y", (m, i) => (wide ? y(i) + 5 : top(i) + 16)).attr("font-size", 14).attr("font-weight", 600).text((m) => m.name)
        .append("tspan").attr("dx", 6).attr("font-weight", 400).attr("font-size", 13).style("fill", soft).text((m) => (vague(m) && !wide ? "year not known" : m.doubt ? "?" : ""));
      row.each(function (m, i) {
        const g = d3.select(this), at = y(i);
        for (const s of m.steps) {
          if (s.guess) { g.append("line").attr("x1", x(start(s.from))).attr("x2", x(start(s.from))).attr("y1", at - 5).attr("y2", at + 5).attr("stroke", surface).attr("stroke-width", 2); continue; }
          const a = x(start(s.from)), b = x(s.to ? end(s.to) : end(s.from)), span = b - a > 9;
          if (span) g.append("rect").attr("x", a).attr("width", b - a).attr("y", at - 4.5).attr("height", 9).attr("rx", 4.5).attr("fill", m.paint).attr("fill-opacity", s.loose ? 0.35 : 0.8);
          else if (!s.end && !s.grave) g.append("circle").attr("cx", a).attr("cy", at).attr("r", 4.5).attr("fill", m.paint).attr("stroke", surface).attr("stroke-width", 1.5);
        }
        const stop = m.steps.find((s) => s.end), X = !stop || (stop.loose && !m.civilian) ? x(m.b) + 4 : stop.loose && stop.to ? (x(start(stop.from)) + x(end(stop.to))) / 2 : x(start(stop.from));
        if (vague(m)) { if (wide) g.append("text").attr("x", x(start(stop.from))).attr("y", at - 9).attr("font-size", 12).style("fill", soft).text("Died, year not known"); }
        else if (m.end === "died") g.append("path").attr("d", `M${X} ${at - 11}V${at + 11}M${X - 6} ${at - 4}H${X + 6}`).attr("stroke", ink).attr("stroke-width", 2.6).attr("stroke-linecap", "round");
        else if (m.end === "missing") g.append("circle").attr("cx", X).attr("cy", at).attr("r", 6.5).attr("fill", surface).attr("stroke", ink).attr("stroke-width", 2.4);
      });
      const zone = row.append("rect").attr("x", 0).attr("y", (m, i) => top(i)).attr("width", LW).attr("height", ROW - 2).attr("rx", 6).attr("fill", "transparent");
      const fate = { died: "Died in the war", missing: "Missing", home: "Came home", open: "Later life not known" }, fateOf = (m) => (m.civilian ? "Died as a civilian" : fate[m.end]);
      const age = (m) => (m.person?.born ? (m.end === "home" || m.end === "open" ? [] : [`${whole(m)} years old`]) : []);
      const whole = (m) => { const s = m.steps.find((t) => t.end) || m.steps[0], [Y, M = 12, D = 28] = s.from.split("-").map(Number), b = m.person.birth; return Y - b.year - (M < (b.month || 1) || (M === b.month && D < (b.day || 1)) ? 1 : 0); };
      hover(zone, (m) => [m.name, fateOf(m), ...age(m)], () => null).on("click", (e, m) => pick(m === now ? null : m));
      left.insertBefore(make("p", { className: "marks" }, ...[["died", "Died"], ["missing", "Missing"], ["bar", "Dates known"], ["loose", "Dates uncertain"]].filter(([k]) => k === "bar" || (k === "loose" ? men.some((m) => m.steps.some((s) => s.loose)) : men.some((m) => m.end === k))).map(([k, t]) => {
        const s = d3.create("svg").attr("width", 18).attr("height", 18).attr("aria-hidden", "true");
        if (k === "died") s.append("path").attr("d", "M9 1V17M4 6H14").attr("stroke", ink).attr("stroke-width", 2.2).attr("stroke-linecap", "round");
        else if (k === "missing") s.append("circle").attr("cx", 9).attr("cy", 9).attr("r", 5.5).attr("fill", "none").attr("stroke", ink).attr("stroke-width", 2.2);
        else s.append("rect").attr("y", 5).attr("width", 18).attr("height", 8).attr("rx", 4).attr("fill", soft).attr("fill-opacity", k === "loose" ? 0.35 : 0.8);
        return make("span", {}, s.node(), t);
      }), men.some((m) => m.doubt) ? make("span", { textContent: "? Something is not certain, see the story" }) : ""), story);

      /* ---- the map ---- */
      const MH = wide ? Math.max(380, Math.min(H, 560)) : Math.min(420, Math.round(W * 0.95)), M = window.MAPDATA;
      const xy = (p) => [p.lon * 100, -100 * (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360))];
      const track = (m) => [...(m.home ? [{ ...m.home, home: true }] : []), ...m.steps.filter((s) => s.lat != null)].map((s) => ({ ...s, m, at: xy(s) }));
      const tracks = men.map((m) => ({ m, stops: track(m) })).filter((t) => t.stops.length > 1 || t.stops.some((s) => !s.home || t.m.civilian)), stops = tracks.flatMap((t) => t.stops);
      const map = d3.create("svg").attr("width", MW).attr("height", MH).attr("class", "ground").attr("role", "group").attr("aria-label", "Map of where they were").style("background", css("sea")), g = map.append("g");
      if (stops.length) {
        right.append(map.node());
        const base = g.append("g").attr("transform", "scale(.1)").attr("stroke-linejoin", "round").style("pointer-events", "none");
        const shape = (d, stroke, fill) => base.append("path").attr("d", [].concat(d).join("")).attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 0.8).attr("vector-effect", "non-scaling-stroke");
        shape(M.land, css("water"), css("land")); shape(M.lakes, "none", css("sea"));
        const way = g.append("g").attr("fill", "none").selectAll("path").data(tracks.flatMap((t) => d3.pairs(t.stops).map(([a, b]) => ({ m: t.m, a: a.at, b: b.at, guess: b.guess })))).join("path").attr("stroke", (d) => d.m.paint).attr("stroke-width", 2).attr("stroke-dasharray", (d) => (d.guess ? "2 5" : null)).attr("stroke-linecap", "round").attr("vector-effect", "non-scaling-stroke").style("pointer-events", "none")
          .attr("d", ({ a, b }) => `M${a}Q${(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.14} ${(a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.14} ${b}`);
        const mark = g.append("g").selectAll("g").data(stops).join("g");
        mark.append("circle").attr("r", 11).attr("fill", "transparent");
        mark.filter((s) => !s.end).append("circle").attr("r", (s) => (s.home ? 4 : 5)).attr("fill", (s) => (s.home ? css("land") : s.guess ? ctx.mix(s.m.paint, css("land"), 0.55) : s.m.paint)).attr("stroke", (s) => (s.home ? s.m.paint : css("land"))).attr("stroke-width", 2);
        mark.filter((s) => s.end && s.m.end === "died").append("path").attr("d", "M0 -10V9M-6 -4H6").attr("stroke", css("land")).attr("stroke-width", 6).attr("stroke-linecap", "round");
        mark.filter((s) => s.end && s.m.end === "died").append("path").attr("d", "M0 -10V9M-6 -4H6").attr("stroke", ink).attr("stroke-width", 2.6).attr("stroke-linecap", "round");
        mark.filter((s) => s.end && s.m.end === "missing").append("circle").attr("r", 6.5).attr("fill", css("land")).attr("stroke", ink).attr("stroke-width", 2.6);
        hover(mark, (s) => (s.home ? [s.place, `Home of ${s.m.name}`] : [s.place, s.guess ? `Army of ${s.m.name}` : s.m.name, when(s)]), () => null).on("click", (e, s) => pick(s.m));
        // a place is named once, and only where there is room
        const names = g.append("g").style("pointer-events", "none").selectAll("text").data([...d3.group(stops, (s) => s.place).values()].map((v) => ({ ...(v.find((s) => !s.home) || v[0]), men: new Set(v.map((s) => s.m)), weight: v.some((s) => s.end) ? 0 : v.some((s) => !s.home) ? 1 : 2 })).sort((a, b) => a.weight - b.weight)).join("text")
          .attr("font-size", 13).attr("font-weight", 600).attr("paint-order", "stroke").attr("stroke", css("land")).attr("stroke-width", 3.5).attr("stroke-linejoin", "round").text((s) => s.place);
        const place = (t) => {
          mark.attr("transform", (s) => `translate(${s.at}) scale(${1 / t.k})`);
          const taken = [];
          names.attr("transform", (s) => `translate(${s.at}) scale(${1 / t.k})`).each(function (s) {
            const [X, Y] = t.apply(s.at), w = s.place.length * 7.4, free = (b) => b[0] >= 0 && b[2] <= MW && !taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
            // right of the point, left of it, below, above: the first with room
            const spot = (!now || s.men.has(now)) && X > 0 && X < MW && [["start", 10, 5], ["end", -10, 5], ["middle", 0, 21], ["middle", 0, -13]].find(([side, dx, dy]) => {
              const a = X + dx - (side === "end" ? w : side === "middle" ? w / 2 : 0), b = [a, Y + dy - 13, a + w, Y + dy + 4];
              return free(b) && taken.push(b);
            });
            d3.select(this).attr("display", spot ? null : "none").attr("text-anchor", spot ? spot[0] : "start").attr("x", spot ? spot[1] : 0).attr("y", spot ? spot[2] : 0);
          });
        };
        const zoom = d3.zoom().scaleExtent([0.004, 40]).filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey || map.classed("held") : !e.button)).on("zoom", (e) => { g.attr("transform", e.transform); place(e.transform); });
        map.call(zoom).on("dblclick.zoom", null).on("pointerdown.held", () => map.classed("held", true)).on("pointerleave.held", () => map.classed("held", false));
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        const frame = (list, quick) => {
          const xs = d3.extent(list, (s) => s.at[0]), ys = d3.extent(list, (s) => s.at[1]), k = Math.min((MW - 90) / Math.max(700, xs[1] - xs[0]), (MH - 80) / Math.max(700, ys[1] - ys[0]), 1.2);
          const to = d3.zoomIdentity.translate(MW / 2, MH / 2).scale(k).translate(-(xs[0] + xs[1]) / 2, -(ys[0] + ys[1]) / 2);
          if (quick || still) map.call(zoom.transform, to); else map.transition().duration(700).call(zoom.transform, to);
        };
        const near = stops.filter((s) => s.lon > -30);
        this_.show = (m, quick) => {
          const own = m && tracks.find((t) => t.m === m);
          way.attr("stroke-opacity", (d) => (!m ? 0.65 : d.m === m ? 1 : 0.12));
          mark.attr("opacity", (s) => (!m || s.m === m ? 1 : 0.15));
          mark.filter((s) => s.m === m).raise();
          const close = own?.stops.filter((s) => s.lon > -30);
          frame(own ? (close.length > 1 ? close : own.stops) : near.length ? near : stops, quick);
        };
        this_.find = (m, s) => {
          const p = xy(s);
          map.transition().duration(still ? 0 : 700).call(zoom.transform, d3.zoomIdentity.translate(MW / 2, MH / 2).scale(0.35).translate(-p[0], -p[1]));
          map.node().scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
        };
        right.append(make("p", { className: "note", textContent: (stops.some((s) => s.guess) ? "Pale points with dotted lines show only where a man’s army was, not the man himself. " : "") + "Open circles are homes, filled ones are places in the war. Drag to move the map, use two fingers or click it first and scroll to zoom." }));
      } else { this_.show = () => {}; right.append(make("p", { className: "note", textContent: "No place is known for any of them." })); }

      /* ---- the story of one person ---- */
      let now = null;
      // the name of the place is a button that finds it on the map
      const tell = (m, s) => {
        if (s.lat == null) return [s.text + (s.place && !s.text.includes(s.place) ? ` (${s.place})` : "") + "."];
        const [before, ...after] = (s.text.includes(s.place) ? s.text : `${s.text} (${s.place})`).split(s.place);
        return [before, make("button", { className: "link", title: "Show on the map", textContent: s.place, onclick: () => this_.find(m, s) }), after.join(s.place) + "."];
      };
      function pick(m, quick) {
        now = m; (this_.last ??= {})[n + options.who] = m?.name;
        back.attr("fill-opacity", (d) => (d === m ? 0.08 : 0));
        zone.attr("aria-pressed", (d) => d === m);
        this_.show(m, quick);
        if (!m) return story.replaceChildren(make("p", { className: "note", textContent: "Click a name or a place to follow one person through the war." }));
        story.replaceChildren(
          make("h4", {}, m.name, make("small", { textContent: [fateOf(m), ...age(m)].join(", ") })),
          make("ol", {}, ...m.steps.map((s) => make("li", {}, make("time", { textContent: when(s) }), make("div", {}, ...tell(m, s), make("small", {}, s.link ? make("a", { href: s.link, target: "_blank", rel: "noopener", textContent: s.source }) : s.source))))),
          m.doubt ? make("p", { className: "note", textContent: m.doubt }) : "",
          make("div", { className: "row" }, m.person ? make("button", { className: "btn", textContent: "Open the person", onclick: () => select(m.person) }) : "", make("button", { className: "btn", textContent: "Show everybody", onclick: () => pick(null) })));
      }
      pick(men.find((m) => m.name === this_.last?.[n + options.who]) || null, true);
    }

    /* ---- nothing known ---- */
    if (open.length) {
      const link = (p) => [make("button", { className: "link", textContent: p.short, onclick: () => select(p) }), " ", make("small", { textContent: p.years })];
      const undated = open.filter((p) => !p.died), rest = open.filter((p) => p.died), list = (title, text, people) => make("section", {}, make("h4", { textContent: `${title} (${people.length})` }), make("p", { className: "note", textContent: text }), make("ul", {}, ...people.map((p) => make("li", {}, ...link(p)))));
      wrap.append(make("h3", { textContent: "Nothing known yet" }), make("p", { className: "say", textContent: `${many(open.length, "more man", "more men")} of the family ${open.length === 1 ? "was" : "were"} between ${YOUNG} and ${OLD} at some point in this war. The tree does not say whether ${open.length === 1 ? "he was a soldier" : "they were soldiers"}.` }),
        make("div", { className: "tally" }, ...[undated.length ? list("No date of death", "They may have fallen, or lived for many years. A casualty list could tell.", undated) : "", rest.length ? list("Died later or in another year", "They have a date of death, but their war years are not described.", rest) : ""].filter(Boolean)));
    }
    if (options.who !== "civilians") wrap.append(make("p", { className: "note", textContent: `Men who may still be living are left out.${tree.people.some((p) => p.sex === "M" && !p.living && !p.born) ? " So are men without a birth year, because their age is not known." : ""}` }));
  },
});
