/* Night sky. The family as a sky to turn and zoom. The idea of a family tree as a starry sky comes from
   Ancestella, https://ancestella.com/sky/. The design and the code are our own. */
Lab.view({
  id: "sky",
  name: "Night sky",
  about: "Every person is a star and every family a constellation. The person whose family is shown is the pole star, and the closer the relative, the brighter the star.",
  icon: "M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6zM19 16v4M17 18h4M4 17v2M3 18h2",
  bleed: true,
  options: {
    find: { label: "Fly to", self: true, person: (tree, focus) => focus },
    bright: { label: "Brightness", min: 1, max: 10, value: 5 },
    labels: { label: "Labels", value: true },
    lines: { label: "Lines", value: true },
  },
  draw(ctx) {
    const { d3, tree, focus, options, width, height, el, make, mix, color, select, settle } = ctx;
    const MOST = 3000, me = this, first = focus.given.replace(/^((Prof|Dr|med)\. )+/, "").split(" ")[0] || focus.short;
    const skies = (this.skies ??= new WeakMap()), mine = skies.get(tree) || skies.set(tree, new Map()).get(tree);
    if (mine.has(focus)) return show(mine.get(focus));
    let stop = null;
    arrange((sky) => { mine.set(focus, sky); stop = show(sky); });
    return () => stop?.();

    /* ---------- where every star stands: first on a flat disc with the focus in the middle, then wrapped around the sky ---------- */
    function arrange(done) {
      const steps = new Map([[focus, 0]]);
      for (const [p, n] of steps) for (const q of [...p.parents, ...p.children, ...p.partners]) if (!steps.has(q)) steps.set(q, n + 1);
      const people = [...steps.keys(), ...tree.people.filter((p) => !steps.has(p))].slice(0, MOST);
      const nodes = people.map((person) => ({ person, near: [], steps: steps.get(person) ?? null })), of = new Map(nodes.map((n) => [n.person, n])), links = [];
      for (const f of tree.families) {
        const couple = f.partners.filter((p) => of.has(p)), kids = f.children.filter((p) => of.has(p));
        if (couple.length + kids.length < 2) continue;
        const hub = { family: f, near: [] };
        nodes.push(hub);
        for (const p of [...couple, ...kids]) {
          const n = of.get(p), kid = !couple.includes(p);
          links.push({ source: n, target: hub, kid, doubt: kid && !!(f.linkDoubt || p.parentDoubt) });
          n.near.push(hub); hub.near.push(n);
        }
      }
      // a tree of the shortest ways from the focus gives a start without tangles. Families without a link to it stand around the rim
      const roots = [];
      for (const root of nodes) {
        if ("from" in root) continue;
        root.from = null; root.depth = 0; root.next = [];
        roots.push(root);
        const line = [root];
        for (const n of line) for (const m of n.near) if (!("from" in m)) { m.from = n; m.depth = n.depth + 1; m.next = []; n.next.push(m); line.push(m); }
        for (const n of line.reverse()) n.leaves = d3.sum(n.next, (m) => m.leaves) || 1;
      }
      const wedge = (n, a, b, x, y) => {
        n.x = x + n.depth * 24 * Math.cos((a + b) / 2); n.y = y + n.depth * 24 * Math.sin((a + b) / 2);
        const all = d3.sum(n.next, (m) => m.leaves);
        for (const m of n.next) { const c = a + ((b - a) * m.leaves) / all; wedge(m, a, c, x, y); a = c; }
      };
      wedge(roots[0], 0, 2 * Math.PI, 0, 0);
      const rim = 60 + d3.max(nodes, (n) => (n.x === undefined ? 0 : Math.hypot(n.x, n.y)));
      roots.slice(1).forEach((r, i) => wedge(r, 0, 2 * Math.PI, rim * Math.cos(i * 2.4), rim * Math.sin(i * 2.4)));
      Object.assign(roots[0], { fx: 0, fy: 0 });
      const sim = d3.forceSimulation(nodes).force("link", d3.forceLink(links).distance((l) => (l.kid ? 30 : 15)).strength(0.8)).force("push", d3.forceManyBody().strength(-75).distanceMax(420)).force("x", d3.forceX().strength(0.03)).force("y", d3.forceY().strength(0.03)).stop();
      settle(sim, 220, () => {
        const far = d3.max(nodes, (n) => Math.hypot(n.x, n.y)) || 1;
        for (const n of nodes) {
          // equal areas on the disc stay equal on the sky, which reaches a little below the horizon
          const r = Math.hypot(n.x, n.y), t = 2 * Math.asin((r / far) * Math.sin(1.05)), a = Math.atan2(n.y, n.x);
          n.v = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)];
        }
        const stars = nodes.filter((n) => n.person);
        stars.forEach((n, i) => { n.size = n.steps === 0 ? 5.2 : 1.25 + 2.5 * Math.exp(-(n.steps ?? 30) / 4); n.beat = (i * 2.399) % 6.283; });
        // a constellation gets its name from parents and children who share a surname
        const seen = new Set(), groups = [];
        for (const n of stars) {
          if (seen.has(n) || !n.person.surname) continue;
          const all = [n];
          seen.add(n);
          for (const m of all) for (const q of [...m.person.parents, ...m.person.children, ...m.person.siblings]) { const o = of.get(q); if (o && !seen.has(o) && q.surname === n.person.surname) { seen.add(o); all.push(o); } }
          if (all.length < 5) continue;
          const v = unit([0, 1, 2].map((i) => d3.mean(all, (m) => m.v[i])));
          groups.push({ name: n.person.surname, all, v, wide: d3.quantile(all.map((m) => Math.acos(Math.min(1, dot(m.v, v)))).sort(d3.ascending), 0.9) });
        }
        done({ stars, links, of, groups: groups.sort((a, b) => b.all.length - a.all.length), left: tree.people.length - people.length });
      });
    }

    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function unit(a) { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }

    /* ---------- the sky itself ---------- */
    function show(sky) {
      const { stars, links, of, groups } = sky, still = matchMedia("(prefers-reduced-motion: reduce)").matches, touch = matchMedia("(pointer: coarse)").matches;
      const canvas = make("canvas", { tabIndex: 0, ariaLabel: `${stars.length} stars around ${focus.name}. Arrow keys go from star to star, Enter opens the person, plus and minus zoom.` }), c = canvas.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1);
      canvas.setAttribute("role", "application");
      canvas.width = width * dpr; canvas.height = height * dpr;
      canvas.style.cssText = `width:${width}px;height:${height}px`;
      const haze = make("canvas", { width: Math.ceil(width / 5), height: Math.ceil(height / 5) }), h = haze.getContext("2d"), font = getComputedStyle(document.body).fontFamily;
      const WIDE = Math.min(Math.max(width, height) * 0.27, Math.min(width, height) * 0.36), KMIN = WIDE * 0.55, KMAX = 9000;
      const LAST = new Date().getFullYear(), dated = d3.sort(stars.filter((n) => n.person.born), (n) => n.person.born), FIRST = (dated[0]?.person.born ?? LAST) - 1, unknown = stars.length - dated.length;
      // where the reader looks outlives a redraw, such as when the panel opens. m turns the sky to the eye, k is pixels per radian
      const at = me.at?.sky === sky ? me.at : (me.at = { sky, m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], k: WIDE, year: null, drift: !still, cx: width / 2, cy: height / 2, picked: ctx.chosen() });
      at.cx = Math.min(at.cx, width); at.cy = Math.min(at.cy, height);
      // on a phone the side panel would cover the sky, so the first tap flies to the star and the second opens the panel
      const small = width < 600;
      if (!small) at.picked = ctx.chosen();
      let over = null, frame = 0, before = 0, playing = false, names = [], corners = [];

      /* turning and projecting. The projection is the one of star charts: circles stay circles */
      const turn = (v) => at.m.map((r) => dot(r, v));
      const from = (x, y) => { const a = (x - at.cx) / (2 * at.k), b = -(y - at.cy) / (2 * at.k), r = a * a + b * b; return [(2 * a) / (1 + r), (2 * b) / (1 + r), (1 - r) / (1 + r)]; };
      const put = (v) => { const e = turn(v); if (e[2] < -0.86) return null; const s = (2 * at.k) / (1 + e[2]); return [at.cx + s * e[0], at.cy - s * e[1], 1 / (1 + e[2]) + 0.5]; };
      function rotate(a, b, part = 1) {
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const angle = Math.atan2(Math.hypot(...n), dot(a, b)) * part;
        if (Math.abs(angle) < 1e-9) return;
        if (Math.hypot(...n) < 1e-6) n = [0, 1, 0];
        spin(unit(n), angle);
      }
      function spin([x, y, z], t) {
        const s = Math.sin(t), o = Math.cos(t), q = 1 - o, r = [[o + x * x * q, x * y * q - z * s, x * z * q + y * s], [y * x * q + z * s, o + y * y * q, y * z * q - x * s], [z * x * q - y * s, z * y * q + x * s, o + z * z * q]];
        const m = r.map((row) => [0, 1, 2].map((j) => row[0] * at.m[0][j] + row[1] * at.m[1][j] + row[2] * at.m[2][j]));
        // small errors would add up, so the three directions are made square again
        const a = unit(m[0]), d = dot(a, m[1]), b = unit(m[1].map((v, i) => v - d * a[i]));
        at.m = [a, b, [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]];
      }
      const fly = (v, k) => { at.goal = { v, k: Math.max(KMIN, Math.min(KMAX, k)) }; at.drift = false; wake(); };
      const visit = (p) => { const n = of.get(p); if (n) fly(n.v, Math.max(at.k, WIDE * 3.2)); };

      /* light: one soft picture for each colour, drawn at any size */
      const lights = new Map();
      function light(tint, core) {
        const key = tint + core;
        if (lights.has(key)) return lights.get(key);
        const s = make("canvas", { width: 64, height: 64 }), g = s.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32), t = d3.color(tint), a = (o) => t.copy({ opacity: o }).formatRgb();
        if (core) { r.addColorStop(0, "#fff"); r.addColorStop(0.12, "#fff"); r.addColorStop(0.2, a(0.95)); r.addColorStop(0.42, a(0.22)); } else { r.addColorStop(0, a(0.5)); r.addColorStop(0.5, a(0.16)); }
        r.addColorStop(1, a(0));
        g.fillStyle = r; g.fillRect(0, 0, 64, 64);
        lights.set(key, s);
        return s;
      }
      // stars without a colour of their own stay grey, or a sky full of them would only glare
      const tint = new Map(stars.map((n) => [n, color(n.person)])), dull = new Set(stars.filter((n) => d3.hsl(tint.get(n)).s < 0.2)), bright = new Map(stars.map((n) => [n, mix(tint.get(n), "#ffffff", dull.has(n) ? 0.12 : 0.35)]));
      const born = (n) => at.year === null || (n.person.born && n.person.born <= at.year);
      const back = c.createRadialGradient(width / 2, height * 0.55, 0, width / 2, height * 0.55, Math.hypot(width, height) * 0.62);
      back.addColorStop(0, "#141d42"); back.addColorStop(0.55, "#0c1230"); back.addColorStop(1, "#070a1c");
      const way = (n) => { const out = []; for (let m = n; m?.from; m = m.from) out.push([m, m.from]); return out; };
      const up = new Map(tree.ancestors(focus).map((a) => [a.person, a.gen]));
      const tie = (n) => { const p = n.person; return p === focus ? "The pole star" : up.get(p) ? `${first}'s ${Gedcom.kinship(up.get(p), p.sex)}` : n.steps ? `${n.steps} steps from ${first}` : `No known link to ${first}`; };

      // 1 is the usual light. Less makes the stars faint, more gives them a wider and stronger glow
      const shine = options.bright / 5, faint = Math.min(1, 0.15 + 0.85 * shine), glow = shine < 1 ? 0.7 + 0.3 * shine : 1 + (shine - 1) * 0.45;
      function paint(now) {
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
        c.fillStyle = back; c.fillRect(0, 0, width, height);
        for (const n of stars) { const s = born(n) ? put(n.v) : null; n.at = s && s[0] > -60 && s[0] < width + 60 && s[1] > -60 && s[1] < height + 60 ? s : null; }
        const zoom = at.k / WIDE, grow = Math.pow(zoom, 0.38), chosen = of.get(at.picked), star = over || chosen;
        // the haze is thickest where the family is, in the colours of its lines
        h.globalCompositeOperation = "source-over"; h.clearRect(0, 0, haze.width, haze.height); h.globalCompositeOperation = "lighter";
        const wide = Math.min(90, 26 * Math.sqrt(zoom)) * (WIDE / 170);
        const thick = Math.min(0.5, (0.12 * shine) / Math.pow(zoom, 0.3));
        for (const n of stars) if (n.at) h.globalAlpha = dull.has(n) ? thick * 0.3 : thick, h.drawImage(light(tint.get(n), false), n.at[0] / 5 - wide / 2, n.at[1] / 5 - wide / 2, wide, wide);
        c.globalCompositeOperation = "lighter"; c.imageSmoothingEnabled = true;
        c.drawImage(haze, 0, 0, haze.width * 5, haze.height * 5);
        c.globalCompositeOperation = "source-over";
        // lines
        const near = star && new Set(star.near), road = chosen && born(chosen) ? way(chosen) : [];
        if (options.lines || near) {
          c.lineWidth = Math.min(1.6, 0.8 * grow); c.strokeStyle = "#a9bdf5";
          for (const l of links) {
            const hot = near?.has(l.target);
            if ((!options.lines && !hot) || !born(l.source)) continue;
            const a = put(l.source.v), b = put(l.target.v);
            if (!a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) > width) continue;
            c.globalAlpha = hot ? 0.85 : 0.3;
            c.setLineDash(l.doubt ? [3, 5] : []);
            c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
          }
          c.setLineDash([]);
        }
        if (road.length) {
          c.strokeStyle = "#ffd587"; c.lineWidth = 2.2; c.globalAlpha = 0.9; c.lineCap = "round"; c.beginPath();
          for (const [m, o] of road) { const a = put(m.v), b = put(o.v); if (a && b) { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } }
          c.stroke();
        }
        // stars
        c.globalCompositeOperation = "lighter";
        for (const n of stars) {
          if (!n.at) continue;
          const fresh = at.year === null ? 0 : Math.max(0, 1 - (at.year - n.person.born) / 12), blink = at.drift ? 0.86 + 0.14 * Math.sin(now / 420 + n.beat * 5) : 1;
          const r = n.size * grow * (1 + 1.6 * fresh) * (n === star ? 1.35 : 1) * 5 * glow, power = (n.person.proof === "q" ? 0.42 : dull.has(n) && n !== star && n.steps ? 0.6 : 1) * blink * (n === star ? 1 : faint);
          for (const a of shine > 1 ? [power, power * (shine - 1) * 0.8] : [power]) { c.globalAlpha = a; c.drawImage(light(bright.get(n), true), n.at[0] - r, n.at[1] - r, 2 * r, 2 * r); }
          c.globalAlpha = power;
          if (n.steps === 0 || n === chosen) {
            const l = r * 1.5, g = c.createLinearGradient(n.at[0] - l, 0, n.at[0] + l, 0), u = c.createLinearGradient(0, n.at[1] - l, 0, n.at[1] + l);
            for (const x of [g, u]) { x.addColorStop(0, "#fff0"); x.addColorStop(0.5, "#fffc"); x.addColorStop(1, "#fff0"); }
            c.fillStyle = g; c.fillRect(n.at[0] - l, n.at[1] - 0.6, 2 * l, 1.2);
            c.fillStyle = u; c.fillRect(n.at[0] - 0.6, n.at[1] - l, 1.2, 2 * l);
          }
        }
        c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
        // names: first the star in hand, then constellations, then as many stars as there is room for
        const taken = [], room = (x, y, w, t) => { const b = [x - 4, y - t * 0.7, x + w + 4, y + t * 0.7]; if (taken.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false; taken.push(b); return b; };
        // the controls keep their corners free
        for (const o of corners) taken.push(o);
        c.textBaseline = "middle"; c.lineJoin = "round";
        const write = (t, x, y, fill, alpha = 1) => { c.globalAlpha = alpha; c.strokeStyle = "#0a0f28"; c.lineWidth = 3.5; c.strokeText(t, x, y); c.fillStyle = fill; c.fillText(t, x, y); };
        if (star?.at) card(star, taken);
        const label = (n) => {
          if (!n.at || n === star || n.at[0] < 0 || n.at[0] > width || n.at[1] < 0 || n.at[1] > height) return false;
          c.font = n.steps === 0 ? `700 16px ${font}` : `500 13.5px ${font}`;
          const x = n.at[0] + n.size * grow * 1.3 + 6, w = (n.wide ??= c.measureText(n.person.short).width);
          if (x + w >= width - 4 || !room(x, n.at[1], w, 13.5)) return false;
          write(n.person.short, x, n.at[1], n.steps === 0 ? "#fff" : "#eef2ff", n.person.proof === "q" ? 0.7 : 0.95);
          return true;
        };
        names = [];
        c.globalAlpha = 1;
        if (!options.labels) return;
        label(stars[0]);
        const fade = Math.max(0, Math.min(1, 1.9 - zoom / 2.6));
        if (fade > 0.05) for (const g of groups) {
          const lit = at.year === null ? g.all.length : g.all.filter(born).length;
          if (lit < 5) continue;
          const s = put(g.v), size = Math.min(24, 12.5 + Math.sqrt(g.all.length) * 1.1);
          if (!s) continue;
          c.font = `600 ${size}px ${font}`; c.letterSpacing = "0.09em";
          const w = c.measureText(g.name).width, b = s[0] - w / 2 > 4 && s[0] + w / 2 < width - 4 && s[1] > 12 && s[1] < height - 12 && room(s[0] - w / 2, s[1], w, size);
          if (b) { write(g.name, s[0] - w / 2, s[1], "#cdd9ff", 0.92 * fade); names.push({ g, b }); }
          c.letterSpacing = "0px";
        }
        let most = Math.round(9 * Math.min(1, (width * height) / 5e5) * Math.pow(zoom, 1.7)) + 1;
        for (const n of stars.slice(1)) { if (most <= 0) break; if (label(n)) most--; }
        c.globalAlpha = 1;
      }
      /* who the star is, beside it */
      function card(n, taken) {
        const p = n.person, text = [[p.name, `650 15px ${font}`, "#fff"], [[p.years, tie(n)].filter(Boolean).join(", "), `400 13.5px ${font}`, "#c3cdef"]];
        if (small && n.person === at.picked) text.push(["Tap the star again for more", `400 13.5px ${font}`, "#ffd587"]);
        if (p.proof === "q") text.push(["Only probable", `400 13.5px ${font}`, "#c3cdef"]);
        const w = d3.max(text, ([t, f]) => ((c.font = f), c.measureText(t).width)) + 24, t = text.length * 20 + 14, gap = n.size * Math.pow(at.k / WIDE, 0.38) * 2 + 12;
        const x = Math.max(6, Math.min(width - w - 6, n.at[0] + gap + w < width - 6 ? n.at[0] + gap : n.at[0] - gap - w)), y = Math.max(6, Math.min(height - t - 6, n.at[1] - t / 2));
        c.globalAlpha = 0.9; c.fillStyle = "#1b2450"; c.beginPath(); c.roundRect(x, y, w, t, 8); c.fill(); c.globalAlpha = 1;
        text.forEach(([s, f, col], i) => { c.font = f; c.fillStyle = col; c.fillText(s, x + 12, y + 17 + i * 20); });
        taken.push([x - 4, y - 4, x + w + 4, y + t + 4]);
      }

      /* one loop for flying, playing and drifting. It rests when nothing moves */
      function wake() { if (!frame) { before = 0; frame = requestAnimationFrame(step); } }
      function step(now) {
        frame = 0;
        const dt = before ? Math.min(0.05, (now - before) / 1000) : 0.016, ease = still ? 1 : 1 - Math.exp(-dt * 5), [mx, my] = ctx.middle();
        before = now;
        let more = false;
        if (Math.hypot(mx - at.cx, my - at.cy) > 0.5) { at.cx += (mx - at.cx) * ease; at.cy += (my - at.cy) * ease; more = true; }
        if (at.goal) {
          const e = turn(at.goal.v), off = Math.acos(Math.max(-1, Math.min(1, e[2]))), k = Math.max(KMIN, at.goal.k / (1 + 1.6 * Math.min(1, off)));
          rotate(e, [0, 0, 1], ease);
          at.k *= Math.pow((still ? at.goal.k : k) / at.k, ease);
          if (off < 0.0008 && Math.abs(at.k / at.goal.k - 1) < 0.004) at.goal = null; else more = true;
        }
        if (at.drift) { spin(turn([0, 0, 1]), dt * 0.014); more = true; }
        if (playing) {
          at.year = Math.min(LAST, (at.year ?? FIRST) + dt * Math.max(8, (LAST - FIRST) / 32));
          if (at.year >= LAST) { at.year = null; play(false); }
          clock(); more = true;
        }
        paint(now);
        if (more) wake();
      }
      const touchSky = () => { at.drift = false; at.goal = null; met(); };

      /* ---------- hands ---------- */
      const reach = touch ? 26 : 16, find = (x, y) => { const n = d3.least(stars.filter((s) => s.at), (s) => Math.hypot(s.at[0] - x, s.at[1] - y) - s.size); return n && Math.hypot(n.at[0] - x, n.at[1] - y) < reach + n.size ? n : null; };
      const word = (x, y) => names.find(({ b }) => x > b[0] && x < b[2] && y > b[1] && y < b[3])?.g;
      const zoomTo = (k, x, y) => { const a = from(x, y); at.k = Math.max(KMIN, Math.min(KMAX, k)); rotate(a, from(x, y)); };
      const hands = new Map();
      let moved = 0;
      const place = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
      canvas.onpointerdown = (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); if (!hands.size) moved = 0; else moved = 99; hands.set(e.pointerId, place(e)); };
      canvas.onpointermove = (e) => {
        const [x, y] = place(e), old = hands.get(e.pointerId);
        if (!old) { if (e.pointerType === "touch") return; const n = find(x, y); canvas.style.cursor = n || word(x, y) ? "pointer" : "grab"; if (n !== over) { over = n; wake(); } return; }
        moved += Math.hypot(x - old[0], y - old[1]);
        if (moved < 6) return;
        touchSky(); over = null; canvas.style.cursor = "grabbing";
        if (hands.size === 1) rotate(from(...old), from(x, y));
        else {
          // two fingers: spread to zoom, twist to turn
          const other = [...hands].find(([id]) => id !== e.pointerId)[1], a = [old[0] - other[0], old[1] - other[1]], b = [x - other[0], y - other[1]], mid = [(x + other[0]) / 2, (y + other[1]) / 2], was = from((old[0] + other[0]) / 2, (old[1] + other[1]) / 2);
          at.k = Math.max(KMIN, Math.min(KMAX, (at.k * Math.hypot(...b)) / (Math.hypot(...a) || 1)));
          const now = from(...mid);
          rotate(was, now);
          spin(now, Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
        }
        hands.set(e.pointerId, [x, y]);
        wake();
      };
      canvas.onpointerup = (e) => {
        if (!hands.delete(e.pointerId) || hands.size) return;
        canvas.style.cursor = "grab";
        if (moved >= 6) return;
        const [x, y] = place(e), n = find(x, y), g = !n && word(x, y);
        met();
        if (n && small && at.picked !== n.person) pick(n.person); else if (n) select(n.person); else if (g) fly(g.v, (Math.min(width, height) * 0.4) / (2 * Math.tan(Math.max(0.05, g.wide) / 2))); else if (at.picked) { pick(null); select(null); } else { at.drift = false; wake(); }
      };
      canvas.onpointercancel = (e) => hands.delete(e.pointerId);
      canvas.onpointerleave = () => { if (over && !hands.size) { over = null; wake(); } };
      canvas.addEventListener("wheel", (e) => { e.preventDefault(); touchSky(); zoomTo(at.k * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? 0.012 : 0.0035)), ...place(e)); wake(); }, { passive: false });
      canvas.onkeydown = (e) => {
        const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], here = over || of.get(at.picked) || of.get(focus);
        if (way) {
          e.preventDefault();
          const o = put(here.v) || [at.cx, at.cy], next = d3.least(stars.filter((n) => n !== here && born(n)), (n) => { const s = put(n.v); if (!s) return Infinity; const x = s[0] - o[0], y = s[1] - o[1], along = x * way[0] + y * way[1]; return along <= 1 ? Infinity : along + 2.5 * Math.abs(x * way[1] - y * way[0]); });
          if (next) { over = next; fly(next.v, Math.max(at.k, WIDE * 2)); }
        } else if (e.key === "Enter" && over) select(over.person);
        else if (e.key === "+" || e.key === "=") closer(1.5);
        else if (e.key === "-") closer(1 / 1.5);
      };
      const closer = (f) => { const k = (at.goal?.k ?? at.k) * f; fly(at.goal?.v ?? [0, 1, 2].map((i) => at.m[2][i]), k); met(); };

      /* ---------- buttons and the years ---------- */
      const button = (text, label, onclick) => make("button", { className: "btn", textContent: text, ariaLabel: label, title: label, onclick });
      const slide = make("input", { type: "range", min: FIRST, max: LAST + 1, step: 1, ariaLabel: "Year" }), said = make("output"), go = button("", "", () => play(!playing));
      const hint = make("p", { className: "tipline", textContent: `Drag to turn the sky, ${touch ? "pinch" : "scroll"} to zoom, ${touch ? "tap" : "click"} a star${options.labels ? " or a family name" : ""}.`, hidden: !!me.met });
      function play(on) {
        playing = at.playing = on;
        if (on && at.year === null) at.year = FIRST;
        go.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5l11 7-11 7z"}"/></svg>`;
        go.ariaLabel = go.title = on ? "Pause" : "Play through the years";
        if (on) { met(); wake(); }
      }
      function clock() {
        const y = at.year === null ? null : Math.floor(at.year);
        slide.value = y ?? LAST + 1;
        slide.setAttribute("aria-valuetext", y ?? "Everybody");
        said.replaceChildren(make("b", { textContent: y ?? "Everybody" }), make("span", { textContent: y === null ? `${stars.length.toLocaleString("en")} stars${sky.left ? `, the closest of ${tree.people.length.toLocaleString("en")}` : ""}` : `${d3.bisectRight(dated.map((n) => n.person.born), y)} born${unknown ? `, ${unknown} undated` : ""}` }));
      }
      slide.oninput = () => { play(false); at.year = +slide.value > LAST ? null : +slide.value; met(); clock(); wake(); };
      el.append(make("div", { className: "sky" }, canvas, make("div", { className: "side" }, button("+", "Zoom in", () => closer(1.8)), button("−", "Zoom out", () => closer(1 / 1.8)), button("⌂", `Back to ${first}`, () => { met(); fly([0, 0, 1], WIDE); })), make("div", { className: "foot" }, hint, dated.length > 1 ? make("div", { className: "years" }, go, slide, said) : "")));
      const free = () => { const o = canvas.getBoundingClientRect(); corners = [...el.querySelectorAll(".sky .side, .sky .years, .sky .tipline:not([hidden])")].map((n) => { const b = n.getBoundingClientRect(); return [b.left - o.left - 6, b.top - o.top - 6, b.right - o.left + 6, b.bottom - o.top + 6]; }); };
      const met = () => { if (hint.hidden) return; hint.hidden = me.met = true; free(); wake(); };
      play(!!at.playing); clock(); free();

      // the panel can choose somebody too: the sky turns there
      const pick = (p) => { if (p === at.picked) return; at.picked = p; if (p) { over = null; visit(p); } wake(); };
      ctx.onSelect((p) => { if (p || !small) pick(p); });
      if (me.find && me.find !== options.find && of.has(tree.get(options.find))) setTimeout(() => { const p = tree.get(options.find); at.year = null; clock(); met(); if (at.picked === p) visit(p); else if (small) pick(p); else select(p); });
      me.find = options.find;
      wake();
      return () => cancelAnimationFrame(frame);
    }
  },
});
