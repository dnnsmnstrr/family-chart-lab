/* Booklets. The idea of a small book for each person comes from Storigin, https://github.com/etienne0101/storigin. The code is our own.
   Every sentence says only what is in the tree. */
Lab.view({
  id: "booklet",
  name: "Booklet",
  about: "One life as a small book to leaf through, put together from the tree. Turn the pages with the arrows or by swiping.",
  icon: "M12 6c-2-1.6-5-2-8-1.6V18c3-.4 6 0 8 1.6 2-1.6 5-2 8-1.6V4.4C17 4 14 4.4 12 6zM12 6v13.6",
  options: {
    of: {
      label: "About",
      self: true, // may be the person whose family is shown
      // somebody with a story to tell: many saved pages and facts, and an ancestor
      person(tree, focus) {
        const pages = new Map();
        for (const s of tree.scans()) for (const p of s.people) pages.set(p, (pages.get(p) || 0) + 1);
        let best = null, most = -1;
        for (const { person: p, gen } of tree.ancestors(focus)) { const n = !gen || p.living ? -1 : Math.min(4, pages.get(p) || 0) * 3 + p.events.length + p.families.length * 2 + Math.min(p.children.length, 6) + p.jobs.length * 2; if (n > most) { most = n; best = p; } }
        return best || tree.people.find((p) => p !== focus);
      },
    },
  },
  draw(ctx) {
    const { d3, tree, focus, options, width, height, el, make, select, setOption, openScan, legend, css, empty, weather, headline } = ctx;
    legend([]);
    const p = tree.get(options.of);
    if (!p) return empty("Pick somebody to open their booklet.");
    if (p.living) return empty(`${p.short} is living, so there is no booklet.`);
    const C = ctx.climate("quiet"); // the seasons arrive a moment later and the book is drawn again

    /* ---- words ---- */
    const name = p.given.replace(/^((Prof|Dr|med)\. )+/, "").split(" ")[0] || p.short, and = (list) => (list.length > 1 ? list.slice(0, -1).flatMap((x, i) => (i ? [", ", x] : [x])).concat(" and ", list.at(-1)) : list);
    const who = (q, text = q.name) => (q.living ? text : make("button", { className: "link", textContent: text, onclick: () => setOption("of", q.id) }));
    const when = (e) => (!e?.year ? "" : e.exact && e.day ? ` on ${e.text}` : e.exact ? ` in ${e.text}` : ` ${e.text}`), where = (e) => (e?.place ? ` in ${e.place.name}` : ""), sure = (e) => (e?.proof === "q" ? " (only probable)" : "");
    const P = (...x) => make("p", {}, ...x), H = (t) => make("h3", { textContent: t }), count = (n, one, more) => `${n} ${n === 1 ? one : more}`;
    const years = (e, q = p) => (e?.year && e.exact && q.birth?.year && q.birth.exact ? e.year - q.birth.year - (e.month && q.birth.month && (e.month < q.birth.month || (e.month === q.birth.month && e.day && q.birth.day && e.day < q.birth.day)) ? 1 : 0) : null);
    const people = (list) => make("ul", {}, ...list.map((q) => make("li", {}, who(q), " ", make("small", { textContent: q.years }))));
    const scans = tree.scans().filter((s) => s.people.includes(p));
    // of several pages about one thing, the book shows the first. The viewer leafs through all of them
    const left = scans.filter((s, i) => scans.findIndex((o) => o.headline === s.headline && o.year === s.year) === i);
    const picture = (s) => make("button", { className: "pic", ariaLabel: "Open the scan: " + s.headline, onclick: () => openScan(s, scans) }, make("img", { src: s.small, alt: "" }), make("small", { textContent: s.headline + (s.year ? `, ${s.year}` : "") }));
    const take = (type) => { const i = left.findIndex((s) => s.main.some((e) => e.type === type && (e.person === p || e.other === p))); return i < 0 ? [] : [picture(left.splice(i, 1)[0])]; };

    /* ---- the story ---- */
    const story = [], up = tree.ancestors(focus).find((a) => a.person === p)?.gen;
    story.push(P(p.birth && (p.birth.year || p.birth.place) ? `${name} was born${when(p.birth)}${where(p.birth)}${sure(p.birth)}.` : `When ${name} was born is not known.`,
      ...(p.parents.length ? [" The parents were ", ...and(p.parents.map((q) => who(q))), p.parentDoubt ? ", though that is only probable." : "."] : [" The parents are not known. For now, this line stops here."])));
    const season = C?.at(p.birth), day = weather?.[p.id];
    if (day) story.push(P(`The day had ${Math.round(day.min)} to ${Math.round(day.max)} °C`.replaceAll("-", "−") + `${day.snow ? `, with ${day.snow} cm of snow on the ground` : day.rain > 0.5 ? ", with rain" : day.rain === 0 ? ", and stayed dry" : ""}, measured in ${day.station.replace(/ \(.*/, "")}, ${day.km} km away.`));
    if (season?.season) story.push(P(`It was ${Math.abs(season.off) < 0.5 ? `an ordinary ${season.season}` : `a ${season.off < 0 ? "cold" : "warm"} ${season.season}, about ${Math.abs(season.off).toFixed(1)} degrees ${season.off < 0 ? "colder" : "warmer"} than in the 20th century`}.`));
    if (p.siblings.length) { const older = p.siblings.filter((q) => q.born && p.born && q.born < p.born).length; story.push(P(`${count(p.siblings.length, "brother or sister is", "brothers and sisters are")} known${older ? `, ${older} of them older` : ""}.`)); }
    story.push(...take("Birth"), ...take("Baptism"));
    // the way through life: birth first, then what has a year, death last. A place without a year is named apart, not put in the row
    const ORDER = ["Birth", "Baptism", "Home", "Event", "Marriage", "Death"], fixed = (e) => (["Birth", "Baptism"].includes(e.type) ? -1 : e.type === "Death" ? 1 : 0);
    const seenAt = [...p.events, ...p.families.filter((f) => f.partners.every((q) => !q.living)).map((f) => f.marriage).filter(Boolean)].filter((e) => e.place?.lat != null && e.type !== "Burial");
    const stops = [];
    for (const e of d3.sort(seenAt.filter((e) => e.year || fixed(e)), fixed, (e) => e.year ?? 0, (e) => e.month ?? 0, (e) => e.day ?? 0, (e) => ORDER.indexOf(e.type))) if (stops.at(-1)?.name !== e.place.name) stops.push(e.place);
    const undated = seenAt.map((e) => e.place).filter((s, i, all) => !stops.some((o) => o.name === s.name) && all.findIndex((o) => o.name === s.name) === i), names = (list) => and(list.map((s) => s.name));
    if (stops.length + undated.length) story.push(H(stops.length + undated.length > 1 ? "The places" : "The place"), chart(stops, undated),
      stops.length ? P(stops.length > 1 ? `In order: ${stops.map((s) => s.name).join(", then ")}.` : undated.length ? `${stops[0].name} is the only place with a date.` : `Everything known happened in ${stops[0].name}.`) : "",
      undated.length ? P(stops.length ? "Also lived or seen in " : "Lived or seen in ", ...names(undated), ". The tree doesn't say when.") : "");
    if (p.jobs.length) story.push(H("Work"), ...p.jobs.map((j) => P(j.replace(/[.\s]*$/, "."))));
    for (const f of p.families) {
      const q = f.partners.find((o) => o !== p), m = f.marriage, a = years(m), b = q && !q.living ? years(m, q) : null;
      if (!q && !f.children.length) continue;
      story.push(H(q ? q.short : "Children"));
      if (q) story.push(P(m && !q.living ? `${name} married ` : `${name} and `, who(q), m && !q.living ? `${when(m)}${where(m)}${sure(m)}.` : f.children.length ? " had children together." : " were a couple.", a > 13 && b > 13 && !q.living ? ` They were ${a} and ${b} years old.` : a > 13 && !q.living ? ` ${name} was ${a}.` : ""));
      story.push(...take("Marriage"));
      if (f.children.length) story.push(P(`${count(f.children.length, "child is", "children are")} known${f.linkDoubt ? ", though the link is only probable" : ""}:`), people(d3.sort(f.children, (c) => c.born ?? 9999)));
    }
    const more = d3.sort(p.events.filter((e) => ["Home", "Event"].includes(e.type) && (e.what || e.year || (e.place && e.place.lat == null))), (e) => e.year ?? 9999);
    if (more.length) story.push(H("Along the way"), ...more.map((e) => P([e.what || (e.type === "Home" ? "Lived here" : ""), [e.text, e.place?.name].filter(Boolean).join(", ")].filter(Boolean).join(": ") + sure(e) + ".")));
    if (p.death || p.events.some((e) => e.type === "Burial")) {
      const grave = p.events.find((e) => e.type === "Burial"), d = p.death || grave, n = years(d);
      story.push(H("Death"), P(d.year || d.place ? `${name} ${p.death ? "died" : "was buried"}${when(d)}${where(d)}${sure(d)}${n > 0 ? `, ${n} years old` : ""}.` : `When ${name} died is not known.`), grave && grave !== d && (grave.year || grave.place) ? P(`The burial was${when(grave)}${where(grave)}${sure(grave)}.`) : "", ...take("Death"), ...take("Burial"));
    }
    if (left.length) story.push(H("Other pages"), ...left.slice(0, 10).map(picture));
    const line = d3.least(tree.paths(focus, p), (w) => w.length);
    if (line?.length > 2) story.push(H(`From ${name} to ${line[0].given.split(" ")[0]}`), people([...line].reverse()));
    const seen = d3.rollup(p.sources, (v) => [...new Set(v.map((s) => s.page).filter(Boolean))], (s) => s.title);
    story.push(H("Sources"), seen.size ? make("ul", { className: "src" }, ...[...seen].map(([title, pages]) => make("li", { textContent: [title, pages.join("; ")].filter(Boolean).join(": ") }))) : P("The tree names no source for this life yet."));

    /* ---- the book: the text runs through columns, and two of them (one on a phone) are open at a time ---- */
    const one = width < 760, bw = Math.min(width - (one ? 32 : 144), one ? 520 : 1000), bh = Math.max(230, Math.min(height - 76, one ? 640 : bw * 0.66)), page = one ? bw : bw / 2, pad = one ? 24 : 44;
    const cover = make("div", { className: "cover" }, make("h3", { textContent: p.name }), P(p.years || "No dates"), up ? P(`${focus.given.split(" ")[0]}'s ${Gedcom.kinship(up, p.sex)}`) : "");
    cover.style.height = bh - 2 * pad - 24 + "px";
    const flow = make("div", { className: "flow" }, cover, ...story);
    flow.style.cssText = `width:${bw - 2 * pad}px;height:${bh - 2 * pad - 24}px;column-width:${page - 2 * pad}px;column-gap:${2 * pad}px;--tall:${Math.round((bh - 2 * pad) * 0.62)}px`;
    const sight = make("div", { className: "sight" }, flow), numbers = make("div", { className: "folio" });
    sight.style.cssText = `inset:${pad}px ${pad}px ${pad + 24}px`;
    const book = make("div", { className: "book" + (one ? " one" : "") }, sight, numbers), back = make("button", { className: "btn", textContent: "‹", ariaLabel: "Previous page" }), next = make("button", { className: "btn", textContent: "›", ariaLabel: "Next page" }), place = make("span"), all = make("button", { className: "btn", textContent: "About this person", onclick: () => select(p) });
    book.style.cssText = `width:${bw}px;height:${bh}px`;
    const desk = make("div", { className: "desk" }, book, make("div", { className: "turn" }, back, place, next, all));
    el.append(desk);
    const step = one ? 1 : 2;
    let at = this.who === p.id ? this.at || 0 : 0;
    const pages = () => Math.max(1, Math.round((flow.scrollWidth + 2 * pad) / page));
    const turn = (n) => {
      const total = pages();
      at = Math.max(0, Math.min(Math.floor((total - 1) / step) * step, n));
      this.who = p.id; this.at = at;
      flow.style.transform = `translateX(${-at * page}px)`;
      numbers.replaceChildren(...d3.range(step).map((i) => make("span", { textContent: at + i && at + i < total ? at + i + 1 : "" })));
      place.textContent = `${at + 1}${step > 1 && at + 2 <= total ? `–${at + 2}` : ""} of ${total}`;
      back.disabled = !at; next.disabled = at + step >= total;
      // what is on other pages must not be reached with the tab key
      const seen = sight.getBoundingClientRect();
      requestAnimationFrame(() => flow.querySelectorAll("button").forEach((b) => { const x = b.offsetLeft - at * page; b.tabIndex = x > -10 && x < seen.width ? 0 : -1; }));
    };
    back.onclick = () => turn(at - step); next.onclick = () => turn(at + step);
    desk.onkeydown = (e) => { const d = { ArrowLeft: -step, ArrowRight: step }[e.key]; if (d) { e.preventDefault(); turn(at + d); } };
    let x0 = null;
    book.onpointerdown = (e) => { x0 = e.clientX; };
    book.onpointerup = (e) => { const d = x0 === null ? 0 : e.clientX - x0; x0 = null; if (Math.abs(d) > 40) turn(at + (d < 0 ? step : -step)); };
    book.style.touchAction = "pan-y";
    turn(at);
    // pictures change the length of the text
    flow.querySelectorAll("img").forEach((i) => { i.onload = i.onerror = () => turn(at); });

    /* a small map of the places, in the units of map-data.js. The line joins the ones in order, a hollow dot has no year */
    function chart(route, others) {
      const list = [...route, ...others];
      if (!window.MAPDATA) { Lab.load("map-data.js").then(ctx.redraw, () => {}); return ""; }
      const M = window.MAPDATA, xy = (s) => [s.lon * 1000, -1000 * (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (s.lat * Math.PI) / 360))], pts = list.map(xy);
      const [a, b] = d3.extent(pts, (q) => q[0]), [c, d] = d3.extent(pts, (q) => q[1]), w = Math.max(b - a, (d - c) * 1.6, 3200) * 1.7, h = w / 1.6, k = w / 400;
      const svg = d3.create("svg").attr("viewBox", [(a + b - w) / 2, (c + d - h) / 2, w, h]).attr("class", "plate").attr("role", "img").attr("aria-label", "Map: " + list.map((s) => s.name).join(", "));
      const draw = (d, fill, stroke) => svg.append("path").attr("d", [].concat(d).join("")).attr("fill", fill).attr("stroke", stroke).attr("stroke-width", k * 0.9).attr("stroke-linejoin", "round");
      draw(M.land, css("land"), css("water")); draw(M.states, "none", css("water")); draw(M.rivers, "none", css("water")); draw(M.lakes, css("sea"), "none");
      svg.append("path").attr("d", route.length > 1 ? "M" + pts.slice(0, route.length).join("L") : null).attr("fill", "none").attr("stroke", css("b0")).attr("stroke-width", k * 2.2).attr("stroke-dasharray", `${k * 6} ${k * 4}`);
      const used = [];
      list.forEach((s, i) => {
        const [x, y] = pts[i], right = x < (a + b) / 2 + w * 0.12;
        svg.append("circle").attr("cx", x).attr("cy", y).attr("r", k * (i < route.length ? 4.5 : 3.8)).attr("fill", css(i < route.length ? "b0" : "land")).attr("stroke", css(i < route.length ? "land" : "b0")).attr("stroke-width", k * 1.5);
        if (used.some(([u, v, r]) => r === right && Math.abs(v - y) < k * 14 && Math.abs(u - x) < k * 90)) return;
        used.push([x, y, right]);
        svg.append("text").attr("x", x + (right ? 9 : -9) * k).attr("y", y + k * 4.5).attr("text-anchor", right ? "start" : "end").attr("font-size", k * 13.5).attr("font-weight", 600).attr("paint-order", "stroke").attr("stroke", css("land")).attr("stroke-width", k * 3.5).text(s.name);
      });
      return svg.node();
    }
  },
});
