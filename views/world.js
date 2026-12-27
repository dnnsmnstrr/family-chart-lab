/* World history beside the family. The idea and base events in history/events.js come from
   Tracery Genealogy Toolkit, https://github.com/Tracery-Genealogy/genealogy-toolkit (MIT License: lib/tracery-LICENSE.txt). */
Lab.view({
  id: "world",
  name: "World history",
  about: "Family lifelines overlaid with historical milestones and record-keeping changes, plus single-person and decade views.",
  icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18",
  contents: (options) => options.view === "list",
  options: {
    view: { label: "View", choices: { timeline: "Timeline", life: "In their lifetime", list: "Event list" }, value: "timeline" },
    who: { label: "Show", choices: { ancestors: "Ancestors", all: "Everybody" }, value: "ancestors" },
    lane: { label: "Topic", choices: { all: "All topics", politics: "Politics & wars", migration: "Migration", records: "Records", life: "Daily life" }, value: "all" },
  },
  draw(ctx) {
    const events = ctx.history();
    if (!events) return;
    const { d3, tree, focus, options, setOption, width, el, make, color, series, hover, legend, empty, select, contents, ink, soft, line, grid, surface, panel } = ctx;
    const LANES = { politics: ["Politics & wars", series[0]], migration: ["Migration", series[1]], records: ["Records", series[2]], life: ["Daily life", series[3]] };
    legend(Object.values(LANES).map(([label, c]) => [c, label]));

    /* Dynamic country / region filter built from history/events.js */
    const KNOWN = new Set(events.flatMap((e) => e.places || []));
    const LOWER = new Map([...KNOWN].map((p) => [p.toLowerCase(), p]));
    const REGIONS = new Set(["World", "Europe", "Scandinavia", "British Isles", "New England"]);
    const countries = [...KNOWN].filter((p) => !REGIONS.has(p) && p.length > 2).sort((a, b) => a.localeCompare(b));
    const regions = [...KNOWN].filter((p) => REGIONS.has(p) && p !== "World").sort((a, b) => a.localeCompare(b));
    const placeFilter = options.country || "matched";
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

    const treeTags = tagsOf(tree.people);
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
      return make("div", { style: "display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;padding:0 16px 6px" },
        make("label", { className: "f", style: "min-height:32px" }, make("span", { textContent: "Country" }), sel),
      );
    }

    const match = (ev, tags) => {
      if (options.lane !== "all" && ev.lane !== options.lane) return false;
      const ps = ev.places || [];
      if (placeFilter === "all") return true;
      if (placeFilter === "matched") return ps.some((p) => tags.has(p));
      if (placeFilter === "World") return ps.includes("World");
      return ps.includes(placeFilter) || ps.includes("World");
    };

    const now = new Date().getFullYear();
    const until = (p) => p.died ?? (p.living ? now : Math.max(p.born + 30, ...p.families.map((f) => (f.marriage?.year || 0) + 8)));

    /* ---- View 1 (Default): Lifelines timeline overlaid with world events ---- */
    if (options.view === "timeline") {
      const gens = new Map(tree.ancestors(focus).map((a) => [a.person, a.gen]));
      const group = options.who === "all" ? tree.people : [...gens.keys()];
      const rows = group.filter((p) => p.born);
      if (!rows.length) return empty("Nobody here has a birth year yet.");
      const byGen = options.who === "ancestors";
      rows.sort((a, b) => (byGen ? gens.get(a) - gens.get(b) : 0) || b.born - a.born);

      const minY = d3.min(rows, (p) => p.born);
      const maxY = Math.max(now, d3.max(rows, (p) => p.died || p.born));
      const scopeTags = tagsOf(rows);
      const hist = events.filter((ev) => match(ev, scopeTags) && (ev.end ?? ev.year) >= minY && ev.year <= maxY).sort((a, b) => a.year - b.year || (b.weight || 1) - (a.weight || 1));

      const topBar = countryPicker(treeTags);
      topBar.style.position = "sticky";
      topBar.style.left = "0";
      topBar.style.width = width + "px";
      topBar.append(make("span", { style: "color:var(--soft);font-size:13px", textContent: `${hist.length} events · scroll sideways · click a dot or hover a bar` }));
      el.append(topBar);

      const STEP = 15, HEAD = 52, left = byGen ? 112 : 16, rightPad = 140;
      const spanYears = Math.max(40, maxY - minY);
      const pxPerYear = Math.max(6.5, (width - left - rightPad) / spanYears);
      const chartW = Math.max(width, Math.round(left + spanYears * pxPerYear + rightPad));

      let y = 6;
      const at = new Map(), heads = [];
      rows.forEach((p, i) => {
        if (byGen && (!i || gens.get(rows[i - 1]) !== gens.get(p))) { if (i) y += 6; heads.push([gens.get(p), y]); }
        at.set(p, y);
        y += STEP;
      });
      const bodyH = y + 26;
      const x = d3.scaleLinear([minY, maxY], [left, chartW - rightPad]);
      const ticks = x.ticks(Math.max(6, Math.floor((chartW - left - rightPad) / 80)));

      /* Sticky top header SVG: year ticks, event dots, and major labels stay visible when scrolling down */
      const headSvg = d3.select(el).append("svg")
        .attr("width", chartW).attr("height", HEAD)
        .style("display", "block")
        .style("position", "sticky").style("top", "0").style("z-index", "4")
        .style("background", "var(--bg)")
        .style("border-bottom", "1px solid var(--grid)");

      headSvg.append("g").selectAll("line").data(ticks).join("line").attr("x1", x).attr("x2", x).attr("y1", 16).attr("y2", HEAD).attr("stroke", grid);
      headSvg.append("g").selectAll("text").data(ticks).join("text").attr("x", x).attr("y", 12).attr("text-anchor", "middle").attr("font-size", 12).style("fill", soft).text((d) => d);

      /* Sticky detail card appears right below the sticky header when an event dot is clicked */
      const detail = make("div", {
        hidden: true,
        style: `position:sticky;top:${HEAD + 6}px;left:16px;z-index:3;margin:6px 16px 4px;padding:8px 12px;background:var(--panel);border:1px solid var(--line);border-radius:8px;max-width:${Math.min(920, width - 32)}px;font-size:13.5px;box-shadow:0 6px 20px #0002`,
      });
      el.append(detail);

      /* Main scrolling body: sticky left generation labels + vertical event bands + lifelines */
      const bodyWrap = make("div", { style: `position:relative;width:${chartW}px;height:${bodyH}px` });
      if (byGen && heads.length) {
        const rail = make("div", { style: `position:sticky;left:0;top:0;width:${left - 4}px;height:0;overflow:visible;pointer-events:none;z-index:2` });
        for (const [n, gy] of heads) {
          const label = ["", "Parents", "Grandparents", "Great-grandp."][n] ?? `${n} gen.`;
          if (!label) continue;
          rail.append(make("span", {
            textContent: label,
            style: `position:absolute;left:12px;top:${gy}px;font-size:12px;line-height:15px;color:var(--soft);background:color-mix(in srgb,var(--bg) 88%,transparent);padding:0 6px 0 4px;border-radius:4px;white-space:nowrap`,
          }));
        }
        bodyWrap.append(rail);
      }
      el.append(bodyWrap);
      const svg = d3.select(bodyWrap).append("svg").attr("width", chartW).attr("height", bodyH).style("display", "block");
      svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", x).attr("x2", x).attr("y1", 0).attr("y2", bodyH - 20).attr("stroke", grid);

      /* World-history vertical spans and lines behind the lifelines */
      const evBandG = svg.append("g");
      const evBands = evBandG.selectAll("g").data(hist).join("g");
      evBands.each(function (ev) {
        const g = d3.select(this), c = LANES[ev.lane]?.[1] || soft;
        const x1 = x(Math.max(minY, ev.year)), x2 = x(Math.min(maxY, ev.end ?? ev.year));
        if (ev.end && x2 - x1 >= 2) {
          g.append("rect").attr("x", x1).attr("width", Math.max(2, x2 - x1)).attr("y", 0).attr("height", bodyH - 20)
            .attr("fill", c).attr("fill-opacity", ev.weight >= 3 ? 0.13 : 0.08);
        }
        g.append("line").attr("x1", x1).attr("x2", x1).attr("y1", 0).attr("y2", bodyH - 20)
          .attr("stroke", c).attr("stroke-opacity", ev.weight >= 3 ? 0.38 : 0.22).attr("stroke-dasharray", ev.end ? null : "3 3");
      });

      /* People alive during an event */
      const aliveFor = (ev) => {
        const eStart = ev.year, eEnd = ev.end ?? ev.year;
        return rows.filter((p) => p.born <= eEnd && (p.died ?? (p.living ? now : p.born + 70)) >= eStart && (p.died || p.living || eStart - p.born <= 75));
      };

      /* Helper to show clicked event details */
      let pickedEv = null;
      function showEvent(ev) {
        if (pickedEv === ev) { pickedEv = null; detail.hidden = true; evBands.attr("opacity", 1); return; }
        pickedEv = ev;
        evBands.attr("opacity", (d) => (d === ev ? 1 : 0.25));
        const who = aliveFor(ev);
        const c = LANES[ev.lane]?.[1] || soft;
        const yr = ev.end ? `${ev.year}\u2013${ev.end}` : String(ev.year);
        const titleEl = ev.source && /^https:\/\//.test(ev.source)
          ? make("a", { href: ev.source, target: "_blank", rel: "noopener noreferrer", textContent: ev.title, style: "color:inherit;font-weight:650;text-decoration-color:var(--line);text-underline-offset:3px" })
          : make("b", { textContent: ev.title });
        const closeBtn = make("button", { className: "btn", textContent: "\u00d7", ariaLabel: "Close event details", style: "height:28px;padding:0 10px;margin-left:auto" });
        closeBtn.onclick = () => showEvent(ev);
        detail.replaceChildren(
          make("div", { style: "display:flex;align-items:center;gap:10px;flex-wrap:wrap" },
            make("i", { style: `display:inline-block;width:10px;height:10px;border-radius:3px;background:${c}` }),
            titleEl,
            make("span", { textContent: yr, style: "color:var(--soft);font-variant-numeric:tabular-nums" }),
            make("span", { textContent: (ev.places || []).join(", "), style: "color:var(--soft);font-size:13px" }),
            closeBtn,
          ),
          ev.note ? make("p", { textContent: ev.note, style: "color:var(--soft);font-size:14px;margin-top:4px" }) : "",
          make("div", { style: "margin-top:8px;font-size:14px;line-height:1.6" },
            make("strong", { textContent: `Alive then (${who.length}): ` }),
            ...(who.length ? who.slice(0, 40).flatMap((p, i) => [
              i ? ", " : "",
              make("span", { style: "white-space:nowrap" },
                make("button", { className: "link", textContent: p.short, onclick: () => select(p) }),
                make("small", { style: "color:var(--soft)", textContent: ev.year < p.born ? " (born during)" : ` (age ${ev.year - p.born})` }),
              ),
            ]) : [make("span", { style: "color:var(--soft)", textContent: "no one in this selection" })]),
            who.length > 40 ? make("small", { style: "color:var(--soft)", textContent: ` and ${who.length - 40} more` }) : "",
          ),
        );
        detail.hidden = false;
      }

      /* Compact event strip inside sticky headSvg: multi-year spans as pill bars (longest behind), single-year events as dots */
      const spanEvs = hist
        .filter((ev) => ev.end && x(Math.min(maxY, ev.end)) - x(Math.max(minY, ev.year)) >= 6)
        .sort((a, b) => (b.end - b.year) - (a.end - a.year));
      const pointEvs = hist.filter((ev) => !spanEvs.includes(ev));
      const evTip = (ev) => [
        `${ev.title} (${ev.end ? `${ev.year}\u2013${ev.end}` : ev.year})`,
        ev.note || "",
        `${aliveFor(ev).length} alive in this view · click for list`,
      ];

      const spanBars = headSvg.append("g").selectAll("rect").data(spanEvs).join("rect")
        .attr("x", (ev) => x(Math.max(minY, ev.year)))
        .attr("width", (ev) => Math.max(6, x(Math.min(maxY, ev.end)) - x(Math.max(minY, ev.year))))
        .attr("y", 21).attr("height", 8).attr("rx", 4)
        .attr("fill", (ev) => LANES[ev.lane]?.[1] || soft)
        .attr("fill-opacity", 0.85)
        .attr("stroke", surface).attr("stroke-width", 1);
      hover(spanBars, evTip).on("click", (e, ev) => showEvent(ev));

      const pins = headSvg.append("g").selectAll("circle").data(pointEvs).join("circle")
        .attr("cx", (ev) => x(Math.max(minY, ev.year)))
        .attr("cy", 25)
        .attr("r", (ev) => (ev.weight >= 3 ? 4.5 : 3.2))
        .attr("fill", (ev) => LANES[ev.lane]?.[1] || soft)
        .attr("stroke", surface).attr("stroke-width", 1.2);
      hover(pins, evTip).on("click", (e, ev) => showEvent(ev));

      let lastLabelX = -1e9;
      for (const ev of hist.filter((e) => e.weight >= 3)) {
        const px = x(Math.max(minY, ev.year));
        if (px - lastLabelX < 105 || px > chartW - rightPad - 20) continue;
        lastLabelX = px;
        const shortTitle = ev.title.length > 20 ? ev.title.slice(0, 19) + "\u2026" : ev.title;
        headSvg.append("text").attr("x", px).attr("y", 41).attr("font-size", 11).style("fill", soft)
          .attr("paint-order", "stroke").attr("stroke", surface).attr("stroke-width", 3)
          .style("pointer-events", "none").text(shortTitle);
      }

      /* Lifeline bars (compact height) */
      const defs = svg.append("defs");
      const row = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (p) => `translate(0,${at.get(p)})`);
      row.each(function (p, i) {
        if (p.died || p.living) return;
        const f = defs.append("linearGradient").attr("id", "wfade" + i);
        f.append("stop").attr("stop-color", color(p));
        f.append("stop").attr("offset", 1).attr("stop-color", color(p)).attr("stop-opacity", 0);
      });
      row.append("rect").attr("x", (p) => x(p.born)).attr("width", (p) => Math.max(3, x(until(p)) - x(p.born))).attr("y", 2).attr("height", STEP - 4).attr("rx", 3)
        .attr("fill", (p, i) => (p.died || p.living ? color(p) : `url(#wfade${i})`));
      row.each(function (p) {
        d3.select(this).selectAll("circle").data(p.families.map((f) => f.marriage?.year).filter((v) => v)).join("circle")
          .attr("cx", x).attr("cy", STEP / 2).attr("r", 2.5).attr("fill", surface);
      });
      row.append("text").attr("font-size", 12).attr("y", 11.5).text((p) => p.short).each(function (p) {
        const end = x(until(p)) + 5, w = this.getComputedTextLength(), fits = end + w < chartW - 14;
        this.setAttribute("x", fits ? end : x(p.born) - 5);
        if (!fits) this.setAttribute("text-anchor", "end");
      });

      /* Hovering a lifeline bar lists the major world events that person lived through */
      const personEvents = (p) => {
        const endY = p.died ?? (p.living ? now : null);
        if (!endY) return [];
        const pTags = placeFilter === "matched" ? tagsOf([p]) : scopeTags;
        return hist.filter((ev) => (placeFilter !== "matched" || (ev.places || []).some((pl) => pTags.has(pl))) && (ev.end ?? ev.year) >= p.born && ev.year <= endY);
      };
      const bar = row.append("rect").attr("x", left).attr("width", chartW - left).attr("height", STEP).attr("fill", "transparent");
      hover(bar, (p) => {
        const lived = personEvents(p);
        const top = lived.filter((e) => e.weight >= 2).slice(0, 5);
        const shown = top.length ? top : lived.slice(0, 4);
        const lines = [p.name, p.dates || `born ${p.born}`];
        if (shown.length) {
          lines.push(`Lived through (${lived.length}):`);
          for (const e of shown) lines.push(`\u2022 ${e.title} (${e.year < p.born ? "born during" : `age ${e.year - p.born}`})`);
          if (lived.length > shown.length) lines.push(`\u2026and ${lived.length - shown.length} more`);
        } else if (!p.died && !p.living) {
          lines.push("No death year on record (bar fades out)");
        }
        return lines;
      }, (p) => p);

      svg.append("text").attr("x", 16).attr("y", bodyH - 5).attr("font-size", 12).style("fill", soft)
        .text(`White dots are marriages. Fading bars have no known death year.${group.length > rows.length ? ` ${group.length - rows.length} without a birth year left out.` : ""}`);

      /* Follow the diagonal of lifelines in both scroll directions:
         - horizontal scroll keeps people alive at the focal year vertically centered (bottom at left edge, top at right edge)
         - vertical scroll keeps people in the vertical center horizontally centered (right at top edge, left at bottom edge) */
      let lastLeft = el.scrollLeft, lastTop = el.scrollTop, raf = 0, mode = "", skipUntil = 0;
      const syncVertical = () => {
        const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
        if (!maxTop) return;
        const t = maxLeft > 0 ? Math.max(0, Math.min(1, el.scrollLeft / maxLeft)) : 1;
        const focalYear = minY + t * (maxY - minY);
        let active = rows.filter((p) => p.born <= focalYear && until(p) >= focalYear);
        if (!active.length) {
          active = [...rows].sort((a, b) => Math.abs((a.born + until(a)) / 2 - focalYear) - Math.abs((b.born + until(b)) / 2 - focalYear)).slice(0, 3);
        }
        const midY = d3.median(active, (p) => at.get(p));
        let targetTop = midY == null ? (1 - t) * maxTop : Math.max(0, Math.min(maxTop, bodyWrap.offsetTop + midY - (el.clientHeight + HEAD) / 2));
        if (t < 0.12) { const w = t / 0.12; targetTop = maxTop * (1 - w) + targetTop * w; }
        else if (t > 0.88) { const w = (1 - t) / 0.12; targetTop = targetTop * w; }
        skipUntil = performance.now() + 50;
        el.scrollTop = targetTop;
        lastTop = el.scrollTop;
      };
      const syncHorizontal = () => {
        const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
        if (!maxLeft) return;
        const u = maxTop > 0 ? Math.max(0, Math.min(1, el.scrollTop / maxTop)) : 0;
        const visMid = el.scrollTop - bodyWrap.offsetTop + (el.clientHeight + HEAD) / 2;
        const band = Math.max(40, (el.clientHeight - HEAD) * 0.35);
        let visible = rows.filter((p) => Math.abs(at.get(p) - visMid) <= band);
        if (!visible.length) {
          visible = [...rows].sort((a, b) => Math.abs(at.get(a) - visMid) - Math.abs(at.get(b) - visMid)).slice(0, 5);
        }
        const midYear = d3.median(visible, (p) => (p.born + until(p)) / 2);
        let targetLeft = midYear == null ? (1 - u) * maxLeft : Math.max(0, Math.min(maxLeft, x(midYear) - el.clientWidth / 2));
        if (u < 0.12) { const w = u / 0.12; targetLeft = maxLeft * (1 - w) + targetLeft * w; }
        else if (u > 0.88) { const w = (1 - u) / 0.12; targetLeft = targetLeft * w; }
        skipUntil = performance.now() + 50;
        el.scrollLeft = targetLeft;
        lastLeft = el.scrollLeft;
      };
      const runSync = () => {
        raf = 0;
        if (mode === "h") syncVertical();
        else if (mode === "v") syncHorizontal();
      };
      const onScroll = () => {
        const dx = Math.abs(el.scrollLeft - lastLeft), dy = Math.abs(el.scrollTop - lastTop);
        lastLeft = el.scrollLeft;
        lastTop = el.scrollTop;
        if (performance.now() < skipUntil) return;
        if (dx >= dy && dx >= 1) mode = "h";
        else if (dy > dx && dy >= 1) mode = "v";
        else return;
        if (!raf) raf = requestAnimationFrame(runSync);
      };
      el.addEventListener("scroll", onScroll, { passive: true });

      /* Start scrolled toward the focused person's era so modern lifelines are immediately visible */
      if (chartW > width && focus.born) {
        const target = Math.max(0, x(focus.born) - width * 0.45);
        requestAnimationFrame(() => {
          skipUntil = performance.now() + 80;
          el.scrollLeft = target;
          lastLeft = el.scrollLeft;
          syncVertical();
        });
      }
      return () => { el.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
    }

    /* ---- View 2: Single person "In their lifetime" ---- */
    if (options.view === "life") {
      const wrap = make("div", { className: "nums" });
      el.append(wrap);
      const picker = countryPicker(treeTags);
      picker.style.padding = "0 0 12px";
      wrap.append(picker);
      if (focus.living) {
        if (!focus.born) {
          wrap.append(make("p", { className: "say", textContent: `${focus.name} is marked as living with no birth year. Switch to "Timeline" or choose an earlier ancestor.` }));
          return;
        }
      } else if (!focus.born || !focus.died) {
        wrap.append(make("p", { className: "say", textContent: `${focus.name} needs both a birth year and a death year to draw a lifetime bar. Switch to "Timeline" above to see everyone.` }));
        return;
      }
      const by = focus.born, dy = focus.living ? now : focus.died, span = Math.max(1, dy - by);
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

    /* ---- View 3: Decade-by-decade interleaved Event list ---- */
    const tags = treeTags;
    const famEvents = tree.events().filter((e) => e.year && !e.person.living && (!e.other || !e.other.living));
    if (!famEvents.length) return empty("No dated family events here yet.");
    const [minY, maxY] = d3.extent(famEvents, (e) => e.year);
    const hist = events.filter((ev) => match(ev, tags) && (ev.end ?? ev.year) >= minY - 10 && ev.year <= Math.max(maxY + 10, now));
    const rows = [
      ...famEvents.map((e) => ({ kind: "fam", year: e.year, month: e.month || 0, day: e.day || 0, e })),
      ...hist.map((h) => ({ kind: "hist", year: h.year, month: 0, day: 0, h })),
    ].sort((a, b) => a.year - b.year || (a.kind === "hist" ? -1 : 1) - (b.kind === "hist" ? -1 : 1) || a.month - b.month || a.day - b.day);

    const WHAT = { Birth: "Born", Baptism: "Baptised", Marriage: "Married", Death: "Died", Burial: "Buried", Home: "Lived here" };
    const picker = countryPicker(treeTags);
    picker.style.padding = "0 0 10px";
    const box = make("div", { className: "dated" },
      picker,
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
          return make("li", { style: "background:var(--panel);border-radius:6px;padding:6px 10px;margin:3px -10px" },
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
