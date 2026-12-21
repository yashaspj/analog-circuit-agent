"""Design specification model and prompt parsing (Gemini / Claude LLM first, regex fallback)."""
import os
import re
from pydantic import BaseModel, Field


TOPOLOGY_INFO = {
    "two_stage_opamp": {
        "label": "CMOS Two-Stage Op-Amp",
        "short": "Two-Stage Op-Amp",
        "description": "Miller-compensated two-stage CMOS op-amp with Rz zero-nulling resistor (M1-M8).",
        "defaults": {"dc_gain_db": 70.0, "gbw_hz": 10e6, "slew_v_us": 10.0, "cl_f": 2e-12, "vdd": 1.8, "pmax_w": 1e-3, "pm_deg": 60.0},
    },
    "folded_cascode_ota": {
        "label": "Folded-Cascode OTA",
        "short": "Folded-Cascode",
        "description": "High-gain single-stage NMOS-input folded-cascode operational transconductance amplifier.",
        "defaults": {"dc_gain_db": 70.0, "gbw_hz": 20e6, "slew_v_us": 15.0, "cl_f": 2e-12, "vdd": 1.8, "pmax_w": 1.5e-3, "pm_deg": 65.0},
    },
    "common_source_amp": {
        "label": "Common-Source Amplifier",
        "short": "Common-Source",
        "description": "Single-stage NMOS common-source amplifier with active PMOS current-source load.",
        "defaults": {"dc_gain_db": 26.0, "gbw_hz": 25e6, "slew_v_us": 10.0, "cl_f": 1e-12, "vdd": 1.8, "pmax_w": 0.5e-3, "pm_deg": 70.0},
    },
    "current_mirror": {
        "label": "Cascode Current Mirror",
        "short": "Current Mirror",
        "description": "High-swing NMOS cascode current mirror for precision biasing and high output impedance.",
        "defaults": {"dc_gain_db": 80.0, "gbw_hz": 50e6, "slew_v_us": 10.0, "cl_f": 0.5e-12, "vdd": 1.8, "pmax_w": 0.5e-3, "pm_deg": 80.0, "iout_a": 100e-6},
    },
    "universal": {
        "label": "Universal AI Circuit",
        "short": "Universal Circuit",
        "description": "Synthesizes any requested analog, filter, BJT, CMOS, oscillator, or op-amp circuit with schematic and values.",
        "defaults": {"dc_gain_db": 20.0, "gbw_hz": 100e3, "slew_v_us": 10.0, "cl_f": 2e-12, "vdd": 5.0, "pmax_w": 50e-3, "pm_deg": 60.0},
    },
}


class Spec(BaseModel):
    topology: str = Field("two_stage_opamp", description="circuit topology id: two_stage_opamp, folded_cascode_ota, common_source_amp, current_mirror, or universal")
    dc_gain_db: float = Field(70.0, description="minimum open-loop DC gain in dB (or Rout in dB-ohm for current_mirror)")
    gbw_hz: float = Field(10e6, gt=0, description="unity-gain bandwidth (or -3 dB bandwidth) in Hz")
    slew_v_us: float = Field(10.0, gt=0, description="minimum slew rate in V/us")
    cl_f: float = Field(2e-12, gt=0, description="load capacitance in farads")
    vdd: float = Field(1.8, gt=0, description="supply voltage in volts")
    pmax_w: float = Field(1e-3, gt=0, description="power budget in watts")
    pm_deg: float = Field(60.0, gt=0, le=90.0, description="minimum phase margin in degrees")
    process: str = Field("generic180", description="generic180, sky130, or generic65")
    iout_a: float = Field(100e-6, gt=0, description="target output current in amperes (current mirror)")
    cc_f: float | None = Field(None, gt=0, description="optional explicit compensation capacitance in farads")
    gm_id_1: float | None = Field(None, gt=0, description="optional first-stage gm/ID target in V^-1")
    gm_id_2: float | None = Field(None, gt=0, description="optional second-stage gm/ID target in V^-1")
    extra_ibias_a: float | None = Field(None, ge=0, description="optional additional/reference bias current in amperes")
    raw_prompt: str = Field("", description="original user prompt")


