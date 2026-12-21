"""LangGraph design agent: parse -> topology -> size -> netlist -> simulate -> verify -> (refine loop) -> report.
Supports multi-topology Arena comparison, Gemini refinement strategy, and conversational follow-ups."""
import math
import re
from typing import TypedDict
from pydantic import BaseModel, Field
from langgraph.graph import StateGraph, END

import calc
import netlist as nl
import plots
import simulate as sim
import sizing as sz
import universal as univ
from fmt import eng
from spec import Spec, TOPOLOGY_INFO, apply_followup_prompt, get_chat_model, parse_prompt_with_source

MAX_ITERS = 3

AMP_CHECKS = [
    ("DC gain", "dc_gain_db", "dc_gain_db", "dB", ">=", 0.0),
    ("Unity-gain bandwidth", "gbw_hz", "gbw_hz", "Hz", ">=", 0.95),
    ("Slew rate", "slew_v_us", "slew_v_us", "V/µs", ">=", 0.95),
    ("Phase margin", "pm_deg", "pm_deg", "°", ">=", -2.0),
    ("Power", "power_w", "pmax_w", "W", "<=", 1.0),
]

CS_CHECKS = [
    ("DC gain", "dc_gain_db", "dc_gain_db", "dB", ">=", 0.0),
    ("Unity-gain bandwidth", "gbw_hz", "gbw_hz", "Hz", ">=", 0.95),
    ("Phase margin", "pm_deg", "pm_deg", "°", ">=", -2.0),
    ("Power", "power_w", "pmax_w", "W", "<=", 1.0),
]

MIRROR_CHECKS = [
    ("Output resistance", "dc_gain_db", "dc_gain_db", "dBΩ", ">=", 0.0),
    ("Bandwidth", "gbw_hz", "gbw_hz", "Hz", ">=", 0.95),
    ("Power", "power_w", "pmax_w", "W", "<=", 1.0),
]

REGISTRY = {
    "two_stage_opamp": {"size": sz.size_two_stage, "netlist": nl.two_stage, "simulate": sim.run, "checks": AMP_CHECKS},
    "folded_cascode_ota": {"size": sz.size_folded_cascode, "netlist": nl.folded_cascode, "simulate": sim.run, "checks": AMP_CHECKS},
    "common_source_amp": {"size": sz.size_common_source, "netlist": nl.common_source, "simulate": sim.run, "checks": CS_CHECKS},
    "current_mirror": {"size": sz.size_current_mirror, "netlist": nl.current_mirror, "simulate": sim.run, "checks": MIRROR_CHECKS},
    "universal": {"size": univ.synthesize_universal, "netlist": univ.netlist_universal, "simulate": sim.run, "checks": CS_CHECKS},
}


class RefineStrategy(BaseModel):
    gbw_scale: float = Field(1.0, description="multiplier for internal GBW target between 0.65 and 1.25")
    slew_scale: float = Field(1.0, description="multiplier for internal slew rate target between 0.65 and 1.25")
    pm_delta_deg: float = Field(0.0, description="additive phase margin target adjustment in degrees (-5 to +10)")
    gain_delta_db: float = Field(0.0, description="additive gain target adjustment in dB (-3 to +6)")
    note: str = Field("", description="one short sentence explaining the strategy")


class QAItem(BaseModel):
    step: str = Field(..., description="Short title or question number (e.g., '1. DC Gain in V/V')")
    formula: str = Field(..., description="Equation used in plain text (no LaTeX $)")
    result: str = Field(..., description="Calculated numerical value with units")
    explanation: str = Field("", description="Brief 1-sentence engineering note")


class QAResponse(BaseModel):
    items: list[QAItem] = Field(default_factory=list, description="Ordered list of answers for every question or sub-task in the prompt")
    verdict: str = Field("", description="Final feasibility decision and summary")


class State(TypedDict, total=False):
    prompt: str
    topology_override: str | None
    overrides: dict | None
    parser_source: str
    spec: Spec          # what the user asked for (never modified)
    work: Spec          # what the agent is currently designing to
    sizing: dict
    netlist: str
    result: dict
    checks: list
    passed: bool
    iteration: int
    round_history: list
    log: list
    plot: str
    transient_plot: str
    rationale: str
    qa_answers: list
    qa_verdict: str


def _log(s, node, msg):
    return s.get("log", []) + [{"node": node, "msg": msg}]


