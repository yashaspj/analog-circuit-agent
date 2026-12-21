(function () {
  const HIST_KEY = "circuitmind_history_v5";
  const PREF_KEY = "circuitmind_prefs_v1";

  const NAV_ITEMS = [
    { group: "Core", id: "dashboard", label: "Dashboard", icon: "M3 13h8V3H3v10zm10 8h8V11h-8v10zM3 21h8v-6H3v6zm10-10h8V3h-8v8z" },
    { group: "Core", id: "studio", label: "AI Design Studio", icon: "M12 2l2.4 7.2H22l-6 4.4 2.3 7.2L12 16.4 5.7 20.8 8 13.6 2 9.2h7.6z" },
    { group: "Synthesis", id: "identification", label: "Circuit Identification", icon: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18" },
    { group: "Synthesis", id: "requirements", label: "Requirement Analyzer", icon: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" },
    { group: "Synthesis", id: "workspace", label: "Circuit Generator", icon: "M18 20V10M12 20V4M6 20v-6" },
    { group: "Synthesis", id: "pcb3d", label: "3D PCB Visualizer", icon: "M12 2l9 5v10l-9 5-9-5V7l9-5zm0 20V12m9-5l-9 5-9-5" },
    { group: "Synthesis", id: "explorer", label: "Circuit Explorer", icon: "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 6a4 4 0 1 1-4 4 4 4 0 0 1 4-4z" },
    { group: "Verification", id: "calculator", label: "Parameter Calculator", icon: "M4 2h16v20H4zM8 6h8M8 10h2M14 10h2M8 14h2M14 14h2M8 18h8" },
    { group: "Verification", id: "simulation", label: "Simulation Laboratory", icon: "M2 12h4l3-7 4 14 3-7h6" },
    { group: "Verification", id: "optimization", label: "AI Optimization", icon: "M13 2L3 14h9l-1 8 10-12h-9l1-8z" },
    { group: "Verification", id: "performance", label: "Performance Center", icon: "M22 12h-4l-3 9L9 3l-3 9H2" },
    { group: "Intelligence", id: "monitor", label: "Agent Monitor", icon: "M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83" },
    { group: "Intelligence", id: "comparison", label: "Design Comparison", icon: "M18 3v18M6 3v18M12 8l-4 4 4 4M12 8l4 4-4 4" },
    { group: "Intelligence", id: "knowledge", label: "Knowledge Center", icon: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5z" },
    { group: "System", id: "history", label: "Design History", icon: "M12 8v4l3 3m6-3a9 9 0 1 1-9-9 9 9 0 0 1 9 9z" },
    { group: "System", id: "settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-2.1a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.78 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.73 0-1.25.4-1.51 1z" },
  ];

  const CATEGORIES = [
    { id: "auto", label: "Auto-Detect (Any)" },
    { id: "two_stage_opamp", label: "CMOS Two-Stage Op-Amp" },
    { id: "folded_cascode_ota", label: "Folded-Cascode OTA" },
    { id: "common_source_amp", label: "Common-Source Amp" },
    { id: "current_mirror", label: "Cascode Current Mirror" },
    { id: "universal", label: "Universal Circuit AI" },
  ];

  const EXAMPLES = [
    { label: "CMOS Two-Stage Op-Amp", topo: "two_stage_opamp", prompt: "Two-stage CMOS op-amp, 70 dB gain, 10 MHz unity-gain bandwidth, 10 V/us slew rate, 2 pF load, 1.8 V supply, power under 1 mW" },
    { label: "Natural Language (AI)", topo: "auto", prompt: "Design a low-power CMOS two-stage op-amp for a portable ECG sensor, around 70 dB gain, 10 MHz bandwidth, 1.8 V supply, keep power under 1 mW" },
    { label: "Sky130 130nm Op-Amp", topo: "two_stage_opamp", prompt: "Two-stage op-amp in sky130 130nm, 72 dB gain, 15 MHz GBW, 12 V/us slew rate, 2 pF load, 1.8 V supply, power under 1 mW" },
    { label: "Sallen-Key Active Filter", topo: "universal", prompt: "Design a 2nd-order Butterworth Sallen-Key active low-pass filter with 10 kHz cutoff frequency" },
    { label: "BJT Common-Emitter Amp", topo: "universal", prompt: "Design an NPN BJT common-emitter amplifier with 20 dB gain and 12 V supply" },
    { label: "Wien Bridge Oscillator", topo: "universal", prompt: "Design a Wien bridge oscillator at 10 kHz with 5 V supply" },
    { label: "Folded-Cascode OTA", topo: "folded_cascode_ota", prompt: "Folded-cascode OTA, 70 dB gain, 20 MHz GBW, 15 V/us slew rate, 2 pF load, 1.8 V supply, power under 1.5 mW" },
    { label: "Tight-Power Optimization", topo: "two_stage_opamp", prompt: "Two-stage op-amp, 65 dB gain, 10 MHz unity-gain bandwidth, 10 V/us slew rate, 2 pF load, 1.8 V supply, power under 40 uW" },
  ];

  const AGENT_STAGES = [
    { key: "parse", title: "Requirement Extraction", role: "Parses natural language into SI design targets" },
    { key: "topology", title: "Circuit Identification", role: "Maps prompt to CMOS or Universal synthesizer" },
    { key: "size", title: "Component Selection & Sizing", role: "Sizes MOSFET W/L, passives, or universal parts" },
    { key: "netlist", title: "Circuit Design (SPICE)", role: "Generates Level-1 / generic SPICE netlist" },
    { key: "simulate", title: "Simulation & Calculation", role: "Evaluates AC, Transient, PVT corners & MC yield" },
    { key: "verify", title: "Validation", role: "Checks every target against simulated outputs" },
    { key: "refine", title: "AI Optimization", role: "Refines internal work targets if checks miss" },
    { key: "report", title: "Engineering Synthesis", role: "Produces rationale and interactive telemetry" },
  ];

  const state = {
    view: "dashboard",
    prompt: EXAMPLES[0].prompt,
    selectedTopo: "auto",
    overridesEnabled: false,
    overrides: { process: "generic180", dc_gain_db: 70, gbw_mhz: 10, slew_v_us: 10, cl_pf: 2, vdd: 1.8, pmax_mw: 1.0, pm_deg: 60 },
    running: false,
    activeNode: null,
    agentStats: {},
    log: [],
    error: null,
    design: null,
    arena: null,
    selectedComp: null,
    wsMode: "2d",
    pcbStyle: "pcb",
    simTab: "bode",
    compareIds: [],
    benchmark: null,
    benchRunning: false,
    topologies: {},
    health: { status: "ok", ngspice: false, llm: "checking", topologies: 5 },
    prefs: { reducedMotion: false, defaultProcess: "generic180" },
  };

  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || "null");
    if (p) state.prefs = { ...state.prefs, ...p };
  } catch {}
  document.body.classList.toggle("reduced-motion", Boolean(state.prefs.reducedMotion));

  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    kids.forEach(k => { if (k !== null && k !== undefined) n.append(k); });
    return n;
  };
  const svgIcon = pathD => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", pathD);
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    s.append(p);
    return s;
  };
  const eng = (v, u) => {
    if (v === null || v === undefined || !isFinite(v)) return "n/a";
    if (v === 0) return ("0 " + u).trim();
    const p = [[1e9,"G"],[1e6,"M"],[1e3,"k"],[1,""],[1e-3,"m"],[1e-6,"µ"],[1e-9,"n"],[1e-12,"p"],[1e-15,"f"]];
    for (const [s, x] of p) if (Math.abs(v) >= s) return `${+(v / s).toPrecision(3)} ${x}${u}`.trim();
    return `${v.toPrecision(3)} ${u}`.trim();
  };
  const UNIT = {
    "dB": v => `${Number(v).toFixed(1)} dB`,
    "dBΩ": v => `${Number(v).toFixed(1)} dBΩ`,
    "Hz": v => eng(Number(v), "Hz"),
    "V/µs": v => `${Number(v).toFixed(1)} V/µs`,
    "°": v => `${Number(v).toFixed(1)}°`,
    "W": v => eng(Number(v), "W"),
    "str": v => String(v),
  };

  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch { return []; }
  }
  function saveHistory(prompt, d) {
    const list = getHistory();
    list.unshift({ id: Date.now(), ts: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), prompt, data: d });
    localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 20)));
  }

  function isReducedMotion() {
    return Boolean(state.prefs.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function motionAnimate(target, keyframes, opts = {}) {
    if (!target || isReducedMotion()) return null;
    try {
      const M = window.Motion;
      if (M && typeof M.animate === "function") return M.animate(target, keyframes, opts);
      const arr = Array.isArray(target) ? target : (target instanceof NodeList ? Array.from(target) : [target]);
      const durMs = Math.round((opts.duration || 0.32) * 1000);
      arr.forEach((n, idx) => {
        if (n && n.animate) n.animate(keyframes, { duration: durMs, delay: idx * 35, fill: "both", easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
      });
    } catch {}
    return null;
  }

  function toast(msg, kind = "ok", title = null) {
    const isErr = kind === "err";
    const t = el("div", { className: `toast ${kind}` },
      el("div", { className: "toast-ico", textContent: isErr ? "!" : "✓" }),
      el("div", { className: "toast-body" },
        el("div", { className: "toast-title", textContent: title || (isErr ? "Attention Needed" : "Synthesis Update") }),
        el("div", { className: "toast-msg", textContent: msg })
      ),
      el("button", { className: "toast-close", type: "button", ariaLabel: "Dismiss", textContent: "×", onclick: () => closeToast() }),
      el("div", { className: "toast-bar" })
    );
    const bar = t.querySelector(".toast-bar");
    let closed = false;
    const closeToast = () => {
      if (closed) return;
      closed = true;
      if (!isReducedMotion() && window.Motion) {
        const anim = window.Motion.animate(t, { opacity: [1, 0], x: [0, 24] }, { duration: 0.2 });
        Promise.resolve(anim.finished).finally(() => t.remove());
      } else {
        t.remove();
      }
    };
    $("toastStack").append(t);
    motionAnimate(t, { opacity: [0, 1], x: [28, 0], scale: [0.95, 1] }, {
      duration: 0.32,
      easing: [0.16, 1, 0.3, 1],
    });
    if (bar && !isReducedMotion()) {
      motionAnimate(bar, { transform: ["scaleX(1)", "scaleX(0)"] }, { duration: 3.8, easing: "linear" });
    }
    setTimeout(closeToast, 3800);
  }

  function downloadFile(filename, content, mime = "text/plain") {
    const b = new Blob([content], { type: mime }), u = URL.createObjectURL(b);
    const a = document.createElement("a"); a.href = u; a.download = filename; a.click();
    URL.revokeObjectURL(u);
  }
  function exportBomCsv(d) {
    if (!d) return;
    const isUniv = Boolean(d.sizing?.universal);
    const rows = [["Designator", "Type", "Value/Size", "Role_or_State", "Current"]];
    Object.entries(d.sizing?.devices || {}).forEach(([id, dev]) => {
      rows.push([
        id,
        dev.type || "-",
        isUniv ? (dev.value_str || "-") : `W=${(dev.w * 1e6).toFixed(2)}um / L=${(dev.l * 1e6).toFixed(2)}um`,
        isUniv ? (dev.role || "-") : (dev.region || "SAT"),
        isUniv ? (dev.current_str || "-") : eng(dev.id, "A"),
      ]);
    });
    const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadFile(`circuitmind_bom_${(d.spec?.topology || "circuit").replace(/\W+/g, "_")}.csv`, csv, "text/csv");
    toast("Bill of Materials (CSV) exported.", "ok");
  }
  function exportLtspiceAsc(d) {
    if (!d) return;
    const isUniv = Boolean(d.sizing?.universal);
    const lines = ["Version 4", "SHEET 1 1200 760", `TEXT 48 40 Left 2 !* CIRCUITMIND AI · ${d.spec?.topology || "circuit"}`];
    Object.entries(d.sizing?.devices || {}).forEach(([id, dev], idx) => {
      const x = 144 + (idx % 4) * 208, y = 144 + Math.floor(idx / 4) * 192;
      const k = (dev.type || "nmos").toLowerCase();
      const sym = k === "pmos" ? "pmos" : (k === "resistor" ? "res" : (k === "capacitor" ? "cap" : (k === "inductor" ? "ind" : (k === "npn" ? "npn" : "nmos"))));
      const val = isUniv ? (dev.value_str || id) : `W=${(dev.w * 1e6).toFixed(2)}u L=${(dev.l * 1e6).toFixed(2)}u`;
      lines.push(`SYMBOL ${sym} ${x} ${y} R0`, `SYMATTR InstName ${id}`, `SYMATTR Value ${val}`);
    });
    const safeNet = (d.netlist || "").split("\n").filter(l => !l.trim().startsWith(".end") && !l.trim().startsWith("*")).slice(0, 14).join("\\n");
    if (safeNet) lines.push(`TEXT 48 640 Left 2 !${safeNet}`);
    downloadFile(`circuitmind_${(d.spec?.topology || "circuit").replace(/\W+/g, "_")}.asc`, lines.join("\n") + "\n", "text/plain");
    toast("LTspice schematic (.asc) exported.", "ok");
  }
  function _uuid4() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }
  function _buildKicadSch(d) {
    const isUniv = Boolean(d.sizing?.universal);
    const title = (d.sizing?.universal_design?.title || d.spec?.topology || "circuit").replace(/"/g, "'");
    const rootUuid = _uuid4();
    const usedLibs = new Set();
    const wires = [];
    const labels = [];
    const symBlocks = Object.entries(d.sizing?.devices || {}).map(([id, dev], idx) => {
      const x = 63.5 + (idx % 4) * 45.72, y = 66.04 + Math.floor(idx / 4) * 35.56;
      const val = isUniv ? (dev.value_str || id) : `W=${(dev.w * 1e6).toFixed(2)}u L=${(dev.l * 1e6).toFixed(2)}u`;
      const t = (dev.type || "").toLowerCase();
      const is3 = t.includes("pmos") || t.includes("nmos") || t.includes("npn") || t.includes("pnp");
      const lib = t.includes("pmos") ? "Device:Q_PMOS_GSD" : (t.includes("nmos") ? "Device:Q_NMOS_GSD" : (t === "capacitor" ? "Device:C" : (t === "opamp" ? "Amplifier_Operational:LM358" : "Device:R")));
      const fp = is3 ? "Package_TO_SOT_SMD:SOT-23" : (t === "capacitor" ? "Capacitor_SMD:C_0805_2012Metric" : (t === "opamp" ? "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm" : "Resistor_SMD:R_0805_2012Metric"));
      usedLibs.add(lib);
      wires.push(`  (wire (pts (xy ${(x - 5.08).toFixed(2)} ${y.toFixed(2)}) (xy ${(x - 10.16).toFixed(2)} ${y.toFixed(2)})) (stroke (width 0) (type default) (color 0 0 0 0)) (uuid ${_uuid4()}))`);
      wires.push(`  (wire (pts (xy ${(x + 5.08).toFixed(2)} ${y.toFixed(2)}) (xy ${(x + 10.16).toFixed(2)} ${y.toFixed(2)})) (stroke (width 0) (type default) (color 0 0 0 0)) (uuid ${_uuid4()}))`);
      labels.push(`  (label "N_${id}_A" (at ${(x - 10.16).toFixed(2)} ${y.toFixed(2)} 0) (effects (font (size 1.27 1.27)) (justify right bottom)) (uuid ${_uuid4()}))`);
      labels.push(`  (label "N_${id}_B" (at ${(x + 10.16).toFixed(2)} ${y.toFixed(2)} 0) (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid ${_uuid4()}))`);
      const pinUuids = is3
        ? `    (pin "1" (uuid ${_uuid4()}))\n    (pin "2" (uuid ${_uuid4()}))\n    (pin "3" (uuid ${_uuid4()}))`
        : `    (pin "1" (uuid ${_uuid4()}))\n    (pin "2" (uuid ${_uuid4()}))`;
      return [
        `  (symbol (lib_id "${lib}") (at ${x.toFixed(2)} ${y.toFixed(2)} 0) (unit 1) (in_bom yes) (on_board yes) (uuid ${_uuid4()})`,
        `    (property "Reference" "${id}" (id 0) (at ${x.toFixed(2)} ${(y - 5.08).toFixed(2)} 0) (effects (font (size 1.27 1.27))))`,
        `    (property "Value" "${String(val).replace(/"/g, "'")}" (id 1) (at ${x.toFixed(2)} ${(y + 5.08).toFixed(2)} 0) (effects (font (size 1.27 1.27))))`,
        `    (property "Footprint" "${fp}" (id 2) (at ${x.toFixed(2)} ${y.toFixed(2)} 0) (effects (font (size 1.27 1.27)) hide))`,
        `    (property "Datasheet" "~" (id 3) (at ${x.toFixed(2)} ${y.toFixed(2)} 0) (effects (font (size 1.27 1.27)) hide))`,
        pinUuids,
        `  )`,
      ].join("\n");
    });
    const libDefs = [...usedLibs].map(lib => {
      const short = lib.split(":")[1];
      const is3 = short.startsWith("Q_");
      const pins = is3
        ? `(pin passive line (at -5.08 0 0) (length 2.54) (name "G" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27))))) (pin passive line (at 5.08 0 180) (length 2.54) (name "D" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27))))) (pin passive line (at 0 -5.08 90) (length 2.54) (name "S" (effects (font (size 1.27 1.27)))) (number "3" (effects (font (size 1.27 1.27)))))`
        : `(pin passive line (at -5.08 0 0) (length 2.54) (name "1" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27))))) (pin passive line (at 5.08 0 180) (length 2.54) (name "2" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27)))))`;
      return (
        `    (symbol "${lib}" (in_bom yes) (on_board yes)\n` +
        `      (property "Reference" "U" (id 0) (at 0 3.81 0) (effects (font (size 1.27 1.27))))\n` +
        `      (property "Value" "${short}" (id 1) (at 0 -3.81 0) (effects (font (size 1.27 1.27))))\n` +
        `      (property "Footprint" "" (id 2) (at 0 0 0) (effects (font (size 1.27 1.27)) hide))\n` +
        `      (property "Datasheet" "" (id 3) (at 0 0 0) (effects (font (size 1.27 1.27)) hide))\n` +
        `      (symbol "${short}_0_1" (rectangle (start -2.54 2.54) (end 2.54 -2.54) (stroke (width 0.254) (type default) (color 0 0 0 0)) (fill (type background))))\n` +
        `      (symbol "${short}_1_1" ${pins})\n` +
        `    )`
      );
    }).join("\n");
    return [
      `(kicad_sch (version 20211123) (generator eeschema)`,
      `  (uuid ${rootUuid})`,
      `  (paper "A4")`,
      `  (title_block (title "${title}") (comment 1 "CIRCUITMIND AI · VDD=${d.spec?.vdd ?? 1.8}V"))`,
      `  (lib_symbols\n${libDefs}\n  )`,
      wires.join("\n"),
      labels.join("\n"),
      symBlocks.join("\n"),
      `  (sheet_instances (path "/" (page "1")))`,
      `)`,
    ].join("\n") + "\n";
  }
  function _buildKicadPcb(d) {
    const isUniv = Boolean(d.sizing?.universal);
    const title = (d.sizing?.universal_design?.title || d.spec?.topology || "circuit").replace(/"/g, "'");
    const entries = Object.entries(d.sizing?.devices || {});
    const footprints = entries.map(([id, dev], idx) => {
      const x = (102 + (idx % 4) * 24).toFixed(2), y = (82 + Math.floor(idx / 4) * 24).toFixed(2);
      const val = isUniv ? (dev.value_str || id) : `W=${(dev.w * 1e6).toFixed(1)}u/L=${(dev.l * 1e6).toFixed(2)}u`;
      const t = (dev.type || "").toLowerCase();
      const is3Pin = t.includes("nmos") || t.includes("pmos") || t.includes("npn") || t.includes("pnp");
      const fpLib = is3Pin ? "Package_TO_SOT_SMD:SOT-23" : (t === "capacitor" ? "Capacitor_SMD:C_0805_2012Metric" : "Resistor_SMD:R_0805_2012Metric");
      const pads = is3Pin
        ? `    (pad "1" smd rect (at -0.95 1.1) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 1 "VDD"))\n    (pad "2" smd rect (at 0.95 1.1) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 3 "SIG"))\n    (pad "3" smd rect (at 0 -1.1) (size 0.9 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 2 "GND"))`
        : `    (pad "1" smd rect (at -1.0 0) (size 1.0 1.2) (layers "F.Cu" "F.Paste" "F.Mask") (net 3 "SIG"))\n    (pad "2" smd rect (at 1.0 0) (size 1.0 1.2) (layers "F.Cu" "F.Paste" "F.Mask") (net 2 "GND"))`;
      const outline = [
        `    (fp_line (start -1.8 -1.8) (end 1.8 -1.8) (layer "F.SilkS") (width 0.12) (tstamp ${_uuid4()}))`,
        `    (fp_line (start 1.8 -1.8) (end 1.8 1.8) (layer "F.SilkS") (width 0.12) (tstamp ${_uuid4()}))`,
        `    (fp_line (start 1.8 1.8) (end -1.8 1.8) (layer "F.SilkS") (width 0.12) (tstamp ${_uuid4()}))`,
        `    (fp_line (start -1.8 1.8) (end -1.8 -1.8) (layer "F.SilkS") (width 0.12) (tstamp ${_uuid4()}))`,
      ].join("\n");
      return [
        `  (footprint "${fpLib}" (layer "F.Cu") (tedit 0) (tstamp ${_uuid4()}) (at ${x} ${y})`,
        `    (fp_text reference "${id}" (at 0 -2.6) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))) (tstamp ${_uuid4()}))`,
        `    (fp_text value "${String(val).replace(/"/g, "'")}" (at 0 2.6) (layer "F.Fab") (effects (font (size 0.9 0.9) (thickness 0.15))) (tstamp ${_uuid4()}))`,
        outline,
        pads,
        `  )`,
      ].join("\n");
    });
    const traces = entries.slice(0, -1).map((_, idx) => {
      const x1 = 102 + (idx % 4) * 24, y1 = 82 + Math.floor(idx / 4) * 24;
      const x2 = 102 + ((idx + 1) % 4) * 24, y2 = 82 + Math.floor((idx + 1) / 4) * 24;
      return `  (segment (start ${x1} ${y1}) (end ${x2} ${y2}) (width 0.3) (layer "F.Cu") (net 3) (tstamp ${_uuid4()}))`;
    });
    const edgeCuts = [
      `  (gr_line (start 86 66) (end 192 66) (layer "Edge.Cuts") (width 0.15) (tstamp ${_uuid4()}))`,
      `  (gr_line (start 192 66) (end 192 138) (layer "Edge.Cuts") (width 0.15) (tstamp ${_uuid4()}))`,
      `  (gr_line (start 192 138) (end 86 138) (layer "Edge.Cuts") (width 0.15) (tstamp ${_uuid4()}))`,
      `  (gr_line (start 86 138) (end 86 66) (layer "Edge.Cuts") (width 0.15) (tstamp ${_uuid4()}))`,
    ].join("\n");
    return [
      `(kicad_pcb (version 20211014) (generator pcbnew)`,
      `  (general (thickness 1.6))`,
      `  (paper "A4")`,
      `  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (32 "B.Adhes" user "B.Adhesive") (33 "F.Adhes" user "F.Adhesive") (34 "B.Paste" user) (35 "F.Paste" user) (36 "B.SilkS" user "B.Silkscreen") (37 "F.SilkS" user "F.Silkscreen") (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user) (46 "B.CrtYd" user "B.Courtyard") (47 "F.CrtYd" user "F.Courtyard") (48 "B.Fab" user) (49 "F.Fab" user))`,
      `  (setup (pad_to_mask_clearance 0))`,
      `  (net 0 "") (net 1 "VDD") (net 2 "GND") (net 3 "SIG")`,
      edgeCuts,
      `  (gr_text "CIRCUITMIND AI · ${title}" (at 139 71) (layer "F.SilkS") (effects (font (size 1.6 1.6) (thickness 0.25))) (tstamp ${_uuid4()}))`,
      footprints.join("\n"),
      traces.join("\n"),
      `)`,
    ].join("\n") + "\n";
  }
  function _makeZipBlob(entries) {
    const enc = new TextEncoder(), crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[i] = c >>> 0;
    }
    const crc32 = bytes => {
      let c = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const locals = [], centrals = [];
    let offset = 0;
    entries.forEach(([name, text]) => {
      const nb = enc.encode(name), db = enc.encode(text), crc = crc32(db);
      const lh = new ArrayBuffer(30 + nb.length), lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, db.length, true); lv.setUint32(22, db.length, true);
      lv.setUint16(26, nb.length, true);
      new Uint8Array(lh, 30).set(nb);
      locals.push(new Uint8Array(lh), db);

      const ch = new ArrayBuffer(46 + nb.length), cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, db.length, true); cv.setUint32(24, db.length, true);
      cv.setUint16(28, nb.length, true); cv.setUint32(42, offset, true);
      new Uint8Array(ch, 46).set(nb);
      centrals.push(new Uint8Array(ch));
      offset += lh.byteLength + db.length;
    });
    const cdSize = centrals.reduce((a, b) => a + b.length, 0);
    const eocd = new ArrayBuffer(22), ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    return new Blob([...locals, ...centrals, new Uint8Array(eocd)], { type: "application/zip" });
  }
  function exportKicadSch(d) {
    if (!d) return;
    downloadFile(`circuitmind_${(d.spec?.topology || "circuit").replace(/\W+/g, "_")}.kicad_sch`, _buildKicadSch(d), "text/plain");
    toast("Exported .kicad_sch — open in Schematic Editor (or use KiCad Project .zip for .kicad_pro).", "ok");
  }
  function exportKicadPcb(d) {
    if (!d) return;
    downloadFile(`circuitmind_${(d.spec?.topology || "circuit").replace(/\W+/g, "_")}.kicad_pcb`, _buildKicadPcb(d), "text/plain");
    toast("Exported .kicad_pcb — open in KiCad PCB Editor.", "ok");
  }
  function exportKicadProjectZip(d) {
    if (!d) return;
    const base = `circuitmind_${(d.spec?.topology || "circuit").replace(/\W+/g, "_")}`;
    const proJson = JSON.stringify({
      meta: { filename: `${base}.kicad_pro`, version: 1 },
      board: { design_settings: { rules: {} } },
      schematic: { legacy_lib_dir: "" },
    }, null, 2) + "\n";
    const blob = _makeZipBlob([
      [`${base}/${base}.kicad_pro`, proJson],
      [`${base}/${base}.kicad_sch`, _buildKicadSch(d)],
      [`${base}/${base}.kicad_pcb`, _buildKicadPcb(d)],
    ]);
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = `${base}_kicad.zip`; a.click(); URL.revokeObjectURL(u);
    toast(`Exported ${base}_kicad.zip — extract and open ${base}.kicad_pro in KiCad!`, "ok");
  }
  async function copySpice(d) {
    if (!d?.netlist) { toast("No SPICE netlist available.", "err"); return; }
    try {
      await navigator.clipboard.writeText(d.netlist);
      toast("SPICE netlist copied to clipboard.", "ok");
    } catch {
      downloadFile("circuitmind_netlist.cir", d.netlist, "text/plain");
      toast("Downloaded SPICE netlist (.cir).", "ok");
    }
  }

  function openCmdPalette() {
    const modal = $("cmdModal"), inp = $("cmdInput"), listEl = $("cmdList");
    if (!modal || !inp || !listEl) return;
    modal.classList.add("open");
    inp.value = "";
    const actions = [
      ...NAV_ITEMS.map(n => ({ group: "Navigate", label: `Go to ${n.label}`, run: () => { state.view = n.id; renderSidebar(true); renderView(); } })),
      ...[
        ["2D Schematic", "2d"], ["Whole 3D Circuit", "3d_circuit"], ["3D PCB View", "3d"],
        ["Realistic 3D Model View", "model"], ["Split 2D + 3D View", "split"],
      ].map(([lbl, m]) => ({
        group: "3D / View",
        label: `Switch Workspace → ${lbl}`,
        run: () => { state.wsMode = m; state.view = state.design ? "workspace" : "pcb3d"; if (!state.design && m !== "2d") state.pcbStyle = m === "3d_circuit" ? "circuit" : (m === "model" ? "model" : "pcb"); renderSidebar(true); renderView(); },
      })),
      ...EXAMPLES.map(ex => ({ group: "Generate", label: `Synthesize: ${ex.label}`, run: () => executeDesign(ex.prompt, ex.topo) })),
    ];
    const renderList = q => {
      const term = (q || "").trim().toLowerCase();
      const filtered = term ? actions.filter(a => a.label.toLowerCase().includes(term) || a.group.toLowerCase().includes(term)) : actions.slice(0, 12);
      listEl.replaceChildren(...filtered.map(a =>
        el("button", {
          type: "button", className: "cmd-item",
          onclick: () => { modal.classList.remove("open"); a.run(); },
        }, el("span", { textContent: a.label }), el("span", { className: "badge info", textContent: a.group }))
      ));
    };
    inp.oninput = () => renderList(inp.value);
    modal.onclick = e => { if (e.target === modal) modal.classList.remove("open"); };
    renderList("");
    setTimeout(() => inp.focus(), 30);
  }

  function confirmDialog(title, msg, onConfirm) {
    $("confirmTitle").textContent = title;
    $("confirmMsg").textContent = msg;
    $("confirmModal").classList.add("open");
    $("confirmCancel").onclick = () => $("confirmModal").classList.remove("open");
    $("confirmOk").onclick = () => { $("confirmModal").classList.remove("open"); onConfirm(); };
  }

  function animateCounter(node, endVal, suffix = "") {
    if (!isFinite(endVal) || endVal === 0 || isReducedMotion()) {
      node.textContent = `${endVal}${suffix}`;
      return;
    }
    node.textContent = `0${suffix}`;
    const t0 = performance.now(), dur = 450;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur);
      const val = Math.round(endVal * (1 - Math.pow(1 - p, 3)));
      node.textContent = `${val}${suffix}`;
      if (p < 1) requestAnimationFrame(step); else node.textContent = `${endVal}${suffix}`;
    };
    requestAnimationFrame(step);
  }

  // Subtle PCB / Silicon trace background animation
  function initBgParticles() {
    const c = $("bgParticles");
    if (!c || state.prefs.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = c.getContext("2d");
    const resize = () => { c.width = window.innerWidth; c.height = window.innerHeight; };
    resize(); window.addEventListener("resize", resize);
    const pulses = Array.from({ length: 16 }, (_, i) => ({
      horiz: i % 2 === 0,
      pos: Math.random() * 1400,
      lane: (Math.floor(Math.random() * 18) + 1) * 72,
      speed: 0.7 + Math.random() * 0.85,
      color: i % 3 === 0 ? "139,92,246" : "0,217,255",
    }));
    const frame = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      pulses.forEach(p => {
        if (p.horiz) {
          p.pos = (p.pos + p.speed) % (c.width + 120);
          const y = p.lane % c.height;
          const grad = ctx.createLinearGradient(p.pos - 80, y, p.pos, y);
          grad.addColorStop(0, `rgba(${p.color}, 0)`);
          grad.addColorStop(1, `rgba(${p.color}, 0.55)`);
          ctx.strokeStyle = grad; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(p.pos - 80, y); ctx.lineTo(p.pos, y); ctx.stroke();
          ctx.fillStyle = `rgba(${p.color}, 0.9)`;
          ctx.beginPath(); ctx.arc(p.pos, y, 2, 0, Math.PI * 2); ctx.fill();
        } else {
          p.pos = (p.pos + p.speed) % (c.height + 120);
          const x = p.lane % c.width;
          const grad = ctx.createLinearGradient(x, p.pos - 80, x, p.pos);
          grad.addColorStop(0, `rgba(${p.color}, 0)`);
          grad.addColorStop(1, `rgba(${p.color}, 0.50)`);
          ctx.strokeStyle = grad; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(x, p.pos - 80); ctx.lineTo(x, p.pos); ctx.stroke();
          ctx.fillStyle = `rgba(${p.color}, 0.85)`;
          ctx.beginPath(); ctx.arc(x, p.pos, 2, 0, Math.PI * 2); ctx.fill();
        }
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // Sidebar & Animated Active Pill
  function renderSidebar(animateSlide = true) {
    let lastGrp = "";
    const nodes = [];
    let activeNodeEl = null;
    NAV_ITEMS.forEach(item => {
      if (item.group !== lastGrp) {
        lastGrp = item.group;
        nodes.push(el("div", { className: "sb-group", textContent: item.group }));
      }
      const isAct = state.view === item.id;
      const btn = el("button", {
        type: "button",
        className: "nav-item" + (isAct ? " active" : ""),
        title: item.label,
        onclick: () => {
          state.view = item.id;
          $("sidebar").classList.remove("mobile-open");
          renderSidebar(true);
          renderView();
        },
      }, svgIcon(item.icon), el("span", { className: "nav-label", textContent: item.label }));
      if (isAct) activeNodeEl = btn;
      nodes.push(btn);
    });
    $("sbNav").replaceChildren(...nodes);
    if (animateSlide && activeNodeEl && !isReducedMotion()) {
      motionAnimate(activeNodeEl, { x: [-5, 0], scale: [0.98, 1] }, {
        duration: 0.25,
        easing: [0.16, 1, 0.3, 1],
      });
    }
    const activeItem = NAV_ITEMS.find(i => i.id === state.view);
    $("tbCrumb").textContent = activeItem ? activeItem.label : "CIRCUITMIND AI";
  }

  $("collapseBtn").onclick = () => $("sidebar").classList.toggle("collapsed");
  $("mobileMenuBtn").onclick = () => $("sidebar").classList.toggle("mobile-open");
  $("quickNewBtn").onclick = () => { state.selectedTopo = "auto"; state.view = "studio"; renderSidebar(true); renderView(); };
  if ($("cmdPaletteBtn")) $("cmdPaletteBtn").onclick = openCmdPalette;
  window.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCmdPalette();
    } else if (e.key === "Escape") {
      if ($("cmdModal")) $("cmdModal").classList.remove("open");
      if ($("confirmModal")) $("confirmModal").classList.remove("open");
    }
  });

  // Design Execution (SSE)
  async function executeDesign(customPrompt = null, customTopo = null) {
    if (state.running) return;
    const prompt = (customPrompt !== null ? customPrompt : state.prompt).trim();
    if (!prompt) { toast("Please describe the circuit you want to design.", "err"); return; }
    state.prompt = prompt;
    const topo = customTopo || state.selectedTopo;
    state.running = true;
    state.error = null;
    state.log = [];
    state.agentStats = {};
    state.activeNode = "parse";
    renderView();

    const overrides = state.overridesEnabled ? {
      process: state.overrides.process,
      dc_gain_db: Number(state.overrides.dc_gain_db),
      gbw_hz: Number(state.overrides.gbw_mhz) * 1e6,
      slew_v_us: Number(state.overrides.slew_v_us),
      cl_f: Number(state.overrides.cl_pf) * 1e-12,
      vdd: Number(state.overrides.vdd),
      pmax_w: Number(state.overrides.pmax_mw) * 1e-3,
      pm_deg: Number(state.overrides.pm_deg),
    } : null;

    try {
      const resp = await fetch("/api/design/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, topology: topo, overrides }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || "Synthesis failed.");
      }
      const reader = resp.body.getReader(), decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const chunk of parts) {
          const line = chunk.split("\n").find(l => l.startsWith("data: "));
          if (!line) continue;
          const msg = JSON.parse(line.slice(6));
          if (msg.type === "step") {
            state.activeNode = msg.node;
            state.log.push(msg.entry);
            state.agentStats[msg.node] = {
              status: "done",
              msg: msg.entry.msg,
              elapsed_ms: msg.elapsed_ms || 0,
              iteration: msg.iteration,
            };
            updateLiveStatusNodes();
          } else if (msg.type === "result") {
            state.design = msg.data;
            state.selectedComp = Object.keys(msg.data.sizing.devices)[0] || null;
            state.running = false;
            state.activeNode = null;
            saveHistory(prompt, msg.data);
            toast(msg.data.passed ? "Circuit synthesized & verified." : "Best-effort circuit synthesized.", msg.data.passed ? "ok" : "err");
            state.view = "workspace";
            renderSidebar();
            renderView();
          } else if (msg.type === "error") {
            throw new Error(msg.detail || "Agent error.");
          }
        }
      }
    } catch (e) {
      state.running = false;
      state.error = e.message;
      if (state.activeNode) state.agentStats[state.activeNode] = { status: "error", msg: e.message, elapsed_ms: 0 };
      toast(e.message, "err");
      renderView();
    }
  }

  function updateLiveStatusNodes() {
    const liveLogEl = document.getElementById("liveLogList");
    if (liveLogEl) {
      liveLogEl.replaceChildren(...state.log.map(l =>
        el("div", { style: "padding:5px 0;border-bottom:1px solid var(--line);font-size:12.5px" },
          el("span", { className: "badge info", style: "margin-right:8px", textContent: l.node.toUpperCase() }),
          l.msg
        )
      ));
    }
    const pipeEl = document.getElementById("liveMonitorPipe");
    if (pipeEl) renderAgentPipelineInto(pipeEl);
    const pct = Math.min(100, Math.round((Object.keys(state.agentStats).length / AGENT_STAGES.length) * 100));
    const ringFg = document.getElementById("studioRingFg");
    if (ringFg) ringFg.setAttribute("stroke-dashoffset", String(2 * Math.PI * 18 * (1 - pct / 100)));
    const stStatus = document.getElementById("studioStageStatus");
    if (stStatus) stStatus.textContent = `Active LangGraph node: ${state.activeNode || "initializing"} · ${pct}%`;
    const stDetail = document.getElementById("studioStageDetail");
    if (stDetail) stDetail.textContent = `Active stage: ${state.activeNode || "initializing"} (${pct}% pipeline progress)`;
  }

  async function executeArena() {
    if (!state.prompt.trim()) { toast("Enter circuit requirements in AI Design Studio first.", "err"); return; }
    toast("Benchmarking candidate topologies in AI Arena…", "ok");
    try {
      const r = await fetch("/api/arena", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: state.prompt }),
      });
      if (!r.ok) throw new Error((await r.json()).detail || "Arena failed.");
      state.arena = await r.json();
      toast(`Arena winner: ${state.arena.winner}`, "ok");
      state.view = "optimization";
      renderSidebar();
      renderView();
    } catch (e) {
      toast(e.message, "err");
    }
  }

  function renderAgentPipelineInto(container) {
    container.replaceChildren(...AGENT_STAGES.map(st => {
      const info = state.agentStats[st.key];
      const isAct = state.running && state.activeNode === st.key;
      const cls = isAct ? "active" : (info ? info.status : "");
      return el("div", { className: `ag-node ${cls}` },
        el("div", { className: "ag-name", textContent: st.title }),
        el("div", { style: "font-size:11.5px;color:var(--muted);margin-bottom:4px", textContent: info ? info.msg.slice(0, 72) : st.role }),
        el("div", { className: "ag-time", textContent: isAct ? "RUNNING…" : (info ? `DONE · ${info.elapsed_ms} ms` : "STANDBY") })
      );
    }));
  }

  function emptyWorkspaceNotice(targetName) {
    return el("div", { className: "card page-enter", style: "text-align:center;padding:44px 20px" },
      el("h3", { style: "margin-bottom:8px", textContent: `No active circuit loaded for ${targetName}` }),
      el("p", { style: "color:var(--muted);max-width:50ch;margin:0 auto 18px", textContent: "Describe any CMOS op-amp, OTA, filter, BJT amplifier, or custom circuit in AI Design Studio to generate live schematics, parameters, and waveforms." }),
      el("button", { className: "btn btn-cyan", type: "button", textContent: "Open AI Design Studio", onclick: () => { state.view = "studio"; renderSidebar(); renderView(); } })
    );
  }

  let cleanup3D = null;

  // ==================== VIEW RENDERERS ====================
  function viewDashboard() {
    const hist = getHistory();
    const completed = hist.filter(h => h.data.passed).length;
    const avgYield = hist.length
      ? Math.round(hist.reduce((a, h) => a + (h.data.result.mc?.yield_pct ?? 100), 0) / hist.length)
      : 0;

    const kpi1 = el("div", { className: "val" }), kpi2 = el("div", { className: "val" }),
          kpi3 = el("div", { className: "val" }), kpi4 = el("div", { className: "val" });
    animateCounter(kpi1, hist.length);
    animateCounter(kpi2, completed);
    animateCounter(kpi3, AGENT_STAGES.length);
    animateCounter(kpi4, avgYield, "%");

    const stage3d = el("div", { className: "hero-3d-stage" });

    const hero = el("div", { className: "hero-3d page-enter" },
      stage3d,
      el("div", { className: "hero-3d-content" },
        el("h1", { textContent: "Analog and CMOS circuit synthesis, verified in 3D" }),
        el("p", { textContent: "Describe an op-amp, OTA, active filter, or amplifier in plain English to generate sized components, SPICE netlists, Bode plots, and interactive 3D hardware views." }),
        el("div", { style: "display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px" },
          el("button", { className: "btn btn-primary", type: "button", textContent: "Open AI Studio", onclick: () => { state.view = "studio"; renderSidebar(true); renderView(); } }),
          el("button", { className: "btn", type: "button", textContent: "Explore 3D circuit", onclick: () => { state.pcbStyle = "circuit"; state.view = "pcb3d"; renderSidebar(true); renderView(); } })
        ),
        el("div", { id: "heroAiStatus", className: "mono", style: "font-size:12px;color:var(--muted)", textContent: `Active model: ${state.health.llm}` })
      )
    );

    const features = [
      ["Universal synthesis", "Generate CMOS stages, Sallen-Key filters, BJT amplifiers, and oscillators from plain English specifications.", "studio"],
      ["CMOS analog sizing", "Allen–Holberg sizing with Rz zero-nulling, gm/ID targeting, FoM, and automatic refinement rounds.", "workspace"],
      ["2D schematic and 3D views", "Inspect interactive IEEE schematics, multi-level 3D circuit wiring, and CAD PCB footprints.", "workspace"],
      ["Parameter calculator", "Four-part breakdown with formulas, verification checks, thermal noise, and analog DRC.", "calculator"],
      ["Simulation laboratory", "Bode and transient step plots, live What-If tuning, PVT corners, and 40-run Monte Carlo.", "simulation"],
      ["Agent monitor and evals", "Live LangGraph node timings and an automated 6-topology benchmark suite.", "monitor"],
    ];
    const featGrid = el("div", { className: "feature-grid page-enter" }, ...features.map(([t, d, target]) =>
      el("div", { className: "card feat-3d", onclick: () => { state.view = target; renderSidebar(true); renderView(); } },
        el("h3", { className: "card-title", style: "margin-bottom:8px", textContent: t }),
        el("p", { style: "color:var(--secondary);font-size:13px;margin:0;line-height:1.55", textContent: d })
      )
    ));

    const kpis = el("div", { className: "kpi-row page-enter" },
      el("div", { className: "kpi-card card-hover stagger-item", style: "--idx:0" }, el("div", { className: "lbl", textContent: "Total Designs" }), kpi1, el("div", { className: "sub", textContent: "Saved in local workspace" })),
      el("div", { className: "kpi-card ok-kpi card-hover stagger-item", style: "--idx:1" }, el("div", { className: "lbl", textContent: "Verified Passing" }), kpi2, el("div", { className: "sub", textContent: "All target specs satisfied" })),
      el("div", { className: "kpi-card ai-kpi card-hover stagger-item", style: "--idx:2" }, el("div", { className: "lbl", textContent: "Active AI Agents" }), kpi3, el("div", { className: "sub", textContent: `${Object.keys(state.topologies).length || 5} topology engines ready` })),
      el("div", { className: "kpi-card card-hover stagger-item", style: "--idx:3" }, el("div", { className: "lbl", textContent: "Avg Monte Carlo Yield" }), kpi4, el("div", { className: "sub", textContent: hist.length ? `${hist.length} simulation sets` : "Run a design to measure" }))
    );

    const perfContainer = el("div", { style: "min-height:220px" });
    const recentList = hist.length
      ? el("div", { style: "display:flex;flex-direction:column;gap:8px" }, ...hist.slice(0, 5).map(h =>
          el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border-radius:9px;background:var(--bg-2);border:1px solid var(--line)" },
            el("div", {},
              el("div", { style: "font-weight:600;font-size:13.5px", textContent: h.data.sizing?.universal_design?.title || h.data.spec.topology }),
              el("div", { className: "mono", style: "font-size:11.5px;color:var(--muted)", textContent: `${h.ts} · Gain ${h.data.result.metrics.dc_gain_db.toFixed(1)} dB · BW ${eng(h.data.result.metrics.gbw_hz, "Hz")}` })
            ),
            el("button", { className: "btn", type: "button", textContent: "Open", onclick: () => { state.design = h.data; state.prompt = h.prompt; state.view = "workspace"; renderSidebar(); renderView(); } })
          )
        ))
      : el("p", { style: "color:var(--muted);font-size:13px", textContent: "No recent designs yet. Click 'Generate Circuit' above to synthesize your first circuit." });

    const grid = el("div", { className: "dash-grid page-enter" },
      el("div", { className: "card" }, el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Performance Overview" }), el("span", { className: "badge info", textContent: "Gain vs Phase Margin" })), perfContainer),
      el("div", { className: "card" }, el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Recent Designs" }), el("span", { className: "badge pass", textContent: `${hist.length} Total` })), recentList)
    );

    requestAnimationFrame(() => {
      if (window.CM_SCENE3D) cleanup3D = window.CM_SCENE3D.mount3DHero(stage3d);
      window.CM_CHARTS.renderDashboardPerf(perfContainer, hist);
    });
    return [hero, featGrid, kpis, grid];
  }

  function viewStudio() {
    const neuralCanvas = el("canvas", { id: "studioNeural" });
    const catRow = el("div", { className: "cat-pills" }, ...CATEGORIES.map(c =>
      el("button", {
        type: "button", className: "pill-btn" + (state.selectedTopo === c.id ? " active" : ""),
        textContent: c.label,
        onclick: () => { state.selectedTopo = c.id; renderView(); },
      })
    ));

    const promptBox = el("textarea", {
      className: "prompt-box", value: state.prompt,
      placeholder: "Describe any circuit: CMOS Two-Stage Op-Amp, Folded-Cascode OTA, Sallen-Key filter, BJT Common-Emitter amp, CMOS inverter, Wien bridge oscillator…",
      oninput: e => {
        state.prompt = e.target.value;
        if (state.selectedTopo !== "auto") {
          state.selectedTopo = "auto";
          catRow.querySelectorAll(".pill-btn").forEach((b, idx) => b.classList.toggle("active", CATEGORIES[idx]?.id === "auto"));
        }
      },
    });

    const exRow = el("div", { className: "ex-pills" }, ...EXAMPLES.map(ex =>
      el("button", {
        type: "button", className: "pill-btn", textContent: ex.label,
        onclick: () => { state.prompt = ex.prompt; state.selectedTopo = ex.topo; renderView(); },
      })
    ));

    let statusBox = null;
    if (state.running) {
      const doneCnt = Object.keys(state.agentStats).length;
      const pct = Math.min(100, Math.round((doneCnt / AGENT_STAGES.length) * 100));
      const rCirc = 2 * Math.PI * 18;
      const svgNS = "http://www.w3.org/2000/svg";
      const ringSvg = document.createElementNS(svgNS, "svg");
      ringSvg.setAttribute("viewBox", "0 0 46 46"); ringSvg.setAttribute("class", "cm-ring-svg");
      const rBg = document.createElementNS(svgNS, "circle");
      rBg.setAttribute("cx", "23"); rBg.setAttribute("cy", "23"); rBg.setAttribute("r", "18"); rBg.setAttribute("class", "cm-ring-bg");
      const rFg = document.createElementNS(svgNS, "circle");
      rFg.setAttribute("id", "studioRingFg");
      rFg.setAttribute("cx", "23"); rFg.setAttribute("cy", "23"); rFg.setAttribute("r", "18"); rFg.setAttribute("class", "cm-ring-fg");
      rFg.setAttribute("stroke-dasharray", String(rCirc));
      rFg.setAttribute("stroke-dashoffset", String(rCirc * (1 - pct / 100)));
      ringSvg.append(rBg, rFg);

      const waveSvg = document.createElementNS(svgNS, "svg");
      waveSvg.setAttribute("viewBox", "0 0 420 34"); waveSvg.setAttribute("class", "cm-wave-svg");
      const wp = document.createElementNS(svgNS, "path");
      wp.setAttribute("class", "cm-wave-path");
      wp.setAttribute("d", "M0 17 H55 L70 6 L85 28 L100 17 H165 L180 4 L195 30 L210 17 H285 L300 8 L315 26 L330 17 H420");
      waveSvg.append(wp);

      const stageDetail = el("div", { id: "studioStageDetail", className: "mono", style: "font-size:12px;color:var(--muted);margin-bottom:8px", textContent: `Active stage: ${state.activeNode || "initializing"} (${pct}% pipeline progress)` });
      const stagePills = el("div", { className: "cm-stage-pills" }, ...AGENT_STAGES.map(st => {
        const info = state.agentStats[st.key];
        const cls = state.activeNode === st.key ? "active" : (info ? "done" : "");
        return el("button", {
          type: "button",
          className: `cm-stage-chip ${cls}`,
          textContent: st.title,
          onclick: () => {
            stageDetail.textContent = info
              ? `${st.title}: ${info.msg} (${info.elapsed_ms} ms)`
              : `${st.title}: ${st.role}`;
          },
        });
      }));

      statusBox = el("div", { className: "cm-loader" },
        el("div", { className: "cm-loader-head" },
          el("div", { className: "cm-loader-ring-wrap" },
            ringSvg,
            el("div", {},
              el("div", { style: "font:600 14px 'Space Grotesk',sans-serif;color:var(--ink)", textContent: "Synthesizing & Verifying Circuit" }),
              el("div", { id: "studioStageStatus", className: "mono", style: "font-size:12px;color:var(--cyan)", textContent: `Active LangGraph node: ${state.activeNode || "initializing"} · ${pct}%` })
            )
          ),
          el("button", { className: "btn", type: "button", textContent: "Open Live Agent Monitor", onclick: () => { state.view = "monitor"; renderSidebar(); renderView(); } })
        ),
        waveSvg,
        stagePills,
        stageDetail,
        el("div", { className: "skeleton", style: "margin-bottom:8px" }),
        el("div", { id: "liveLogList" })
      );
    } else if (state.error) {
      statusBox = el("div", { className: "badge fail", style: "margin-top:12px;padding:8px 12px", textContent: state.error });
    }

    const studio = el("div", { className: "studio-shell page-enter" },
      neuralCanvas,
      el("div", { className: "studio-inner" },
        el("div", { style: "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px" },
          el("div", { style: "display:flex;align-items:center;gap:10px" },
            el("span", { className: "badge ai", textContent: "AI ASSISTANT" }),
            el("h2", { textContent: "AI Circuit Design Studio" })
          ),
          el("span", { className: "mono", style: "font-size:12px;color:var(--muted)", textContent: `LLM: ${state.health.llm}` })
        ),
        el("p", { style: "color:var(--muted);margin:0 0 12px", textContent: "Enter any electronic or CMOS analog specification. The LangGraph multi-agent system extracts requirements, picks or builds the schematic, calculates every parameter, and runs verification." }),
        el("div", { className: "card-sub", style: "margin-bottom:4px", textContent: "Circuit Category" }),
        catRow,
        promptBox,
        el("div", { className: "card-sub", style: "margin-top:10px", textContent: "Example Engineering Prompts" }),
        exRow,
        el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin-top:14px" },
          el("button", { className: "btn btn-cyan", type: "button", disabled: state.running, textContent: state.running ? "Synthesizing…" : "Generate Circuit", onclick: () => executeDesign() }),
          el("button", { className: "btn btn-violet", type: "button", disabled: state.running, textContent: "Race Topologies (AI Arena)", onclick: executeArena }),
          el("button", { className: "btn", type: "button", textContent: "Clear", onclick: () => { state.prompt = ""; state.selectedTopo = "auto"; renderView(); } })
        ),
        statusBox
      )
    );

    requestAnimationFrame(() => drawStudioNeural(neuralCanvas));
    return [studio];
  }

  function drawStudioNeural(canvas) {
    if (!canvas || state.prefs.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    canvas.width = canvas.clientWidth || 800; canvas.height = canvas.clientHeight || 360;
    const nodes = Array.from({ length: 18 }, () => ({ x: Math.random() * canvas.width, y: Math.random() * canvas.height }));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(0,217,255,0.22)"; ctx.lineWidth = 1;
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach(b => {
      if (Math.hypot(a.x - b.x, a.y - b.y) < 190) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }));
    nodes.forEach(n => { ctx.fillStyle = "rgba(139,92,246,0.55)"; ctx.beginPath(); ctx.arc(n.x, n.y, 2.5, 0, Math.PI * 2); ctx.fill(); });
  }

  function renderQACard(d) {
    const items = d.qa_answers || [];
    const verdict = d.qa_verdict || "";
    if (!items.length && !verdict) return null;
    const isFeasible = verdict.toUpperCase().startsWith("FEASIBLE");
    return el("div", { className: "card page-enter", style: "margin-top:16px" },
      el("div", { className: "card-head" },
        el("h3", { className: "card-title", textContent: "Step-by-Step Design & Question Answers" }),
        verdict ? el("span", { className: `badge ${isFeasible ? "pass" : "warn"}`, textContent: isFeasible ? "FEASIBLE" : "REVIEW" }) : null
      ),
      verdict ? el("div", { style: "padding:10px 12px;border-radius:8px;background:var(--bg-2);border:1px solid var(--line);margin-bottom:12px;font-size:13px;line-height:1.5" },
        el("b", { style: "color:var(--ink)", textContent: "Final Decision: " }),
        el("span", { style: "color:var(--secondary)", textContent: verdict })
      ) : null,
      el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:10px" },
        ...items.map(it =>
          el("div", { style: "padding:10px 12px;border-radius:8px;background:var(--bg-2);border:1px solid var(--line)" },
            el("div", { style: "display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:4px" },
              el("b", { style: "font-size:12.5px;color:var(--ink)", textContent: it.step }),
              el("span", { className: "mono", style: "font-size:12.5px;font-weight:600;color:var(--cyan);text-align:right;white-space:nowrap", textContent: it.result })
            ),
            it.formula ? el("div", { className: "mono", style: "font-size:11.5px;color:var(--muted);margin-bottom:4px", textContent: it.formula }) : null,
            it.explanation ? el("div", { style: "font-size:12px;color:var(--secondary);line-height:1.45", textContent: it.explanation }) : null
          )
        )
      )
    );
  }

  function viewWorkspace() {
    if (!state.design) return [emptyWorkspaceNotice("Circuit Generator")];
    const d = state.design, sp = d.spec, m = d.result.metrics;
    const isUniv = Boolean(d.sizing.universal && d.sizing.universal_design);

    // LEFT PANEL: Extracted User Requirements + Co-Pilot
    const reqRows = [
      ["Topology", isUniv ? d.sizing.universal_design.title : sp.topology],
      ["Process / Supply", isUniv ? `${d.sizing.universal_design.vdd} V` : `${sp.process} · ${sp.vdd} V`],
      ["Gain Target", `${sp.dc_gain_db} dB`],
      ["Bandwidth Target", eng(sp.gbw_hz, "Hz")],
      ["Slew Rate Target", `${sp.slew_v_us} V/µs`],
      ["Load Capacitance", eng(sp.cl_f, "F")],
      ["Power Budget", eng(sp.pmax_w, "W")],
      ["Phase Margin", `${sp.pm_deg}°`],
    ];
    if (sp.cc_f) reqRows.push(["Cc Target", eng(sp.cc_f, "F")]);
    if (sp.gm_id_1 || sp.gm_id_2) reqRows.push(["gm/ID (1st / 2nd)", `${sp.gm_id_1 || 10} / ${sp.gm_id_2 || 10} V⁻¹`]);
    if (sp.extra_ibias_a) reqRows.push(["Extra Bias Current", eng(sp.extra_ibias_a, "A")]);
    const coInput = el("input", { type: "text", placeholder: "Follow-up: 'Why is M6 wide?', 'Port to sky130'…", style: "width:100%;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink)" });
    const coOut = el("div", { style: "margin-top:8px;font-size:12.5px;color:var(--ink)" });
    const coBtn = el("button", { className: "btn btn-violet", type: "button", style: "width:100%;margin-top:6px", textContent: "Ask / Modify AI Co-Pilot" });
    coBtn.onclick = async () => {
      const q = coInput.value.trim(); if (!q) return;
      coBtn.disabled = true; coBtn.textContent = "Thinking…";
      try {
        const r = await fetch("/api/followup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ design: state.design, question: q }) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const res = await r.json();
        if (res.mode === "redesign" && res.design) {
          state.design = res.design;
          state.selectedComp = Object.keys(res.design.sizing.devices)[0];
          saveHistory(q, res.design);
          toast("Design updated from follow-up instruction.", "ok");
          renderView();
        } else {
          coOut.textContent = res.answer;
        }
      } catch (e) { toast(e.message, "err"); }
      finally { coBtn.disabled = false; coBtn.textContent = "Ask / Modify AI Co-Pilot"; }
    };

    const coSuggestions = el("div", { style: "display:flex;flex-wrap:wrap;gap:5px;margin-top:8px" },
      ...["Increase gain +6 dB", "Reduce power by 50%", "Port to sky130", "Explain compensation"].map(sTxt =>
        el("button", { type: "button", className: "pill-btn", style: "font-size:11px;padding:3px 9px", textContent: sTxt, onclick: () => { coInput.value = sTxt; coBtn.click(); } })
      )
    );

    const leftPanel = el("div", { className: "ws-panel left stagger-item", style: "--idx:0" },
      el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "User Requirements" }), el("span", { className: "badge info", textContent: d.parser_source || "regex" })),
      el("div", { style: "display:flex;flex-direction:column;gap:6px;margin-bottom:14px" }, ...reqRows.map(([k, v]) =>
        el("div", { style: "display:flex;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:7px;background:var(--bg-2);border:1px solid var(--line);font-size:12.5px" },
          el("span", { style: "color:var(--muted)", textContent: k }),
          el("b", { className: "mono", style: "text-align:right", textContent: v })
        )
      )),
      el("div", { className: "card-title", style: "font-size:13.5px;margin-bottom:6px", textContent: "AI Rationale" }),
      el("p", { style: "font-size:12.5px;color:var(--muted);margin:0 0 12px;line-height:1.5", textContent: d.rationale || "" }),
      coInput, coBtn, coSuggestions, coOut
    );

    // CENTER PANEL: Interactive 2D Schematic OR 3D PCB OR 3D Model View OR Split 2D+3D
    const stage = el("div", { className: "sch-stage" });
    const stage2d = state.wsMode === "split" ? el("div", { className: "sch-stage" }) : null;
    const stageWrap = state.wsMode === "split" ? el("div", { className: "split-stage" }, stage2d, stage) : stage;
    const compDrawer = el("div", { className: "comp-drawer" });
    let zoomCtrl = null;
    let pcbCtrl = null;

    const showDrawerInfo = (title, badgeTxt, kvs) => {
      compDrawer.replaceChildren(
        el("div", { style: "display:flex;justify-content:space-between;align-items:center" },
          el("b", { style: "color:var(--cyan)", textContent: title }),
          el("span", { className: "badge pass", textContent: badgeTxt })
        ),
        el("div", { className: "comp-kv-grid" }, ...kvs.map(([k, v]) => el("div", { className: "comp-kv" }, el("span", { textContent: k }), el("b", { textContent: v }))))
      );
    };

    const selectComp = id => {
      state.selectedComp = id;
      const dev = d.sizing.devices[id];
      if (dev) {
        const props = isUniv
          ? [["Designator", id], ["Kind", dev.type], ["Value", dev.value_str || "-"], ["Role", dev.role || "-"], ["Bias", dev.current_str || "-"], ["Rating / gm", dev.gm_or_rating || "-"]]
          : [["Device", id], ["Type", dev.type.toUpperCase()], ["W / L", `${(dev.w * 1e6).toFixed(2)} / ${(dev.l * 1e6).toFixed(2)} µm`], ["Current ID", eng(dev.id, "A")], ["gm / ID", `${(dev.gm_id || 0).toFixed(1)} V⁻¹`], ["Region", dev.region || "SAT"]];
        showDrawerInfo(`Selected Component: ${id}`, dev.region || "ACTIVE", props);
      }
      if (state.wsMode === "2d") {
        zoomCtrl = window.CM_SCHEMATICS.mountInteractiveCanvas(stage, d, state.selectedComp, selectComp);
      } else if (state.wsMode === "split" && stage2d) {
        zoomCtrl = window.CM_SCHEMATICS.mountInteractiveCanvas(stage2d, d, state.selectedComp, selectComp);
        if (pcbCtrl && pcbCtrl.selectById) pcbCtrl.selectById(id);
      }
    };

    const fsBtn = el("button", { className: "btn", type: "button", textContent: "Fullscreen" });
    fsBtn.onclick = () => {
      const targetEl = state.wsMode === "split" ? stageWrap : stage;
      const on = targetEl.classList.toggle("fullscreen");
      fsBtn.textContent = on ? "Exit Fullscreen" : "Fullscreen";
    };

    const mode2dBtn = el("button", { className: "btn" + (state.wsMode === "2d" ? " btn-cyan" : ""), type: "button", textContent: "2D Schematic", onclick: () => { state.wsMode = "2d"; renderView(); } });
    const mode3dCircuitBtn = el("button", { className: "btn" + (state.wsMode === "3d_circuit" ? " btn-cyan" : ""), type: "button", textContent: "3D Circuit", onclick: () => { state.wsMode = "3d_circuit"; renderView(); } });
    const mode3dBtn = el("button", { className: "btn" + (state.wsMode === "3d" ? " btn-violet" : ""), type: "button", textContent: "3D PCB View", onclick: () => { state.wsMode = "3d"; renderView(); } });
    const modeModelBtn = el("button", { className: "btn" + (state.wsMode === "model" ? " btn-blue" : ""), type: "button", textContent: "3D Model View", onclick: () => { state.wsMode = "model"; renderView(); } });
    const modeSplitBtn = el("button", { className: "btn" + (state.wsMode === "split" ? " btn-cyan" : ""), type: "button", textContent: "Split 2D+3D", onclick: () => { state.wsMode = "split"; renderView(); } });

    const is3dAny = state.wsMode === "3d" || state.wsMode === "model" || state.wsMode === "split" || state.wsMode === "3d_circuit";
    const controlsRow = is3dAny
      ? [
          mode2dBtn, mode3dCircuitBtn, mode3dBtn, modeModelBtn, modeSplitBtn,
          el("button", { className: "btn", type: "button", textContent: "Iso", onclick: () => pcbCtrl && pcbCtrl.setPreset("iso") }),
          el("button", { className: "btn", type: "button", textContent: "Top", onclick: () => pcbCtrl && pcbCtrl.setPreset("top") }),
          el("button", { className: "btn", type: "button", textContent: "Front", onclick: () => pcbCtrl && pcbCtrl.setPreset("front") }),
          ...(state.wsMode === "model" || state.wsMode === "split" ? [el("button", { className: "btn", type: "button", textContent: "X-Ray", onclick: () => pcbCtrl && pcbCtrl.toggleXray && pcbCtrl.toggleXray() })] : []),
          el("button", { className: "btn", type: "button", textContent: "Explode", onclick: () => pcbCtrl && pcbCtrl.toggleExplode() }),
          el("button", { className: "btn", type: "button", textContent: "Rotate", onclick: () => pcbCtrl && pcbCtrl.toggleRotate() }),
          el("button", { className: "btn", type: "button", textContent: "+", onclick: () => pcbCtrl && pcbCtrl.zoomIn() }),
          el("button", { className: "btn", type: "button", textContent: "−", onclick: () => pcbCtrl && pcbCtrl.zoomOut() }),
          fsBtn,
        ]
      : [
          mode2dBtn, mode3dCircuitBtn, mode3dBtn, modeModelBtn, modeSplitBtn,
          el("button", { className: "btn", type: "button", textContent: "+", onclick: () => zoomCtrl && zoomCtrl.zoomIn() }),
          el("button", { className: "btn", type: "button", textContent: "−", onclick: () => zoomCtrl && zoomCtrl.zoomOut() }),
          el("button", { className: "btn", type: "button", textContent: "Reset", onclick: () => zoomCtrl && zoomCtrl.reset() }),
          fsBtn,
        ];

    const centerTitle = state.wsMode === "3d_circuit"
      ? "Whole Circuit in Multi-Level 3D Space"
      : (state.wsMode === "model" ? "Realistic 3D CAD Model View"
        : (state.wsMode === "split" ? "Live Synchronized 2D Schematic + 3D CAD Model"
          : (state.wsMode === "3d" ? "Interactive 3D PCB Environment" : "Interactive Circuit Schematic")));
    const centerSub = is3dAny
      ? "Drag to orbit 360° · Right-drag to pan · Click parts for focus & parameters"
      : "Click component to inspect · Drag to pan · Scroll to zoom";

    const centerPanel = el("div", { className: "ws-panel center stagger-item", style: "--idx:1" },
      el("div", { className: "sch-toolbar" },
        el("div", {}, el("h3", { className: "card-title", textContent: centerTitle }), el("span", { className: "card-sub", textContent: centerSub })),
        el("div", { style: "display:flex;gap:6px;flex-wrap:wrap" }, ...controlsRow)
      ),
      stageWrap,
      compDrawer
    );

    // RIGHT PANEL: Parameters to Be Calculated & Actual Results
    const rightPanel = el("div", { className: "ws-panel right stagger-item", style: "--idx:2" },
      el("div", { className: "card-head" },
        el("h3", { className: "card-title", textContent: "Calculated Results" }),
        el("span", { className: `badge ${d.passed ? "pass" : "warn"}`, textContent: d.passed ? "VERIFIED PASS" : "BEST EFFORT" })
      ),
      el("div", { style: "display:flex;flex-direction:column;gap:7px;margin-bottom:12px" }, ...d.checks.map(c =>
        el("div", { style: "padding:8px 10px;border-radius:8px;background:var(--bg-2);border:1px solid var(--line)" },
          el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:6px" },
            el("span", { style: "font-weight:600;font-size:12.5px", textContent: c.name }),
            el("span", { className: `badge ${c.ok ? "pass" : "fail"}`, textContent: c.ok ? "PASS" : "MISS" })
          ),
          el("div", { className: "mono", style: "font-size:13px;color:var(--cyan);margin-top:3px", textContent: isUniv ? String(c.value) : (UNIT[c.unit] || (v => String(v)))(c.value) }),
          el("div", { style: "font-size:11px;color:var(--muted)", textContent: isUniv ? `Formula: ${c.formula || "-"}` : `Target: ${(UNIT[c.unit] || (v => String(v)))(c.target)}` })
        )
      )),
      el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:auto" },
        el("button", { className: "btn btn-cyan", type: "button", style: "flex:1", textContent: "Open Simulation Lab", onclick: () => { state.view = "simulation"; renderSidebar(); renderView(); } }),
        el("button", { className: "btn", type: "button", textContent: "All Parameters", onclick: () => { state.view = "calculator"; renderSidebar(); renderView(); } })
      )
    );

    requestAnimationFrame(() => {
      if (state.wsMode === "3d_circuit" && window.CM_SCENE3D) {
        pcbCtrl = window.CM_SCENE3D.mount3DCircuit(stage, d, info => {
          showDrawerInfo(info.name, info.role, info.params || []);
        });
        cleanup3D = () => pcbCtrl && pcbCtrl.dispose();
      } else if (state.wsMode === "3d" && window.CM_SCENE3D) {
        pcbCtrl = window.CM_SCENE3D.mount3DPCB(stage, d, info => {
          showDrawerInfo(info.name, info.role, info.params || []);
        });
        cleanup3D = () => pcbCtrl && pcbCtrl.dispose();
      } else if ((state.wsMode === "model" || state.wsMode === "split") && window.CM_SCENE3D) {
        pcbCtrl = window.CM_SCENE3D.mount3DModel(stage, d, info => {
          showDrawerInfo(info.name, info.role, info.params || []);
        });
        cleanup3D = () => pcbCtrl && pcbCtrl.dispose();
        if (state.wsMode === "split") selectComp(state.selectedComp || Object.keys(d.sizing.devices)[0]);
      } else {
        selectComp(state.selectedComp || Object.keys(d.sizing.devices)[0]);
      }
    });
    const banner = el("div", { className: "ws-banner page-enter" },
      el("div", { style: "display:flex;align-items:center;gap:10px;flex-wrap:wrap" },
        el("span", { className: `badge ${d.passed ? "pass" : "warn"}`, textContent: d.passed ? "VERIFIED DESIGN" : "BEST EFFORT" }),
        el("b", { style: "font:600 15px 'Space Grotesk',sans-serif", textContent: isUniv ? d.sizing.universal_design.title : `${sp.topology} (${sp.process})` }),
        el("span", { className: "mono", style: "font-size:12px;color:var(--cyan)", textContent: `Gain ${m.dc_gain_db.toFixed(1)} dB · BW ${eng(m.gbw_hz, "Hz")} · Power ${eng(m.power_w, "W")}` })
      ),
      el("div", { style: "display:flex;gap:7px;flex-wrap:wrap" },
        el("button", { className: "btn", type: "button", textContent: "Copy SPICE", onclick: () => copySpice(d) }),
        el("button", { className: "btn", type: "button", textContent: "Export BOM (CSV)", onclick: () => exportBomCsv(d) }),
        el("button", { className: "btn btn-cyan", type: "button", textContent: "LTspice (.asc)", onclick: () => exportLtspiceAsc(d) }),
        el("button", { className: "btn btn-blue", type: "button", textContent: "KiCad Project (.zip)", onclick: () => exportKicadProjectZip(d) }),
        el("button", { className: "btn", type: "button", textContent: "KiCad PCB (.kicad_pcb)", onclick: () => exportKicadPcb(d) }),
        el("button", { className: "btn", type: "button", textContent: "KiCad Sch (.kicad_sch)", onclick: () => exportKicadSch(d) }),
        el("button", { className: "btn btn-violet", type: "button", textContent: "JSON", onclick: () => { downloadFile(`circuitmind_${sp.topology}.json`, JSON.stringify(d, null, 2), "application/json"); toast("Design JSON exported.", "ok"); } })
      )
    );
    const qaCard = renderQACard(d);
    const out = [banner, el("div", { className: "ws-3panel page-enter" }, leftPanel, centerPanel, rightPanel)];
    if (qaCard) out.push(qaCard);
    return out;
  }

  function view3DPCB() {
    const sampleDesign = state.design || {
      spec: { topology: "two_stage_opamp", vdd: 1.8 },
      sizing: {
        devices: {
          M1: { type: "nmos", w: 12e-6, l: 0.36e-6, wl: 33.3, id: 2.3e-6, gm_id: 10, region: "SAT" },
          M2: { type: "nmos", w: 12e-6, l: 0.36e-6, wl: 33.3, id: 2.3e-6, gm_id: 10, region: "SAT" },
          M3: { type: "pmos", w: 6.5e-6, l: 0.36e-6, wl: 18.0, id: 2.3e-6, gm_id: 10, region: "SAT" },
          M4: { type: "pmos", w: 6.5e-6, l: 0.36e-6, wl: 18.0, id: 2.3e-6, gm_id: 10, region: "SAT" },
          M5: { type: "nmos", w: 3.4e-6, l: 0.36e-6, wl: 9.4, id: 4.6e-6, gm_id: 10, region: "SAT" },
          M6: { type: "pmos", w: 86e-6, l: 0.36e-6, wl: 238, id: 30.1e-6, gm_id: 10, region: "SAT" },
          M7: { type: "nmos", w: 22e-6, l: 0.36e-6, wl: 61, id: 30.1e-6, gm_id: 10, region: "SAT" },
          M8: { type: "nmos", w: 3.4e-6, l: 0.36e-6, wl: 9.4, id: 4.6e-6, gm_id: 10, region: "SAT" },
        },
        passives: { Cc: 440e-15, Rz: 3318, CL: 2e-12 },
        small: { vcm: 0.90 },
      },
      netlist: "M8 nb nb 0 0 nmos_t\nM5 ntail nb 0 0 nmos_t\nM1 n1 inp ntail 0 nmos_t\nM2 n2 inn ntail 0 nmos_t\nM3 n1 n1 vdd vdd pmos_t\nM4 n2 n1 vdd vdd pmos_t\nM6 out n2 vdd vdd pmos_t\nM7 out nb 0 0 nmos_t\nRz n2 nz 3318\nCc nz out 440e-15\nCL out 0 2e-12",
      result: { metrics: { dc_gain_db: 72.1, gbw_hz: 10.05e6, pm_deg: 67.3, power_w: 70.9e-6 } },
    };

    const stage = el("div", { className: "sch-stage", style: "min-height:520px" });
    const insp = el("div", { className: "comp-drawer" });
    let pcbCtrl = null;

    const fsBtn = el("button", { className: "btn", type: "button", textContent: "Fullscreen" });
    fsBtn.onclick = () => {
      const on = stage.classList.toggle("fullscreen");
      fsBtn.textContent = on ? "Exit Fullscreen" : "Fullscreen";
    };

    const rotBtn = el("button", { className: "btn btn-violet", type: "button", textContent: "360° Rotate: ON" });
    rotBtn.onclick = () => {
      if (!pcbCtrl) return;
      const on = pcbCtrl.toggleRotate();
      rotBtn.textContent = `360° Rotate: ${on ? "ON" : "OFF"}`;
    };
    const expBtn = el("button", { className: "btn", type: "button", textContent: "Explode 3D" });
    expBtn.onclick = () => {
      if (!pcbCtrl) return;
      const on = pcbCtrl.toggleExplode();
      expBtn.textContent = on ? "Assemble 3D" : "Explode 3D";
      expBtn.classList.toggle("btn-cyan", on);
    };
    const xrayBtn = el("button", { className: "btn", type: "button", textContent: "X-Ray: OFF" });
    xrayBtn.onclick = () => {
      if (!pcbCtrl || !pcbCtrl.toggleXray) return;
      const on = pcbCtrl.toggleXray();
      xrayBtn.textContent = `X-Ray: ${on ? "ON" : "OFF"}`;
      xrayBtn.classList.toggle("btn-blue", on);
    };

    const styleCircuitBtn = el("button", { className: "btn" + (state.pcbStyle === "circuit" ? " btn-cyan" : ""), type: "button", textContent: "Whole 3D Circuit", onclick: () => { state.pcbStyle = "circuit"; renderView(); } });
    const stylePcbBtn = el("button", { className: "btn" + (state.pcbStyle === "pcb" ? " btn-violet" : ""), type: "button", textContent: "Cyber 3D PCB", onclick: () => { state.pcbStyle = "pcb"; renderView(); } });
    const styleModelBtn = el("button", { className: "btn" + (state.pcbStyle === "model" ? " btn-blue" : ""), type: "button", textContent: "CAD 3D Model View", onclick: () => { state.pcbStyle = "model"; renderView(); } });

    const card = el("div", { className: "card page-enter" },
      el("div", { className: "card-head" },
        el("div", {},
          el("h3", { className: "card-title", textContent: state.pcbStyle === "circuit" ? "Whole Circuit 3D Volumetric Topology View" : (state.pcbStyle === "model" ? "Realistic 3D CAD Model Environment" : "Interactive 3D PCB Visualization Environment") }),
          el("div", { className: "card-sub", textContent: state.design ? `Active circuit: ${state.design.sizing?.universal_design?.title || state.design.spec.topology}` : "Default CMOS Two-Stage Op-Amp 3D Showcase (generate any circuit to load yours)" })
        ),
        el("div", { style: "display:flex;gap:6px;flex-wrap:wrap" },
          styleCircuitBtn, stylePcbBtn, styleModelBtn,
          el("button", { className: "btn btn-cyan", type: "button", textContent: "Isometric", onclick: () => pcbCtrl && pcbCtrl.setPreset("iso") }),
          el("button", { className: "btn", type: "button", textContent: "Top View", onclick: () => pcbCtrl && pcbCtrl.setPreset("top") }),
          el("button", { className: "btn", type: "button", textContent: "Edge View", onclick: () => pcbCtrl && pcbCtrl.setPreset("front") }),
          ...(state.pcbStyle === "model" ? [xrayBtn] : []),
          expBtn,
          rotBtn,
          el("button", { className: "btn", type: "button", textContent: "+", onclick: () => pcbCtrl && pcbCtrl.zoomIn() }),
          el("button", { className: "btn", type: "button", textContent: "−", onclick: () => pcbCtrl && pcbCtrl.zoomOut() }),
          fsBtn
        )
      ),
      el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px" },
        el("span", { className: "badge fail", textContent: "Red Top Rail: +VDD Supply" }),
        el("span", { className: "badge pass", textContent: "Cyan Net: Signal Path (VIN → VOUT)" }),
        el("span", { className: "badge ai", textContent: "Violet Bridge: Compensation & Feedback" }),
        el("span", { className: "badge info", textContent: "Grey Base: GND Return" })
      ),
      stage,
      insp
    );

    requestAnimationFrame(() => {
      if (window.CM_SCENE3D) {
        const mountFn = state.pcbStyle === "circuit"
          ? window.CM_SCENE3D.mount3DCircuit
          : (state.pcbStyle === "model" ? window.CM_SCENE3D.mount3DModel : window.CM_SCENE3D.mount3DPCB);
        pcbCtrl = mountFn(stage, sampleDesign, info => {
          insp.replaceChildren(
            el("div", { style: "display:flex;justify-content:space-between;align-items:center" },
              el("b", { style: "color:var(--cyan)", textContent: info.name }),
              el("span", { className: "badge pass", textContent: info.role })
            ),
            el("div", { className: "comp-kv-grid" }, ...(info.params || []).map(([k, v]) =>
              el("div", { className: "comp-kv" }, el("span", { textContent: k }), el("b", { textContent: v }))
            ))
          );
        });
        cleanup3D = () => pcbCtrl && pcbCtrl.dispose();
      }
    });
    return [card];
  }

  function viewIdentification() {
    const cards = Object.entries(state.topologies).map(([id, info]) => {
      const isCur = state.design && state.design.spec.topology === id;
      return el("div", { className: "card card-hover", style: isCur ? "border-color:var(--cyan)" : "" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: info.label }), isCur ? el("span", { className: "badge pass", textContent: "ACTIVE" }) : el("span", { className: "badge info", textContent: id })),
        el("p", { style: "color:var(--muted);font-size:13px;margin:0 0 12px", textContent: info.description }),
        el("button", { className: "btn", type: "button", textContent: "Use in AI Studio", onclick: () => { state.selectedTopo = id; state.view = "studio"; renderSidebar(); renderView(); } })
      );
    });
    return [
      el("div", { className: "card page-enter", style: "margin-bottom:16px" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Circuit Identification Engine" }), el("span", { className: "badge ai", textContent: state.design ? `Detected: ${state.design.spec.topology}` : "Standby" })),
        el("p", { style: "color:var(--muted);margin:0", textContent: "Incoming prompts are classified into built-in precision CMOS analog engines or routed to the Universal AI Circuit Synthesizer for arbitrary electronics." })
      ),
      el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px" }, ...cards),
    ];
  }

  function viewRequirements() {
    const o = state.overrides;
    const mkInput = (lbl, key, step = "any") => {
      const inp = el("input", { type: "number", min: "0.0001", step, value: String(o[key]), oninput: e => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) o[key] = v; } });
      return el("div", { className: "field" }, el("label", { textContent: lbl }), inp);
    };
    const procSel = el("select", { onchange: e => { o.process = e.target.value; } },
      ...[["generic180","Generic 180 nm"],["sky130","SkyWater 130 nm"],["generic65","Generic 65 nm"]].map(([v, l]) =>
        el("option", { value: v, textContent: l, selected: o.process === v })
      )
    );
    const chk = el("input", { type: "checkbox", checked: state.overridesEnabled, onchange: e => { state.overridesEnabled = e.target.checked; } });

    return [el("div", { className: "card page-enter" },
      el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Requirement Analyzer & Spec Constraints" }), el("span", { className: "badge info", textContent: "SI Normalized" })),
      el("div", { className: "form-grid", style: "margin-bottom:14px" },
        el("div", { className: "field" }, el("label", { textContent: "Process Node" }), procSel),
        mkInput("Min DC Gain (dB)", "dc_gain_db", "1"),
        mkInput("GBW / BW (MHz)", "gbw_mhz", "0.5"),
        mkInput("Slew Rate (V/µs)", "slew_v_us", "0.5"),
        mkInput("Load Cap CL (pF)", "cl_pf", "0.1"),
        mkInput("Supply VDD (V)", "vdd", "0.1"),
        mkInput("Power Limit (mW)", "pmax_mw", "0.05"),
        mkInput("Min Phase Margin (°)", "pm_deg", "1")
      ),
      el("label", { style: "display:flex;align-items:center;gap:8px;margin-bottom:14px;font-size:13px" }, chk, "Override prompt-extracted numbers with the values above"),
      el("button", { className: "btn btn-cyan", type: "button", textContent: "Run Synthesis with Requirements", onclick: () => executeDesign() })
    )];
  }

  function viewExplorer() {
    if (!state.design) return [emptyWorkspaceNotice("Circuit Explorer")];
    const d = state.design, isUniv = Boolean(d.sizing.universal);
    const cols = isUniv ? ["ID", "Type", "Value / Size", "Role", "Bias", "Rating", "State"] : ["Device", "Type", "W", "L", "W/L", "ID", "gm/ID", "Vov", "Region"];
    const rows = Object.entries(d.sizing.devices).map(([n, x]) =>
      isUniv
        ? el("tr", { className: state.selectedComp === n ? "row-hl" : "", onclick: () => { state.selectedComp = n; renderView(); }, style: "cursor:pointer" },
            el("td", { className: "num", textContent: n }), el("td", { textContent: x.type }), el("td", { className: "num", textContent: x.value_str || "-" }),
            el("td", { textContent: x.role || "-" }), el("td", { className: "num", textContent: x.current_str || "-" }), el("td", { className: "num", textContent: x.gm_or_rating || "-" }),
            el("td", {}, el("span", { className: "badge pass", textContent: x.region || "ACTIVE" })))
        : el("tr", { className: state.selectedComp === n ? "row-hl" : "", onclick: () => { state.selectedComp = n; renderView(); }, style: "cursor:pointer" },
            el("td", { className: "num", textContent: n }), el("td", { textContent: x.type.toUpperCase() }), el("td", { className: "num", textContent: `${(x.w*1e6).toFixed(2)} µm` }),
            el("td", { className: "num", textContent: `${(x.l*1e6).toFixed(2)} µm` }), el("td", { className: "num", textContent: x.wl.toFixed(1) }),
            el("td", { className: "num", textContent: eng(x.id, "A") }), el("td", { className: "num", textContent: (x.gm_id || 0).toFixed(1) }),
            el("td", { className: "num", textContent: `${(x.vov * 1e3).toFixed(0)} mV` }), el("td", {}, el("span", { className: `badge ${x.region === "SAT" ? "pass" : "warn"}`, textContent: x.region || "SAT" })))
    );
    return [el("div", { className: "card page-enter" },
      el("div", { className: "card-head" },
        el("div", { style: "display:flex;align-items:center;gap:10px;flex-wrap:wrap" },
          el("h3", { className: "card-title", textContent: `Circuit Explorer & BOM — ${Object.keys(d.sizing.devices).length} Components` }),
          el("span", { className: "badge info", textContent: d.spec.topology })
        ),
        el("div", { style: "display:flex;gap:7px;flex-wrap:wrap" },
          el("button", { className: "btn btn-cyan", type: "button", textContent: "Export BOM (CSV)", onclick: () => exportBomCsv(d) }),
          el("button", { className: "btn", type: "button", textContent: "LTspice (.asc)", onclick: () => exportLtspiceAsc(d) }),
          el("button", { className: "btn btn-blue", type: "button", textContent: "KiCad Project (.zip)", onclick: () => exportKicadProjectZip(d) }),
          el("button", { className: "btn", type: "button", textContent: "KiCad PCB (.kicad_pcb)", onclick: () => exportKicadPcb(d) }),
          el("button", { className: "btn", type: "button", textContent: "KiCad Sch (.kicad_sch)", onclick: () => exportKicadSch(d) }),
          el("button", { className: "btn", type: "button", textContent: "Copy SPICE Netlist", onclick: () => copySpice(d) }),
          el("button", { className: "btn btn-violet", type: "button", textContent: "Export JSON", onclick: () => { downloadFile(`circuitmind_${d.spec.topology}.json`, JSON.stringify(d, null, 2), "application/json"); toast("Design JSON exported.", "ok"); } })
        )
      ),
      el("div", { className: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, ...cols.map(c => el("th", { textContent: c })))), el("tbody", {}, ...rows)))
    )];
  }

  function viewCalculator() {
    if (!state.design) return [emptyWorkspaceNotice("Parameter Calculator")];
    const d = state.design, sp = d.spec, m = d.result.metrics, sm = d.sizing.small || {};
    const isUniv = Boolean(d.sizing.universal);

    const catA = [
      ["DC Gain Target", `${sp.dc_gain_db} dB`],
      ["Bandwidth Target", eng(sp.gbw_hz, "Hz")],
      ["Slew Rate Target", `${sp.slew_v_us} V/µs`],
      ["Load Capacitance", eng(sp.cl_f, "F")],
      ["Supply Voltage", `${sp.vdd} V`],
      ["Power Budget", eng(sp.pmax_w, "W")],
    ];
    const catB = d.checks.map(c => [c.name, isUniv ? (c.target || "-") : (UNIT[c.unit] || (v => String(v)))(c.target)]);
    const catD = [
      ["Figure of Merit (FoM)", m.fom ? `${m.fom.toFixed(1)} MHz·pF/mW` : "N/A"],
      ["Total Silicon Area", m.total_area_um2 ? `${m.total_area_um2.toFixed(2)} µm²` : "N/A"],
      ["Compensation Cc / Rz", m.cc_f ? `${eng(m.cc_f, "F")} / ${eng(m.rz_ohm, "Ω")}` : "N/A"],
      ["PM w/o Rz → w/ Rz", sm.pm_no_rz_deg ? `${sm.pm_no_rz_deg.toFixed(1)}° → ${m.pm_deg.toFixed(1)}°` : `${m.pm_deg.toFixed(1)}°`],
      ["CMRR / PSRR+", m.cmrr_db ? `${m.cmrr_db.toFixed(1)} dB / ${m.psrr_db.toFixed(1)} dB` : "N/A"],
      ["ICMR / Output Swing", m.icmr_min_v !== undefined ? `${m.icmr_min_v.toFixed(2)}–${m.icmr_max_v.toFixed(2)} V / ${m.vout_min_v.toFixed(2)}–${m.vout_max_v.toFixed(2)} V` : "N/A"],
      ["2% Settling Time", m.settling_ns !== undefined ? `${m.settling_ns.toFixed(1)} ns` : "N/A"],
      ["Input-Referred Thermal Noise", m.noise_nv_rt_hz !== undefined ? `${m.noise_nv_rt_hz} nV/√Hz` : "N/A"],
    ];

    const formulas = {
      "DC gain": "A0 = gm1·(ro2∥ro4) · gm6·(ro6∥ro7)",
      "Unity-gain bandwidth": "GBW = gm1 / (2π·Cc)",
      "Slew rate": "SR = I5 / Cc (measured from transient step)",
      "Phase margin": "PM = 90° − atan(ωu / p2), RHP zero canceled by Rz = 1/gm6",
      "Power": "P = VDD · (I5 + I6 + Iref)",
    };

    const calcRows = d.checks.map(c => {
      const fBox = el("div", { className: "formula-box", style: "display:none", textContent: c.formula || formulas[c.name] || "Evaluated from small-signal / SPICE model" });
      const fBtn = el("button", { className: "formula-btn", type: "button", textContent: "Formula", onclick: () => { fBox.style.display = fBox.style.display === "none" ? "block" : "none"; } });
      return el("tr", {},
        el("td", {}, el("div", { style: "font-weight:600", textContent: c.name }), fBox),
        el("td", { className: "num", style: "color:var(--cyan)", textContent: isUniv ? String(c.value) : (UNIT[c.unit] || (v => String(v)))(c.value) }),
        el("td", { className: "num", textContent: isUniv ? String(c.target) : (UNIT[c.unit] || (v => String(v)))(c.target) }),
        el("td", {}, el("span", { className: `badge ${c.ok ? "pass" : "fail"}`, textContent: c.ok ? "VERIFIED PASS" : "MISS" })),
        el("td", {}, fBtn)
      );
    });

    return [
      el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-bottom:16px", className: "page-enter" },
        el("div", { className: "card" }, el("h3", { className: "card-title", style: "margin-bottom:10px", textContent: "A. User-Provided Specifications" }), ...catA.map(([k, v]) => el("div", { className: "insp-kv", style: "display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)" }, el("span", { style: "color:var(--muted)", textContent: k }), el("b", { className: "mono", textContent: v })))),
        el("div", { className: "card" }, el("h3", { className: "card-title", style: "margin-bottom:10px", textContent: "B. Values to Be Calculated" }), ...catB.map(([k, v]) => el("div", { className: "insp-kv", style: "display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)" }, el("span", { style: "color:var(--muted)", textContent: k }), el("b", { className: "mono", textContent: `Target: ${v}` }))))
      ),
      el("div", { className: "card page-enter", style: "margin-bottom:16px" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "C. Calculated & Verified Results" }), el("span", { className: `badge ${d.passed ? "pass" : "warn"}`, textContent: d.passed ? "ALL VERIFIED" : "PARTIAL" })),
        el("div", { className: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, ...["Parameter", "Calculated Value", "Target", "Verification", "Formula"].map(h => el("th", { textContent: h })))), el("tbody", {}, ...calcRows)))
      ),
      el("div", { className: "card page-enter", style: "margin-bottom:16px" },
        el("h3", { className: "card-title", style: "margin-bottom:12px", textContent: "D. Additional Engineering Parameters" }),
        el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px" }, ...catD.map(([k, v]) =>
          el("div", { style: "padding:10px;border-radius:9px;background:var(--bg-2);border:1px solid var(--line)" },
            el("div", { style: "font-size:11px;color:var(--muted);text-transform:uppercase", textContent: k }),
            el("div", { className: "mono", style: "font-size:14px;font-weight:600;margin-top:3px", textContent: v })
          )
        ))
      ),
      el("div", { className: "card page-enter" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "E. Analog DRC / ERC Reliability Audit" }), el("span", { className: "badge info", textContent: `${(d.result.drc || []).length} Checks` })),
        el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px" }, ...(d.result.drc || []).map(rule =>
          el("div", { style: "padding:11px;border-radius:9px;background:var(--bg-2);border:1px solid var(--line)" },
            el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px" },
              el("b", { style: "font-size:12.5px", textContent: rule.rule }),
              el("span", { className: `badge ${rule.status === "PASS" ? "pass" : "warn"}`, textContent: rule.status })
            ),
            el("div", { className: "mono", style: "font-size:11.5px;color:var(--muted)", textContent: rule.detail })
          )
        ))
      ),
      renderQACard(d),
    ].filter(Boolean);
  }

  function viewSimulation() {
    if (!state.design) return [emptyWorkspaceNotice("Simulation Laboratory")];
    const d = state.design, sm = d.sizing.small || {}, isUniv = Boolean(d.sizing.universal);
    const tabs = [
      { id: "bode", label: "AC Frequency Response (Bode)" },
      { id: "tran", label: "Transient Waveform" },
      { id: "polar", label: "Polar / Nyquist Plot" },
      { id: "pvt", label: "PVT Corners & Monte Carlo" },
      { id: "pz", label: "Pole-Zero Map" },
      { id: "netlist", label: "SPICE Netlist" },
    ];
    const chartBox = el("div", { className: "chart-wrap" });

    const tabBar = el("div", { className: "tabs" }, ...tabs.map(t =>
      el("button", { type: "button", className: "tab-btn" + (state.simTab === t.id ? " active" : ""), textContent: t.label, onclick: () => { state.simTab = t.id; renderView(); } })
    ));

    let extraNode = null;
    if (state.simTab === "bode") {
      requestAnimationFrame(() => window.CM_CHARTS.renderBode(chartBox, d.result));
      if (!isUniv) {
        const clS = el("input", { type: "range", min: "0.5", max: "10", step: "0.5", value: String((sm.cl || 2e-12) * 1e12) });
        const rzS = el("input", { type: "range", min: "0", max: String(Math.round(Math.max(5000, (sm.rz || 3000) * 2.5))), step: "50", value: String(Math.round(sm.rz || 0)) });
        const itBase = sm.itail || 10e-6;
        const itS = el("input", { type: "range", min: String((itBase * 0.4 * 1e6).toFixed(1)), max: String((itBase * 2.2 * 1e6).toFixed(1)), step: "0.5", value: String((itBase * 1e6).toFixed(1)) });
        const clL = el("span", { className: "mono", textContent: `${clS.value} pF` }), rzL = el("span", { className: "mono", textContent: `${rzS.value} Ω` }), itL = el("span", { className: "mono", textContent: `${itS.value} µA` });
        let tmr = null, wiCtrl = null;
        const sync = () => {
          clL.textContent = `${clS.value} pF`; rzL.textContent = `${rzS.value} Ω`; itL.textContent = `${itS.value} µA`;
          clearTimeout(tmr);
          tmr = setTimeout(async () => {
            if (wiCtrl) wiCtrl.abort();
            wiCtrl = new AbortController();
            try {
              const r = await fetch("/api/whatif", { method: "POST", headers: { "Content-Type": "application/json" }, signal: wiCtrl.signal, body: JSON.stringify({ small: sm, cl_f: Number(clS.value) * 1e-12, rz_ohm: Number(rzS.value), itail_a: Number(itS.value) * 1e-6 }) });
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              const wi = await r.json();
              window.CM_CHARTS.renderBode(chartBox, wi);
            } catch (e) { if (e.name !== "AbortError") toast(e.message, "err"); }
          }, 80);
        };
        [clS, rzS, itS].forEach(s => { s.oninput = sync; });
        extraNode = el("div", { className: "form-grid", style: "margin-top:14px;padding:12px;border-radius:10px;background:var(--bg-2);border:1px solid var(--line)" },
          el("div", {}, el("div", { style: "display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px" }, "Load Cap CL", clL), clS),
          el("div", {}, el("div", { style: "display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px" }, "Zero-Nulling Rz", rzL), rzS),
          el("div", {}, el("div", { style: "display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px" }, "Bias Current", itL), itS)
        );
      }
    } else if (state.simTab === "tran") {
      requestAnimationFrame(() => window.CM_CHARTS.renderTransient(chartBox, d.result));
    } else if (state.simTab === "pvt") {
      const mc = d.result.mc || {};
      const gH = el("div"), pH = el("div");
      const pvtTable = el("div", { className: "scroll", style: "margin-bottom:14px" }, el("table", {},
        el("thead", {}, el("tr", {}, ...["Corner", "Gain", "GBW", "PM", "Power", "Status"].map(h => el("th", { textContent: h })))),
        el("tbody", {}, ...(d.result.pvt || []).map(c => el("tr", {},
          el("td", { textContent: c.corner }), el("td", { className: "num", textContent: `${c.dc_gain_db.toFixed(1)} dB` }),
          el("td", { className: "num", textContent: eng(c.gbw_hz, "Hz") }), el("td", { className: "num", textContent: `${c.pm_deg.toFixed(1)}°` }),
          el("td", { className: "num", textContent: eng(c.power_w, "W") }), el("td", {}, el("span", { className: `badge ${c.ok ? "pass" : "fail"}`, textContent: c.ok ? "PASS" : "MISS" }))
        )))
      ));
      chartBox.replaceChildren(
        el("div", { style: "display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px" },
          el("span", { className: "badge pass", textContent: `MC Yield (N=${mc.runs || 40}): ${mc.yield_pct ?? 100}%` }),
          el("span", { className: "badge info", textContent: `Gain: ${mc.gain_mean ?? "-"} ± ${mc.gain_std ?? "-"} dB` }),
          el("span", { className: "badge ai", textContent: `PM: ${mc.pm_mean ?? "-"} ± ${mc.pm_std ?? "-"}°` })
        ),
        pvtTable,
        el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px" }, gH, pH)
      );
      if (mc.gain_samples) requestAnimationFrame(() => {
        window.CM_CHARTS.renderMcHist(gH, mc.gain_samples, "DC Gain", " dB");
        window.CM_CHARTS.renderMcHist(pH, mc.pm_samples, "Phase Margin", "°");
      });
    } else if (state.simTab === "polar") {
      requestAnimationFrame(() => window.CM_CHARTS.renderPolar(chartBox, d.result));
    } else if (state.simTab === "pz") {
      requestAnimationFrame(() => window.CM_CHARTS.renderPoleZero(chartBox, d));
    } else if (state.simTab === "netlist") {
      const dl = (name, txt, mime) => { const b = new Blob([txt], { type: mime }), u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u); };
      chartBox.replaceChildren(
        el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px" },
          el("button", { className: "btn btn-cyan", type: "button", textContent: "Copy Netlist", onclick: async () => { try { await navigator.clipboard.writeText(d.netlist); toast("Netlist copied.", "ok"); } catch { toast("Clipboard permission denied.", "err"); } } }),
          el("button", { className: "btn", type: "button", textContent: "Download .cir", onclick: () => dl(`${d.spec.topology}.cir`, d.netlist, "text/plain") }),
          el("button", { className: "btn", type: "button", textContent: "Export JSON", onclick: () => dl(`${d.spec.topology}.json`, JSON.stringify(d, null, 2), "application/json") })
        ),
        el("pre", { style: "margin:0;padding:12px;border-radius:8px;background:var(--bg-2);border:1px solid var(--line);overflow-x:auto;color:var(--cyan);font-size:12.5px", textContent: d.netlist })
      );
    }

    return [el("div", { className: "card page-enter" },
      el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Simulation Laboratory" }), el("span", { className: "badge info", textContent: `Engine: ${d.result.engine}` })),
      tabBar, chartBox, extraNode
    )];
  }

  function viewOptimization() {
    const cards = [];
    if (state.design && state.design.round_history && state.design.round_history.length) {
      const rh = state.design.round_history;
      const orig = rh[0], opt = rh[rh.length - 1];
      cards.push(el("div", { className: "card page-enter", style: "margin-bottom:16px" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Original (Round 0) vs Refined Circuit" }), el("span", { className: "badge ai", textContent: `${rh.length} Evaluation Round(s)` })),
        el("div", { className: "scroll" }, el("table", {},
          el("thead", {}, el("tr", {}, ...["Metric", "Initial Round 0", "Final Round", "Status"].map(h => el("th", { textContent: h })))),
          el("tbody", {},
            ...[["DC Gain", `${orig.metrics.dc_gain_db.toFixed(1)} dB`, `${opt.metrics.dc_gain_db.toFixed(1)} dB`, opt.passed],
                ["Bandwidth", eng(orig.metrics.gbw_hz, "Hz"), eng(opt.metrics.gbw_hz, "Hz"), opt.passed],
                ["Phase Margin", `${orig.metrics.pm_deg.toFixed(1)}°`, `${opt.metrics.pm_deg.toFixed(1)}°`, opt.passed],
                ["Power", eng(orig.metrics.power_w, "W"), eng(opt.metrics.power_w, "W"), opt.passed]
            ].map(([k, v0, v1, ok]) => el("tr", {}, el("td", { textContent: k }), el("td", { className: "num", textContent: v0 }), el("td", { className: "num", style: "color:var(--cyan)", textContent: v1 }), el("td", {}, el("span", { className: `badge ${ok ? "pass" : "warn"}`, textContent: ok ? "PASS" : "TRADE-OFF" }))))
          )
        ))
      ));
    }

    cards.push(el("div", { className: "card page-enter" },
      el("div", { className: "card-head" },
        el("div", {}, el("h3", { className: "card-title", textContent: "Multi-Topology AI Arena" }), el("div", { className: "card-sub", textContent: "Race Two-Stage Op-Amp, Folded-Cascode OTA, and Common-Source Amp against your prompt" })),
        el("button", { className: "btn btn-violet", type: "button", textContent: "Run Topology Arena", onclick: executeArena })
      ),
      state.arena
        ? el("div", {},
            el("p", { style: "color:var(--ink);margin:0 0 12px", textContent: state.arena.summary }),
            el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px" }, ...state.arena.entries.map(e =>
              el("div", { className: "card", style: e.topology === state.arena.winner ? "border-color:var(--green);background:var(--green-soft)" : "" },
                el("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px" }, el("b", { textContent: e.label }), e.topology === state.arena.winner ? el("span", { className: "badge pass", textContent: "WINNER" }) : null),
                el("div", { className: "mono", style: "font-size:22px;font-weight:700;color:var(--cyan)", textContent: `${e.score}/100` }),
                el("div", { className: "mono", style: "font-size:12px;color:var(--muted)", textContent: `${e.checks_passed}/${e.checks_total} specs · Gain ${e.metrics.dc_gain_db.toFixed(1)} dB · PM ${e.metrics.pm_deg.toFixed(0)}°` }),
                el("div", { className: "mono", style: "font-size:12px;color:var(--muted);margin-bottom:10px", textContent: `Power ${eng(e.metrics.power_w, "W")} · FoM ${(e.metrics.fom || 0).toFixed(1)}` }),
                el("button", { className: "btn btn-cyan", type: "button", textContent: "Synthesize Winner", onclick: () => executeDesign(state.prompt, e.topology) })
              )
            ))
          )
        : el("p", { style: "color:var(--muted);margin:0", textContent: "Click 'Run Topology Arena' to evaluate multiple CMOS topologies side-by-side." })
    ));
    return cards;
  }

  function viewPerformance() {
    if (!state.design) return [emptyWorkspaceNotice("Performance Center")];
    const m = state.design.result.metrics, devs = Object.entries(state.design.sizing.devices);
    const pwrSplit = state.design.result.power_breakdown || [];
    return [
      el("div", { className: "card page-enter", style: "margin-bottom:16px" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Performance Center & Efficiency" }), el("span", { className: "badge pass", textContent: `FoM ${(m.fom || 0).toFixed(1)} MHz·pF/mW` })),
        el("div", { className: "kpi-row" },
          el("div", { className: "kpi-card" }, el("div", { className: "lbl", textContent: "Analog FoM" }), el("div", { className: "val", style: "color:var(--cyan)", textContent: (m.fom || 0).toFixed(1) }), el("div", { className: "sub", textContent: "MHz · pF / mW" })),
          el("div", { className: "kpi-card" }, el("div", { className: "lbl", textContent: "Silicon Gate Area" }), el("div", { className: "val", textContent: `${(m.total_area_um2 || 0).toFixed(1)}` }), el("div", { className: "sub", textContent: "µm² total MOSFET area" })),
          el("div", { className: "kpi-card" }, el("div", { className: "lbl", textContent: "Total Power" }), el("div", { className: "val", textContent: eng(m.power_w, "W") }), el("div", { className: "sub", textContent: "Quiescent / Estimated" })),
          el("div", { className: "kpi-card ai-kpi" }, el("div", { className: "lbl", textContent: "Thermal Noise" }), el("div", { className: "val", textContent: m.noise_nv_rt_hz !== undefined ? `${m.noise_nv_rt_hz}` : "N/A" }), el("div", { className: "sub", textContent: "nV / √Hz input-referred" })),
          el("div", { className: "kpi-card" }, el("div", { className: "lbl", textContent: "Active Devices" }), el("div", { className: "val", textContent: String(devs.length) }), el("div", { className: "sub", textContent: state.design.spec.topology }))
        )
      ),
      pwrSplit.length ? el("div", { className: "card page-enter" },
        el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Stage-by-Stage Power Breakdown" }), el("span", { className: "badge info", textContent: eng(m.power_w, "W") })),
        el("div", { style: "display:flex;flex-direction:column;gap:10px" }, ...pwrSplit.map((p, idx) =>
          el("div", {},
            el("div", { style: "display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px" },
              el("span", { textContent: p.stage }),
              el("b", { className: "mono", style: "color:var(--cyan)", textContent: `${p.pct}% · ${eng(p.watts, "W")}` })
            ),
            el("div", { style: "height:8px;border-radius:999px;background:var(--bg);overflow:hidden;border:1px solid var(--line)" },
              el("div", { style: `height:100%;width:${Math.min(100, Math.max(2, p.pct))}%;background:${idx === 0 ? "var(--cyan)" : (idx === 1 ? "var(--violet)" : "var(--blue)")}` })
            )
          )
        ))
      ) : null
    ];
  }

  async function runAgentEvalBenchmark() {
    state.benchRunning = true;
    renderView();
    try {
      const r = await fetch("/api/benchmark");
      if (!r.ok) throw new Error("Benchmark failed.");
      state.benchmark = await r.json();
      toast(`Agent Benchmark: ${state.benchmark.pass_rate_pct}% pass rate across ${state.benchmark.total} circuits`, "ok");
    } catch (e) { toast(e.message, "err"); }
    finally { state.benchRunning = false; renderView(); }
  }

  function viewMonitor() {
    const pipe = el("div", { id: "liveMonitorPipe", className: "agent-pipeline" });
    renderAgentPipelineInto(pipe);
    const totalMs = Object.values(state.agentStats).reduce((a, b) => a + (b.elapsed_ms || 0), 0);
    const monCard = el("div", { className: "card page-enter", style: "margin-bottom:16px" },
      el("div", { className: "card-head" },
        el("div", {}, el("h3", { className: "card-title", textContent: "AI Agent Execution Monitor" }), el("div", { className: "card-sub", textContent: "Live LangGraph node telemetry from actual SSE events" })),
        el("span", { className: "badge ai", textContent: state.running ? "STREAMING" : `Total: ${totalMs.toFixed(0)} ms` })
      ),
      pipe,
      el("div", { className: "card-title", style: "font-size:14px;margin:12px 0 8px", textContent: "Execution Trace Log" }),
      el("div", { id: "liveLogList" }, ...(state.log.length ? state.log.map(l =>
        el("div", { style: "padding:6px 0;border-bottom:1px solid var(--line);font-size:12.5px" },
          el("span", { className: "badge info", style: "margin-right:8px", textContent: l.node.toUpperCase() }), l.msg
        )
      ) : [el("p", { style: "color:var(--muted);font-size:13px", textContent: "No trace recorded in this session yet. Run a design to watch agents live." })]))
    );

    const bm = state.benchmark;
    const benchCard = el("div", { className: "card page-enter" },
      el("div", { className: "card-head" },
        el("div", {}, el("h3", { className: "card-title", textContent: "Automated Agentic AI Evaluation Suite" }), el("div", { className: "card-sub", textContent: "End-to-end verification pass rate & latency benchmark across 6 topologies" })),
        el("button", { className: "btn btn-cyan", type: "button", disabled: state.benchRunning, textContent: state.benchRunning ? "Running Benchmark…" : "Run AI Eval Benchmark", onclick: runAgentEvalBenchmark })
      ),
      bm ? el("div", {},
        el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px" },
          el("span", { className: "badge pass", textContent: `Pass Rate: ${bm.pass_rate_pct}% (${bm.passed_count}/${bm.total})` }),
          el("span", { className: "badge info", textContent: `Suite Latency: ${bm.total_ms} ms` })
        ),
        el("div", { className: "scroll" }, el("table", {},
          el("thead", {}, el("tr", {}, ...["Benchmark Case", "Topology", "Rounds", "MC Yield", "Latency", "Status"].map(h => el("th", { textContent: h })))),
          el("tbody", {}, ...bm.cases.map(c => el("tr", {},
            el("td", { textContent: c.name }), el("td", { className: "num", textContent: c.topology }),
            el("td", { className: "num", textContent: String(c.rounds) }), el("td", { className: "num", textContent: `${c.mc_yield_pct}%` }),
            el("td", { className: "num", textContent: `${c.latency_ms} ms` }),
            el("td", {}, el("span", { className: `badge ${c.passed ? "pass" : "warn"}`, textContent: c.passed ? "PASS" : "TRADE-OFF" }))
          )))
        ))
      ) : el("p", { style: "color:var(--muted);margin:0;font-size:13px", textContent: "Click 'Run AI Eval Benchmark' to measure real pass rate and synthesis latency across all topologies." })
    );
    return [monCard, benchCard];
  }

  function viewComparison() {
    const hist = getHistory();
    if (hist.length < 2) {
      return [el("div", { className: "card page-enter" }, el("h3", { className: "card-title", textContent: "Design Comparison" }), el("p", { style: "color:var(--muted);margin-top:8px", textContent: "Save at least 2 designs by running prompts in AI Design Studio, then select any 2 to compare side-by-side." }))];
    }
    state.compareIds = state.compareIds.filter(id => hist.some(h => h.id === id));
    if (state.compareIds.length < 2) state.compareIds = [hist[0].id, hist[1].id];
    const [a, b] = state.compareIds.map(id => hist.find(x => x.id === id)).filter(Boolean);
    const selA = el("select", { onchange: e => { state.compareIds[0] = Number(e.target.value); renderView(); } }, ...hist.map(h => el("option", { value: h.id, textContent: `${h.ts} — ${h.data.spec.topology}`, selected: h.id === a?.id })));
    const selB = el("select", { onchange: e => { state.compareIds[1] = Number(e.target.value); renderView(); } }, ...hist.map(h => el("option", { value: h.id, textContent: `${h.ts} — ${h.data.spec.topology}`, selected: h.id === b?.id })));

    const rows = (a && b) ? [
      ["Topology", a.data.spec.topology, b.data.spec.topology],
      ["DC Gain", `${a.data.result.metrics.dc_gain_db.toFixed(1)} dB`, `${b.data.result.metrics.dc_gain_db.toFixed(1)} dB`],
      ["Bandwidth / GBW", eng(a.data.result.metrics.gbw_hz, "Hz"), eng(b.data.result.metrics.gbw_hz, "Hz")],
      ["Phase Margin", `${a.data.result.metrics.pm_deg.toFixed(1)}°`, `${b.data.result.metrics.pm_deg.toFixed(1)}°`],
      ["Slew Rate", `${a.data.result.metrics.slew_v_us.toFixed(1)} V/µs`, `${b.data.result.metrics.slew_v_us.toFixed(1)} V/µs`],
      ["Total Power", eng(a.data.result.metrics.power_w, "W"), eng(b.data.result.metrics.power_w, "W")],
      ["Silicon Area", `${(a.data.result.metrics.total_area_um2 || 0).toFixed(1)} µm²`, `${(b.data.result.metrics.total_area_um2 || 0).toFixed(1)} µm²`],
    ] : [];

    return [el("div", { className: "card page-enter" },
      el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Side-by-Side Design Comparison" })),
      el("div", { className: "form-grid", style: "margin-bottom:14px" }, el("div", { className: "field" }, el("label", { textContent: "Design A" }), selA), el("div", { className: "field" }, el("label", { textContent: "Design B" }), selB)),
      el("div", { className: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", { textContent: "Metric" }), el("th", { textContent: "Design A" }), el("th", { textContent: "Design B" }))), el("tbody", {}, ...rows.map(([k, va, vb]) => el("tr", {}, el("td", { textContent: k }), el("td", { className: "num", textContent: va }), el("td", { className: "num", textContent: vb }))))))
    )];
  }

  function viewKnowledge() {
    const archCard = el("div", { className: "card page-enter", style: "margin-bottom:16px" },
      el("div", { className: "card-head" },
        el("div", {}, el("h3", { className: "card-title", textContent: "CIRCUITMIND AI — Full-Stack Agentic & Electronics Architecture" }), el("div", { className: "card-sub", textContent: "LangGraph + Gemini · ngspice / Analytic Physics · Three.js 4-Mode 3D · KiCad & LTspice Export" })),
        el("div", { style: "display:flex;gap:8px;flex-wrap:wrap" },
          el("button", { className: "btn btn-cyan", type: "button", textContent: "Run AI Eval Benchmark", onclick: () => { state.view = "monitor"; renderSidebar(true); runAgentEvalBenchmark(); } }),
          el("a", { className: "btn btn-violet", href: "/docs", target: "_blank", rel: "noopener", textContent: "FastAPI Swagger (/docs)" })
        )
      ),
      el("div", { className: "mono", style: "font-size:12px;color:var(--cyan);padding:10px 12px;border-radius:9px;background:var(--bg);border:1px solid var(--line)" },
        "Pipeline: parse → topology → size → netlist → simulate (AC/Tran/PVT/MC/Noise/DRC) → verify ↻ refine (MAX_ITERS=3) → report"
      )
    );
    const topics = [
      ["CMOS Two-Stage Miller Op-Amp (Allen–Holberg)", "Uses compensation Cc = 0.22·CL (scaled for higher phase margin), gm1 = 2π·GBW·Cc, tail current I5 = max(SR·Cc, 0.1·gm1), second-stage gm6 = 2.2·gm1·CL/Cc, and zero-nulling resistor Rz = 1/gm6 to eliminate the RHP zero and boost phase margin."],
      ["Folded-Cascode OTA", "Single-stage high-gain architecture stacking cascode devices to achieve 70+ dB gain with dominant pole at CL, yielding wide bandwidth and naturally high phase margin without Miller compensation."],
      ["Common-Source Amplifier & Current Mirror", "Foundational analog building blocks: active PMOS load gain stage (Rout = ro1∥ro2) and high-swing cascode current mirror (Rout = gm4·ro4·ro2)."],
      ["Universal AI Circuit Synthesizer", "For any non-standard circuit (Sallen-Key filters, BJT Common-Emitter amplifiers, CMOS inverters, Wien bridge oscillators), Gemini + fallback templates compute component values, SPICE netlists, and IEEE grid schematics."],
      ["Noise, DRC/ERC & EDA Toolchain Exports", "Computes input-referred thermal noise (nV/√Hz), stage power breakdown, MOSFET saturation headroom, EM current density checks, and exports LTspice (.asc), KiCad (.kicad_sch), SPICE (.cir), and CSV BOM."],
      ["4-Mode Interactive Three.js 3D Graphics", "Dedicated 3D Hero Motherboard (GLSL scan + crystal core), Whole 3D Circuit Topology (multi-level VDD/Signal/Feedback/GND rails), Cyber 3D PCB, and Realistic CAD 3D Model View with X-Ray mode & Split 2D+3D sync."],
    ];
    return [
      archCard,
      el("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px", className: "page-enter" },
        ...topics.map(([t, d]) => el("div", { className: "card card-hover" }, el("h3", { className: "card-title", style: "margin-bottom:8px;color:var(--cyan)", textContent: t }), el("p", { style: "color:var(--muted);margin:0;font-size:13.5px;line-height:1.6", textContent: d })))
      ),
    ];
  }

  function viewHistory() {
    const hist = getHistory();
    const rows = hist.map(h => el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px;border-radius:10px;background:var(--bg-2);border:1px solid var(--line)" },
      el("div", { style: "flex:1;min-width:220px" },
        el("div", { style: "font-weight:600", textContent: `${h.data.sizing?.universal_design?.title || h.data.spec.topology} (${h.ts})` }),
        el("div", { style: "font-size:12px;color:var(--muted)", textContent: h.prompt.slice(0, 120) }),
        el("div", { className: "mono", style: "font-size:11.5px;color:var(--cyan);margin-top:3px", textContent: `Gain ${h.data.result.metrics.dc_gain_db.toFixed(1)} dB | BW ${eng(h.data.result.metrics.gbw_hz,"Hz")} | Power ${eng(h.data.result.metrics.power_w,"W")}` })
      ),
      el("div", { style: "display:flex;gap:8px" },
        el("button", { className: "btn btn-cyan", type: "button", textContent: "Load", onclick: () => { state.design = h.data; state.prompt = h.prompt; state.view = "workspace"; renderSidebar(); renderView(); } }),
        el("button", { className: "btn btn-danger", type: "button", textContent: "Delete", onclick: () => confirmDialog("Delete Design?", "Remove this saved design from history?", () => {
          localStorage.setItem(HIST_KEY, JSON.stringify(hist.filter(x => x.id !== h.id)));
          toast("Design deleted.", "ok");
          renderView();
        }) })
      )
    ));
    return [el("div", { className: "card page-enter" },
      el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Design History Archive" }), el("span", { className: "badge info", textContent: `${hist.length} Saved` })),
      rows.length ? el("div", { style: "display:flex;flex-direction:column;gap:9px" }, ...rows) : el("p", { style: "color:var(--muted)", textContent: "No saved designs yet." })
    )];
  }

  function viewSettings() {
    const redChk = el("input", { type: "checkbox", checked: state.prefs.reducedMotion, onchange: e => {
      state.prefs.reducedMotion = e.target.checked;
      document.body.classList.toggle("reduced-motion", state.prefs.reducedMotion);
      localStorage.setItem(PREF_KEY, JSON.stringify(state.prefs));
      toast("Animation preference updated.", "ok");
    } });
    return [el("div", { className: "card page-enter" },
      el("div", { className: "card-head" }, el("h3", { className: "card-title", textContent: "Platform Settings & Diagnostics" }), el("span", { className: "badge pass", textContent: "ONLINE" })),
      el("div", { style: "display:flex;flex-direction:column;gap:12px;margin-bottom:16px" },
        el("label", { style: "display:flex;align-items:center;gap:8px" }, redChk, "Reduce motion / disable subtle ambient animations"),
        el("div", { className: "mono", style: "font-size:12.5px;color:var(--muted)", textContent: `Backend LLM: ${state.health.llm} · ngspice binary: ${state.health.ngspice ? "Detected" : "Analytic Fallback Active"}` })
      ),
      el("button", { className: "btn btn-danger", type: "button", textContent: "Clear All Saved History", onclick: () => confirmDialog("Clear History?", "This will remove all locally stored designs.", () => {
        localStorage.removeItem(HIST_KEY);
        toast("Design history cleared.", "ok");
        renderView();
      }) })
    )];
  }

  const VIEWS = {
    dashboard: viewDashboard,
    studio: viewStudio,
    identification: viewIdentification,
    requirements: viewRequirements,
    workspace: viewWorkspace,
    pcb3d: view3DPCB,
    explorer: viewExplorer,
    calculator: viewCalculator,
    simulation: viewSimulation,
    optimization: viewOptimization,
    performance: viewPerformance,
    monitor: viewMonitor,
    comparison: viewComparison,
    knowledge: viewKnowledge,
    history: viewHistory,
    settings: viewSettings,
  };

  function animateViewCards() {
    if (isReducedMotion()) return;
    const M = window.Motion;
    const cards = document.querySelectorAll("#viewWrap .card, #viewWrap .kpi-card, #viewWrap .ws-panel");
    if (!cards.length) return;
    if (M && typeof M.animate === "function") {
      try {
        const anim = M.animate(cards, { opacity: [0.88, 1], y: [8, 0] }, {
          duration: 0.28,
          delay: M.stagger ? M.stagger(0.03) : 0,
          easing: [0.22, 1, 0.36, 1],
        });
        if (anim?.finished) {
          Promise.resolve(anim.finished).finally(() => cards.forEach(c => { c.style.opacity = ""; c.style.transform = ""; }));
        }
      } catch {}
    }
  }

  function renderView() {
    if (cleanup3D) { cleanup3D(); cleanup3D = null; }
    const fn = VIEWS[state.view] || viewDashboard;
    const vw = $("viewWrap");
    vw.replaceChildren(...fn().filter(Boolean));
    if (!isReducedMotion()) {
      const va = motionAnimate(vw, { opacity: [0.9, 1], y: [6, 0] }, { duration: 0.22, easing: [0.22, 1, 0.36, 1] });
      if (va?.finished) Promise.resolve(va.finished).finally(() => { vw.style.opacity = ""; vw.style.transform = ""; });
    }
    requestAnimationFrame(animateViewCards);
  }

  async function init() {
    renderSidebar(false);
    renderView();
    try {
      const [h, t] = await Promise.all([
        fetch("/api/health").then(r => r.json()),
        fetch("/api/topologies").then(r => r.json()),
      ]);
      state.health = h;
      state.topologies = t.topologies || {};
      $("tbLlmChip").textContent = `Model: ${h.llm}`;
      $("tbEngineChip").replaceChildren(el("span", { className: "dot" }), h.ngspice ? "ngspice" : "Analytic");
      $("sbHealthText").textContent = `Model: ${h.llm}`;
      if ($("heroAiStatus")) $("heroAiStatus").textContent = `Active model: ${h.llm}`;
      if (state.view === "identification") renderView();
    } catch {
      $("tbLlmChip").textContent = "Offline";
      $("sbHealthText").textContent = "Server offline";
    }
  }

  init();
})();
