(function () {
  const svgEl = (tag, attrs = {}, text = null) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
    if (text !== null) n.textContent = text;
    return n;
  };

  const eng = (v, u) => {
    if (v === null || v === undefined || !isFinite(v)) return "n/a";
    if (v === 0) return ("0 " + u).trim();
    const p = [[1e9,"G"],[1e6,"M"],[1e3,"k"],[1,""],[1e-3,"m"],[1e-6,"µ"],[1e-9,"n"],[1e-12,"p"],[1e-15,"f"]];
    for (const [s, x] of p) if (Math.abs(v) >= s) return `${+(v / s).toPrecision(3)} ${x}${u}`.trim();
    return `${v.toPrecision(3)} ${u}`.trim();
  };

  function buildUniversalSvg(d, selectedId, onSelect) {
    const ud = d.sizing.universal_design;
    const comps = ud.components || [];
    const colX = [90, 235, 380, 525, 665];
    const rowY = [98, 200, 302];
    const vddY = 38, gndY = 362;
    const svg = svgEl("svg", { viewBox: "0 0 760 400", class: "sch-svg", role: "img", "aria-label": ud.title });
    const gRoot = svgEl("g", { class: "pan-zoom-group" });
    svg.append(gRoot);

    const wire = (x1, y1, x2, y2, col = "#94A3B8", cls = "") =>
      gRoot.append(svgEl("line", { x1, y1, x2, y2, stroke: col, "stroke-width": 1.8, class: cls }));
    const dot = (x, y, col = "#00D9FF") => gRoot.append(svgEl("circle", { cx: x, cy: y, r: 3.3, fill: col }));

    wire(36, vddY, 724, vddY, "#EF4444");
    gRoot.append(svgEl("text", { x: 40, y: 26, fill: "#EF4444", "font-size": 11.5, "font-family": "JetBrains Mono, monospace", "font-weight": 700 }, `VDD / VCC = ${ud.vdd.toFixed(2)} V`));
    gRoot.append(svgEl("text", { x: 380, y: 26, fill: "#F1F5F9", "font-size": 13, "font-family": "Space Grotesk, sans-serif", "font-weight": 700, "text-anchor": "middle" }, ud.title));
    wire(36, gndY, 724, gndY, "#64748B");
    gRoot.append(svgEl("text", { x: 40, y: 382, fill: "#94A3B8", "font-size": 11.5, "font-family": "JetBrains Mono, monospace", "font-weight": 700 }, "GND (0 V) — Click any component to inspect"));

    (ud.wires || []).forEach(([c1, r1, c2, r2]) => {
      const x1 = colX[Math.min(4, Math.max(0, c1))], y1 = rowY[Math.min(2, Math.max(0, r1))];
      const x2 = colX[Math.min(4, Math.max(0, c2))], y2 = rowY[Math.min(2, Math.max(0, r2))];
      const isSig = r1 === 1 && r2 === 1;
      wire(x1, y1, x2, y2, isSig ? "#00D9FF" : "#94A3B8", isSig ? "signal-flow" : "");
      if (isSig) {
        const pulse = svgEl("circle", { r: 3.2, fill: "#00D9FF", opacity: 0.9 });
        const anim = svgEl("animateMotion", { dur: "1.8s", repeatCount: "indefinite", path: `M ${x1} ${y1} L ${x2} ${y2}` });
        pulse.append(anim);
        gRoot.append(pulse);
      }
      dot(x1, y1); dot(x2, y2);
    });

    comps.forEach(c => {
      const cx = colX[Math.min(4, Math.max(0, c.col))], cy = rowY[Math.min(2, Math.max(0, c.row))];
      const na = (c.net_a || "").toLowerCase(), nb = (c.net_b || "").toLowerCase();
      if (c.row === 0 && (na === "vdd" || na === "vcc" || nb === "vdd" || nb === "vcc")) wire(cx, vddY, cx, cy - 22, "#EF4444");
      if (c.row === 2 && (nb === "0" || nb === "gnd" || na === "0" || na === "gnd")) wire(cx, cy + 22, cx, gndY, "#64748B");
      if (c.kind === "vsource") wire(cx, cy + 22, cx, gndY, "#64748B");

      const g = svgEl("g", { class: "mos-hit", tabindex: "0", role: "button", "aria-label": `Inspect ${c.id}` });
      const isSel = selectedId === c.id;
      g.append(svgEl("rect", {
        x: cx - 50, y: cy - 30, width: 100, height: 60, rx: 8, class: "hit-bg",
        fill: isSel ? "rgba(0,217,255,0.16)" : "rgba(16,24,43,0.9)",
        stroke: isSel ? "#00D9FF" : "rgba(148,163,184,0.28)", "stroke-width": isSel ? 2 : 1,
      }));
      const sym = (tag, attrs) => g.append(svgEl(tag, attrs));
      const sw = (x1, y1, x2, y2, col = "#F1F5F9") => sym("line", { x1, y1, x2, y2, stroke: col, "stroke-width": 2, "stroke-linecap": "round" });

      if (c.kind === "resistor") {
        if (c.orientation === "H") {
          sw(cx - 28, cy, cx - 18, cy);
          sym("polyline", { points: `${cx-18},${cy} ${cx-14},${cy-8} ${cx-7},${cy+8} ${cx},${cy-8} ${cx+7},${cy+8} ${cx+14},${cy-8} ${cx+18},${cy}`, fill: "none", stroke: "#F59E0B", "stroke-width": 2 });
          sw(cx + 18, cy, cx + 28, cy);
        } else {
          sw(cx, cy - 24, cx, cy - 16);
          sym("polyline", { points: `${cx},${cy-16} ${cx-7},${cy-12} ${cx+7},${cy-6} ${cx-7},${cy} ${cx+7},${cy+6} ${cx-7},${cy+12} ${cx},${cy+16}`, fill: "none", stroke: "#F59E0B", "stroke-width": 2 });
          sw(cx, cy + 16, cx, cy + 24);
        }
      } else if (c.kind === "capacitor") {
        if (c.orientation === "H") {
          sw(cx - 26, cy, cx - 4, cy); sw(cx - 4, cy - 12, cx - 4, cy + 12, "#00D9FF");
          sw(cx + 4, cy - 12, cx + 4, cy + 12, "#00D9FF"); sw(cx + 4, cy, cx + 26, cy);
        } else {
          sw(cx, cy - 24, cx, cy - 4); sw(cx - 12, cy - 4, cx + 12, cy - 4, "#00D9FF");
          sw(cx - 12, cy + 4, cx + 12, cy + 4, "#00D9FF"); sw(cx, cy + 4, cx, cy + 24);
        }
      } else if (c.kind === "inductor") {
        sw(cx - 26, cy, cx - 18, cy);
        sym("path", { d: `M ${cx-18} ${cy} Q ${cx-13} ${cy-12} ${cx-9} ${cy} Q ${cx-4} ${cy-12} ${cx} ${cy} Q ${cx+5} ${cy-12} ${cx+9} ${cy} Q ${cx+14} ${cy-12} ${cx+18} ${cy}`, fill: "none", stroke: "#8B5CF6", "stroke-width": 2 });
        sw(cx + 18, cy, cx + 26, cy);
      } else if (c.kind === "opamp") {
        sym("polygon", { points: `${cx-22},${cy-20} ${cx-22},${cy+20} ${cx+22},${cy}`, fill: "#10182B", stroke: "#00D9FF", "stroke-width": 2 });
        sym("text", { x: cx - 16, y: cy - 6, "font-size": 11, fill: "#10B981", "font-weight": 700 }, "+");
        sym("text", { x: cx - 16, y: cy + 12, "font-size": 12, fill: "#EF4444", "font-weight": 700 }, "−");
      } else if (c.kind === "npn" || c.kind === "pnp") {
        sym("circle", { cx: cx + 2, cy, r: 16, fill: "none", stroke: "#00D9FF", "stroke-width": 1.6 });
        sw(cx - 4, cy - 10, cx - 4, cy + 10); sw(cx - 18, cy, cx - 4, cy);
        sw(cx - 4, cy - 5, cx + 10, cy - 15); sw(cx - 4, cy + 5, cx + 10, cy + 15);
        sw(cx + 10, cy - 15, cx + 10, cy - 24); sw(cx + 10, cy + 15, cx + 10, cy + 24);
      } else if (c.kind === "nmos" || c.kind === "pmos") {
        sw(cx, cy - 14, cx, cy + 14, "#3B82F6"); sw(cx - 6, cy - 12, cx - 6, cy + 12); sw(cx - 18, cy, cx - 6, cy);
        sw(cx, cy - 10, cx + 12, cy - 10); sw(cx, cy + 10, cx + 12, cy + 10);
        sw(cx + 12, cy - 10, cx + 12, cy - 22); sw(cx + 12, cy + 10, cx + 12, cy + 22);
        if (c.kind === "pmos") sym("circle", { cx: cx - 10, cy, r: 3, fill: "#080D1A", stroke: "#F1F5F9", "stroke-width": 1.5 });
      } else if (c.kind === "diode") {
        sw(cx - 22, cy, cx - 8, cy);
        sym("polygon", { points: `${cx-8},${cy-10} ${cx-8},${cy+10} ${cx+8},${cy}`, fill: "rgba(245,158,11,0.2)", stroke: "#F59E0B", "stroke-width": 1.8 });
        sw(cx + 8, cy - 10, cx + 8, cy + 10, "#F59E0B"); sw(cx + 8, cy, cx + 22, cy);
      } else {
        sym("circle", { cx, cy, r: 15, fill: "#10182B", stroke: "#10B981", "stroke-width": 1.8 });
        sym("text", { x: cx, y: cy + 4, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#10B981" }, c.kind === "isource" ? "↓" : "~");
      }

      g.append(svgEl("text", { x: cx, y: cy - 18, "text-anchor": "middle", "font-size": 10.5, "font-weight": 700, "font-family": "JetBrains Mono, monospace", fill: "#00D9FF" }, c.id));
      g.append(svgEl("text", { x: cx, y: cy + 26, "text-anchor": "middle", "font-size": 10, "font-weight": 600, "font-family": "JetBrains Mono, monospace", fill: "#F1F5F9" }, c.value_str.slice(0, 16)));
      g.onclick = () => onSelect(c.id);
      g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(c.id); } };
      gRoot.append(g);
    });
    return { svg, gRoot };
  }

  function buildCmosSvg(d, selectedId, onSelect) {
    const topo = d.spec.topology, dev = d.sizing.devices, m = d.sizing.metrics;
    const svg = svgEl("svg", { viewBox: "0 0 760 400", class: "sch-svg", role: "img", "aria-label": `${topo} schematic` });
    const gRoot = svgEl("g", { class: "pan-zoom-group" });
    svg.append(gRoot);

    const wire = (x1, y1, x2, y2, col = "#94A3B8", cls = "") =>
      gRoot.append(svgEl("line", { x1, y1, x2, y2, stroke: col, "stroke-width": 1.8, class: cls }));
    const nodeDot = (x, y, col = "#00D9FF") => gRoot.append(svgEl("circle", { cx: x, cy: y, r: 3.2, fill: col }));
    const txt = (x, y, str, opts = {}, parent = gRoot) => parent.append(svgEl("text", {
      x, y, fill: opts.color || "#F1F5F9", "font-size": opts.size || 11.5,
      "font-family": opts.mono ? "JetBrains Mono, monospace" : "Inter, sans-serif",
      "font-weight": opts.bold ? "700" : "500", "text-anchor": opts.anchor || "start",
    }, str));

    const mos = (name, cx, cy, isPmos, flip = false) => {
      const x = dev[name]; if (!x) return;
      const g = svgEl("g", { class: "mos-hit", tabindex: "0", role: "button", "aria-label": `Inspect ${name}` });
      const isSel = selectedId === name, hitX = flip ? cx - 95 : cx - 22;
      g.append(svgEl("rect", {
        x: hitX, y: cy - 26, width: 118, height: 54, rx: 6, class: "hit-bg",
        fill: isSel ? "rgba(0,217,255,0.16)" : "transparent",
        stroke: isSel ? "#00D9FF" : "transparent", "stroke-width": 1.5,
      }));
      const dir = flip ? -1 : 1;
      const l = (x1, y1, x2, y2, col = "#F1F5F9") => g.append(svgEl("line", { x1, y1, x2, y2, stroke: col, "stroke-width": 1.8 }));
      l(cx, cy - 16, cx, cy + 16, "#3B82F6"); l(cx - 6 * dir, cy - 14, cx - 6 * dir, cy + 14); l(cx - 6 * dir, cy, cx - 20 * dir, cy);
      l(cx, cy - 12, cx + 14 * dir, cy - 12); l(cx, cy + 12, cx + 14 * dir, cy + 12);
      l(cx + 14 * dir, cy - 12, cx + 14 * dir, cy - 24); l(cx + 14 * dir, cy + 12, cx + 14 * dir, cy + 24);
      if (isPmos) g.append(svgEl("circle", { cx: cx - 10 * dir, cy, r: 3, fill: "#070B16", stroke: "#F1F5F9", "stroke-width": 1.5 }));
      const lx = flip ? cx - 26 : cx + 22, anch = flip ? "end" : "start";
      txt(lx, cy - 5, `${name} (${isPmos ? "P" : "N"})`, { bold: true, size: 11.5, anchor: anch, color: "#00D9FF" }, g);
      txt(lx, cy + 9, `${(x.w * 1e6).toFixed(1)}/${(x.l * 1e6).toFixed(2)} µm`, { mono: true, size: 10.5, anchor: anch }, g);
      txt(lx, cy + 22, `Id=${eng(x.id, "A")}`, { mono: true, size: 10, anchor: anch, color: "#94A3B8" }, g);
      g.onclick = () => onSelect(name);
      g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(name); } };
      gRoot.append(g);
    };

    wire(40, 34, 720, 34, "#EF4444");
    txt(44, 24, `VDD = ${d.spec.vdd.toFixed(2)} V`, { bold: true, mono: true, color: "#EF4444" });
    wire(40, 366, 720, 366, "#64748B");
    txt(44, 384, "GND (0 V) — Click any MOSFET to inspect · Drag to pan · Scroll to zoom", { bold: true, mono: true, color: "#94A3B8" });

    if (topo === "two_stage_opamp") {
      txt(380, 24, "CMOS Two-Stage Miller Op-Amp (Rz Zero-Nulling)", { bold: true, size: 13, anchor: "middle" });
      mos("M8", 110, 290, false, false); wire(124, 314, 124, 366); wire(124, 266, 124, 34);
      txt(130, 145, `Iref = ${eng(dev.M8.id, "A")}`, { mono: true, size: 10.5, color: "#F59E0B" });
      wire(90, 290, 90, 266); wire(90, 266, 124, 266); nodeDot(124, 266); wire(90, 290, 240, 290); nodeDot(90, 290);
      mos("M5", 260, 290, false, false); wire(274, 314, 274, 366); wire(274, 266, 274, 232); wire(220, 232, 340, 232); nodeDot(274, 232);
      mos("M1", 206, 195, false, true); mos("M2", 326, 195, false, false);
      wire(192, 219, 192, 232); wire(192, 232, 220, 232); wire(340, 219, 340, 232);
      txt(226, 198, "IN+", { bold: true, color: "#3B82F6", anchor: "end" }); txt(306, 198, "IN-", { bold: true, color: "#3B82F6" });
      mos("M3", 206, 92, true, true); mos("M4", 326, 92, true, false);
      wire(192, 34, 192, 68); wire(340, 34, 340, 68); wire(192, 116, 192, 171); wire(340, 116, 340, 171);
      wire(226, 92, 306, 92); wire(192, 130, 226, 130); wire(226, 130, 226, 92); nodeDot(192, 130);
      mos("M6", 565, 102, true, false); mos("M7", 565, 290, false, false);
      wire(579, 34, 579, 78); wire(579, 126, 579, 266); wire(579, 314, 579, 366);
      wire(274, 290, 545, 290); nodeDot(274, 290);
      wire(340, 148, 545, 148, "#00D9FF", "signal-flow"); wire(545, 148, 545, 102); nodeDot(340, 148);
      wire(435, 148, 435, 195); nodeDot(435, 148);
      gRoot.append(svgEl("rect", { x: 444, y: 185, width: 34, height: 18, rx: 3, fill: "rgba(245,158,11,0.16)", stroke: "#F59E0B", "stroke-width": 1.6 }));
      txt(461, 179, `Rz=${eng(m.rz_ohm, "Ω")}`, { mono: true, size: 10, anchor: "middle", color: "#F59E0B" });
      wire(435, 195, 444, 195); wire(478, 195, 502, 195);
      wire(502, 183, 502, 207, "#3B82F6"); wire(510, 183, 510, 207, "#3B82F6");
      txt(506, 175, `Cc=${eng(m.cc_f, "F")}`, { mono: true, size: 10, anchor: "middle", color: "#3B82F6" });
      wire(510, 195, 579, 195); nodeDot(579, 195);
      wire(579, 195, 685, 195, "#10B981", "signal-flow"); txt(690, 192, "VOUT", { bold: true, color: "#10B981" });
      const pDot = svgEl("circle", { r: 3.5, fill: "#00D9FF" });
      pDot.append(svgEl("animateMotion", { dur: "2.2s", repeatCount: "indefinite", path: "M 340 148 L 545 148 M 579 195 L 685 195" }));
      gRoot.append(pDot);
      wire(662, 195, 662, 262); nodeDot(662, 195);
      wire(648, 262, 676, 262, "#3B82F6"); wire(648, 270, 676, 270, "#3B82F6");
      wire(662, 270, 662, 366); txt(662, 292, `CL=${eng(d.spec.cl_f, "F")}`, { mono: true, size: 10.5, anchor: "middle", color: "#3B82F6" });
    } else if (topo === "folded_cascode_ota") {
      txt(380, 24, "Folded-Cascode CMOS OTA (M1-M12)", { bold: true, size: 13, anchor: "middle" });
      mos("M3", 170, 295, false, false); wire(184, 319, 184, 366); wire(184, 271, 184, 242); wire(130, 242, 238, 242); nodeDot(184, 242);
      mos("M1", 116, 202, false, true); mos("M2", 224, 202, false, false); wire(102, 226, 102, 242); wire(238, 226, 238, 242);
      txt(136, 205, "IN+", { bold: true, color: "#3B82F6", anchor: "end" }); txt(204, 205, "IN-", { bold: true, color: "#3B82F6" });
      mos("M4", 360, 82, true, false); mos("M5", 520, 82, true, false); wire(374, 34, 374, 58); wire(534, 34, 534, 58);
      wire(102, 178, 102, 122); wire(102, 122, 374, 122, "#00D9FF", "signal-flow"); nodeDot(374, 122);
      wire(238, 178, 238, 134); wire(238, 134, 534, 134, "#00D9FF", "signal-flow"); nodeDot(534, 134);
      mos("M6", 360, 165, true, false); mos("M7", 520, 165, true, false); wire(374, 106, 374, 141); wire(534, 106, 534, 141);
      mos("M8", 360, 245, false, false); mos("M9", 520, 245, false, false); wire(374, 189, 374, 221); wire(534, 189, 534, 221);
      mos("M10", 360, 315, false, false); mos("M11", 520, 315, false, false);
      wire(374, 269, 374, 291); wire(534, 269, 534, 291); wire(374, 339, 374, 366); wire(534, 339, 534, 366);
      wire(534, 204, 670, 204, "#10B981", "signal-flow"); nodeDot(534, 204, "#10B981"); txt(676, 208, "VOUT", { bold: true, color: "#10B981" });
      wire(640, 204, 640, 264); nodeDot(640, 204); wire(626, 264, 654, 264, "#3B82F6"); wire(626, 272, 654, 272, "#3B82F6"); wire(640, 272, 640, 366);
      txt(640, 294, `CL=${eng(d.spec.cl_f, "F")}`, { mono: true, size: 10.5, anchor: "middle", color: "#3B82F6" });
    } else if (topo === "common_source_amp") {
      txt(380, 24, "Common-Source Amplifier with Active PMOS Load", { bold: true, size: 13, anchor: "middle" });
      mos("M3", 200, 105, true, false); wire(214, 34, 214, 81); wire(214, 129, 214, 245);
      txt(222, 235, `Iref=${eng(dev.M3.id, "A")}`, { mono: true, color: "#F59E0B" });
      wire(180, 105, 180, 145); wire(180, 145, 214, 145); nodeDot(214, 145); wire(180, 105, 380, 105);
      mos("M2", 400, 105, true, false); mos("M1", 400, 280, false, false);
      wire(414, 34, 414, 81); wire(414, 129, 414, 256); wire(414, 304, 414, 366);
      txt(376, 284, "VIN", { bold: true, color: "#3B82F6", anchor: "end" });
      wire(414, 195, 595, 195, "#10B981", "signal-flow"); nodeDot(414, 195, "#10B981"); txt(602, 199, "VOUT", { bold: true, color: "#10B981" });
      wire(560, 195, 560, 262); nodeDot(560, 195); wire(546, 262, 574, 262, "#3B82F6"); wire(546, 270, 574, 270, "#3B82F6"); wire(560, 270, 560, 366);
      txt(560, 294, `CL=${eng(d.spec.cl_f, "F")}`, { mono: true, size: 10.5, anchor: "middle", color: "#3B82F6" });
    } else {
      txt(380, 24, "Cascode NMOS Current Mirror (M1-M4)", { bold: true, size: 13, anchor: "middle" });
      mos("M3", 230, 150, false, false); mos("M1", 230, 285, false, false);
      mos("M4", 490, 150, false, false); mos("M2", 490, 285, false, false);
      wire(244, 34, 244, 126); txt(252, 72, `Iin=${eng(dev.M1.id, "A")}`, { mono: true, color: "#F59E0B" });
      wire(244, 174, 244, 261); wire(244, 309, 244, 366); wire(504, 174, 504, 261); wire(504, 309, 504, 366);
      wire(504, 126, 504, 70, "#10B981", "signal-flow"); txt(512, 75, `IOUT=${eng(dev.M2.id, "A")}`, { bold: true, mono: true, color: "#10B981" });
      wire(210, 150, 470, 150); txt(198, 154, "Vbias", { mono: true, anchor: "end", color: "#3B82F6" });
      wire(210, 285, 470, 285); wire(210, 285, 210, 100); wire(210, 100, 244, 100); nodeDot(244, 100);
    }
    return { svg, gRoot };
  }

  function mountInteractiveCanvas(stageEl, d, selectedId, onSelect) {
    const view = { scale: 1, tx: 0, ty: 0 };
    const { svg, gRoot } = (d.sizing.universal && d.sizing.universal_design)
      ? buildUniversalSvg(d, selectedId, onSelect)
      : buildCmosSvg(d, selectedId, onSelect);

    const applyTransform = () => {
      gRoot.setAttribute("transform", `translate(${view.tx},${view.ty}) scale(${view.scale})`);
    };
    stageEl.replaceChildren(svg);

    let dragging = false, sx = 0, sy = 0;
    stageEl.onmousedown = e => {
      if (e.target.closest(".mos-hit")) return;
      dragging = true; sx = e.clientX - view.tx; sy = e.clientY - view.ty;
    };
    window.addEventListener("mousemove", e => {
      if (!dragging) return;
      view.tx = e.clientX - sx; view.ty = e.clientY - sy;
      applyTransform();
    });
    window.addEventListener("mouseup", () => { dragging = false; });
    stageEl.onwheel = e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      view.scale = Math.max(0.55, Math.min(2.6, view.scale * factor));
      applyTransform();
    };

    return {
      zoomIn: () => { view.scale = Math.min(2.6, view.scale * 1.18); applyTransform(); },
      zoomOut: () => { view.scale = Math.max(0.55, view.scale / 1.18); applyTransform(); },
      reset: () => { view.scale = 1; view.tx = 0; view.ty = 0; applyTransform(); },
    };
  }

  window.CM_SCHEMATICS = { mountInteractiveCanvas };
})();