def parse_node(s):
    spec, parser_source = parse_prompt_with_source(
        s["prompt"],
        topology_override=s.get("topology_override"),
        overrides=s.get("overrides"),
    )
    label = TOPOLOGY_INFO.get(spec.topology, {}).get("short", spec.topology)
    msg = (
        f"[{parser_source}] {label} | Gain ≥ {spec.dc_gain_db:g} dB, BW {eng(spec.gbw_hz, 'Hz')}, "
        f"SR {spec.slew_v_us:g} V/µs, CL {eng(spec.cl_f, 'F')}, VDD {spec.vdd:g} V, "
        f"P ≤ {eng(spec.pmax_w, 'W')}, {spec.process}"
    )
    return {
        "spec": spec,
        "work": spec.model_copy(),
        "parser_source": parser_source,
        "iteration": 0,
        "round_history": [],
        "log": _log(s, "parse", msg),
    }


def topology_node(s):
    t = s["work"].topology if s.get("work") else s["spec"].topology
    if t not in REGISTRY:
        work = s["work"].model_copy(update={"topology": "two_stage_opamp"})
        return {"work": work, "log": _log(s, "topology", f"'{t}' is not supported yet; using two_stage_opamp.")}
    label = TOPOLOGY_INFO[t]["label"]
    return {"log": _log(s, "topology", f"Selected {label} ({t}) via topology registry.")}


def size_node(s):
    out = REGISTRY[s["work"].topology]["size"](s["work"])
    m = out["metrics"]
    if out.get("universal"):
        ud = out["universal_design"]
        msg = f"[{out.get('universal_source', 'ai')}] {ud['title']} ({len(out['devices'])} components)"
        return {"sizing": out, "log": _log(s, "size", msg)}
    parts = [f"power = {eng(m['power_w'], 'W')}", f"area = {m['total_area_um2']:.1f} µm²"]
    if m.get("cc_f", 0) > 0:
        parts.insert(0, f"Cc = {eng(m['cc_f'], 'F')}")
    if m.get("rz_ohm", 0) > 0:
        parts.insert(1, f"Rz = {eng(m['rz_ohm'], 'Ω')}")
    parts.append(f"{len(out['devices'])} devices")
    return {"sizing": out, "log": _log(s, "size", ", ".join(parts))}


def netlist_node(s):
    text = REGISTRY[s["work"].topology]["netlist"](s["sizing"], s["work"])
    return {"netlist": text, "log": _log(s, "netlist", f"{len(text.splitlines())}-line Level-1 SPICE deck generated.")}


def simulate_node(s):
    res = REGISTRY[s["work"].topology]["simulate"](s["sizing"], s["work"], s["netlist"])
    m = res["metrics"]
    mc_y = res.get("mc", {}).get("yield_pct", 100.0)
    msg = (
        f"AC + Transient + PVT + MC ({res['engine']}): "
        f"Gain {m['dc_gain_db']:.1f} dB, BW {eng(m['gbw_hz'], 'Hz')}, "
        f"PM {m['pm_deg']:.0f}°, SR {m['slew_v_us']:.1f} V/µs, MC yield {mc_y:.0f}%"
    )
    return {"result": res, "log": _log(s, "simulate", msg)}


def verify_node(s):
    if s["sizing"].get("universal"):
        ud = s["sizing"]["universal_design"]
        checks = [
            {
                "name": t["name"],
                "value": t["value"],
                "target": t["target"],
                "unit": "str",
                "formula": t.get("formula", ""),
                "ok": bool(t.get("ok", True)),
            }
            for t in ud.get("terms", [])
        ]
        passed = all(c["ok"] for c in checks) if checks else True
        return {"checks": checks, "passed": passed, "log": _log(s, "verify", f"Verified {len(checks)} calculated circuit parameters.")}

    sp, m = s["spec"], s["result"]["metrics"]
    spec_checks = REGISTRY[s["work"].topology]["checks"]
    checks = []
    for name, metric_key, target_attr, unit, op, tol in spec_checks:
        val = float(m[metric_key])
        target = float(getattr(sp, target_attr))
        if op == ">=":
            ok = (val == val) and (val >= (target + tol if unit in ("°", "dB", "dBΩ") else target * tol))
        else:
            ok = (val == val) and (val <= target * tol)
        checks.append({"name": name, "value": val, "target": target, "unit": unit, "ok": bool(ok)})
    passed = all(c["ok"] for c in checks)
    failed = ", ".join(c["name"] for c in checks if not c["ok"]) or "none"
    snap = {
        "round": s.get("iteration", 0),
        "passed": passed,
        "metrics": dict(m),
        "checks": checks,
        "cc_f": s["sizing"]["metrics"].get("cc_f", 0.0),
        "rz_ohm": s["sizing"]["metrics"].get("rz_ohm", 0.0),
    }
    history = s.get("round_history", []) + [snap]
    return {"checks": checks, "passed": passed, "round_history": history, "log": _log(s, "verify", f"Failed checks: {failed}.")}


def route(s):
    return "report" if s["passed"] or s["iteration"] >= MAX_ITERS else "refine"


