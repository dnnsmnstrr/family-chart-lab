/* River of trades. The idea comes from Storigin, https://github.com/etienne0101/storigin. The code and the word lists are our own. */
Lab.view({
  id: "trades",
  name: "River of trades",
  about: "What the family lived from. The wider the stream, the more of them did that kind of work at the time.",
  icon: "M3 7c4-3 6 3 10 0s5-1 8-1M3 12c4-2 6 2 10 0s5-1 8-1M3 18c4-4 6 2 10-1s5 0 8 0",
  contents: true,
  options: { who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" } },
  draw({ d3, tree, focus, options, width, height, el, make, series, mix, ink, soft, grid, surface, hover, select, legend, contents, empty }) {
    legend([]);
    // the first group with a matching word wins. English and German, with the endings left open
    const KINDS = [
      ["Farming", series[1], /farm|smallhold|shepherd|garden|vine|labourer|peasant|landwirt|bauer|gärtner|tagel|knecht|winzer|schäfer|söldner|gutsbes/i],
      ["Beer and inns", series[2], /brew|inn\b|innk|publican|host\b|brau|wirt/i],
      ["Bread and meat", mix(series[2], ink, 0.45), /bak(er|ery)|butch|mill(er|s)|flour|grocer|cook|bäck|metzg|fleisch|müll/i],
      ["Sea and rivers", mix(series[0], surface, 0.4), /fish|sail|ship|pilot|boat|seaman|harbour|schiff|matros|lotse/i],
      ["Wood, metal and stone", series[0], /carpent|cooper|wheelw|joiner|smith|mason|clock|locks|potter|glaz|sawy|build|zimmer|schrein|tischl|schmie|schloss|maurer|uhrm|wagn|küfer/i],
      ["Cloth and leather", series[3], /weav|tailor|spinn|dyer|shoe|saddl|tann|seam|hatter|web(er|st)|schneid|schust|schuhm|sattl|gerb|näh/i],
      ["School, church and office", mix(series[1], ink, 0.5), /teach|priest|pastor|provost|mayor|council|clerk|judge|lawyer|jurist|doctor|nurse|midwi|notar|provost|lehr|rektor|pfarr|amts|rat\b|inspekt|beamt|arzt|hebam|landr/i],
      ["Trade and transport", mix(series[3], ink, 0.45), /trad(er|esm)|merchant|dealer|shop|sales|post|carrier|driver|coach|railw|kaufm|händl|fuhrm|bahn/i],
      ["Industry and engineering", mix(series[0], ink, 0.5), /engineer|factor|worker|mechan|electr|repair|tested|worked|car business|ingen|fabrik|architek|arbeiter|monteur/i],
      ["Other work", mix(soft, surface, 0.35), /./],
    ];
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), group = tree.people.filter((p) => !p.living && p.jobs.length && (options.who === "all" || own.has(p)));
    // an honour or a house is not a trade, but the words of the tree are always kept below
    const kinds = (p) => [...new Set(p.jobs.flatMap((j) => j.split(/,\s*(?:later|then|from \d+)\s|\s+(?:and|und)\s+/i)).map((j) => KINDS.findIndex(([, , r]) => r.test(j))))].filter((k, i, a) => k < KINDS.length - 1 || a.length === 1);
    const work = group.map((person) => ({ person, kinds: kinds(person), from: person.born && person.born + 16, to: person.born && Math.min(person.died ?? Infinity, person.born + 66) })).filter((w) => w.kinds.length);
    if (!work.length) return empty(tree.people.some((p) => p.jobs.length) ? "No occupation is known for this choice. Show everybody instead." : "This tree has no occupations. In GEDCOM they are OCCU records.");
    const dated = work.filter((w) => w.from && w.to > w.from), used = d3.sort(d3.union(work.flatMap((w) => w.kinds)));
    const wrap = make("div", { className: "nums" });
    el.append(wrap);
    if (dated.length > 1) {
      const y0 = d3.min(dated, (w) => w.from) - 12, y1 = d3.max(dated, (w) => w.to) + 12, years = d3.range(y0, y1 + 1);
      const flow = new Map(used.map((k) => [k, new Float64Array(years.length)]));
      for (const w of dated) for (const k of w.kinds) for (let y = w.from; y <= w.to; y++) flow.get(k)[y - y0] += 1 / w.kinds.length;
      const bell = d3.range(-14, 15).map((j) => Math.exp((-j * j) / 60)), sum = d3.sum(bell);
      const calm = new Map([...flow].map(([k, v]) => [k, years.map((_, i) => d3.sum(bell, (b, j) => (v[i + j - 14] || 0) * b) / sum)]));
      const stack = d3.stack().keys(used).value((i, k) => calm.get(k)[i]).order(d3.stackOrderInsideOut).offset(d3.stackOffsetSilhouette)(d3.range(years.length));
      const W = width - 32, H = Math.max(280, Math.min(560, height - 90)), x = d3.scaleLinear([y0, y1], [0, W]), y = d3.scaleLinear([d3.min(stack, (s) => d3.min(s, (d) => d[0])), d3.max(stack, (s) => d3.max(s, (d) => d[1]))], [H - 34, 8]);
      const svg = d3.select(wrap).append("svg").attr("width", W).attr("height", H);
      const ticks = x.ticks(W / 90);
      svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", x).attr("x2", x).attr("y2", H - 24).attr("stroke", grid);
      svg.append("g").selectAll("text").data(ticks).join("text").attr("x", x).attr("y", H - 6).attr("text-anchor", "middle").attr("font-size", 13).style("fill", soft).text((d) => d);
      const area = d3.area((d) => x(years[d.data]), (d) => y(d[0]), (d) => y(d[1])).curve(d3.curveBasis);
      const jump = (k) => document.getElementById("trade" + k)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      const count = (k) => dated.filter((w) => w.kinds.includes(k)).length;
      const stream = svg.append("g").selectAll("path").data(stack).join("path").attr("d", area).attr("fill", (s) => KINDS[s.key][1]).attr("stroke", surface).attr("stroke-width", 2);
      hover(stream, (s) => [KINDS[s.key][0], `${count(s.key)} ${count(s.key) === 1 ? "person" : "people"}. Click to see them`], () => null).on("click.jump", (e, s) => jump(s.key));
      // the name sits where it fits best inside the stream. A stream too thin for it is named in the list below
      svg.append("g").attr("text-anchor", "middle").attr("font-weight", 600).style("pointer-events", "none").selectAll("text").data(stack).join("text").each(function (s) {
        const label = KINDS[s.key][0];
        const words = label.split(" "), cut = d3.least(d3.range(1, words.length), (n) => Math.abs(words.slice(0, n).join(" ").length - label.length / 2)), two = words.length > 2 ? [words.slice(0, cut).join(" "), words.slice(cut).join(" ")] : [label];
        for (const [size, lines] of [[15, [label]], [15, two], [13, [label]], [13, two]]) {
          const half = d3.max(lines, (l) => l.length) * size * 0.29 + 4, reach = Math.ceil(half / (x(y0 + 1) - x(y0)));
          let best = null;
          for (let i = reach; i < s.length - reach; i++) {
            const part = s.slice(i - reach, i + reach + 1), top = d3.max(part, (d) => y(d[1])), end = d3.min(part, (d) => y(d[0]));
            if (end - top > (best?.room ?? size * 1.2 * lines.length)) best = { i, room: end - top, mid: (top + end) / 2 };
          }
          if (!best) continue;
          const c = d3.color(KINDS[s.key][1]).rgb(), light = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
          d3.select(this).attr("font-size", size).style("fill", light > 140 ? "#101218" : "#fff").selectAll("tspan").data(lines).join("tspan").attr("x", x(years[best.i])).attr("y", (l, n) => best.mid + size / 3 + (n - (lines.length - 1) / 2) * size * 1.2).text((l) => l);
          return;
        }
      });
      wrap.append(make("p", { className: "note", textContent: `A working life is drawn from 16 to 66, or to the year of death. ${work.length - dated.length ? `${work.length - dated.length} of the ${work.length} people with an occupation have no birth year and are only in the list below. ` : ""}Women's work was seldom written down.` }));
    }
    wrap.append(make("div", { className: "cols" }, ...d3.sort(used, (k) => (k === KINDS.length - 1 ? 1 : 0), (k) => -work.filter((w) => w.kinds.includes(k)).length).map((k) => {
      const them = d3.sort(work.filter((w) => w.kinds.includes(k)), (w) => w.person.born ?? 9999), dot = make("i");
      dot.style.background = KINDS[k][1];
      return make("section", { id: "trade" + k }, make("h3", {}, dot, KINDS[k][0], make("small", { textContent: them.length })), make("ul", {}, ...them.map((w) => make("li", {}, make("button", { className: "link", textContent: w.person.short, onclick: () => select(w.person) }), " ", make("small", { textContent: [w.person.years, w.person.jobs.join("; ")].filter(Boolean).join(", ") })))));
    })));
    contents([...(dated.length > 1 ? [{ label: "The river", el: wrap }] : []), ...[...wrap.querySelectorAll(".cols section")].map((s) => ({ label: s.querySelector("h3").childNodes[1].textContent, note: s.querySelector("h3 small").textContent, el: s }))]);
  },
});
