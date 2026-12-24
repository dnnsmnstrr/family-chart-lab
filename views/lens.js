/* Every life. The idea of a magnifying glass over all lives comes from Storigin, https://github.com/etienne0101/storigin. The code is our own. */
Lab.view({
  id: "lens",
  name: "Every life",
  about: "The whole family on one page, from the first birth to the last. Move over it to magnify, click a name to open the person.",
  icon: "M4 5h7M4 9h5M4 13h4M4 17h6M15 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM18 16l3 3",
  options: { who: { label: "Show", choices: { all: "Everybody", ancestors: "Ancestors" }, value: "all" } },
  draw({ d3, tree, focus, options, width, height, el, make, color, ink, soft, grid, surface, select, empty }) {
    const own = new Set(tree.ancestors(focus).map((a) => a.person)), rows = d3.sort(tree.people.filter((p) => p.born && (options.who === "all" || own.has(p))), (p) => p.born), n = rows.length, now = new Date().getFullYear();
    if (!n) return empty("Nobody here has a birth year yet.");
    // without a death date the line runs on to the last thing known, and is dashed from there
    const last = (p) => p.died ?? (p.living ? now : Math.max(p.born, ...p.events.map((e) => e.year || 0), ...p.families.flatMap((f) => [f.marriage?.year || 0, ...f.children.map((c) => c.born || 0)])));
    const lives = rows.map((p) => ({ p, end: last(p), open: !p.died && !p.living, paint: color(p), text: p.years }));
    const canvas = make("canvas", { tabIndex: 0, ariaLabel: `${n} lives from ${rows[0].born}. Arrow keys move the magnifier, Enter opens the person.` }), dpr = Math.min(2, devicePixelRatio || 1), c = canvas.getContext("2d");
    canvas.setAttribute("role", "application");
    canvas.width = width * dpr; canvas.height = height * dpr;
    canvas.style.cssText = `display:block;width:${width}px;height:${height}px;touch-action:none;cursor:pointer`;
    el.append(canvas);
    const TOP = 34, H = height - TOP - 14, small = width < 700, x = d3.scaleLinear([rows[0].born, now], [small ? 16 : 150, width - (small ? 16 : 40)]), font = getComputedStyle(document.body).fontFamily;
    let eye = (this.eye ??= {})[options.who + focus.id + n] ?? d3.bisectLeft(lives.map((l) => l.p.born), 1800) + 0.5, goal = eye, run = 0, tops = [];
    if (eye >= n) eye = goal = n / 2;
    function arrange() {
      const LINE = small ? 25 : 23, reach = small ? 4 : 5.5, extra = lives.map((_, i) => LINE * Math.exp(-(((i + 0.5 - eye) / reach) ** 2) / 2)), base = Math.max(0.15, Math.min(22, (H - d3.sum(extra)) / n)), all = base * n + d3.sum(extra), k = Math.min(1, H / all);
      let y = TOP;
      tops = [y];
      for (const e of extra) tops.push((y += Math.min(26, base + e) * k));
    }
    function paint() {
      arrange();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, width, height);
      c.font = `13px ${font}`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineWidth = 1;
      for (const t of x.ticks(width / 90)) { c.strokeStyle = grid; c.beginPath(); c.moveTo(x(t), 26); c.lineTo(x(t), height - 8); c.stroke(); c.fillStyle = soft; c.fillText(t, x(t), 18); }
      c.textBaseline = "middle";
      const mid = Math.min(n - 1, Math.floor(eye));
      lives.forEach((l, i) => {
        const h = tops[i + 1] - tops[i], y = (tops[i] + tops[i + 1]) / 2, big = h > 10, a = x(l.p.born), b = Math.max(a + 2, x(l.end));
        c.globalAlpha = big ? 1 : 0.62; c.strokeStyle = l.paint; c.lineCap = big ? "round" : "butt"; c.lineWidth = Math.max(0.6, Math.min(7, h * 0.8, 1.6 + h * 0.2));
        c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke();
        if (l.open && h > 5) { c.setLineDash([1, 7]); c.lineWidth = Math.min(3, c.lineWidth); c.beginPath(); c.moveTo(b + 5, y); c.lineTo(b + 26, y); c.stroke(); c.setLineDash([]); }
        if (h < 13) return;
        c.globalAlpha = Math.min(1, (h - 12) / 4);
        const size = Math.min(16, h * 0.72), end = b + (l.open ? 34 : 10);
        c.font = `${i === mid ? 700 : 500} ${size}px ${font}`; c.fillStyle = ink;
        const w = c.measureText(l.p.short).width, right = end + w < width - 8, at = right ? end : a - 10;
        c.textAlign = right ? "left" : "right";
        c.fillText(l.p.short, at, y);
        // the years go to the other side when there is room
        c.font = `${size * 0.86}px ${font}`; c.fillStyle = soft;
        const v = c.measureText(l.text).width;
        if (right ? a - 10 - v > 6 : false) { c.textAlign = "right"; c.fillText(l.text, a - 10, y); }
        else if (right && end + w + 8 + v < width - 6) c.fillText(l.text, end + w + 8, y);
      });
      c.globalAlpha = 1;
    }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function aim(to) {
      goal = Math.max(0.5, Math.min(n - 0.5, to));
      this_.eye[options.who + focus.id + n] = goal;
      if (still) { eye = goal; return paint(); }
      if (!run) run = requestAnimationFrame(function step() { eye += (goal - eye) * 0.25; if (Math.abs(goal - eye) < 0.02) eye = goal; paint(); run = eye === goal ? 0 : requestAnimationFrame(step); });
    }
    const this_ = this, rank = (y) => Math.max(0, Math.min(n - 1, d3.bisectRight(tops, y) - 1)), follow = (y) => aim(((y - TOP) / (tops[n] - TOP)) * n);
    let from = null;
    canvas.onpointerdown = (e) => { from = { y: e.offsetY, moved: 0 }; if (e.pointerType !== "mouse") canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = (e) => { if (from) from.moved = Math.max(from.moved, Math.abs(e.offsetY - from.y)); if (e.pointerType === "mouse" || (from && from.moved > 6)) follow(e.offsetY); };
    canvas.onpointerup = (e) => { const tap = from && from.moved < 8; from = null; if (!tap) return; const i = rank(e.offsetY); if (tops[i + 1] - tops[i] > 11) select(lives[i].p); else follow(e.offsetY); };
    canvas.onpointercancel = () => { from = null; };
    canvas.onkeydown = (e) => { const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key]; if (d) { e.preventDefault(); aim(Math.floor(goal) + 0.5 + d); } else if (e.key === "Enter") select(lives[Math.min(n - 1, Math.floor(goal))].p); };
    paint();
    return () => cancelAnimationFrame(run);
  },
});
