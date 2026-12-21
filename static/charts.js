(function () {
  const eng = (v, u) => {
    if (v === null || v === undefined || !isFinite(v)) return "n/a";
    if (v === 0) return ("0 " + u).trim();
    const p = [[1e9,"G"],[1e6,"M"],[1e3,"k"],[1,""],[1e-3,"m"],[1e-6,"µ"],[1e-9,"n"],[1e-12,"p"],[1e-15,"f"]];
    for (const [s, x] of p) if (Math.abs(v) >= s) return `${+(v / s).toPrecision(3)} ${x}${u}`.trim();
    return `${v.toPrecision(3)} ${u}`.trim();
  };

  function hasPlotly() {
    return typeof window.Plotly !== "undefined" && typeof window.Plotly.newPlot === "function";
  }

  function renderBode(container, data) {
    const f = data.freq || [], g = data.gain_db || [], p = data.phase_deg || [], m = data.metrics || {};
    if (hasPlotly()) {
      const div = document.createElement("div");
      div.className = "plot-div";
      container.replaceChildren(div);
      const traces = [
        { x: f, y: g, name: "Gain (dB)", type: "scatter", mode: "lines", line: { color: "#38BDF8", width: 2.5 }, yaxis: "y" },
        { x: f, y: p, name: "Phase (°)", type: "scatter", mode: "lines", line: { color: "#F59E0B", width: 2.3 }, yaxis: "y2" },
      ];
      const shapes = [];
      if (isFinite(m.gbw_hz) && m.gbw_hz > 0) {
        shapes.push({ type: "line", x0: m.gbw_hz, x1: m.gbw_hz, y0: 0, y1: 1, xref: "x", yref: "paper", line: { color: "#34D399", width: 1.5, dash: "dash" } });
      }
      window.Plotly.newPlot(div, traces, {
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(9,11,16,0.85)",
        font: { color: "#EEF2F8", family: "JetBrains Mono, monospace", size: 11 },
        margin: { l: 54, r: 54, t: 28, b: 42 },
        xaxis: { type: "log", title: "Frequency (Hz)", gridcolor: "rgba(238,242,248,0.08)" },
        yaxis: { title: "Gain (dB)", gridcolor: "rgba(238,242,248,0.08)" },
        yaxis2: { title: "Phase (°)", overlaying: "y", side: "right", showgrid: false },
        legend: { orientation: "h", y: 1.12 },
        shapes,
      }, { responsive: true, displaylogo: false });
      return;
    }

    // Offline Canvas fallback
    const canvas = document.createElement("canvas");
    canvas.className = "fallback-canvas";
    const info = document.createElement("div");
    info.className = "mono";
    info.style.cssText = "font-size:12px;color:#38BDF8;margin-top:6px";
    container.replaceChildren(canvas, info);
    if (!f.length) return;

    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth || 640, H = 310;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
    const pad = { l: 54, r: 16, t: 14, b: 26 }, pw = W - pad.l - pad.r, h1 = 122, h2 = 122, gap = 20;
    const logMin = Math.log10(f[0] || 1), logMax = Math.log10(f[f.length - 1] || 1e9);
    const gMin = Math.min(-40, Math.floor(Math.min(...g) / 20) * 20), gMax = Math.max(20, Math.ceil(Math.max(...g) / 20) * 20);
    const pMin = Math.min(-190, Math.floor(Math.min(...p) / 45) * 45), pMax = Math.max(10, Math.ceil(Math.max(...p) / 45) * 45);
    const xOf = fv => pad.l + ((Math.log10(fv) - logMin) / (logMax - logMin)) * pw;
    const y1Of = db => pad.t + ((gMax - db) / (gMax - gMin)) * h1;
    const y2Of = ph => pad.t + h1 + gap + ((pMax - ph) / (pMax - pMin)) * h2;

    ctx.strokeStyle = "rgba(148,163,184,0.16)"; ctx.lineWidth = 0.8; ctx.font = "11px JetBrains Mono, monospace";
    for (let dec = Math.ceil(logMin); dec <= Math.floor(logMax); dec++) {
      const x = xOf(10 ** dec);
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + h1); ctx.moveTo(x, pad.t + h1 + gap); ctx.lineTo(x, pad.t + h1 + gap + h2); ctx.stroke();
      ctx.fillStyle = "#9AA5B8"; ctx.textAlign = "center"; ctx.fillText(eng(10 ** dec, "Hz").replace(" ", ""), x, H - 6);
    }
    ctx.strokeStyle = "#38BDF8"; ctx.lineWidth = 2.3; ctx.beginPath();
    f.forEach((fv, i) => i === 0 ? ctx.moveTo(xOf(fv), y1Of(g[i])) : ctx.lineTo(xOf(fv), y1Of(g[i]))); ctx.stroke();
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 2.3; ctx.beginPath();
    f.forEach((fv, i) => i === 0 ? ctx.moveTo(xOf(fv), y2Of(p[i])) : ctx.lineTo(xOf(fv), y2Of(p[i]))); ctx.stroke();
    info.textContent = `DC Gain: ${m.dc_gain_db?.toFixed(1) ?? "n/a"} dB | BW: ${eng(m.gbw_hz, "Hz")} | PM: ${m.pm_deg?.toFixed(1) ?? "n/a"}°`;
  }

  function renderTransient(container, data) {
    const t = data.tran_t_ns || [], vin = data.tran_vin || [], vout = data.tran_vout || [], m = data.metrics || {};
    const xLabel = data.tran_xlabel || "Time (ns)";
    const vinName = data.tran_vin_label || "Vin";
    const voutName = data.tran_vout_label || "Vout";
    if (hasPlotly()) {
      const div = document.createElement("div");
      div.className = "plot-div";
      container.replaceChildren(div);
      window.Plotly.newPlot(div, [
        { x: t, y: vin, name: vinName, type: "scatter", mode: "lines", line: { color: "#F59E0B", width: 2, dash: "dash" } },
        { x: t, y: vout, name: voutName, type: "scatter", mode: "lines", line: { color: "#38BDF8", width: 2.6 } },
      ], {
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(9,11,16,0.85)",
        font: { color: "#EEF2F8", family: "JetBrains Mono, monospace", size: 11 },
        margin: { l: 54, r: 22, t: 28, b: 42 },
        xaxis: { title: xLabel, gridcolor: "rgba(238,242,248,0.08)" },
        yaxis: { title: "Voltage (V)", gridcolor: "rgba(238,242,248,0.08)" },
        legend: { orientation: "h", y: 1.12 },
      }, { responsive: true, displaylogo: false });
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.className = "fallback-canvas";
    const info = document.createElement("div");
    info.className = "mono";
    info.style.cssText = "font-size:12px;color:#38BDF8;margin-top:6px";
    container.replaceChildren(canvas, info);
    if (!t.length) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth || 640, H = 310;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
    const pad = { l: 54, r: 16, t: 14, b: 26 }, pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const tMax = t[t.length - 1] || 1, vMin = Math.min(...vin, ...vout) - 0.08, vMax = Math.max(...vin, ...vout) + 0.08;
    const xOf = tv => pad.l + (tv / tMax) * pw, yOf = vv => pad.t + ((vMax - vv) / (vMax - vMin)) * ph;
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]); ctx.beginPath();
    t.forEach((tv, i) => i === 0 ? ctx.moveTo(xOf(tv), yOf(vin[i])) : ctx.lineTo(xOf(tv), yOf(vin[i]))); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "#38BDF8"; ctx.lineWidth = 2.4; ctx.beginPath();
    t.forEach((tv, i) => i === 0 ? ctx.moveTo(xOf(tv), yOf(vout[i])) : ctx.lineTo(xOf(tv), yOf(vout[i]))); ctx.stroke();
    info.textContent = (m.slew_v_us > 0.01)
      ? `${xLabel} | Slew Rate: ${m.slew_v_us.toFixed(1)} V/µs | 2% Settling: ${(m.settling_ns || 0).toFixed(1)} ns`
      : `${xLabel} | ${vinName} vs ${voutName}`;
  }

  function renderDashboardPerf(container, historyList) {
    if (!historyList.length) {
      container.replaceChildren(Object.assign(document.createElement("p"), {
        style: "color:#94A3B8;font-size:13px;margin:24px 0;text-align:center",
        textContent: "Run circuit designs in AI Design Studio to populate real simulation performance trends.",
      }));
      return;
    }
    const recent = historyList.slice(0, 8).reverse();
    const labels = recent.map((h, i) => `#${i + 1} ${h.data.spec.topology.slice(0, 10)}`);
    const gains = recent.map(h => Number(h.data.result.metrics.dc_gain_db.toFixed(1)));
    const pms = recent.map(h => Number(h.data.result.metrics.pm_deg.toFixed(1)));
    if (hasPlotly()) {
      const div = document.createElement("div");
      div.style.height = "230px";
      container.replaceChildren(div);
      window.Plotly.newPlot(div, [
        { x: labels, y: gains, name: "Gain (dB)", type: "bar", marker: { color: "#38BDF8" } },
        { x: labels, y: pms, name: "Phase Margin (°)", type: "bar", marker: { color: "#F59E0B" } },
      ], {
        barmode: "group",
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(9,11,16,0.85)",
        font: { color: "#EEF2F8", family: "JetBrains Mono, monospace", size: 11 },
        margin: { l: 44, r: 16, t: 18, b: 44 },
        yaxis: { gridcolor: "rgba(238,242,248,0.08)" },
        legend: { orientation: "h", y: 1.18 },
      }, { responsive: true, displaylogo: false });
    } else {
      container.replaceChildren(Object.assign(document.createElement("p"), {
        className: "mono", style: "color:#38BDF8;font-size:12.5px",
        textContent: recent.map((h, i) => `${labels[i]}: Gain=${gains[i]}dB, PM=${pms[i]}°`).join("  |  "),
      }));
    }
  }

  function renderPoleZero(container, d) {
    const m = d.result.metrics || {};
    const rtype = d.result.response_type || (d.sizing?.small?.response_type) || "amplifier";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 640 230");
    svg.style.cssText = "width:100%;height:auto;display:block;background:#090B10;border-radius:10px";
    const el = (tag, attrs, txt) => {
      const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
      if (txt !== undefined) n.textContent = txt;
      return n;
    };
    const xAxis = 420;
    svg.append(el("line", { x1: 30, y1: 115, x2: 610, y2: 115, stroke: "rgba(238,242,248,0.16)", "stroke-width": 1.4 }));
    svg.append(el("line", { x1: xAxis, y1: 18, x2: xAxis, y2: 212, stroke: "#EEF2F8", "stroke-width": 1.6 }));
    svg.append(el("text", { x: xAxis + 8, y: 28, "font-size": 11, fill: "#9AA5B8", "font-family": "JetBrains Mono, monospace" }, "jω"));
    svg.append(el("text", { x: 40, y: 30, "font-size": 11, fill: "#34D399", "font-family": "JetBrains Mono, monospace" }, "LHP (Stable)"));
    svg.append(el("text", { x: 470, y: 30, "font-size": 11, fill: "#F87171", "font-family": "JetBrains Mono, monospace" }, "RHP (Unstable)"));
    if (rtype === "resistive") {
      svg.append(el("text", { x: 225, y: 102, "text-anchor": "middle", "font-size": 12.5, fill: "#38BDF8", "font-family": "JetBrains Mono, monospace" }, "Purely Resistive Network (Thevenin / Divider)"));
      svg.append(el("text", { x: 225, y: 136, "text-anchor": "middle", "font-size": 11, fill: "#9AA5B8", "font-family": "JetBrains Mono, monospace" }, "No finite poles or zeros — flat magnitude & 0° phase"));
      container.replaceChildren(svg);
      return;
    }
    const mapX = (hz, rhp = false) => {
      const l = Math.max(1, Math.min(10, Math.log10(Math.max(10, hz))));
      return rhp ? xAxis + (l / 10) * 150 : xAxis - (l / 10) * 350;
    };
    const crossAt = (cx, cy, col, lbl, sub, dyLbl = -16, dySub = 24) => {
      svg.append(el("line", { x1: cx - 7, y1: cy - 7, x2: cx + 7, y2: cy + 7, stroke: col, "stroke-width": 2.4 }));
      svg.append(el("line", { x1: cx - 7, y1: cy + 7, x2: cx + 7, y2: cy - 7, stroke: col, "stroke-width": 2.4 }));
      svg.append(el("text", { x: cx, y: cy + dyLbl, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: col, "font-family": "JetBrains Mono, monospace" }, lbl));
      svg.append(el("text", { x: cx, y: cy + dySub, "text-anchor": "middle", "font-size": 10, fill: "#9AA5B8", "font-family": "JetBrains Mono, monospace" }, sub));
    };
    const x1 = m.p1_hz ? mapX(m.p1_hz) : null;
    const x2 = m.p2_hz ? mapX(m.p2_hz) : null;
    const closePoles = x1 !== null && x2 !== null && Math.abs(x1 - x2) < 42;
    if (closePoles) {
      // Draw as complex conjugate / double pole pair so labels never collide
      crossAt(x1, 78, "#38BDF8", "p1", eng(m.p1_hz, "Hz"), -14, 22);
      crossAt(x2, 152, "#F59E0B", "p2", eng(m.p2_hz, "Hz"), -14, 22);
      svg.append(el("line", { x1: x1, y1: 78, x2: x2, y2: 152, stroke: "rgba(56,189,248,0.28)", "stroke-dasharray": "4 3" }));
    } else {
      if (x1 !== null) crossAt(x1, 115, "#38BDF8", "p1", eng(m.p1_hz, "Hz"), -16, 25);
      if (x2 !== null) crossAt(x2, 115, "#F59E0B", "p2", eng(m.p2_hz, "Hz"), -16, 25);
    }
    if (m.z_no_rz_hz) {
      const zx = mapX(m.z_no_rz_hz, true);
      svg.append(el("circle", { cx: zx, cy: 115, r: 7, fill: "none", stroke: "#F87171", "stroke-width": 2, "stroke-dasharray": "3 2" }));
      svg.append(el("text", { x: zx, y: 146, "text-anchor": "middle", "font-size": 10, fill: "#F87171", "font-family": "JetBrains Mono, monospace" }, `RHP z (${eng(m.z_no_rz_hz, "Hz")})`));
      svg.append(el("text", { x: zx, y: 162, "text-anchor": "middle", "font-size": 10.5, fill: "#34D399" }, "Canceled by Rz"));
    }
    container.replaceChildren(svg);
  }

  function renderPolar(container, data) {
    const f = data.freq || [], g = data.gain_db || [], p = data.phase_deg || [];
    if (!f.length || !g.length || !p.length) return;
    // Convert gain (dB) -> linear magnitude, normalize if very large for clean polar display
    const mags = g.map(db => Math.pow(10, db / 20));
    const maxMag = Math.max(...mags, 1e-9);
    const scaleNorm = maxMag > 20;
    const rVals = scaleNorm ? mags.map(v => v / maxMag) : mags;
    const rLabel = scaleNorm ? `|H(jω)| (normalized to ${maxMag.toExponential(2)} V/V)` : "|H(jω)| (V/V)";
    if (hasPlotly()) {
      const div = document.createElement("div");
      div.className = "plot-div";
      container.replaceChildren(div);
      window.Plotly.newPlot(div, [
        {
          type: "scatterpolar",
          mode: "lines",
          r: rVals,
          theta: p.map(deg => ((deg % 360) + 360) % 360),
          name: rLabel,
          line: { color: "#38BDF8", width: 2.5 },
          text: f.map((fv, i) => `f=${eng(fv, "Hz")}<br>|H|=${g[i].toFixed(1)} dB<br>∠H=${p[i].toFixed(1)}°`),
          hoverinfo: "text",
        },
        {
          type: "scatterpolar",
          mode: "markers",
          r: [rVals[0]],
          theta: [((p[0] % 360) + 360) % 360],
          name: "Low-f start",
          marker: { color: "#34D399", size: 8 },
        },
      ], {
        paper_bgcolor: "rgba(0,0,0,0)",
        font: { color: "#EEF2F8", family: "JetBrains Mono, monospace", size: 11 },
        margin: { l: 42, r: 42, t: 36, b: 36 },
        polar: {
          bgcolor: "rgba(9,11,16,0.85)",
          radialaxis: { gridcolor: "rgba(238,242,248,0.12)", color: "#9AA5B8", tickfont: { size: 10 } },
          angularaxis: { gridcolor: "rgba(238,242,248,0.12)", color: "#9AA5B8", direction: "counterclockwise" },
        },
        legend: { orientation: "h", y: 1.12 },
      }, { responsive: true, displaylogo: false });
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.className = "fallback-canvas";
    container.replaceChildren(canvas);
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth || 640, H = 310;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.38;
    const rMax = Math.max(...rVals, 1e-6);
    ctx.strokeStyle = "rgba(238,242,248,0.14)"; ctx.lineWidth = 1;
    [0.33, 0.66, 1.0].forEach(k => { ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, Math.PI * 2); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.strokeStyle = "#38BDF8"; ctx.lineWidth = 2.3; ctx.beginPath();
    rVals.forEach((rv, i) => {
      const th = (p[i] * Math.PI) / 180;
      const x = cx + (rv / rMax) * R * Math.cos(th);
      const y = cy - (rv / rMax) * R * Math.sin(th);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function renderMcHist(container, samples, label, unit) {
    if (!samples || !samples.length) return;
    const min = Math.min(...samples), max = Math.max(...samples), bins = 8, span = Math.max(0.1, max - min);
    const counts = Array(bins).fill(0);
    samples.forEach(v => counts[Math.min(bins - 1, Math.floor(((v - min) / span) * bins))]++);
    const maxC = Math.max(...counts, 1);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 300 135");
    svg.style.cssText = "width:100%;height:auto;background:#090B10;border:1px solid rgba(238,242,248,0.08);border-radius:10px";
    const el = (tag, attrs, txt) => {
      const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
      if (txt !== undefined) n.textContent = txt;
      return n;
    };
    svg.append(el("text", { x: 10, y: 18, "font-size": 11, "font-weight": 700, fill: "#EEF2F8" }, `${label} (${samples.length} MC runs)`));
    counts.forEach((c, i) => {
      const bh = (c / maxC) * 74, x = 16 + i * 34, y = 104 - bh;
      svg.append(el("rect", { x, y, width: 26, height: bh, rx: 3, fill: "#38BDF8", opacity: 0.85 }));
      svg.append(el("text", { x: x + 13, y: Math.max(30, y - 3), "text-anchor": "middle", "font-size": 9.5, fill: "#9AA5B8", "font-family": "JetBrains Mono, monospace" }, String(c)));
    });
    svg.append(el("text", { x: 16, y: 124, "font-size": 9.5, fill: "#9AA5B8", "font-family": "JetBrains Mono, monospace" }, `${min.toFixed(1)}${unit}`));
    svg.append(el("text", { x: 282, y: 124, "text-anchor": "end", "font-size": 9.5, fill: "#9AA5B8", "font-family": "JetBrains Mono, monospace" }, `${max.toFixed(1)}${unit}`));
    container.replaceChildren(svg);
  }

  window.CM_CHARTS = { renderBode, renderTransient, renderDashboardPerf, renderPoleZero, renderPolar, renderMcHist };
})();