class LLMExtractedSpec(BaseModel):
    topology: str | None = Field(None, description="one of: two_stage_opamp, folded_cascode_ota, common_source_amp, current_mirror, universal")
    dc_gain_db: float | None = Field(None, description="minimum DC gain in dB, or Rout in dB-ohm if specified")
    gbw_mhz: float | None = Field(None, description="unity-gain or -3 dB bandwidth in MHz (e.g., 10 for 10 MHz, 0.5 for 500 kHz)")
    slew_v_us: float | None = Field(None, description="minimum slew rate in V/us")
    cl_pf: float | None = Field(None, description="load capacitance in pF (e.g., 2 for 2 pF)")
    vdd: float | None = Field(None, description="supply voltage in V")
    pmax_mw: float | None = Field(None, description="maximum power budget in mW (e.g., 1.0 for 1 mW, 0.1 for 100 uW)")
    pm_deg: float | None = Field(None, description="minimum phase margin in degrees")
    process: str | None = Field(None, description="generic180, sky130, or generic65")
    iout_ua: float | None = Field(None, description="target output/bias current in uA")
    cc_pf: float | None = Field(None, description="explicit compensation capacitance Cc in pF")
    gm_id_1: float | None = Field(None, description="explicit first-stage gm/ID in V^-1")
    gm_id_2: float | None = Field(None, description="explicit second-stage gm/ID in V^-1")
    extra_ibias_ua: float | None = Field(None, description="explicit additional/reference bias current in uA")


_MULT = {
    "": 1.0, "k": 1e3, "K": 1e3, "m": 1e-3, "M": 1e6, "G": 1e9, "g": 1e9,
    "u": 1e-6, "µ": 1e-6, "μ": 1e-6, "n": 1e-9, "p": 1e-12, "f": 1e-15,
}


def _mult(prefix: str, *, allow_mega: bool = False) -> float:
    if not prefix:
        return 1.0
    if prefix in ("µ", "μ"):
        return 1e-6
    if prefix in ("m", "M"):
        return 1e6 if (allow_mega or prefix == "M") else 1e-3
    return _MULT.get(prefix.lower(), 1.0)


def _num(pattern: str, text: str, flags=re.I):
    m = re.search(pattern, text, flags)
    return m.groups() if m else None


def detect_topology(prompt: str) -> str:
    low = prompt.lower()
    if any(k in low for k in ("folded cascode", "folded-cascode", "folded ota", "cascode ota")):
        return "folded_cascode_ota"
    if any(k in low for k in ("common source", "common-source", "cs amp", "cs stage")):
        return "common_source_amp"
    if any(k in low for k in ("current mirror", "cascode mirror", "current sink")):
        return "current_mirror"
    if any(k in low for k in ("two-stage", "two stage", "2-stage", "2 stage", "miller")):
        return "two_stage_opamp"
    if ("op-amp" in low or "opamp" in low) and not any(
        k in low for k in ("inverting", "sallen", "wien", "integrator", "differentiator", "comparator", "schmitt", "instrumentation", "filter")
    ):
        return "two_stage_opamp"
    if any(
        k in low for k in (
            "filter", "low-pass", "lowpass", "high-pass", "highpass", "bandpass", "sallen",
            "bjt", "common emitter", "common-emitter", "npn", "pnp", "inverter", "oscillator",
            "wien", "inverting", "schmitt", "comparator", "integrator", "differentiator",
            "buck", "boost", "rectifier", "bridge", "rlc", "rc ", "lc ", "instrumentation",
            "thevenin", "thévenin", "norton", "voltage divider", "resonance",
            "resonant", "half-wave", "full-wave",
        )
    ) or bool(re.search(r"\b(?:rth|r_th|vth|v_th)\b", low)):
        return "universal"
    return "universal" if len(low.strip()) > 0 and not any(k in low for k in ("gbw", "slew", "two-stage", "op-amp", "opamp")) else "two_stage_opamp"


