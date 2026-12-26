/* Connection. The idea of two names and a path that lights up between them comes from Kinship Bloom,
   https://github.com/CreateWithHao/app-kinship-bloom. The code is our own. */
Lab.view({
  id: "connection",
  name: "Connection",
  about: "How two people belong together. Pick both, and the way from one to the other lights up in the middle of the family. Dashed means only probable.",
  icon: "M5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10.6 6.4 5.8 17M13.4 6.4 18.2 17",
  options: {
    to: {
      label: "And",
      // somebody far away, but of the same blood
      person(tree, focus) {
        const up = new Map(tree.ancestors(focus).map((a) => [a.person, a.gen])), far = (p) => { const own = tree.ancestors(p); return own[0] && !up.has(p) ? own.find((a) => up.has(a.person)) : null; };
        let best = null, most = 0;
        for (const p of tree.people) { const a = p !== focus && far(p); const n = a?.gen ? a.gen * up.get(a.person) : 0; if (n > most) { most = n; best = p; } }
        return best || focus.parents[0] || focus.partners[0] || focus.children[0] || tree.people.find((p) => p !== focus);
      },
    },
    rest: { label: "Rest of the family", value: true },
  },
  draw({ d3, tree, focus, width, height, options, el, make, color, mix, inkOn, hover, canvas, surface, soft, line, ink, empty, settle, proofWords }) {
    const other = tree.get(options.to);
    if (!other || other === focus) return empty("Pick a second person to see how the two belong together.");
    const doubtful = (child) => (child.parentDoubt ? 0.01 : 0);

    /* ---- the way: a list of {person, move}, move is up, down or partner ---- */
    const climb = (p) => { const m = new Map([[p, { n: 0, cost: 0 }]]); for (const [q, at] of m) for (const r of q.parents) if (!m.has(r)) m.set(r, { n: at.n + 1, cost: at.cost + 1 + doubtful(q), from: q }); return m; };
    const a = climb(focus), b = climb(other), shared = [...a.keys()].filter((p) => b.has(p));
    const back = (m, p) => { const out = []; for (let q = p; q; q = m.get(q).from) out.push(q); return out; };
    let way, words;
    if (shared.length) {
      const top = d3.least(shared, (p) => a.get(p).cost + b.get(p).cost), up = a.get(top).n, down = b.get(top).n;
      way = [...back(a, top).reverse().map((person, i) => ({ person, move: i ? "up" : "" })), ...back(b, top).slice(1).map((person) => ({ person, move: "down" }))];
      const [x, y] = [way[up - 1]?.person, way[up + 1]?.person];
      const half = up && down && x.parents.length > 1 && y.parents.length > 1 && !x.parents.every((p) => y.parents.includes(p));
      words = `${other.short} is ${focus.short}'s ${half ? (up + down === 2 ? "half-" : "half ") : ""}${kin(up, down, other.sex)}.`;
      if (up && down) {
        const both = half ? [top] : x.parents.filter((p) => y.parents.includes(p));
        words += ` Both come from ${both.map((p) => p.short).join(" and ")}.`;
      }
    } else {
      const from = new Map([[focus, null]]);
      for (const [p] of from) { if (p === other) break; for (const [move, list] of [["up", p.parents], ["down", p.children], ["partner", p.partners]]) for (const q of list) if (!from.has(q)) from.set(q, { p, move }); }
      if (!from.has(other)) return empty(`Nothing in this tree connects ${focus.short} and ${other.short}.`);
      way = [];
      for (let q = other; q; q = from.get(q)?.p) way.unshift({ person: q, move: from.get(q)?.move || "" });
      const n = way.length - 1;
      words = other.partners.includes(focus) ? `${other.short} and ${focus.short} are a couple.` : `${other.short} and ${focus.short} are connected by marriage, in ${n} steps. The tree shows no shared ancestor.`;
    }
    if (way.some(({ person, move }, i) => (move === "up" && way[i - 1].person.parentDoubt) || (move === "down" && person.parentDoubt))) words += " One of the links is only probable.";
    // a way is only as good as its weakest link. The idea comes from Found, https://github.com/0xBreadguy/found
    const ladder = "rikptq", weakest = d3.greatest(way.map((w) => w.person).filter((p) => !p.living), (p) => ladder.indexOf(p.proof));
    if (weakest && ladder.indexOf(weakest.proof) > 2) words += ` The least proven person on the way is ${weakest.short} (${proofWords[weakest.proof].replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}).`;

    /* ---- where the cards go: a row for each generation, a new column at each turn ---- */
    const W = 178, H = 52, COL = 214, ROW = 92, cards = [], links = [];
    let col = 0, row = 0;
    way.forEach(({ person, move }, i) => {
      const last = cards.at(-1), before = way[i - 1]?.move, doubt = move === "up" ? way[i - 1].person.parentDoubt : move === "down" ? person.parentDoubt : "";
      const step = i;
      let from = last;
      if (move === "up") { row--; if (before === "down") col++; }
      if (move === "partner") col++;
      if (move === "down") {
        if (before === "up") {
          // at the top of the way the other parent stands beside
          const mate = person.parents.find((p) => p !== last.person), under = way[i - 2].person;
          col++;
          if (mate) {
            from = { person: mate, col, row, step: i - 0.5, extra: !under.parents.includes(mate) };
            cards.push(from);
            links.push({ s: last, t: from, step: i - 0.5, pair: true });
          }
        }
        row++;
      }
      const card = { person, col, row, step };
      cards.push(card);
      if (last) links.push({ s: from, t: card, step, pair: move === "partner", doubt });
    });
    const cx = (d3.min(cards, (c) => c.col) + d3.max(cards, (c) => c.col)) / 2, cy = (d3.min(cards, (c) => c.row) + d3.max(cards, (c) => c.row)) / 2;
    for (const c of cards) { c.x = (c.col - cx) * COL; c.y = (c.row - cy) * ROW; }

    const { g, fit } = canvas({ max: 14 });
    /* ---- the lit way, drawn on top of everybody else ---- */
    const light = () => {
      const shape = ({ s, t, pair }) => (pair ? `M${s.x} ${s.y}H${t.x}` : s.x === t.x ? `M${s.x} ${s.y}V${t.y}` : `M${s.x} ${s.y}V${(s.y + t.y) / 2}H${t.x}V${t.y}`);
      const lit = g.append("g").attr("fill", "none").attr("stroke-linecap", "round").selectAll("path").data(links).join("path").attr("d", shape).attr("stroke", ink).attr("stroke-width", 4).attr("stroke-dasharray", (l) => (l.doubt ? "2 9" : null));
      const card = g.append("g").attr("text-anchor", "middle").selectAll("g").data(cards).join("g").attr("transform", (c) => `translate(${c.x},${c.y})`);
      const end = (c) => c.person === focus || c.person === other;
      const box = card.append("rect").attr("x", -W / 2).attr("y", -H / 2).attr("width", W).attr("height", H).attr("rx", 10).attr("fill", (c) => (c.extra ? surface : color(c.person)))
        .attr("stroke", (c) => (end(c) ? ink : color(c.person))).attr("stroke-width", (c) => (end(c) ? 4 : 1.5));
      const name = card.append("g").style("pointer-events", "none"), paint = (c) => (c.extra ? ink : inkOn(color(c.person)));
      name.append("text").attr("font-weight", 650).attr("font-size", (c) => Math.min(17, (W - 18) / (c.person.short.length * 0.56))).attr("y", (c) => (c.person.years ? -3 : 6)).style("fill", paint).text((c) => c.person.short);
      name.append("text").attr("font-size", 12.5).attr("y", 16).style("fill", paint).text((c) => c.person.years);
      hover(box, (c) => c.person, (c) => c.person);

      // it lights up step by step, once for each new pair
      const pair = focus.id + " " + other.id;
      if (this.last !== pair && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const wait = Math.min(130, 1600 / way.length);
        for (const s of [lit, card]) s.style("opacity", 0).transition().delay((d) => d.step * wait).duration(260).style("opacity", 1);
      }
      this.last = pair;

      const x = d3.extent(cards, (c) => c.x), y = d3.extent(cards, (c) => c.y), note = make("p", { textContent: words.replaceAll("-", "\u2011") });
      note.style.cssText = "position:absolute;left:0;top:0;margin:0;padding:0 16px 8px;pointer-events:none;background:var(--bg);border-radius:0 0 12px 0;font-weight:600;font-size:17px;line-height:1.35;text-wrap:balance;max-width:62ch";
      el.append(note);
      // leave room for the sentence above and the button below
      const room = note.offsetHeight, wide = x[1] - x[0] + W, high = y[1] - y[0] + H;
      const k = Math.max(0.05, Math.min((width - 48) / wide, (height - room - 104) / high, 1.6));
      fit({ x: x[0] - W / 2, y: y[0] - H / 2 - room / k, width: wide, height: high + (room + 56) / k });
    };

    /* ---- everybody else settles around the cards ---- */
    let sim;
    if (!options.rest) light();
    else {
      const seat = new Map(cards.map((c) => [c.person, c])), halfW = d3.max(cards, (c) => Math.abs(c.x)) + W / 2 + 16, halfH = d3.max(cards, (c) => Math.abs(c.y)) + H / 2 + 16;
      // everybody goes to the side and the height of the card they are closest to
      const wide = cards.some((c) => c.x), home = new Map(cards.map((c, i) => [c.person, { side: wide ? (c.x <= 0 ? -1 : 1) : i % 2 ? 1 : -1, y: c.y }]));
      for (const [p, s] of home) for (const q of [...p.parents, ...p.children, ...p.partners]) if (!home.has(q)) home.set(q, s);
      // in a large tree only the nearest: more dots would only be a blur
      const MOST = 3000, people = tree.people.length > MOST ? [...home.keys()].slice(0, Math.max(MOST, cards.length)) : tree.people;
      people.forEach((p, i) => { if (!home.has(p)) home.set(p, { side: i % 2 ? 1 : -1, y: 0 }); });
      const nodes = people.map((person, i) => { const c = seat.get(person); if (c) return { person, fx: c.x, fy: c.y, x: c.x, y: c.y }; const s = home.get(person), t = i * 2.4; return { person, tx: s.side * (halfW + 200), ty: s.y, x: s.side * (halfW + 200) + 90 * Math.cos(t), y: s.y + 90 * Math.sin(t) }; });
      const of = new Map(nodes.map((n) => [n.person, n])), ties = [];
      for (const f of tree.families) {
        const near = [...f.partners, ...f.children].map((p) => of.get(p)).filter(Boolean);
        if (near.length < 2) continue;
        const hub = { x: d3.mean(near, (n) => n.x), y: d3.mean(near, (n) => n.y) };
        nodes.push(hub);
        for (const n of near) ties.push({ source: n, target: hub });
      }
      // nobody may sit on the block of cards
      const clear = () => { for (const n of nodes) if (n.fx == null) { const dx = halfW - Math.abs(n.x), dy = halfH - Math.abs(n.y); if (dx > 0 && dy > 0) { if (dx < dy) n.vx += Math.sign(n.x || 1) * dx * 0.5; else n.vy += Math.sign(n.y || 1) * dy * 0.5; } } };
      sim = d3.forceSimulation(nodes).force("tie", d3.forceLink(ties).distance(20).strength(0.7)).force("push", d3.forceManyBody().strength(-46).distanceMax(360)).force("x", d3.forceX((n) => n.tx ?? n.x).strength((n) => (n.tx == null ? 0 : 0.07))).force("y", d3.forceY((n) => n.ty ?? n.y).strength((n) => (n.ty == null ? 0 : 0.05))).force("room", d3.forceCollide(8)).force("clear", clear).stop();
      settle(sim, 220, () => {
        g.append("g").attr("stroke", line).selectAll("line").data(ties).join("line").attr("x1", (l) => l.source.x).attr("y1", (l) => l.source.y).attr("x2", (l) => l.target.x).attr("y2", (l) => l.target.y);
        const dots = g.append("g").selectAll("circle").data(nodes.filter((n) => n.person && !seat.has(n.person))).join("circle").attr("cx", (n) => n.x).attr("cy", (n) => n.y).attr("r", 5).attr("fill", (n) => mix(color(n.person), surface, 0.45));
        hover(dots, (n) => n.person, (n) => n.person);
        // a calm ground behind the cards, so that no line runs through them
        g.append("rect").attr("x", 8 - halfW).attr("y", 8 - halfH).attr("width", 2 * halfW - 16).attr("height", 2 * halfH - 16).attr("rx", 22).attr("fill", surface).attr("fill-opacity", 0.9);
        light();
      });
    }

    return () => sim?.stop();

    /* what the other person is, for so many steps up to the shared ancestor and so many down again */
    function kin(up, down, sex) {
      const pick = (m, f, n) => ({ M: m, F: f })[sex] || n, great = (n, word) => (n < 1 ? word : n === 1 ? "great-" + word : `${n} times great-${word}`);
      if (!up) return down === 1 ? pick("son", "daughter", "child") : great(down - 2, "grand" + pick("son", "daughter", "child"));
      if (!down) return up === 1 ? pick("father", "mother", "parent") : great(up - 2, "grand" + pick("father", "mother", "parent"));
      if (up === 1 && down === 1) return pick("brother", "sister", "sibling");
      if (down === 1) return great(up - 2, pick("uncle", "aunt", "uncle or aunt"));
      if (up === 1) return great(down - 2, pick("nephew", "niece", "nephew or niece"));
      const n = Math.min(up, down) - 1, off = Math.abs(up - down);
      const nth = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"][n] || n + "th";
      return `${nth} cousin${off ? `, ${off === 1 ? "once" : off === 2 ? "twice" : off + " times"} removed` : ""}`;
    }
  },
});