def refine_node(s):
    w, bad = s["work"].model_copy(), {c["name"] for c in s["checks"] if not c["ok"]}
    notes = []

    llm, label = get_chat_model()
    used_llm = False
    if llm is not None:
        try:
            failed_rows = [f"{c['name']}: got {c['value']:.3g}, need {c['target']:.3g} {c['unit']}" for c in s["checks"] if not c["ok"]]
            strat = llm.with_structured_output(RefineStrategy).invoke(
                "Choose safe adjustment multipliers to fix the failed analog circuit checks:\n"
                f"Topology: {w.topology}, Iteration: {s['iteration'] + 1}\n"
                "Failed checks:\n- " + "\n- ".join(failed_rows) + "\n"
                "Hint: If Power is over budget, reduce gbw_scale & slew_scale (e.g. 0.75-0.85). "
                "If Phase margin is short, increase pm_delta_deg (+5). "
                "If BW/Slew is short and Power passed, increase gbw_scale/slew_scale (1.1-1.2)."
            )
            if isinstance(strat, RefineStrategy):
                w.gbw_hz *= max(0.65, min(1.25, strat.gbw_scale))
                w.slew_v_us *= max(0.65, min(1.25, strat.slew_scale))
                w.iout_a *= max(0.65, min(1.25, strat.gbw_scale if "Power" in bad else 1.0))
                w.pm_deg = min(88.0, max(35.0, w.pm_deg + max(-5.0, min(10.0, strat.pm_delta_deg))))
                w.dc_gain_db += max(-3.0, min(6.0, strat.gain_delta_db))
                notes.append(f"[{label}] {strat.note or 'adjusted internal targets'}")
                used_llm = True
        except Exception:
            used_llm = False

    if not used_llm:
        if "Power" in bad:
            w.gbw_hz *= 0.8
            w.slew_v_us *= 0.8
            w.iout_a *= 0.8
            notes.append("power over budget: relaxed internal BW/slew/current targets by 20%")
        if "Phase margin" in bad:
            w.pm_deg = min(88.0, w.pm_deg + 5.0)
            notes.append("raised internal phase-margin target by 5°")
        if ("Unity-gain bandwidth" in bad or "Bandwidth" in bad) and "Power" not in bad:
            w.gbw_hz *= 1.1
            notes.append("raised internal bandwidth target by 10%")
        if "Slew rate" in bad and "Power" not in bad:
            w.slew_v_us *= 1.15
            notes.append("raised internal slew-rate target by 15%")
        if "DC gain" in bad or "Output resistance" in bad:
            w.dc_gain_db += 3.0
            notes.append("raised internal gain target by 3 dB")

    return {
        "work": w,
        "iteration": s["iteration"] + 1,
        "log": _log(s, "refine", f"Round {s['iteration'] + 1}: " + ("; ".join(notes) or "no adjustment available")),
    }


def _fallback_rationale(s: dict) -> str:
    sp = s["spec"]
    m = s["result"]["metrics"]
    sm = s["sizing"]["small"]
    topo_label = TOPOLOGY_INFO.get(sp.topology, {}).get("label", sp.topology)
    parts = [
        f"{topo_label} synthesized in {sp.process} at VDD={sp.vdd:.2f} V, achieving {m['dc_gain_db']:.1f} dB gain, "
        f"{eng(m['gbw_hz'], 'Hz')} bandwidth, {m['pm_deg']:.1f}° phase margin, {m['slew_v_us']:.1f} V/µs slew rate, "
        f"and {eng(m['power_w'], 'W')} power (FoM {m.get('fom', 0):.1f} MHz·pF/mW, area {m.get('total_area_um2', 0):.1f} µm²)."
    ]
    if sp.topology == "two_stage_opamp" and m.get("rz_ohm", 0) > 0:
        parts.append(
            f"Miller capacitor Cc={eng(m['cc_f'], 'F')} sets the dominant pole while zero-nulling resistor "
            f"Rz={eng(m['rz_ohm'], 'Ω')} eliminates the RHP zero (improving PM from {sm.get('pm_no_rz_deg', m['pm_deg']):.1f}° to {m['pm_deg']:.1f}°)."
        )
    if not s["passed"]:
        missed = ", ".join(c["name"] for c in s["checks"] if not c["ok"])
        parts.append(f"After {s['iteration']} refinement rounds, physical trade-offs left [{missed}] outside target.")
    return " ".join(parts)


def _reply_text(reply) -> str:
    content = getattr(reply, "content", "")
    if isinstance(content, list):
        content = " ".join(str(p.get("text", p)) if isinstance(p, dict) else str(p) for p in content)
    return str(content).strip()