def _extract_regex_updates(prompt: str) -> dict:
    d: dict = {}
    if g := _num(r"(\d+(?:\.\d+)?)\s*dB", prompt):
        d["dc_gain_db"] = float(g[0])
    if g := _num(r"(?:gbw|unity[- ]gain(?: bandwidth)?|ugb|bandwidth|bw|f3db)\D{0,18}?(\d+(?:\.\d+)?)\s*([kKmMGg]?)Hz", prompt):
        d["gbw_hz"] = float(g[0]) * _mult(g[1], allow_mega=True)
    elif g := _num(r"(\d+(?:\.\d+)?)\s*([kKmMGg]?)Hz\s*(?:gbw|unity[- ]gain(?: bandwidth)?|ugb|bandwidth|bw|f3db)", prompt):
        d["gbw_hz"] = float(g[0]) * _mult(g[1], allow_mega=True)
    if g := _num(r"slew(?: rate)?\D{0,14}(\d+(?:\.\d+)?)\s*V\s*/\s*[uµμ]s(?:ec)?", prompt):
        d["slew_v_us"] = float(g[0])
    if g := _num(r"(?:cl\b|load(?: capacitance)?)\D{0,14}(\d+(?:\.\d+)?)\s*([fpnuµμ])F", prompt):
        d["cl_f"] = float(g[0]) * _mult(g[1])
    if g := _num(r"(?:vdd|supply(?: voltage)?)\D{0,14}(\d+(?:\.\d+)?)\s*V\b", prompt):
        d["vdd"] = float(g[0])
    if g := _num(r"power\D{0,18}(\d+(?:\.\d+)?)\s*([muµμ]?)W", prompt):
        p = "m" if g[1] in ("m", "M") else g[1]
        d["pmax_w"] = float(g[0]) * _mult(p)
    if g := _num(r"(?:phase margin|\bpm\b)\D{0,12}(\d+(?:\.\d+)?)", prompt):
        d["pm_deg"] = float(g[0])
    if g := _num(r"(?:additional|extra)\s+bias\s+current\D{0,14}(\d+(?:\.\d+)?)\s*([muµμn]?)A\b", prompt):
        p = "m" if g[1] in ("m", "M") else g[1]
        d["extra_ibias_a"] = float(g[0]) * _mult(p)
    elif g := _num(r"(?:iout|iref|output current|bias current|current)\D{0,14}(\d+(?:\.\d+)?)\s*([muµμn]?)A\b", prompt):
        p = "m" if g[1] in ("m", "M") else g[1]
        d["iout_a"] = float(g[0]) * _mult(p)
    if g := _num(r"(?:compensation\s+capacitance|\bcc\b)\D{0,14}(\d+(?:\.\d+)?)\s*([fpnuµμ])F", prompt):
        d["cc_f"] = float(g[0]) * _mult(g[1])
    if g := _num(r"first[- ]stage[^\n]{0,40}?(?:g_?m\s*/\s*i_?d)\D{0,14}(\d+(?:\.\d+)?)", prompt):
        d["gm_id_1"] = float(g[0])
    if g := _num(r"second[- ]stage[^\n]{0,40}?(?:g_?m\s*/\s*i_?d)\D{0,14}(\d+(?:\.\d+)?)", prompt):
        d["gm_id_2"] = float(g[0])
    if "gm_id_1" not in d and "gm_id_2" not in d:
        if g := _num(r"(?:g_?m\s*/\s*i_?d)\D{0,14}(\d+(?:\.\d+)?)", prompt):
            d["gm_id_1"] = float(g[0])
            d["gm_id_2"] = float(g[0])
    if g := _num(r"(?:rout|output impedance|output resistance)\D{0,14}(\d+(?:\.\d+)?)\s*([kMG]?)ohm", prompt):
        r_ohm = float(g[0]) * _MULT[g[1]]
        if r_ohm > 0:
            import math
            d["dc_gain_db"] = 20.0 * math.log10(r_ohm)
    low = prompt.lower()
    if "sky130" in low or ("130" in low and "nm" in low):
        d["process"] = "sky130"
    elif "180" in low and "nm" in low:
        d["process"] = "generic180"
    elif "65" in low and "nm" in low:
        d["process"] = "generic65"
        if "vdd" not in d:
            d["vdd"] = 1.0
    return d


def parse_regex(prompt: str, topology_override: str | None = None) -> Spec:
    topo = topology_override if topology_override in TOPOLOGY_INFO else detect_topology(prompt)
    d: dict = {"topology": topo, **TOPOLOGY_INFO[topo]["defaults"]}
    d.update(_extract_regex_updates(prompt))
    return Spec(**d)


