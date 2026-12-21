"""Deterministic electrical parameter calculator for accurate Q&A and follow-up answers.
Computes exact values for Voltage Gain (V/V & dB), Thevenin Equivalent (Vth, Rth, IN),
Input/Output Resistance (Rin, Rout), and BJT/CMOS small-signal parameters."""
import math
import re
from fmt import eng

_MULT = {
    "": 1.0,
    "k": 1e3, "K": 1e3,
    "m": 1e-3,
    "M": 1e6, "meg": 1e6, "MEG": 1e6,
    "g": 1e9, "G": 1e9,
    "u": 1e-6, "µ": 1e-6, "μ": 1e-6,
    "n": 1e-9,
    "p": 1e-12,
    "f": 1e-15,
}


def parse_value_str(val_str: str) -> float | None:
    """Parse an engineering value string like '10 kΩ', '4.82k', '1.5 pF', '2 mA' into SI float."""
    if not val_str:
        return None
    s = str(val_str).strip()
    m = re.search(r"(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*(meg|MEG|[kKmMgGuµμnpf]?)", s)
    if not m:
        return None
    num = float(m.group(1))
    unit_p = m.group(2) or ""
    if unit_p == "M" and ("hz" not in s.lower() and "ohm" not in s.lower() and "Ω" not in s and "ω" not in s.lower() and "r" not in s.lower()):
        # Ambiguous 'M' in some contexts; default to mega for resistance/frequency
        mult = 1e6
    else:
        mult = _MULT.get(unit_p, 1.0)
    return num * mult


def _extract_named_val(text: str, names: tuple[str, ...], unit_re: str) -> float | None:
    """Extract a named parameter like R1 = 6 kOhm or RL: 1 kΩ from plain text."""
    name_pat = "|".join(re.escape(n) for n in names)
    pat = rf"\b(?:{name_pat})\s*(?:=|:|is|of)\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*(meg|MEG|[kKmMgGuµμnpf]?)\s*{unit_re}"
    m = re.search(pat, text, re.I)
    if not m:
        return None
    num = float(m.group(1))
    prefix = m.group(2) or ""
    return num * _MULT.get(prefix, 1.0)


def parse_divider_from_text(text: str) -> dict | None:
    """Parse explicit Thevenin / voltage-divider parameters from a prompt or question."""
    if not text:
        return None
    low = text.lower()
    if not re.search(r"\b(?:thevenin|thévenin|rth|r_th|vth|v_th|norton|divider|r1|r2)\b", low):
        return None
    r1 = _extract_named_val(text, ("R1", "Ra", "R_1"), r"(?:ohms?|Ω|ω)?")
    r2 = _extract_named_val(text, ("R2", "Rb", "R_2"), r"(?:ohms?|Ω|ω)?")
    if r1 is None or r2 is None or r1 <= 0 or r2 <= 0:
        return None
    v_in = _extract_named_val(text, ("Vs", "Vin", "Vcc", "Vdd", "V_s", "V_in", "V"), r"(?:volts?|V)?")
    r_l = _extract_named_val(text, ("RL", "R_L", "Rload"), r"(?:ohms?|Ω|ω)?")
    r_th = (r1 * r2) / (r1 + r2)
    out = {"r1": r1, "r2": r2, "r_th": r_th}
    if v_in is not None:
        v_th = v_in * r2 / (r1 + r2)
        out["v_in"] = v_in
        out["v_th"] = v_th
        out["i_norton"] = v_th / r_th
        if r_l is not None and r_l > 0:
            out["r_l"] = r_l
            out["v_load"] = v_th * r_l / (r_th + r_l)
            out["i_load"] = v_th / (r_th + r_l)
    return out


def compute_thevenin_divider(v_in: float, r1: float, r2: float, r_l: float | None = None) -> dict:
    """Exact Thevenin equivalent for a resistive voltage divider (V_in -> R1 -> node -> R2 -> GND)."""
    r_th = (r1 * r2) / (r1 + r2)
    v_th = v_in * r2 / (r1 + r2)
    i_n = v_th / r_th if r_th > 0 else 0.0
    res = {"v_in": v_in, "r1": r1, "r2": r2, "v_th": v_th, "r_th": r_th, "i_n": i_n}
    if r_l is not None and r_l > 0:
        res["r_l"] = r_l
        res["v_load"] = v_th * r_l / (r_th + r_l)
        res["i_load"] = v_th / (r_th + r_l)
    return res


