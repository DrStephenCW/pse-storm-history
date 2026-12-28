(function () {
  "use strict";

  const RANGE_START = Date.UTC(2021, 2, 5) / 1000;
  const RANGE_END = Date.UTC(2026, 11, 29) / 1000;
  const MULTI_DAY_H = 48;

  const NAMED = {
    1732096353: "Nov 2024 bomb cyclone",
    1797834553: "Dec 2026 snowstorm",
    1667631227: "Nov 2022 windstorm",
    1761465149: "Oct 2025 windstorm",
    1765968027: "Dec 2025 windstorm",
    1798295569: "Dec 2026 windstorm"
  };

  const SEASONS = [
    { id: "2020-21", label: "2020–21", note: "partial Mar–Jun" },
    { id: "2021-22", label: "2021–22", note: "" },
    { id: "2022-23", label: "2022–23", note: "" },
    { id: "2023-24", label: "2023–24", note: "" },
    { id: "2024-25", label: "2024–25", note: "" },
    { id: "2025-26", label: "2025–26", note: "" },
    { id: "2026-27", label: "2026–27", note: "through Dec 28" }
  ];

  const state = {
    storms: [],
    mode: "pse",
    filter: "all",
    query: "",
    sortKey: "start",
    sortDir: "asc",
    selected: 0
  };

  const $ = (id) => document.getElementById(id);

  function ptParts(ts) {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });
    return fmt.format(new Date(ts * 1000));
  }

  function ptDate(ts) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "short",
      day: "numeric"
    }).format(new Date(ts * 1000));
  }

  function ptISODate(ts) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date(ts * 1000));
    const get = (t) => parts.find((p) => p.type === t).value;
    return get("year") + "-" + get("month") + "-" + get("day");
  }

  function seasonId(ts) {
    const iso = ptISODate(ts);
    const year = Number(iso.slice(0, 4));
    const month = Number(iso.slice(5, 7));
    if (month >= 7) return year + "-" + String(year + 1).slice(2);
    return year - 1 + "-" + String(year).slice(2);
  }

  function fmtInt(n) {
    if (n == null || Number.isNaN(n)) return "—";
    return Math.round(n).toLocaleString("en-US");
  }

  function fmtHours(n) {
    if (n == null || Number.isNaN(n)) return "—";
    return Number(n).toLocaleString("en-US", {
      minimumFractionDigits: n % 1 === 0 ? 0 : 1,
      maximumFractionDigits: 2
    });
  }

  function stormName(storm) {
    if (NAMED[storm.pse_peak_t]) return NAMED[storm.pse_peak_t];
    const start = ptDate(storm.start);
    if (storm.kind === "pse-major") return start + " PSE storm";
    return start + " Sammamish outage";
  }

  function isMultiDay(storm) {
    return (storm.pse_restore_h || 0) >= MULTI_DAY_H;
  }

  function categoryLabel(storm) {
    return storm.kind === "pse-major" ? "Major PSE storm" : "Sammamish-specific";
  }

  function restoreHours(storm, mode) {
    if (mode === "sam") return storm.sam_restore_h || 0;
    return storm.pse_restore_h || 0;
  }

  function peakValue(storm, mode) {
    return mode === "sam" ? storm.sam_peak || 0 : storm.pse_peak || 0;
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function showTooltip(evt, html) {
    const tip = $("tooltip");
    tip.innerHTML = html;
    tip.classList.add("is-on");
    const x = Math.min(window.innerWidth - 140, Math.max(140, evt.clientX));
    const y = Math.max(24, evt.clientY);
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  }

  function hideTooltip() {
    $("tooltip").classList.remove("is-on");
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
    return el;
  }

  function niceMax(value) {
    if (value <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(value)));
    const n = value / exp;
    const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return nice * exp;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function drawTimeline() {
    const top = $("chart-peak");
    const bot = $("chart-restore");
    drawPeakChart(top);
    drawRestoreChart(bot);
  }

  function chartBox(svg, height) {
    const width = 1000;
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("role", "img");
    return {
      width: width,
      height: height,
      left: 64,
      right: 18,
      top: 16,
      bottom: 36
    };
  }

  function xScale(box, ts) {
    const inner = box.width - box.left - box.right;
    return box.left + ((ts - RANGE_START) / (RANGE_END - RANGE_START)) * inner;
  }

  function drawAxes(svg, box, yMax, yTicks, yFormat) {
    const grid = cssVar("--chart-grid");
    const axis = cssVar("--chart-axis");
    const innerH = box.height - box.top - box.bottom;
    yTicks.forEach((tick) => {
      const y = box.top + innerH - (tick / yMax) * innerH;
      svg.appendChild(
        svgEl("line", {
          x1: box.left,
          x2: box.width - box.right,
          y1: y,
          y2: y,
          stroke: grid,
          "stroke-width": 1
        })
      );
      const label = svgEl("text", {
        x: box.left - 8,
        y: y + 4,
        "text-anchor": "end",
        "font-size": 11
      });
      label.textContent = yFormat(tick);
      svg.appendChild(label);
    });

    const years = [2021, 2022, 2023, 2024, 2025, 2026, 2027];
    years.forEach((year) => {
      const ts = Date.UTC(year, 0, 1) / 1000;
      if (ts < RANGE_START - 86400 * 20 || ts > RANGE_END) return;
      const x = xScale(box, Math.max(ts, RANGE_START));
      svg.appendChild(
        svgEl("line", {
          x1: x,
          x2: x,
          y1: box.top,
          y2: box.height - box.bottom,
          stroke: grid,
          "stroke-width": 1
        })
      );
      const label = svgEl("text", {
        x: x,
        y: box.height - 12,
        "text-anchor": "middle",
        "font-size": 11
      });
      label.textContent = String(year);
      svg.appendChild(label);
    });

    svg.appendChild(
      svgEl("line", {
        x1: box.left,
        x2: box.width - box.right,
        y1: box.height - box.bottom,
        y2: box.height - box.bottom,
        stroke: axis,
        "stroke-width": 1.2
      })
    );
  }

  function bindStormPoint(node, storm, index, htmlFn) {
    node.style.cursor = "pointer";
    node.addEventListener("mousemove", (evt) => showTooltip(evt, htmlFn()));
    node.addEventListener("mouseleave", hideTooltip);
    node.addEventListener("click", () => selectStorm(index, true));
    node.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        selectStorm(index, true);
      }
    });
  }

  function tooltipHtml(storm) {
    const restore =
      state.mode === "sam"
        ? fmtHours(storm.sam_restore_h) + " h Sammamish restoration"
        : fmtHours(storm.pse_restore_h) + " h PSE restoration";
    return (
      "<strong>" +
      stormName(storm) +
      "</strong><br>" +
      ptDate(storm.start) +
      " · " +
      categoryLabel(storm) +
      "<br>PSE peak " +
      fmtInt(storm.pse_peak) +
      " · Sammamish peak " +
      fmtInt(storm.sam_peak) +
      "<br>" +
      restore
    );
  }

  function drawPeakChart(svg) {
    clear(svg);
    const box = chartBox(svg, 280);
    const mode = state.mode;
    const values = state.storms.map((s) => peakValue(s, mode));
    const yMax = niceMax(Math.max.apply(null, values.concat([1])));
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => Math.round(yMax * p));
    drawAxes(svg, box, yMax, ticks, (n) => (n >= 1000 ? n / 1000 + "k" : String(n)));
    svg.setAttribute(
      "aria-label",
      mode === "sam"
        ? "Sammamish peak customers out over time"
        : "PSE peak customers out over time"
    );

    const innerH = box.height - box.top - box.bottom;
    const color = mode === "sam" ? cssVar("--sam") : cssVar("--pse");
    const major = cssVar("--major");

    state.storms.forEach((storm, index) => {
      const x = xScale(box, storm.start);
      const peak = peakValue(storm, mode);
      const y = box.top + innerH - (peak / yMax) * innerH;
      const selected = index === state.selected;
      svg.appendChild(
        svgEl("line", {
          x1: x,
          x2: x,
          y1: box.top + innerH,
          y2: y,
          stroke: storm.kind === "pse-major" && mode === "pse" ? major : color,
          "stroke-width": selected ? 2.4 : 1.4,
          opacity: selected ? 1 : 0.85
        })
      );
      const dot = svgEl("circle", {
        cx: x,
        cy: y,
        r: selected ? 6 : storm.kind === "pse-major" ? 4.4 : 3.4,
        fill: storm.kind === "pse-major" && mode === "pse" ? major : color,
        stroke: selected ? cssVar("--ink") : "none",
        "stroke-width": selected ? 1.5 : 0,
        tabindex: 0,
        role: "button",
        "aria-label": stormName(storm)
      });
      bindStormPoint(dot, storm, index, () => tooltipHtml(storm));
      svg.appendChild(dot);
    });
  }

  function drawRestoreChart(svg) {
    clear(svg);
    const box = chartBox(svg, 240);
    const mode = state.mode;
    const values = state.storms.map((s) => restoreHours(s, mode));
    const yMax = niceMax(Math.max.apply(null, values.concat([1])));
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => Math.round(yMax * p));
    drawAxes(svg, box, yMax, ticks, (n) => String(n));
    svg.setAttribute(
      "aria-label",
      mode === "sam"
        ? "Sammamish restoration hours over time"
        : "PSE restoration hours over time"
    );

    const innerH = box.height - box.top - box.bottom;
    const color = mode === "sam" ? cssVar("--sam") : cssVar("--pse");
    const multi = cssVar("--multi");

    state.storms.forEach((storm, index) => {
      const hours = restoreHours(storm, mode);
      const x = xScale(box, storm.start);
      const h = (hours / yMax) * innerH;
      const y = box.top + innerH - h;
      const selected = index === state.selected;
      const bar = svgEl("rect", {
        x: x - 3.2,
        y: y,
        width: 6.4,
        height: Math.max(h, hours > 0 ? 1.5 : 0),
        fill: mode === "pse" && isMultiDay(storm) ? multi : color,
        opacity: selected ? 1 : 0.82,
        rx: 1,
        tabindex: 0,
        role: "button",
        "aria-label": stormName(storm) + " restoration"
      });
      bindStormPoint(bar, storm, index, () => tooltipHtml(storm));
      svg.appendChild(bar);
    });
  }

  function drawSeasonChart() {
    const svg = $("chart-season");
    clear(svg);
    const box = {
      width: 1000,
      height: 340,
      left: 52,
      right: 16,
      top: 18,
      bottom: 58
    };
    svg.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Storms by Jul–Jun season");

    const counts = SEASONS.map((season) => {
      const rows = state.storms.filter((s) => seasonId(s.start) === season.id);
      return {
        season: season,
        major: rows.filter((s) => s.kind === "pse-major").length,
        multi: rows.filter(isMultiDay).length,
        sam: rows.filter((s) => s.kind === "sammamish").length
      };
    });
    const yMax = niceMax(
      Math.max.apply(
        null,
        counts.flatMap((c) => [c.major, c.multi, c.sam, 1])
      )
    );
    const innerW = box.width - box.left - box.right;
    const innerH = box.height - box.top - box.bottom;
    const groupW = innerW / counts.length;
    const barW = Math.min(18, groupW / 5);
    const grid = cssVar("--chart-grid");
    const colors = {
      major: cssVar("--major"),
      multi: cssVar("--multi"),
      sam: cssVar("--sam")
    };

    [0, 0.25, 0.5, 0.75, 1].forEach((p) => {
      const tick = Math.round(yMax * p);
      const y = box.top + innerH - (tick / yMax) * innerH;
      svg.appendChild(
        svgEl("line", {
          x1: box.left,
          x2: box.width - box.right,
          y1: y,
          y2: y,
          stroke: grid
        })
      );
      const label = svgEl("text", {
        x: box.left - 8,
        y: y + 4,
        "text-anchor": "end",
        "font-size": 11
      });
      label.textContent = String(tick);
      svg.appendChild(label);
    });

    counts.forEach((row, i) => {
      const gx = box.left + i * groupW + groupW / 2;
      const series = [
        { key: "major", value: row.major, dx: -barW - 3 },
        { key: "multi", value: row.multi, dx: 0 },
        { key: "sam", value: row.sam, dx: barW + 3 }
      ];
      series.forEach((item) => {
        const h = (item.value / yMax) * innerH;
        const rect = svgEl("rect", {
          x: gx + item.dx - barW / 2,
          y: box.top + innerH - h,
          width: barW,
          height: Math.max(h, item.value ? 1.5 : 0),
          fill: colors[item.key],
          rx: 2
        });
        rect.addEventListener("mousemove", (evt) => {
          const names = {
            major: "Major storms",
            multi: "2+ day storms",
            sam: "Sammamish-specific"
          };
          showTooltip(
            evt,
            "<strong>" +
              row.season.label +
              "</strong><br>" +
              names[item.key] +
              ": " +
              item.value
          );
        });
        rect.addEventListener("mouseleave", hideTooltip);
        svg.appendChild(rect);
      });
      const label = svgEl("text", {
        x: gx,
        y: box.height - 28,
        "text-anchor": "middle",
        "font-size": 12
      });
      label.textContent = row.season.label;
      svg.appendChild(label);
      if (row.season.note) {
        const note = svgEl("text", {
          x: gx,
          y: box.height - 12,
          "text-anchor": "middle",
          "font-size": 10
        });
        note.textContent = row.season.note;
        svg.appendChild(note);
      }
    });
  }

  function drawScatter() {
    const svg = $("chart-scatter");
    clear(svg);
    const box = {
      width: 1000,
      height: 420,
      left: 64,
      right: 24,
      top: 18,
      bottom: 48
    };
    svg.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Peak PSE customers out versus hours above 5,000");

    const xMax = niceMax(Math.max.apply(null, state.storms.map((s) => s.pse_peak)));
    const yMax = niceMax(
      Math.max.apply(null, state.storms.map((s) => s.pse_hours_above || 0).concat([1]))
    );
    const innerW = box.width - box.left - box.right;
    const innerH = box.height - box.top - box.bottom;
    const grid = cssVar("--chart-grid");

    [0, 0.25, 0.5, 0.75, 1].forEach((p) => {
      const xt = Math.round(xMax * p);
      const yt = Math.round(yMax * p);
      const x = box.left + p * innerW;
      const y = box.top + innerH - p * innerH;
      svg.appendChild(
        svgEl("line", {
          x1: x,
          x2: x,
          y1: box.top,
          y2: box.top + innerH,
          stroke: grid
        })
      );
      svg.appendChild(
        svgEl("line", {
          x1: box.left,
          x2: box.left + innerW,
          y1: y,
          y2: y,
          stroke: grid
        })
      );
      const xl = svgEl("text", {
        x: x,
        y: box.height - 18,
        "text-anchor": "middle",
        "font-size": 11
      });
      xl.textContent = xt >= 1000 ? xt / 1000 + "k" : String(xt);
      svg.appendChild(xl);
      const yl = svgEl("text", {
        x: box.left - 8,
        y: y + 4,
        "text-anchor": "end",
        "font-size": 11
      });
      yl.textContent = String(yt);
      svg.appendChild(yl);
    });

    const xTitle = svgEl("text", {
      x: box.left + innerW / 2,
      y: box.height - 2,
      "text-anchor": "middle",
      "font-size": 12
    });
    xTitle.textContent = "Peak PSE customers out";
    svg.appendChild(xTitle);

    state.storms.forEach((storm, index) => {
      const hours = storm.pse_hours_above || 0;
      const x = box.left + (storm.pse_peak / xMax) * innerW;
      const y = box.top + innerH - (hours / yMax) * innerH;
      const named = Boolean(NAMED[storm.pse_peak_t]);
      const selected = index === state.selected;
      const dot = svgEl("circle", {
        cx: x,
        cy: y,
        r: named || selected ? 6.2 : storm.kind === "pse-major" ? 4.6 : 3.5,
        fill: storm.kind === "pse-major" ? cssVar("--major") : cssVar("--sam"),
        stroke: selected || named ? cssVar("--ink") : "none",
        "stroke-width": selected || named ? 1.2 : 0,
        opacity: hours === 0 && storm.kind !== "pse-major" ? 0.55 : 0.9,
        tabindex: 0,
        role: "button",
        "aria-label": stormName(storm)
      });
      bindStormPoint(dot, storm, index, () => {
        return (
          tooltipHtml(storm) +
          "<br>Hours above 5,000: " +
          fmtHours(storm.pse_hours_above || 0)
        );
      });
      svg.appendChild(dot);
      if (named) {
        const place = {
          1732096353: { dx: -10, dy: -10, anchor: "end" },
          1797834553: { dx: -10, dy: 16, anchor: "end" },
          1667631227: { dx: 10, dy: -12, anchor: "start" },
          1761465149: { dx: 10, dy: 18, anchor: "start" },
          1765968027: { dx: -10, dy: -12, anchor: "end" },
          1798295569: { dx: 10, dy: 16, anchor: "start" }
        }[storm.pse_peak_t] || { dx: 8, dy: -8, anchor: "start" };
        const label = svgEl("text", {
          x: x + place.dx,
          y: y + place.dy,
          "text-anchor": place.anchor,
          "font-size": 11
        });
        label.setAttribute("fill", cssVar("--ink"));
        label.textContent = NAMED[storm.pse_peak_t];
        svg.appendChild(label);
      }
    });
  }

  function filteredStorms() {
    const q = state.query.trim().toLowerCase();
    return state.storms
      .map((storm, index) => ({ storm: storm, index: index }))
      .filter(({ storm }) => {
        if (state.filter === "major" && storm.kind !== "pse-major") return false;
        if (state.filter === "multi" && !isMultiDay(storm)) return false;
        if (state.filter === "sam" && storm.kind !== "sammamish") return false;
        if (!q) return true;
        const hay = [
          stormName(storm),
          categoryLabel(storm),
          ptDate(storm.start),
          ptISODate(storm.start),
          String(storm.pse_peak),
          String(storm.sam_peak)
        ]
          .join(" ")
          .toLowerCase();
        return hay.indexOf(q) !== -1;
      })
      .sort((a, b) => {
        const dir = state.sortDir === "asc" ? 1 : -1;
        const av = sortValue(a.storm, state.sortKey);
        const bv = sortValue(b.storm, state.sortKey);
        if (av < bv) return -1 * dir;
        if (av > bv) return 1 * dir;
        return a.storm.start - b.storm.start;
      });
  }

  function sortValue(storm, key) {
    if (key === "start") return storm.start;
    if (key === "kind") return categoryLabel(storm);
    if (key === "pse_peak") return storm.pse_peak || 0;
    if (key === "pse_restore_h") return storm.pse_restore_h || 0;
    if (key === "sam_peak") return storm.sam_peak || 0;
    if (key === "sam_restore_h") return storm.sam_restore_h || 0;
    return storm.start;
  }

  function renderTable() {
    const body = $("storm-body");
    clear(body);
    const rows = filteredStorms();
    $("table-count").textContent = rows.length + " of " + state.storms.length + " events";
    rows.forEach(({ storm, index }) => {
      const tr = document.createElement("tr");
      if (index === state.selected) tr.classList.add("is-active");
      tr.tabIndex = 0;
      tr.innerHTML =
        "<td><strong>" +
        stormName(storm) +
        "</strong><div class='muted'>" +
        ptDate(storm.start) +
        "</div></td>" +
        "<td>" +
        (storm.kind === "pse-major"
          ? "<span class='badge badge-major'>Major PSE</span>"
          : "<span class='badge badge-sam'>Sammamish</span>") +
        (isMultiDay(storm) ? "<span class='badge badge-multi'>2+ days</span>" : "") +
        "</td>" +
        "<td class='num'>" +
        fmtInt(storm.pse_peak) +
        "</td>" +
        "<td class='num'>" +
        fmtHours(storm.pse_restore_h) +
        "</td>" +
        "<td class='num'>" +
        fmtInt(storm.sam_peak) +
        "</td>" +
        "<td class='num'>" +
        fmtHours(storm.sam_restore_h) +
        "</td>";
      tr.addEventListener("click", () => selectStorm(index, true));
      tr.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter" || evt.key === " ") {
          evt.preventDefault();
          selectStorm(index, true);
        }
      });
      body.appendChild(tr);
    });

    document.querySelectorAll(".sort-btn").forEach((btn) => {
      const key = btn.getAttribute("data-sort");
      if (key === state.sortKey) {
        btn.setAttribute("aria-sort", state.sortDir === "asc" ? "ascending" : "descending");
      } else {
        btn.removeAttribute("aria-sort");
      }
    });
  }

  function renderDetail() {
    const storm = state.storms[state.selected];
    if (!storm) return;
    $("detail-title").textContent = stormName(storm);
    const items = [
      ["Category", categoryLabel(storm) + (isMultiDay(storm) ? " · 2+ day restoration" : "")],
      ["Start (PT)", ptParts(storm.start)],
      ["End (PT)", ptParts(storm.end)],
      ["PSE peak", fmtInt(storm.pse_peak) + " at " + ptParts(storm.pse_peak_t)],
      ["PSE restoration", storm.pse_restore_h != null ? fmtHours(storm.pse_restore_h) + " hours" : "Did not exceed 5,000"],
      ["Hours above 5,000 PSE", storm.pse_hours_above != null ? fmtHours(storm.pse_hours_above) + " hours" : "—"],
      ["Sammamish peak", fmtInt(storm.sam_peak) + (storm.sam_peak ? " at " + ptParts(storm.sam_peak_t) : "")],
      ["Sammamish restoration", storm.sam_restore_h != null ? fmtHours(storm.sam_restore_h) + " hours" : "Did not exceed 200"]
    ];
    const grid = $("detail-grid");
    clear(grid);
    items.forEach(([label, value]) => {
      const wrap = document.createElement("div");
      wrap.className = "detail-item";
      wrap.innerHTML = "<dt>" + label + "</dt><dd>" + value + "</dd>";
      grid.appendChild(wrap);
    });
  }

  function selectStorm(index, scrollDetail) {
    state.selected = index;
    renderDetail();
    renderTable();
    drawTimeline();
    drawScatter();
    if (scrollDetail) {
      $("detail-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function setMode(mode) {
    state.mode = mode;
    $("mode-pse").setAttribute("aria-pressed", mode === "pse" ? "true" : "false");
    $("mode-sam").setAttribute("aria-pressed", mode === "sam" ? "true" : "false");
    $("peak-caption").textContent =
      mode === "sam" ? "Sammamish peak customers out" : "PSE peak customers out";
    $("restore-caption").textContent =
      mode === "sam"
        ? "Sammamish restoration hours (time above 200 customers)"
        : "PSE restoration hours (time above 5,000 customers)";
    drawTimeline();
  }

  function bindUi() {
    $("mode-pse").addEventListener("click", () => setMode("pse"));
    $("mode-sam").addEventListener("click", () => setMode("sam"));
    document.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filter = btn.getAttribute("data-filter");
        document.querySelectorAll(".filter-btn").forEach((other) => {
          other.setAttribute("aria-pressed", other === btn ? "true" : "false");
        });
        renderTable();
      });
    });
    $("storm-search").addEventListener("input", (evt) => {
      state.query = evt.target.value;
      renderTable();
    });
    document.querySelectorAll(".sort-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-sort");
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        } else {
          state.sortKey = key;
          state.sortDir = key === "start" || key === "kind" ? "asc" : "desc";
        }
        renderTable();
      });
    });
    window.addEventListener("resize", () => {
      drawTimeline();
      drawSeasonChart();
      drawScatter();
    });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    if (media.addEventListener) {
      media.addEventListener("change", () => {
        drawTimeline();
        drawSeasonChart();
        drawScatter();
      });
    }
  }

  async function loadStorms() {
    try {
      const res = await fetch("./data/storms.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (err) {
      const fallback = $("storms-fallback");
      if (fallback && fallback.textContent.trim()) {
        return JSON.parse(fallback.textContent);
      }
      throw err;
    }
  }

  function boot(storms) {
    state.storms = storms;
    const worst = storms.reduce((a, b) => (b.pse_peak > a.pse_peak ? b : a));
    state.selected = storms.indexOf(worst);
    bindUi();
    setMode("pse");
    drawSeasonChart();
    drawScatter();
    renderDetail();
    renderTable();
    $("app-status").hidden = true;
  }

  loadStorms()
    .then(boot)
    .catch((err) => {
      $("app-status").hidden = false;
      $("app-status").textContent =
        "Could not load storm data. Serve this folder over HTTP so ./data/storms.json can be read.";
      console.error(err);
    });
})();