def get_chat_model():
    """Return (llm, model_label) if an API key is configured and offline mode is not forced."""
    if os.getenv("CIRCUITMIND_OFFLINE") == "1":
        return None, "regex (offline)"
    gemini_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if gemini_key:
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            model_name = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
            kwargs = {"model": model_name, "google_api_key": gemini_key, "max_retries": 1, "timeout": 25}
            if "3.5-flash-lite" not in model_name:
                kwargs["temperature"] = 0
            return ChatGoogleGenerativeAI(**kwargs), model_name
        except Exception:
            pass
    anthropic_key = (os.getenv("ANTHROPIC_API_KEY") or "").strip()
    if anthropic_key:
        try:
            from langchain_anthropic import ChatAnthropic
            model_name = os.getenv("LLM_MODEL", "claude-sonnet-4-6").strip() or "claude-sonnet-4-6"
            return ChatAnthropic(model=model_name, temperature=0, max_retries=1, timeout=15), model_name
        except Exception:
            pass
    return None, "regex (offline)"


def _merge_llm_extracted(base: dict, out: LLMExtractedSpec, fallback_topo: str) -> dict:
    d = dict(base)
    if out.dc_gain_db is not None and 0 < out.dc_gain_db <= 200:
        d["dc_gain_db"] = float(out.dc_gain_db)
    if out.gbw_mhz is not None and 1e-4 <= out.gbw_mhz <= 1e4:
        d["gbw_hz"] = float(out.gbw_mhz) * 1e6
    if out.slew_v_us is not None and 0.01 <= out.slew_v_us <= 1e4:
        d["slew_v_us"] = float(out.slew_v_us)
    if out.cl_pf is not None and 1e-3 <= out.cl_pf <= 1e4:
        d["cl_f"] = float(out.cl_pf) * 1e-12
    if out.vdd is not None and 0.5 <= out.vdd <= 12.0:
        d["vdd"] = float(out.vdd)
    if out.pmax_mw is not None and 1e-4 <= out.pmax_mw <= 1e3:
        d["pmax_w"] = float(out.pmax_mw) * 1e-3
    if out.pm_deg is not None and 10 <= out.pm_deg <= 90:
        d["pm_deg"] = float(out.pm_deg)
    if out.iout_ua is not None and 0.1 <= out.iout_ua <= 1e5:
        d["iout_a"] = float(out.iout_ua) * 1e-6
    if out.cc_pf is not None and 1e-3 <= out.cc_pf <= 1e4:
        d["cc_f"] = float(out.cc_pf) * 1e-12
    if out.gm_id_1 is not None and 2.0 <= out.gm_id_1 <= 40.0:
        d["gm_id_1"] = float(out.gm_id_1)
    if out.gm_id_2 is not None and 2.0 <= out.gm_id_2 <= 40.0:
        d["gm_id_2"] = float(out.gm_id_2)
    if out.extra_ibias_ua is not None and 0.0 <= out.extra_ibias_ua <= 1e4:
        d["extra_ibias_a"] = float(out.extra_ibias_ua) * 1e-6
    if out.process in ("generic180", "sky130", "generic65"):
        d["process"] = out.process
        if out.process == "generic65" and out.vdd is None:
            d["vdd"] = 1.0
    if "topology" not in d or d["topology"] not in TOPOLOGY_INFO:
        d["topology"] = fallback_topo
    return d