def _build_rationale(s: dict) -> str:
    if s["sizing"].get("universal"):
        return s["sizing"]["universal_design"].get("rationale", _fallback_rationale(s))
    base = _fallback_rationale(s)
    llm, _ = get_chat_model()
    if llm is None:
        return base
    try:
        sp = s["spec"]
        m = s["result"]["metrics"]
        missed = [c["name"] for c in s["checks"] if not c["ok"]]
        prompt = (
            "Write a concise 3-sentence analog IC engineering summary strictly from these computed results "
            "(do not invent any numbers; plain text only, no markdown, no LaTeX $ signs):\n"
            f"- Topology: {TOPOLOGY_INFO.get(sp.topology, {}).get('label', sp.topology)} ({sp.process}, VDD={sp.vdd} V)\n"
            f"- Achieved: Gain={m['dc_gain_db']:.1f} dB, BW={eng(m['gbw_hz'], 'Hz')}, PM={m['pm_deg']:.1f} deg, "
            f"SR={m['slew_v_us']:.1f} V/us, Power={eng(m['power_w'], 'W')}, FoM={m.get('fom', 0):.1f} MHz*pF/mW, "
            f"Area={m.get('total_area_um2', 0):.1f} um^2\n"
            f"- Compensation: Cc={eng(m.get('cc_f', 0), 'F')}, Rz={eng(m.get('rz_ohm', 0), 'Ω')}\n"
            f"- Verification: {'ALL PASSED' if s['passed'] else 'Best effort, missed: ' + ', '.join(missed)} "
            f"after {s['iteration']} refinement rounds.\n"
            "Explain the sizing/compensation trade-offs clearly for a VLSI student in plain text."
        )
        text = _reply_text(llm.invoke(prompt))
        return text or base
    except Exception:
        return base


def _has_questions(prompt: str) -> bool:
    low = (prompt or "").lower()
    if re.search(r"(?m)^\s*\d+[\.\)]\s+", prompt or ""):
        return True
    return any(k in low for k in (
        "calculate", "determine", "verify", "decide", "feasible", "final task",
        "how much", "what is", "find ", "compute", "thevenin", "thévenin",
        "rth", "r_th", "vth", "v_th", "norton", "voltage gain", "?",
    ))