def compute_circuit_facts(design_or_state: dict, prompt_text: str = "") -> tuple[list[dict], str]:
    """Compute exact deterministic engineering parameters (gain, Thevenin Rth/Vth, Rin, Rout, small-signal).
    Works for LangGraph state dicts and serialized design dicts."""
    sp = design_or_state.get("spec")
    if isinstance(sp, dict):
        topo = sp.get("topology", "two_stage_opamp")
        vdd = float(sp.get("vdd", 1.8) or 1.8)
    else:
        topo = getattr(sp, "topology", "two_stage_opamp")
        vdd = float(getattr(sp, "vdd", 1.8) or 1.8)

    sizing = design_or_state.get("sizing") or {}
    sm = sizing.get("small") or {}
    devs = sizing.get("devices") or {}
    result = design_or_state.get("result") or {}
    m = result.get("metrics") or {}
    prompt = prompt_text or design_or_state.get("prompt", "")

    items: list[dict] = []

    # 1. Explicit Thevenin / voltage-divider problem in the prompt
    div = parse_divider_from_text(prompt)
    if div:
        r1, r2, r_th = div["r1"], div["r2"], div["r_th"]
        items.append({
            "step": "Thevenin Resistance (Rth)",
            "formula": f"Rth = (R1 * R2) / (R1 + R2) = ({eng(r1, 'Ω')} * {eng(r2, 'Ω')}) / ({eng(r1, 'Ω')} + {eng(r2, 'Ω')})",
            "result": eng(r_th, "Ω"),
            "explanation": f"Equivalent resistance seen looking back into the divider with independent source shorted.",
        })
        if "v_th" in div:
            items.append({
                "step": "Thevenin Voltage (Vth)",
                "formula": f"Vth = Vs * R2 / (R1 + R2) = {div['v_in']:g} V * {eng(r2, 'Ω')} / ({eng(r1, 'Ω')} + {eng(r2, 'Ω')})",
                "result": eng(div["v_th"], "V"),
                "explanation": f"Open-circuit output voltage across R2 (Norton current IN = Vth/Rth = {eng(div['i_norton'], 'A')}).",
            })
        if "v_load" in div:
            items.append({
                "step": "Load Voltage & Current",
                "formula": f"VL = Vth * RL / (Rth + RL); IL = Vth / (Rth + RL)",
                "result": f"VL = {eng(div['v_load'], 'V')}, IL = {eng(div['i_load'], 'A')}",
                "explanation": f"Exact loaded response for RL = {eng(div['r_l'], 'Ω')}.",
            })

    # 2. Exact Voltage Gain (always show BOTH dB and V/V)
    gain_db = float(m.get("dc_gain_db", 0.0))
    gain_lin = 10.0 ** (gain_db / 20.0) if gain_db != 0.0 else 1.0
    if topo != "current_mirror":
        items.append({
            "step": "Voltage Gain (Av)",
            "formula": f"Av(V/V) = 10^(Av(dB) / 20) = 10^({gain_db:.2f} / 20)",
            "result": f"{gain_lin:,.2f} V/V ({gain_db:.2f} dB)",
            "explanation": "Exact conversion between linear voltage gain (V/V) and decibels (dB).",
        })

    # 3. Topology-specific exact Thevenin / Output Resistance / Input Resistance / Small-Signal
    if topo == "two_stage_opamp":
        gm1 = float(sm.get("gm1", 0.0))
        gm2 = float(sm.get("gm6", sm.get("gm2", 0.0)))
        r1 = float(sm.get("r1", 0.0))
        r2 = float(sm.get("r2", sm.get("rout", 0.0)))
        if gm1 > 0 and r1 > 0:
            av1 = gm1 * r1
            av2 = gm2 * r2 if gm2 > 0 and r2 > 0 else 1.0
            items.append({
                "step": "Stage-1 & Stage-2 Voltage Gains",
                "formula": "Av1 = gm1 * R1; Av2 = gm2 * R2; Av = Av1 * Av2",
                "result": f"Av1 = {av1:.2f} V/V ({20*math.log10(max(av1,1e-9)):.1f} dB), Av2 = {av2:.2f} V/V ({20*math.log10(max(av2,1e-9)):.1f} dB)",
                "explanation": f"Product Av1 * Av2 = {av1*av2:,.2f} V/V ({20*math.log10(max(av1*av2,1e-9)):.1f} dB).",
            })
        if r2 > 0:
            items.append({
                "step": "Output / Thevenin Resistance (Rout = Rth)",
                "formula": "Rth = Rout = ro6 || ro7",
                "result": eng(r2, "Ω"),
                "explanation": "Open-loop small-signal Thevenin resistance seen at the op-amp output node Vout.",
            })
        items.append({
            "step": "Input Resistance (Rin)",
            "formula": "MOSFET gate DC impedance",
            "result": "Very High (≈ ∞ at DC)",
            "explanation": "Insulated MOSFET differential-pair gates draw negligible DC input current.",
        })

    elif topo == "folded_cascode_ota":
        rout = float(sm.get("rout", 0.0))
        gm1 = float(sm.get("gm1", 0.0))
        if rout > 0:
            items.append({
                "step": "Output / Thevenin Resistance (Rout = Rth)",
                "formula": "Rth = Rout (folded-cascode high-Z output)",
                "result": eng(rout, "Ω"),
                "explanation": f"With gm1 = {eng(gm1, 'S')}, Av = gm1 * Rout = {gm1 * rout:,.2f} V/V ({20*math.log10(max(gm1*rout,1e-9)):.1f} dB).",
            })

    elif topo == "common_source_amp":
        rout = float(sm.get("rout", 0.0))
        gm1 = float(sm.get("gm1", 0.0))
        if rout > 0:
            items.append({
                "step": "Output / Thevenin Resistance (Rout = Rth)",
                "formula": "Rth = Rout = ro1 || ro2",
                "result": eng(rout, "Ω"),
                "explanation": f"With gm = {eng(gm1, 'S')}, |Av| = gm * Rout = {gm1 * rout:,.2f} V/V ({20*math.log10(max(gm1*rout,1e-9)):.1f} dB).",
            })

    elif topo == "current_mirror":
        rout = float(sm.get("rout", 0.0))
        if rout > 0:
            items.append({
                "step": "Output / Thevenin Resistance (Rout = Rth)",
                "formula": "Rth = Rout ≈ gm_cascode * ro_cascode * ro_main",
                "result": eng(rout, "Ω"),
                "explanation": f"Cascode output resistance = {20*math.log10(max(rout,1.0)):.1f} dBΩ.",
            })

    elif sizing.get("universal"):
        ud = sizing.get("universal_design") or {}
        # Check BJT voltage-divider bias components (R1, R2, RC, RE, Q1)
        if "R1" in devs and "R2" in devs:
            r1_v = parse_value_str(devs["R1"].get("value_str", ""))
            r2_v = parse_value_str(devs["R2"].get("value_str", ""))
            v_sup = float(ud.get("vdd", vdd))
            if r1_v and r2_v and r1_v > 0 and r2_v > 0:
                d_calc = compute_thevenin_divider(v_sup, r1_v, r2_v)
                items.append({
                    "step": "Base Bias Thevenin Equivalent (Vth, Rth)",
                    "formula": f"Rth = R1 || R2; Vth = VCC * R2 / (R1 + R2)",
                    "result": f"Vth = {eng(d_calc['v_th'], 'V')}, Rth = {eng(d_calc['r_th'], 'Ω')}",
                    "explanation": f"Computed from R1 = {eng(r1_v, 'Ω')}, R2 = {eng(r2_v, 'Ω')}, VCC = {v_sup:g} V (IN = {eng(d_calc['i_n'], 'A')}).",
                })
        if "Q1" in devs and "RC" in devs:
            rc_v = parse_value_str(devs["RC"].get("value_str", ""))
            re_v = parse_value_str(devs.get("RE", {}).get("value_str", "")) if "RE" in devs else 0.0
            gm_v = parse_value_str(devs["Q1"].get("gm_or_rating", ""))
            if rc_v and gm_v and gm_v > 0:
                beta = 150.0
                r_pi = beta / gm_v
                items.append({
                    "step": "BJT Small-Signal Parameters (gm, r_pi, Rout)",
                    "formula": "r_pi = beta / gm; Rout ≈ RC",
                    "result": f"gm = {eng(gm_v, 'S')}, r_pi = {eng(r_pi, 'Ω')}, Rout = {eng(rc_v, 'Ω')}",
                    "explanation": f"With emitter resistance RE = {eng(re_v or 0.0, 'Ω')} and collector load RC = {eng(rc_v, 'Ω')}.",
                })
        # Check closed-loop op-amp resistors (Rin, Rf)
        if "Rin" in devs and "Rf" in devs:
            rin_v = parse_value_str(devs["Rin"].get("value_str", ""))
            rf_v = parse_value_str(devs["Rf"].get("value_str", ""))
            if rin_v and rf_v and rin_v > 0:
                title_low = (ud.get("title") or "").lower()
                is_noninv = "non-invert" in title_low or "non invert" in title_low
                av_cl = (1.0 + rf_v / rin_v) if is_noninv else (rf_v / rin_v)
                sign = "" if is_noninv else "-"
                items.append({
                    "step": "Exact Closed-Loop Voltage Gain",
                    "formula": "Av = 1 + Rf/Rin" if is_noninv else "Av = -Rf/Rin",
                    "result": f"{sign}{av_cl:.4g} V/V ({20*math.log10(av_cl):.2f} dB)",
                    "explanation": f"Using Rin = {eng(rin_v, 'Ω')} and Rf = {eng(rf_v, 'Ω')}.",
                })
                if not is_noninv:
                    items.append({
                        "step": "Input & Output Resistance (Rin, Rout)",
                        "formula": "Inverting virtual ground: Rin ≈ Rin resistor; Rout ≈ 0 Ω (ideal op-amp)",
                        "result": f"Rin = {eng(rin_v, 'Ω')}, Rout ≈ 0 Ω",
                        "explanation": "The inverting terminal is held at virtual ground by negative feedback.",
                    })
        # Also include universal model terms verbatim
        for t in ud.get("terms", []):
            name = t.get("name", "")
            if name and not any(it["step"].lower() == name.lower() for it in items):
                items.append({
                    "step": name,
                    "formula": t.get("formula", "Verified from synthesis"),
                    "result": t.get("value", "-"),
                    "explanation": f"Target: {t.get('target', '-')} ({'PASS' if t.get('ok', True) else 'MISS'}).",
                })

    facts_text = "\n".join(
        f"- {it['step']}: {it['formula']} -> {it['result']} ({it['explanation']})"
        for it in items
    )
    return items, facts_text