def parse_prompt_with_source(
    prompt: str, topology_override: str | None = None, overrides: dict | None = None
) -> tuple[Spec, str]:
    spec = None
    source = "regex (offline)"
    use_llm = (topology_override in TOPOLOGY_INFO and topology_override != "universal") or (
        not topology_override and detect_topology(prompt) != "universal"
    )
    if use_llm:
        llm, model_label = get_chat_model()
    else:
        llm, model_label = None, "universal-direct"
    if llm is not None:
        try:
            system_msg = (
                "Extract ONLY the circuit parameters explicitly mentioned in the prompt. Leave unmentioned fields as null.\n"
                "- topology: 'two_stage_opamp' (CMOS two-stage Miller op-amp), 'folded_cascode_ota', 'common_source_amp', "
                "'current_mirror', or 'universal' (for ANY other circuit: filters, BJT amps, inverting/non-inverting op-amps, "
                "inverters, oscillators, Schmitt triggers, RLC, power converters, etc.).\n"
                "- gbw_mhz in MHz, cl_pf in pF, pmax_mw in mW, iout_ua in uA, slew_v_us in V/us, dc_gain_db in dB, pm_deg in deg, vdd in V.\n"
                "- Also extract if given: cc_pf (compensation capacitance in pF), gm_id_1 (first-stage gm/ID in V^-1), gm_id_2 (second-stage gm/ID in V^-1), extra_ibias_ua (additional bias current in uA).\n"
                "- process: 'generic65' (65 nm), 'sky130' (130 nm / sky130), 'generic180' (180 nm), else null.\n\n"
                f"Prompt: {prompt}"
            )
            out = llm.with_structured_output(LLMExtractedSpec).invoke(system_msg)
            if isinstance(out, LLMExtractedSpec):
                topo = out.topology if out.topology in TOPOLOGY_INFO else detect_topology(prompt)
                if topology_override and topology_override in TOPOLOGY_INFO:
                    topo = topology_override
                base = {"topology": topo, **TOPOLOGY_INFO[topo]["defaults"]}
                if out.process == "generic65" and out.vdd is None:
                    base["vdd"] = 1.0
                spec = Spec(**_merge_llm_extracted(base, out, topo), raw_prompt=prompt)
                rx = _extract_regex_updates(prompt)
                patch = {k: rx[k] for k in ("cc_f", "gm_id_1", "gm_id_2", "extra_ibias_a") if k in rx and getattr(spec, k) is None}
                if patch:
                    spec = spec.model_copy(update=patch)
                source = model_label
        except Exception:
            spec = None

    if spec is None:
        spec = parse_regex(prompt, topology_override=topology_override).model_copy(update={"raw_prompt": prompt})
        source = "regex (offline)"

    if topology_override and topology_override in TOPOLOGY_INFO:
        spec = spec.model_copy(update={"topology": topology_override})
    if overrides:
        clean = {k: v for k, v in overrides.items() if v is not None and hasattr(spec, k)}
        if clean:
            spec = Spec(**{**spec.model_dump(), **clean})
    return spec, source


def apply_followup_prompt(current_spec: Spec, followup: str) -> tuple[Spec, str]:
    """Update an existing Spec from a follow-up modification instruction."""
    llm, model_label = get_chat_model()
    if llm is not None:
        try:
            msg = (
                "You are updating an existing CMOS circuit specification based on the user's follow-up instruction.\n"
                "Return ONLY fields that should change (leave unchanged fields as null).\n"
                f"Current spec: topology={current_spec.topology}, dc_gain_db={current_spec.dc_gain_db}, "
                f"gbw_mhz={current_spec.gbw_hz/1e6:.4g}, slew_v_us={current_spec.slew_v_us}, "
                f"cl_pf={current_spec.cl_f*1e12:.4g}, vdd={current_spec.vdd}, "
                f"pmax_mw={current_spec.pmax_w*1e3:.4g}, pm_deg={current_spec.pm_deg}, "
                f"process={current_spec.process}, iout_ua={current_spec.iout_a*1e6:.4g}.\n"
                f"Follow-up instruction: {followup}"
            )
            out = llm.with_structured_output(LLMExtractedSpec).invoke(msg)
            if isinstance(out, LLMExtractedSpec):
                cur = current_spec.model_dump()
                if out.topology in TOPOLOGY_INFO:
                    cur["topology"] = out.topology
                merged = _merge_llm_extracted(cur, out, cur["topology"])
                if out.process == "generic65" and out.vdd is None and current_spec.vdd == 1.8:
                    merged["vdd"] = 1.0
                return Spec(**merged), model_label
        except Exception:
            pass

    cur = current_spec.model_dump()
    low = followup.lower()
    if any(k in low for k in ("folded", "common source", "common-source", "current mirror", "two-stage", "two stage")):
        cur["topology"] = detect_topology(followup)
    updates = _extract_regex_updates(followup)
    if "half" in low and "power" in low:
        updates["pmax_w"] = cur["pmax_w"] * 0.5
    if "double" in low and ("gbw" in low or "bandwidth" in low):
        updates["gbw_hz"] = cur["gbw_hz"] * 2.0
    cur.update(updates)
    return Spec(**cur), "regex (offline)"


def parse_prompt(prompt: str, topology_override: str | None = None, overrides: dict | None = None) -> Spec:
    spec, _ = parse_prompt_with_source(prompt, topology_override=topology_override, overrides=overrides)
    return spec