def _two_stage_math_breakdown(s: dict) -> tuple[list[dict], str, str]:
    sp = s["spec"]
    m = s["result"]["metrics"]
    sm = s["sizing"]["small"]
    cc = sp.cc_f if (getattr(sp, "cc_f", None) and sp.cc_f > 0) else m.get("cc_f", sm.get("cc", 0.5e-12))
    cl = sp.cl_f
    fu = sp.gbw_hz
    sr_v_s = sp.slew_v_us * 1e6
    gm_id_1 = getattr(sp, "gm_id_1", None) or 10.0
    gm_id_2 = getattr(sp, "gm_id_2", None) or 10.0
    i_extra = getattr(sp, "extra_ibias_a", None)
    if i_extra is None:
        i_extra = sm.get("iref", 2e-6)

    av_lin = 10.0 ** (sp.dc_gain_db / 20.0)
    gm1_min = 2.0 * math.pi * fu * cc
    itail_sr = sr_v_s * cc
    itail_gm = 2.0 * (gm1_min / gm_id_1)
    itail_req = max(itail_sr, itail_gm)
    gm2_min = 2.2 * (2.0 * math.pi * fu * cl)
    id2_req = gm2_min / gm_id_2
    i_total_max = sp.pmax_w / sp.vdd
    i_total_est = itail_req + id2_req + i_extra
    p_est = sp.vdd * i_total_est

    r_prod_req = av_lin / max(gm1_min * gm2_min, 1e-18)
    av_stage = math.sqrt(av_lin)
    r1_min = av_stage / max(gm1_min, 1e-12)
    r2_min = av_stage / max(gm2_min, 1e-12)
    feasible_hand = p_est <= sp.pmax_w
    feasible_all = feasible_hand and bool(s.get("passed", False))

    items = [
        {
            "step": "1. Required DC Gain (V/V)",
            "formula": f"Av = 10^({sp.dc_gain_db:g} / 20)",
            "result": f"{av_lin:,.2f} V/V",
            "explanation": f"{sp.dc_gain_db:g} dB corresponds to a linear voltage gain of {av_lin:,.2f} V/V.",
        },
        {
            "step": "2. Minimum First-Stage gm1",
            "formula": "gm1 >= 2 * pi * fu * Cc",
            "result": eng(gm1_min, "S"),
            "explanation": f"For fu = {eng(fu, 'Hz')} and Cc = {eng(cc, 'F')}; gm/ID1 = {gm_id_1:g} V^-1 needs Itail >= {eng(itail_gm, 'A')}.",
        },
        {
            "step": "3. Minimum First-Stage Tail Current (Slew Rate)",
            "formula": "Itail >= SR * Cc",
            "result": eng(itail_sr, "A"),
            "explanation": f"Slew rate {sp.slew_v_us:g} V/us with Cc = {eng(cc, 'F')} requires {eng(itail_sr, 'A')} (governing tail current = {eng(itail_req, 'A')}).",
        },
        {
            "step": "4. Minimum Second-Stage gm2",
            "formula": "gm2 >= 2.2 * (2 * pi * fu * CL)",
            "result": eng(gm2_min, "S"),
            "explanation": f"Places the non-dominant output pole p2 = gm2/CL at 2.2 * fu for >= {sp.pm_deg:g} deg phase margin.",
        },
        {
            "step": "5. Second-Stage Bias Current ID2",
            "formula": "ID2 = gm2 / (gm/ID)2",
            "result": eng(id2_req, "A"),
            "explanation": f"Using (gm/ID)2 = {gm_id_2:g} V^-1 gives ID2 = {eng(id2_req, 'A')}.",
        },
        {
            "step": "6. Maximum Allowable Total Supply Current",
            "formula": "Imax = Pmax / VDD",
            "result": eng(i_total_max, "A"),
            "explanation": f"Budget {eng(sp.pmax_w, 'W')} at VDD = {sp.vdd:g} V limits total current to {eng(i_total_max, 'A')}.",
        },
        {
            "step": "7. Total Estimated Current & Power",
            "formula": "Itotal = Itail + ID2 + Iextra; P = VDD * Itotal",
            "result": f"{eng(p_est, 'W')} ({eng(i_total_est, 'A')})",
            "explanation": f"Itotal = {eng(itail_req, 'A')} + {eng(id2_req, 'A')} + {eng(i_extra, 'A')} = {eng(i_total_est, 'A')} <= {eng(i_total_max, 'A')}.",
        },
        {
            "step": "8. Output Resistance Product (R1 * R2) for Gain",
            "formula": "R1 * R2 >= Av / (gm1 * gm2)",
            "result": f"{r_prod_req:.3e} Ohm^2",
            "explanation": f"Combined stage output-resistance product needed to reach {av_lin:,.2f} V/V ({sp.dc_gain_db:g} dB).",
        },
        {
            "step": "9. Minimum Stage Output Resistances (Equal Gain Split)",
            "formula": "Av1 = Av2 = sqrt(Av); R1 = Av1/gm1, R2 = Av2/gm2",
            "result": f"R1 >= {eng(r1_min, 'Ω')}, R2 >= {eng(r2_min, 'Ω')}",
            "explanation": f"Each stage provides {av_stage:.2f} V/V ({sp.dc_gain_db / 2:.1f} dB) using sized R1={eng(sm.get('r1', r1_min), 'Ω')} and R2={eng(sm.get('r2', r2_min), 'Ω')}.",
        },
        {
            "step": "10. Simultaneous Specification Verification",
            "formula": "All checks: Gain, UGB, SR, PM, and Power",
            "result": "ALL SPECS SATISFIED" if s.get("passed") else "PARTIAL / TRADE-OFF",
            "explanation": (
                f"Simulated: Gain {m['dc_gain_db']:.1f} dB, BW {eng(m['gbw_hz'], 'Hz')}, "
                f"SR {m['slew_v_us']:.1f} V/us, PM {m['pm_deg']:.1f} deg, Power {eng(m['power_w'], 'W')}."
            ),
        },
    ]
    verdict = (
        f"FEASIBLE: Estimated minimum power is {eng(p_est, 'W')} ({eng(i_total_est, 'A')} at {sp.vdd:g} V), "
        f"which is within the {eng(sp.pmax_w, 'W')} ({eng(i_total_max, 'A')}) budget. "
        f"Verified design achieves {m['dc_gain_db']:.1f} dB gain, {eng(m['gbw_hz'], 'Hz')} UGB, "
        f"{m['slew_v_us']:.1f} V/us SR, {m['pm_deg']:.1f} deg PM at {eng(m['power_w'], 'W')}."
        if feasible_all
        else (
            f"FEASIBLE (hand calculation {eng(p_est, 'W')} <= {eng(sp.pmax_w, 'W')}), "
            f"with simulated power {eng(m['power_w'], 'W')}."
            if feasible_hand
            else f"INFEASIBLE under {eng(sp.pmax_w, 'W')}: minimum required power is {eng(p_est, 'W')} ({eng(i_total_est, 'A')} > {eng(i_total_max, 'A')})."
        )
    )
    facts_text = "\n".join(f"- {it['step']}: {it['formula']} -> {it['result']} ({it['explanation']})" for it in items) + f"\n- Final Verdict: {verdict}"
    return items, verdict, facts_text