def answer_parameter_question(design: dict, question: str) -> str | None:
    """Return an exact deterministic answer when the user asks for voltage gain, Thevenin Rth/Vth, Rin, Rout, etc."""
    low = (question or "").lower()
    wants_th = any(k in low for k in ("thevenin", "thévenin", "rth", "r_th", "vth", "v_th", "norton"))
    wants_gain = any(k in low for k in ("voltage gain", "gain", "av", "a_v"))
    wants_rout = any(k in low for k in ("output resistance", "output impedance", "rout", "r_out", "ro "))
    wants_rin = any(k in low for k in ("input resistance", "input impedance", "rin", "r_in"))

    if not (wants_th or wants_gain or wants_rout or wants_rin):
        return None

    items, _ = compute_circuit_facts(design, prompt_text=question)
    if not items:
        return None

    picked = []
    for it in items:
        st = it["step"].lower()
        if wants_th and any(k in st for k in ("thevenin", "load voltage", "rth", "vth", "rout")):
            picked.append(it)
        elif wants_gain and "gain" in st:
            picked.append(it)
        elif wants_rout and ("output" in st or "rout" in st or "thevenin resistance" in st):
            picked.append(it)
        elif wants_rin and ("input" in st or "rin" in st):
            picked.append(it)

    if not picked:
        return None

    lines = [f"{it['step']}: {it['result']} [{it['formula']}]. {it['explanation']}" for it in picked]
    return " ".join(lines)