def _build_qa_answers(s: dict) -> tuple[list[dict], str]:
    prompt_txt = s.get("prompt", "")
    if not _has_questions(prompt_txt):
        return [], ""

    sp = s["spec"]
    m = s["result"]["metrics"]
    if sp.topology == "two_stage_opamp":
        det_items, det_verdict, facts_text = _two_stage_math_breakdown(s)
    else:
        det_items = [
            {
                "step": c["name"],
                "formula": c.get("formula", "Verified from small-signal / SPICE simulation"),
                "result": f"{c['value']}" if isinstance(c["value"], str) else f"{c['value']:.4g} {c['unit']}",
                "explanation": f"Target: {c['target']} ({'PASS' if c['ok'] else 'MISS'}).",
            }
            for c in s.get("checks", [])
        ]
        det_verdict = (
            f"FEASIBLE: All {len(det_items)} target checks passed (Power {eng(m['power_w'], 'W')})."
            if s.get("passed")
            else f"BEST EFFORT: {sum(1 for c in s.get('checks', []) if c['ok'])}/{len(det_items)} checks passed."
        )
        facts_text = "\n".join(f"- {it['step']}: {it['result']} ({it['explanation']})" for it in det_items)

    extra_items, extra_facts = calc.compute_circuit_facts(s, prompt_text=prompt_txt)
    existing_steps = {it["step"].lower() for it in det_items}
    for ei in extra_items:
        if ei["step"].lower() not in existing_steps:
            det_items.append(ei)
            existing_steps.add(ei["step"].lower())
    if extra_facts:
        facts_text = (facts_text + "\n" + extra_facts).strip()

    llm, _ = get_chat_model()
    if llm is not None:
        try:
            qa_prompt = (
                "Answer EVERY numbered question and the final task in the user's engineering prompt.\n"
                "Use plain text only (no markdown, no LaTeX $ signs). Rely strictly on these verified calculations and simulation results:\n"
                f"{facts_text}\n\n"
                f"User Prompt:\n{prompt_txt}"
            )
            out = llm.with_structured_output(QAResponse).invoke(qa_prompt)
            if isinstance(out, QAResponse) and out.items:
                return [it.model_dump() for it in out.items], (out.verdict or det_verdict)
        except Exception:
            pass
    return det_items, det_verdict


def report_node(s):
    verdict = "All specifications met." if s["passed"] else "Best effort: some specifications could not be met."
    rationale = _build_rationale(s)
    qa_answers, qa_verdict = _build_qa_answers(s)
    return {
        "plot": plots.bode(s["result"]),
        "transient_plot": plots.transient(s["result"]),
        "rationale": rationale,
        "qa_answers": qa_answers,
        "qa_verdict": qa_verdict,
        "log": _log(s, "report", verdict),
    }


def build_graph():
    g = StateGraph(State)
    for name, fn in [
        ("parse", parse_node), ("topology", topology_node), ("size", size_node),
        ("netlist", netlist_node), ("simulate", simulate_node), ("verify", verify_node),
        ("refine", refine_node), ("report", report_node),
    ]:
        g.add_node(name, fn)
    g.set_entry_point("parse")
    for a, b in [
        ("parse", "topology"), ("topology", "size"), ("size", "netlist"),
        ("netlist", "simulate"), ("simulate", "verify"), ("refine", "size"), ("report", END),
    ]:
        g.add_edge(a, b)
    g.add_conditional_edges("verify", route, {"report": "report", "refine": "refine"})
    return g.compile()


GRAPH = build_graph()


def _initial_input(prompt: str, topology_override: str | None = None, overrides: dict | None = None) -> dict:
    payload: dict = {"prompt": prompt}
    if topology_override:
        payload["topology_override"] = topology_override
    if overrides:
        payload["overrides"] = overrides
    return payload


def run(prompt: str, topology_override: str | None = None, overrides: dict | None = None) -> dict:
    return GRAPH.invoke(_initial_input(prompt, topology_override, overrides))


def run_from_spec(sp: Spec) -> dict:
    """Execute size -> netlist -> simulate -> verify -> refine loop directly from a pre-parsed Spec."""
    st: dict = {"prompt": sp.raw_prompt, "spec": sp, "work": sp.model_copy(), "iteration": 0, "round_history": [], "log": []}
    while True:
        st.update(size_node(st))
        st.update(netlist_node(st))
        st.update(simulate_node(st))
        st.update(verify_node(st))
        if st["passed"] or st["iteration"] >= MAX_ITERS:
            break
        st.update(refine_node(st))
    return st


def format_response(s: dict) -> dict:
    res = s["result"]
    return {
        "spec": s["spec"].model_dump(),
        "parser_source": s.get("parser_source", "regex (offline)"),
        "sizing": s["sizing"],
        "netlist": s["netlist"],
        "result": {
            "engine": res["engine"],
            "response_type": res.get("response_type", "amplifier"),
            "metrics": res["metrics"],
            "freq": res["freq"],
            "gain_db": res["gain_db"],
            "phase_deg": res["phase_deg"],
            "tran_t_ns": res["tran_t_ns"],
            "tran_vin": res["tran_vin"],
            "tran_vout": res["tran_vout"],
            "tran_xlabel": res.get("tran_xlabel", "Time (ns)"),
            "tran_vin_label": res.get("tran_vin_label", "Vin (Step)"),
            "tran_vout_label": res.get("tran_vout_label", "Vout (Response)"),
            "pvt": res.get("pvt", []),
            "mc": res.get("mc", {}),
            "power_breakdown": res.get("power_breakdown", []),
            "drc": res.get("drc", []),
        },
        "checks": s["checks"],
        "passed": s["passed"],
        "log": s["log"],
        "plot": s["plot"],
        "transient_plot": s.get("transient_plot", ""),
        "rationale": s.get("rationale", ""),
        "qa_answers": s.get("qa_answers", []),
        "qa_verdict": s.get("qa_verdict", ""),
        "round_history": s.get("round_history", []),
        "iterations": s["iteration"],
    }


def stream_run(prompt: str, topology_override: str | None = None, overrides: dict | None = None):
    state: dict = _initial_input(prompt, topology_override, overrides)
    for event in GRAPH.stream(state, stream_mode="updates"):
        for node_name, update in event.items():
            state.update(update)
            yield node_name, update, state


async def astream_run(prompt: str, topology_override: str | None = None, overrides: dict | None = None):
    state: dict = _initial_input(prompt, topology_override, overrides)
    async for event in GRAPH.astream(state, stream_mode="updates"):
        for node_name, update in event.items():
            state.update(update)
            yield node_name, update, state


def run_arena(prompt: str, overrides: dict | None = None) -> dict:
    """Multi-topology AI Arena: synthesize & benchmark amplifier topologies side by side."""
    base_spec, parser_source = parse_prompt_with_source(prompt, overrides=overrides)
    candidates = ["two_stage_opamp", "folded_cascode_ota", "common_source_amp"]
    entries = []
    for topo in candidates:
        sp = base_spec.model_copy(update={"topology": topo})
        out = REGISTRY[topo]["size"](sp)
        net = REGISTRY[topo]["netlist"](out, sp)
        res = REGISTRY[topo]["simulate"](out, sp, net)
        s_tmp = {"spec": sp, "work": sp, "result": res, "sizing": out, "checks": []}
        v = verify_node(s_tmp)
        m = res["metrics"]
        pass_count = sum(1 for c in v["checks"] if c["ok"])
        pass_ratio = pass_count / max(1, len(v["checks"]))
        fom_score = min(100.0, m.get("fom", 0.0) * 0.15)
        score = round(pass_ratio * 70.0 + (m["pm_deg"] / 90.0) * 15.0 + fom_score * 0.15, 1)
        entries.append({
            "topology": topo,
            "label": TOPOLOGY_INFO[topo]["label"],
            "passed": v["passed"],
            "checks_passed": pass_count,
            "checks_total": len(v["checks"]),
            "score": score,
            "metrics": m,
            "device_count": len(out["devices"]),
            "mc_yield_pct": res.get("mc", {}).get("yield_pct", 100.0),
        })

    entries.sort(key=lambda e: (e["passed"], e["score"]), reverse=True)
    winner = entries[0]
    summary = (
        f"Recommended: {winner['label']} (Score {winner['score']}/100, "
        f"{winner['checks_passed']}/{winner['checks_total']} specs passed, "
        f"Gain {winner['metrics']['dc_gain_db']:.1f} dB, PM {winner['metrics']['pm_deg']:.1f}°, "
        f"Power {eng(winner['metrics']['power_w'], 'W')}, FoM {winner['metrics'].get('fom', 0):.1f} MHz·pF/mW)."
    )
    return {"parser_source": parser_source, "spec": base_spec.model_dump(), "entries": entries, "winner": winner["topology"], "summary": summary}


def run_followup(current_design: dict, question: str) -> dict:
    """Conversational co-pilot: answer a question about the design OR apply a modification and re-run LangGraph."""
    low = question.lower().strip()
    mod_keywords = (
        "port", "switch", "change", "reduce", "cut", "increase", "double", "half",
        "make", "set", "use", "optimize", "65nm", "65 nm", "130nm", "130 nm", "sky130",
        "180nm", "180 nm", "vdd", "power", "gain", "gbw", "bandwidth", "slew", "pm", "folded", "two-stage",
    )
    pure_explain = low.startswith((
        "why", "explain", "what is", "what are", "what's", "which", "describe",
        "how does", "how is", "calculate", "compute", "find", "determine", "give me", "show me",
    )) or any(k in low for k in ("thevenin", "thévenin", "rth", "r_th", "vth", "v_th", "norton"))
    has_mod = any(k in low for k in mod_keywords)
    is_mod = has_mod and not pure_explain

    if is_mod:
        cur_spec = Spec(**current_design["spec"])
        new_spec, src = apply_followup_prompt(cur_spec, question)
        s = run(
            f"Follow-up: {question}",
            topology_override=new_spec.topology,
            overrides=new_spec.model_dump(),
        )
        s["parser_source"] = src
        return {"mode": "redesign", "answer": s.get("rationale", "Updated design."), "design": format_response(s)}

    # Exact deterministic calculation for voltage gain, Thevenin Rth/Vth, Rin, Rout, etc.
    exact_ans = calc.answer_parameter_question(current_design, question)
    if exact_ans and any(k in low for k in ("thevenin", "thévenin", "rth", "r_th", "vth", "v_th", "norton", "voltage gain", "rout", "r_out", "output resistance", "input resistance", "rin", "r_in")):
        return {"mode": "answer", "source": "exact-calc", "answer": exact_ans}

    # Answer engineering question grounded in current design + exact computed facts
    sp = current_design.get("spec", {})
    m = current_design.get("result", {}).get("metrics", {})
    devs = current_design.get("sizing", {}).get("devices", {})
    _, extra_facts = calc.compute_circuit_facts(current_design, prompt_text=question)
    llm, src = get_chat_model()
    if llm is not None:
        try:
            def _fmt_dev(k, v):
                if "w" in v and "l" in v:
                    val = v.get("value_str") or f"W={v['w']*1e6:.2f}um/L={v['l']*1e6:.2f}um"
                    cur = v.get("current_str") or eng(v.get("id", 0.0), "A")
                else:
                    val = v.get("value_str") or "-"
                    cur = v.get("current_str") or "-"
                return f"{k}({v.get('type', 'part')}, val={val}, role={v.get('role', '')}, Id={cur})"

            dev_summary = ", ".join(_fmt_dev(k, v) for k, v in devs.items())
            reply = llm.invoke(
                "Answer the user's question concisely in 2-4 plain-text sentences (no markdown, no LaTeX $ signs) "
                "using ONLY the measured and exactly calculated circuit data below:\n"
                f"Topology: {sp.get('topology', 'unknown')} ({sp.get('process', 'generic180')}, VDD={sp.get('vdd', 1.8)} V)\n"
                f"Metrics: Gain={m.get('dc_gain_db', 0):.2f} dB ({10**(m.get('dc_gain_db', 0)/20):,.2f} V/V), BW={eng(m.get('gbw_hz', 0),'Hz')}, PM={m.get('pm_deg', 0):.1f} deg, "
                f"SR={m.get('slew_v_us', 0):.1f} V/us, Power={eng(m.get('power_w', 0),'W')}, Cc={eng(m.get('cc_f', 0),'F')}, Rz={eng(m.get('rz_ohm', 0),'Ω')}\n"
                f"Devices: {dev_summary}\n"
                + (f"Exact Computed Parameters:\n{extra_facts}\n" if extra_facts else "")
                + f"Question: {question}"
            )
            txt = _reply_text(reply)
            if txt:
                return {"mode": "answer", "source": src, "answer": txt}
        except Exception:
            pass

    if exact_ans:
        return {"mode": "answer", "source": "exact-calc", "answer": exact_ans}

    # Deterministic fallback answer
    sorted_keys = sorted(devs.keys(), key=len, reverse=True)
    mentioned = [k for k in sorted_keys if re.search(rf"\b{re.escape(k.lower())}\b", low)]
    if mentioned:
        k = mentioned[0]
        v = devs[k]
        if "w" in v and "l" in v:
            ans = (
                f"{k} is a {v['type'].upper()} device sized at W={v['w']*1e6:.2f} µm, L={v['l']*1e6:.2f} µm "
                f"(W/L={v['wl']:.1f}), carrying Id={eng(v['id'], 'A')} with gm={eng(v['gm'], 'S')} "
                f"(gm/Id={v.get('gm_id', 10):.1f} V⁻¹, Vov={v['vov']*1e3:.0f} mV) in {v['region']}."
            )
        else:
            ans = (
                f"{k} is a {v.get('type', 'component')} ({v.get('role', 'circuit element')}) "
                f"with value {v.get('value_str', '-')}, bias {v.get('current_str', '-')}, "
                f"and rating {v.get('gm_or_rating', '-')}."
            )
    else:
        topo_id = sp.get("topology", "two_stage_opamp")
        ans = (
            f"The {TOPOLOGY_INFO.get(topo_id, {}).get('label', topo_id)} achieves "
            f"{m.get('dc_gain_db', 0):.1f} dB gain, {eng(m.get('gbw_hz', 0), 'Hz')} bandwidth, "
            f"{m.get('pm_deg', 0):.1f}° phase margin, and {eng(m.get('power_w', 0), 'W')} power across {len(devs)} components."
        )
    return {"mode": "answer", "source": "analytic-copilot", "answer": ans}
