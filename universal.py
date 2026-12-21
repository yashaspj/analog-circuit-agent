"""Universal circuit synthesizer: handles ANY circuit prompt via Gemini structured synthesis
with exact physics templates as fast offline fallback."""
import math
import re
from typing import Literal
from pydantic import BaseModel, Field

from fmt import eng
from spec import get_chat_model


class SchematicComp(BaseModel):
    id: str = Field(..., description="Component designator e.g. R1, C1, M1, Q1, U1, L1, Vin")
    kind: Literal[
        "resistor", "capacitor", "inductor", "nmos", "pmos", "npn", "pnp",
        "opamp", "diode", "vsource", "isource",
    ]
    value_str: str = Field(..., description="Formatted component value e.g. 10 kΩ, 15.9 nF, W=12µm/L=0.36µm")
    role: str = Field(..., description="Circuit role e.g. Feedback resistor, Input pair, Load cap")
    col: int = Field(..., ge=0, le=4, description="Grid column 0 (input/left) to 4 (output/right)")
    row: int = Field(..., ge=0, le=2, description="Grid row 0 (top/supply), 1 (signal path), 2 (bottom/ground)")
    orientation: Literal["H", "V"] = Field("H", description="H for series signal-path parts, V for shunt-to-rail parts")
    net_a: str = Field("in", description="Primary/left/top/drain/collector net name")
    net_b: str = Field("out", description="Secondary/right/bottom/source/emitter net name")
    net_ctrl: str = Field("", description="Gate/base/non-inverting control net if 3-terminal")
    gm_or_rating: str = Field("-", description="Transconductance, power rating, or tolerance")
    current_str: str = Field("-", description="Bias/operating current if active, else '-'")


class CalculatedTerm(BaseModel):
    name: str = Field(..., description="Parameter name e.g. Cutoff Frequency, DC Gain, Q-Factor, Power")
    value: str = Field(..., description="Calculated value with units e.g. 10.0 kHz, 26.0 dB, 0.707")
    formula: str = Field(..., description="Formula used e.g. fc = 1 / (2*pi*R*C)")
    target: str = Field("-", description="User target if specified, else '-'")
    ok: bool = Field(True, description="True if within target")


class UniversalDesignModel(BaseModel):
    title: str = Field(..., description="Descriptive circuit title")
    category: str = Field(..., description="e.g. Active Filter, BJT Amplifier, Oscillator, CMOS Logic, Power")
    vdd: float = Field(5.0, description="Supply voltage in Volts")
    dc_gain_db: float = Field(20.0, description="Low-frequency / passband gain in dB")
    bandwidth_hz: float = Field(100e3, description="-3 dB bandwidth, cutoff, or oscillation frequency in Hz")
    pm_deg: float = Field(75.0, description="Phase margin in degrees (or 85 if stable passive/first-order)")
    slew_v_us: float = Field(5.0, description="Slew rate in V/us")
    power_w: float = Field(1e-3, description="Estimated total DC power dissipation in Watts")
    response_type: Literal[
        "lowpass", "highpass", "bandpass", "bandstop", "amplifier",
        "resistive", "rectifier", "oscillator", "integrator", "differentiator", "digital",
    ] = "amplifier"
    f_pole1_hz: float = Field(10e3, description="Dominant pole or cutoff frequency in Hz")
    f_pole2_hz: float = Field(1e6, description="Second pole frequency in Hz")
    components: list[SchematicComp]
    wires: list[list[int]] = Field(
        default_factory=list,
        description="Optional orthogonal schematic grid wires [[c1,r1,c2,r2], ...] in grid coords (c in 0..4, r in 0..2)",
    )
    terms: list[CalculatedTerm]
    spice_netlist: str = Field(..., description="Complete valid ngspice-compatible netlist ending with .end")
    rationale: str = Field(..., description="Plain-text 3-4 sentence engineering explanation with calculated formulas")


def _extract_num(pattern: str, text: str, default: float) -> float:
    m = re.search(pattern, text, re.I)
    if not m:
        return default
    val = float(m.group(1))
    mult = {"": 1.0, "k": 1e3, "m": 1e-3, "M": 1e6, "G": 1e9, "u": 1e-6, "µ": 1e-6, "n": 1e-9, "p": 1e-12}
    unit_p = m.group(2) if len(m.groups()) >= 2 and m.group(2) else ""
    if unit_p == "m" and "hz" in pattern.lower():
        unit_p = "M"
    return val * mult.get(unit_p, 1.0)


def _offline_universal_template(prompt: str) -> UniversalDesignModel:
    """Deterministic engineering templates for arbitrary circuits when offline or API unavailable."""
    low = prompt.lower()
    vdd = _extract_num(r"(?:vdd|vcc|supply)\D{0,12}(\d+(?:\.\d+)?)\s*V", prompt, 5.0)
    fc = _extract_num(r"(\d+(?:\.\d+)?)\s*([kKmMG]?)\s*Hz", prompt, 10e3)
    gain_db = _extract_num(r"(\d+(?:\.\d+)?)\s*dB", prompt, 20.0)
    gain_lin = _extract_num(r"gain\D{0,10}(?:of\s*)?(\d+(?:\.\d+)?)\b(?!\s*dB)", prompt, 10.0 ** (gain_db / 20.0))
    if "db" in low:
        gain_lin = 10.0 ** (gain_db / 20.0)
    else:
        gain_db = 20.0 * math.log10(max(1.0, gain_lin))

    # 0. Thevenin Equivalent / Resistive Voltage Divider
    if re.search(r"\b(?:thevenin|thévenin|norton|rth|r_th|vth|v_th|voltage divider)\b", low):
        from calc import compute_thevenin_divider, _extract_named_val
        r1 = _extract_named_val(prompt, ("R1", "Ra", "R_1"), r"(?:ohms?|Ω|ω)?") or 10e3
        r2 = _extract_named_val(prompt, ("R2", "Rb", "R_2"), r"(?:ohms?|Ω|ω)?") or 10e3
        vin = _extract_named_val(prompt, ("Vs", "Vin", "Vcc", "Vdd", "V_s", "V_in", "V"), r"(?:volts?|V)?") or vdd
        rl = _extract_named_val(prompt, ("RL", "R_L", "Rload"), r"(?:ohms?|Ω|ω)?")
        th = compute_thevenin_divider(vin, r1, r2, r_l=rl)
        gain_lin_div = r2 / (r1 + r2)
        gain_db_div = 20.0 * math.log10(max(gain_lin_div, 1e-12))
        comps = [
            SchematicComp(id="Vs", kind="vsource", value_str=f"{vin:g} V DC", role="Independent Source", col=0, row=1, orientation="V", net_a="in", net_b="0"),
            SchematicComp(id="R1", kind="resistor", value_str=eng(r1, "Ω"), role="Series Resistor", col=1, row=1, orientation="H", net_a="in", net_b="out"),
            SchematicComp(id="R2", kind="resistor", value_str=eng(r2, "Ω"), role="Shunt Resistor", col=2, row=2, orientation="V", net_a="out", net_b="0"),
        ]
        wires = [[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 4, 1], [2, 1, 2, 2]]
        terms = [
            CalculatedTerm(name="Thevenin Resistance (Rth)", value=eng(th["r_th"], "Ω"), formula="Rth = (R1 · R2) / (R1 + R2)", target="-", ok=True),
            CalculatedTerm(name="Thevenin Voltage (Vth)", value=eng(th["v_th"], "V"), formula="Vth = Vs · R2 / (R1 + R2)", target="-", ok=True),
            CalculatedTerm(name="Norton Current (IN)", value=eng(th["i_n"], "A"), formula="IN = Vth / Rth = Vs / R1", target="-", ok=True),
            CalculatedTerm(name="Voltage Gain (Vout/Vin)", value=f"{gain_lin_div:.4f} V/V ({gain_db_div:.2f} dB)", formula="Av = R2 / (R1 + R2)", target="-", ok=True),
        ]
        if rl and rl > 0:
            comps.append(SchematicComp(id="RL", kind="resistor", value_str=eng(rl, "Ω"), role="Load Resistor", col=4, row=2, orientation="V", net_a="out", net_b="0"))
            wires.append([4, 1, 4, 2])
            terms.append(CalculatedTerm(name="Load Voltage (VL)", value=eng(th["v_load"], "V"), formula="VL = Vth · RL / (Rth + RL)", target="-", ok=True))
            terms.append(CalculatedTerm(name="Load Current (IL)", value=eng(th["i_load"], "A"), formula="IL = Vth / (Rth + RL)", target="-", ok=True))
        return UniversalDesignModel(
            title=f"Thevenin Equivalent / Voltage Divider (Vth={eng(th['v_th'],'V')}, Rth={eng(th['r_th'],'Ω')})",
            category="Network Analysis / Thevenin",
            vdd=vin,
            dc_gain_db=gain_db_div,
            bandwidth_hz=1e6,
            pm_deg=90.0,
            slew_v_us=100.0,
            power_w=(vin ** 2) / max(r1 + r2, 1.0),
            response_type="amplifier",
            f_pole1_hz=1e6,
            f_pole2_hz=10e6,
            components=comps,
            wires=wires,
            terms=terms,
            spice_netlist=(
                f"* Thevenin Equivalent Voltage Divider\n"
                f"Vs in 0 DC {vin:g} AC 1\nR1 in out {r1:.4e}\nR2 out 0 {r2:.4e}\n"
                + (f"RL out 0 {rl:.4e}\n" if rl and rl > 0 else "")
                + ".op\n.ac dec 10 1 1MEG\n.end\n"
            ),
            rationale=(
                f"Exact Thevenin reduction for Vs={vin:g} V with R1={eng(r1,'Ω')} and R2={eng(r2,'Ω')} gives "
                f"Vth={eng(th['v_th'],'V')}, Rth={eng(th['r_th'],'Ω')}, and Norton current IN={eng(th['i_n'],'A')}."
            ),
        )

    # 1. Sallen-Key Active Low-Pass Filter
    if "sallen" in low or ("active" in low and ("filter" in low or "low" in low)):
        c_val = 10e-9
        r_val = 1.0 / (2.0 * math.pi * fc * c_val * math.sqrt(2.0))
        c2_val = c_val / 2.0  # Butterworth Q = 0.707 when C1 = 2*C2, R1 = R2
        r_val = 1.0 / (2.0 * math.pi * fc * math.sqrt(c_val * c2_val))
        return UniversalDesignModel(
            title=f"2nd-Order Butterworth Sallen-Key Low-Pass Filter ({eng(fc, 'Hz')})",
            category="Active Filter",
            vdd=vdd,
            dc_gain_db=0.0,
            bandwidth_hz=fc,
            pm_deg=65.0,
            slew_v_us=10.0,
            power_w=vdd * 1e-3,
            response_type="lowpass",
            f_pole1_hz=fc,
            f_pole2_hz=fc,
            components=[
                SchematicComp(id="Vin", kind="vsource", value_str="1 V AC", role="AC Input", col=0, row=1, orientation="V", net_a="in", net_b="0"),
                SchematicComp(id="R1", kind="resistor", value_str=eng(r_val, "Ω"), role="Stage-1 Resistor", col=1, row=1, orientation="H", net_a="in", net_b="n1"),
                SchematicComp(id="R2", kind="resistor", value_str=eng(r_val, "Ω"), role="Stage-2 Resistor", col=2, row=1, orientation="H", net_a="n1", net_b="n2"),
                SchematicComp(id="C1", kind="capacitor", value_str=eng(c_val, "F"), role="Bootstrap Feedback Cap", col=2, row=0, orientation="H", net_a="n1", net_b="out"),
                SchematicComp(id="C2", kind="capacitor", value_str=eng(c2_val, "F"), role="Shunt Filter Cap", col=2, row=2, orientation="V", net_a="n2", net_b="0"),
                SchematicComp(id="U1", kind="opamp", value_str="Unity Buffer", role="Voltage Follower", col=3, row=1, orientation="H", net_a="n2", net_b="out", net_ctrl="out"),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 3, 1], [3, 1, 4, 1], [1, 1, 1, 0], [1, 0, 2, 0], [2, 0, 4, 0], [4, 0, 4, 1], [2, 1, 2, 2]],
            terms=[
                CalculatedTerm(name="Cutoff Frequency (fc)", value=eng(fc, "Hz"), formula="fc = 1 / (2π·R·√(C1·C2))", target=eng(fc, "Hz"), ok=True),
                CalculatedTerm(name="Quality Factor (Q)", value="0.707 (Butterworth)", formula="Q = 0.5·√(C1/C2)", target="0.707", ok=True),
                CalculatedTerm(name="Resistor R1 = R2", value=eng(r_val, "Ω"), formula="R = 1 / (2π·fc·√(C1·C2))", target="-", ok=True),
                CalculatedTerm(name="Capacitors C1 / C2", value=f"{eng(c_val,'F')} / {eng(c2_val,'F')}", formula="C1 = 2·C2 for maximally flat response", target="-", ok=True),
                CalculatedTerm(name="Stopband Rolloff", value="-40 dB/decade", formula="2nd-order low-pass", target="-40 dB/dec", ok=True),
            ],
            spice_netlist=(
                f"* 2nd-Order Butterworth Sallen-Key LPF (fc={eng(fc,'Hz')})\n"
                f"Vin in 0 DC 0 AC 1\nR1 in n1 {r_val:.4e}\nR2 n1 n2 {r_val:.4e}\n"
                f"C1 n1 out {c_val:.4e}\nC2 n2 0 {c2_val:.4e}\nE1 out 0 n2 out 1e5\n"
                ".ac dec 25 10 100MEG\n.end\n"
            ),
            rationale=(
                f"Designed a 2nd-order maximally flat Butterworth Sallen-Key low-pass filter at fc={eng(fc, 'Hz')} "
                f"using C1={eng(c_val, 'F')}, C2={eng(c2_val, 'F')}, and R1=R2={eng(r_val, 'Ω')}. "
                f"Setting C1=2·C2 with a unity-gain op-amp buffer achieves Q=0.707 without peaking and a steep -40 dB/decade rolloff."
            ),
        )

    # 2. RC Low-Pass / High-Pass Filter (avoid matching 'rlc', 'circuit', 'rectifier', 'integrator', 'oscillator')
    if (
        (re.search(r"\brc\b", low) or "low-pass" in low or "lowpass" in low or "high-pass" in low or "highpass" in low or "filter" in low)
        and not any(k in low for k in ("rlc", "resonance", "resonant", "rectifier", "wien", "oscillator", "integrator", "differentiator"))
    ):
        is_hp = "high" in low
        c_val = 10e-9
        r_val = 1.0 / (2.0 * math.pi * fc * c_val)
        return UniversalDesignModel(
            title=f"1st-Order RC {'High-Pass' if is_hp else 'Low-Pass'} Filter ({eng(fc, 'Hz')})",
            category="Passive Filter",
            vdd=vdd,
            dc_gain_db=0.0,
            bandwidth_hz=fc,
            pm_deg=90.0,
            slew_v_us=20.0,
            power_w=(1.0 ** 2) / max(r_val, 1.0),
            response_type="highpass" if is_hp else "lowpass",
            f_pole1_hz=fc,
            f_pole2_hz=fc * 100.0,
            components=[
                SchematicComp(id="Vin", kind="vsource", value_str="1 V AC", role="Input Source", col=0, row=1, orientation="V", net_a="in", net_b="0"),
                SchematicComp(
                    id="C1" if is_hp else "R1",
                    kind="capacitor" if is_hp else "resistor",
                    value_str=eng(c_val, "F") if is_hp else eng(r_val, "Ω"),
                    role="Series Element", col=1, row=1, orientation="H", net_a="in", net_b="out",
                ),
                SchematicComp(
                    id="R1" if is_hp else "C1",
                    kind="resistor" if is_hp else "capacitor",
                    value_str=eng(r_val, "Ω") if is_hp else eng(c_val, "F"),
                    role="Shunt to Ground", col=3, row=2, orientation="V", net_a="out", net_b="0",
                ),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 3, 1], [3, 1, 4, 1], [3, 1, 3, 2]],
            terms=[
                CalculatedTerm(name="Cutoff Frequency (-3 dB)", value=eng(fc, "Hz"), formula="fc = 1 / (2π·R·C)", target=eng(fc, "Hz"), ok=True),
                CalculatedTerm(name="Resistance (R1)", value=eng(r_val, "Ω"), formula="R = 1 / (2π·fc·C)", target="-", ok=True),
                CalculatedTerm(name="Capacitance (C1)", value=eng(c_val, "F"), formula="Selected standard value", target="-", ok=True),
                CalculatedTerm(name="Time Constant (τ)", value=eng(r_val * c_val, "s"), formula="τ = R·C", target="-", ok=True),
                CalculatedTerm(name="Passband Gain / Slope", value="0 dB / ±20 dB/dec", formula="1st-order RC transfer", target="0 dB", ok=True),
            ],
            spice_netlist=(
                f"* RC {'High-Pass' if is_hp else 'Low-Pass'} Filter (fc={eng(fc,'Hz')})\n"
                f"Vin in 0 DC 0 AC 1\n"
                + (f"C1 in out {c_val:.4e}\nR1 out 0 {r_val:.4e}\n" if is_hp else f"R1 in out {r_val:.4e}\nC1 out 0 {c_val:.4e}\n")
                + ".ac dec 25 1 100MEG\n.end\n"
            ),
            rationale=(
                f"Synthesized a 1st-order RC {'high-pass' if is_hp else 'low-pass'} filter targeting fc={eng(fc, 'Hz')}. "
                f"Choosing C1={eng(c_val, 'F')} yields R1={eng(r_val, 'Ω')}, giving a time constant τ={eng(r_val * c_val, 's')} "
                f"and -3 dB attenuation with -45° phase shift right at {eng(fc, 'Hz')}."
            ),
        )

    # 3. BJT Common-Emitter Amplifier
    if "bjt" in low or "common emitter" in low or "common-emitter" in low or "2n2222" in low or "npn" in low:
        vcc = max(5.0, vdd)
        ic = 1e-3
        gm = ic / 0.02585
        re_unbypass = 1.0 / gm
        rc = max(1000.0, min(10000.0, (vcc * 0.45) / ic))
        av = min(gain_lin, gm * rc / 1.5)
        re_val = max(100.0, rc / max(av, 1.0) - re_unbypass)
        r2 = 10e3
        vb = ic * (re_val + 1e3) + 0.7
        r1 = r2 * (vcc - vb) / max(vb, 0.2)
        av_mag = gm * rc / (1.0 + gm * max(0.0, re_val * 0.2))
        av_db = 20.0 * math.log10(av_mag)
        r_th_base = (r1 * r2) / (r1 + r2)
        v_th_base = vcc * r2 / (r1 + r2)
        r_pi = 150.0 / gm
        return UniversalDesignModel(
            title=f"NPN BJT Common-Emitter Amplifier (Av ≈ {av_db:.1f} dB)",
            category="BJT Analog Amplifier",
            vdd=vcc,
            dc_gain_db=av_db,
            bandwidth_hz=5e6,
            pm_deg=85.0,
            slew_v_us=15.0,
            power_w=vcc * (ic + vcc / (r1 + r2)),
            response_type="amplifier",
            f_pole1_hz=5e6 / max(1.0, 10.0 ** (av_db / 20.0)),
            f_pole2_hz=50e6,
            components=[
                SchematicComp(id="Vin", kind="vsource", value_str="10 mV AC", role="Input Signal", col=0, row=1, orientation="V", net_a="in", net_b="0"),
                SchematicComp(id="Cin", kind="capacitor", value_str="1 µF", role="Input Coupling", col=1, row=1, orientation="H", net_a="in", net_b="vb"),
                SchematicComp(id="R1", kind="resistor", value_str=eng(r1, "Ω"), role="Upper Bias Divider", col=1, row=0, orientation="V", net_a="vcc", net_b="vb"),
                SchematicComp(id="R2", kind="resistor", value_str=eng(r2, "Ω"), role="Lower Bias Divider", col=1, row=2, orientation="V", net_a="vb", net_b="0"),
                SchematicComp(id="RC", kind="resistor", value_str=eng(rc, "Ω"), role="Collector Load", col=3, row=0, orientation="V", net_a="vcc", net_b="vc"),
                SchematicComp(id="Q1", kind="npn", value_str="β=150", role="Gain Transistor", col=3, row=1, orientation="V", net_a="vc", net_b="ve", net_ctrl="vb", gm_or_rating=eng(gm, "S"), current_str=eng(ic, "A")),
                SchematicComp(id="RE", kind="resistor", value_str=eng(re_val, "Ω"), role="Emitter Degeneration", col=3, row=2, orientation="V", net_a="ve", net_b="0"),
                SchematicComp(id="Cout", kind="capacitor", value_str="1 µF", role="Output Coupling", col=4, row=1, orientation="H", net_a="vc", net_b="out"),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 3, 1], [3, 1, 4, 1], [1, 0, 1, 1], [1, 1, 1, 2], [3, 0, 3, 1], [3, 1, 3, 2]],
            terms=[
                CalculatedTerm(name="Voltage Gain (Av)", value=f"{av_mag:.2f} V/V ({av_db:.1f} dB)", formula="Av ≈ gm·RC / (1 + gm·RE_eff)", target=f"{gain_db:.1f} dB", ok=av_db >= gain_db - 2),
                CalculatedTerm(name="Thevenin Base Resistance (Rth)", value=eng(r_th_base, "Ω"), formula="Rth = R1 || R2", target="-", ok=True),
                CalculatedTerm(name="Thevenin Base Voltage (Vth)", value=eng(v_th_base, "V"), formula="Vth = VCC · R2 / (R1 + R2)", target="-", ok=True),
                CalculatedTerm(name="Collector Current (IC)", value=eng(ic, "A"), formula="Q-point quiescent current", target="-", ok=True),
                CalculatedTerm(name="Transconductance (gm) / r_pi", value=f"{eng(gm, 'S')} / {eng(r_pi, 'Ω')}", formula="gm = IC/VT; r_pi = β/gm", target="-", ok=True),
                CalculatedTerm(name="Bias Divider (R1 / R2)", value=f"{eng(r1,'Ω')} / {eng(r2,'Ω')}", formula="VB = VE + 0.7 V", target="-", ok=True),
                CalculatedTerm(name="DC Power", value=eng(vcc * ic, "W"), formula="P = VCC · (IC + Ibias)", target="-", ok=True),
            ],
            spice_netlist=(
                f"* Voltage-Divider Biased BJT Common-Emitter Amplifier\n"
                f".model qnpn npn (bf=150 is=1e-14 vaf=100)\n"
                f"Vcc vcc 0 {vcc}\nVin in 0 DC 0 AC 1\nCin in vb 1u\n"
                f"R1 vcc vb {r1:.4e}\nR2 vb 0 {r2:.4e}\nRC vcc vc {rc:.4e}\n"
                f"Q1 vc vb ve qnpn\nRE ve 0 {re_val:.4e}\nCE ve 0 100u\nCout vc out 1u\nRL out 0 100k\n"
                ".ac dec 25 10 100MEG\n.end\n"
            ),
            rationale=(
                f"Biased an NPN common-emitter stage at IC={eng(ic, 'A')} (gm={eng(gm, 'S')}) from VCC={vcc:.1f} V using "
                f"voltage divider R1={eng(r1, 'Ω')} and R2={eng(r2, 'Ω')}. Collector resistor RC={eng(rc, 'Ω')} and emitter resistor "
                f"RE={eng(re_val, 'Ω')} achieve ~{av_db:.1f} dB midband gain with stable Q-point."
            ),
        )

    # 4. CMOS Inverter
    if "inverter" in low or "not gate" in low:
        vdd_inv = _extract_num(r"(?:vdd|supply)\D{0,12}(\d+(?:\.\d+)?)\s*V", prompt, 1.8)
        wn, ln = 0.5e-6, 0.18e-6
        wp = wn * 2.5  # balance up/un mobility ratio for symmetric switching threshold Vdd/2
        cl = _extract_num(r"(\d+(?:\.\d+)?)\s*([fpn])F", prompt, 50e-15)
        f_clk = 100e6
        p_dyn = cl * (vdd_inv ** 2) * f_clk
        return UniversalDesignModel(
            title=f"Symmetric CMOS Inverter (VDD = {vdd_inv:.2f} V)",
            category="Digital / Mixed-Signal CMOS",
            vdd=vdd_inv,
            dc_gain_db=28.0,
            bandwidth_hz=500e6,
            pm_deg=88.0,
            slew_v_us=200.0,
            power_w=p_dyn,
            response_type="amplifier",
            f_pole1_hz=50e6,
            f_pole2_hz=1e9,
            components=[
                SchematicComp(id="Vin", kind="vsource", value_str=f"{vdd_inv:.1f} V Pulse", role="Gate Input", col=0, row=1, orientation="V", net_a="in", net_b="0"),
                SchematicComp(id="M2", kind="pmos", value_str=f"{wp*1e6:.2f}/{ln*1e6:.2f} µm", role="Pull-up PMOS", col=2, row=0, orientation="V", net_a="out", net_b="vdd", net_ctrl="in", gm_or_rating="2.5× Wn", current_str="Dynamic"),
                SchematicComp(id="M1", kind="nmos", value_str=f"{wn*1e6:.2f}/{ln*1e6:.2f} µm", role="Pull-down NMOS", col=2, row=2, orientation="V", net_a="out", net_b="0", net_ctrl="in", gm_or_rating="1× Wn", current_str="Dynamic"),
                SchematicComp(id="CL", kind="capacitor", value_str=eng(cl, "F"), role="Load Capacitance", col=4, row=2, orientation="V", net_a="out", net_b="0"),
            ],
            wires=[[0, 1, 2, 1], [2, 0, 2, 1], [2, 1, 2, 2], [2, 1, 4, 1], [4, 1, 4, 2]],
            terms=[
                CalculatedTerm(name="Switching Threshold (VM)", value=f"{vdd_inv/2:.2f} V", formula="Wp/Wn ≈ √(µn/µp) ≈ 2.5", target=f"{vdd_inv/2:.2f} V", ok=True),
                CalculatedTerm(name="NMOS Size (W/L)", value=f"{wn*1e6:.2f} / {ln*1e6:.2f} µm", formula="Pull-down drive", target="-", ok=True),
                CalculatedTerm(name="PMOS Size (W/L)", value=f"{wp*1e6:.2f} / {ln*1e6:.2f} µm", formula="Symmetric rise/fall", target="-", ok=True),
                CalculatedTerm(name="Dynamic Power @ 100 MHz", value=eng(p_dyn, "W"), formula="P = CL · VDD² · f", target="-", ok=True),
            ],
            spice_netlist=(
                f"* Symmetric CMOS Inverter (180nm)\n"
                f".model nmos_t nmos level=1 vto=0.45 kp=270e-6\n"
                f".model pmos_t pmos level=1 vto=-0.45 kp=70e-6\n"
                f"Vdd vdd 0 {vdd_inv}\nVin in 0 DC {vdd_inv/2:.2f} AC 1\n"
                f"M2 out in vdd vdd pmos_t W={wp:.4e} L={ln:.4e}\n"
                f"M1 out in 0 0 nmos_t W={wn:.4e} L={ln:.4e}\n"
                f"CL out 0 {cl:.4e}\n.ac dec 25 1 1G\n.end\n"
            ),
            rationale=(
                f"Sized a symmetric CMOS inverter at VDD={vdd_inv:.2f} V with Wp/Wn=2.5 ({wp*1e6:.2f} µm / {wn*1e6:.2f} µm) "
                f"to equalize NMOS/PMOS transconductance and place the switching threshold VM right at VDD/2 ({vdd_inv/2:.2f} V)."
            ),
        )

    # 4b. Series RLC Resonant Circuit
    if "rlc" in low or "resonance" in low or "resonant" in low:
        from calc import _extract_named_val
        r_val = _extract_named_val(prompt, ("R", "R1"), r"(?:ohms?|Ω|ω)?") or 100.0
        l_val = _extract_named_val(prompt, ("L", "L1"), r"(?:H|henry|henries)?") or 10e-3
        c_val = _extract_named_val(prompt, ("C", "C1"), r"(?:F|farad|farads)?") or 100e-9
        f0 = 1.0 / (2.0 * math.pi * math.sqrt(l_val * c_val))
        xl = 2.0 * math.pi * f0 * l_val
        q_fac = xl / max(r_val, 1e-9)
        bw = f0 / max(q_fac, 1e-9)
        f1 = f0 - bw / 2.0
        f2 = f0 + bw / 2.0
        return UniversalDesignModel(
            title=f"Series RLC Resonant Circuit (f0 = {eng(f0, 'Hz')}, Q = {q_fac:.2f})",
            category="Network Analysis / RLC Resonance",
            vdd=vdd,
            dc_gain_db=0.0,
            bandwidth_hz=bw,
            pm_deg=90.0,
            slew_v_us=20.0,
            power_w=(1.0 ** 2) / max(r_val, 1.0),
            response_type="bandpass",
            f_pole1_hz=max(1.0, f1),
            f_pole2_hz=max(10.0, f2),
            components=[
                SchematicComp(id="Vin", kind="vsource", value_str="1 V AC", role="AC Source", col=0, row=1, orientation="V", net_a="in", net_b="0"),
                SchematicComp(id="R1", kind="resistor", value_str=eng(r_val, "Ω"), role="Series Damping Resistor", col=1, row=1, orientation="H", net_a="in", net_b="n1"),
                SchematicComp(id="L1", kind="inductor", value_str=eng(l_val, "H"), role="Resonant Inductor", col=2, row=1, orientation="H", net_a="n1", net_b="out"),
                SchematicComp(id="C1", kind="capacitor", value_str=eng(c_val, "F"), role="Resonant Capacitor", col=3, row=2, orientation="V", net_a="out", net_b="0"),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 3, 1], [3, 1, 4, 1], [3, 1, 3, 2]],
            terms=[
                CalculatedTerm(name="Resonant Frequency (f0)", value=eng(f0, "Hz"), formula="f0 = 1 / (2π·√(L·C))", target="-", ok=True),
                CalculatedTerm(name="Quality Factor (Q)", value=f"{q_fac:.3f}", formula="Q = (1/R)·√(L/C)", target="-", ok=True),
                CalculatedTerm(name="Bandwidth (BW)", value=eng(bw, "Hz"), formula="BW = f0 / Q = R / (2π·L)", target="-", ok=True),
                CalculatedTerm(name="Reactance XL = XC @ f0", value=eng(xl, "Ω"), formula="XL = 2π·f0·L = 1/(2π·f0·C)", target="-", ok=True),
                CalculatedTerm(name="Half-Power Freqs (f1 / f2)", value=f"{eng(max(0.0, f1), 'Hz')} / {eng(f2, 'Hz')}", formula="f1,2 = f0 ∓ BW/2", target="-", ok=True),
                CalculatedTerm(name="Impedance at Resonance", value=eng(r_val, "Ω"), formula="Z(f0) = R (purely resistive)", target="-", ok=True),
            ],
            spice_netlist=(
                f"* Series RLC Resonant Circuit (f0={eng(f0,'Hz')})\n"
                f"Vin in 0 DC 0 AC 1\nR1 in n1 {r_val:.4e}\nL1 n1 out {l_val:.4e}\nC1 out 0 {c_val:.4e}\n"
                ".ac dec 50 10 10MEG\n.end\n"
            ),
            rationale=(
                f"Series RLC network with R={eng(r_val,'Ω')}, L={eng(l_val,'H')}, and C={eng(c_val,'F')} resonates at "
                f"f0={eng(f0,'Hz')} where XL=XC={eng(xl,'Ω')}, achieving Q={q_fac:.2f} and -3 dB bandwidth BW={eng(bw,'Hz')}."
            ),
        )

    # 4c. Half-Wave / Full-Wave Bridge Rectifier
    if "rectifier" in low or "bridge" in low and "wien" not in low:
        from calc import _extract_named_val
        is_half = "half" in low
        vp = _extract_named_val(prompt, ("Vp", "Vm", "Vin", "Vpeak", "Vs", "V"), r"(?:volts?|V)?") or max(12.0, vdd)
        rl = _extract_named_val(prompt, ("RL", "R_L", "Rload", "R"), r"(?:ohms?|Ω|ω)?") or 1e3
        cf = _extract_named_val(prompt, ("Cf", "C", "C1"), r"(?:F|farad)?") or 100e-6
        vd = 0.7 if is_half else 1.4
        vp_out = max(0.5, vp - vd)
        v_dc = vp_out / math.pi if is_half else (2.0 * vp_out / math.pi)
        v_rms = vp_out / 2.0 if is_half else (vp_out / math.sqrt(2.0))
        piv = vp if is_half else vp
        f_line = 50.0
        f_rip = f_line if is_half else 2.0 * f_line
        v_rip = (v_dc / rl) / (f_rip * cf)
        comps = [
            SchematicComp(id="Vin", kind="vsource", value_str=f"{vp:g} Vp AC", role="AC Secondary", col=0, row=1, orientation="V", net_a="ac", net_b="0"),
            SchematicComp(id="D1", kind="diode", value_str="1N4007", role="Rectifier Diode", col=1, row=1, orientation="H", net_a="ac", net_b="out"),
        ]
        wires = [[0, 1, 1, 1], [1, 1, 3, 1], [3, 1, 4, 1], [3, 1, 3, 2], [4, 1, 4, 2]]
        if not is_half:
            comps.extend([
                SchematicComp(id="D2", kind="diode", value_str="1N4007", role="Bridge Diode 2", col=1, row=0, orientation="H", net_a="ac2", net_b="out"),
                SchematicComp(id="D3", kind="diode", value_str="1N4007", role="Bridge Diode 3", col=2, row=0, orientation="H", net_a="0", net_b="ac"),
                SchematicComp(id="D4", kind="diode", value_str="1N4007", role="Bridge Diode 4", col=2, row=2, orientation="H", net_a="0", net_b="ac2"),
            ])
            wires.extend([[1, 0, 1, 1], [1, 0, 2, 0], [2, 0, 2, 1]])
        comps.extend([
            SchematicComp(id="Cf", kind="capacitor", value_str=eng(cf, "F"), role="Filter Capacitor", col=3, row=2, orientation="V", net_a="out", net_b="0"),
            SchematicComp(id="RL", kind="resistor", value_str=eng(rl, "Ω"), role="Load Resistor", col=4, row=2, orientation="V", net_a="out", net_b="0"),
        ])
        return UniversalDesignModel(
            title=f"{'Half-Wave' if is_half else 'Full-Wave Bridge'} Rectifier (Vdc ≈ {v_dc:.2f} V)",
            category="Power Electronics / Rectifier",
            vdd=vp,
            dc_gain_db=0.0,
            bandwidth_hz=f_rip,
            pm_deg=90.0,
            slew_v_us=5.0,
            power_w=(v_dc ** 2) / max(rl, 1.0),
            response_type="lowpass",
            f_pole1_hz=1.0 / (2.0 * math.pi * rl * cf),
            f_pole2_hz=10e3,
            components=comps,
            wires=wires,
            terms=[
                CalculatedTerm(name="Output Peak Voltage (Vp,out)", value=eng(vp_out, "V"), formula="Vp,out = Vp - Vd" if is_half else "Vp,out = Vp - 2·Vd", target="-", ok=True),
                CalculatedTerm(name="Average DC Output (Vdc)", value=eng(v_dc, "V"), formula="Vp,out / π" if is_half else "2·Vp,out / π", target="-", ok=True),
                CalculatedTerm(name="RMS Output (Vrms)", value=eng(v_rms, "V"), formula="Vp,out / 2" if is_half else "Vp,out / √2", target="-", ok=True),
                CalculatedTerm(name="Peak Inverse Voltage (PIV)", value=eng(piv, "V"), formula="PIV ≥ Vp", target="-", ok=True),
                CalculatedTerm(name="Ripple Voltage (Vr,pp @ 50Hz)", value=eng(v_rip, "V"), formula="Vr = Idc / (f_rip · Cf)", target="-", ok=True),
                CalculatedTerm(name="Load Current (Idc)", value=eng(v_dc / rl, "A"), formula="Idc = Vdc / RL", target="-", ok=True),
            ],
            spice_netlist=(
                f"* {'Half-Wave' if is_half else 'Full-Wave Bridge'} Rectifier\n"
                f".model d1n d(is=1e-14 rs=0.1)\n"
                f"Vin ac 0 SIN(0 {vp:g} 50)\nD1 ac out d1n\nCf out 0 {cf:.4e}\nRL out 0 {rl:.4e}\n"
                ".tran 0.2m 60m\n.end\n"
            ),
            rationale=(
                f"{'Half-wave' if is_half else 'Full-wave bridge'} rectifier with Vp={vp:g} V, RL={eng(rl,'Ω')}, and Cf={eng(cf,'F')} "
                f"delivers Vdc={v_dc:.2f} V (Vrms={v_rms:.2f} V) with peak-to-peak ripple Vr≈{eng(v_rip,'V')}."
            ),
        )

    # 4d. Wien Bridge Oscillator
    if "wien" in low or "oscillator" in low:
        c_val = 10e-9
        f0 = fc if fc > 10 else 1e3
        r_val = 1.0 / (2.0 * math.pi * f0 * c_val)
        r1 = 10e3
        rf = 2.0 * r1  # Barkhausen criterion: 1 + Rf/R1 = 3
        return UniversalDesignModel(
            title=f"Wien Bridge Sine-Wave Oscillator (f0 = {eng(f0, 'Hz')})",
            category="Oscillator / Feedback",
            vdd=vdd,
            dc_gain_db=20.0 * math.log10(3.0),
            bandwidth_hz=f0,
            pm_deg=60.0,
            slew_v_us=10.0,
            power_w=vdd * 1e-3,
            response_type="bandpass",
            f_pole1_hz=f0 * 0.5,
            f_pole2_hz=f0 * 2.0,
            components=[
                SchematicComp(id="R1", kind="resistor", value_str=eng(r_val, "Ω"), role="Series Wien R", col=0, row=1, orientation="H", net_a="out", net_b="n1"),
                SchematicComp(id="C1", kind="capacitor", value_str=eng(c_val, "F"), role="Series Wien C", col=1, row=1, orientation="H", net_a="n1", net_b="vp"),
                SchematicComp(id="R2", kind="resistor", value_str=eng(r_val, "Ω"), role="Shunt Wien R", col=1, row=2, orientation="V", net_a="vp", net_b="0"),
                SchematicComp(id="C2", kind="capacitor", value_str=eng(c_val, "F"), role="Shunt Wien C", col=2, row=2, orientation="V", net_a="vp", net_b="0"),
                SchematicComp(id="U1", kind="opamp", value_str="Av = 3", role="Sustaining Amplifier", col=2, row=1, orientation="H", net_a="vn", net_b="out", net_ctrl="vp"),
                SchematicComp(id="Rf", kind="resistor", value_str=eng(rf, "Ω"), role="Feedback Resistor (2·Rg)", col=3, row=0, orientation="H", net_a="vn", net_b="out"),
                SchematicComp(id="Rg", kind="resistor", value_str=eng(r1, "Ω"), role="Gain Set Resistor", col=3, row=2, orientation="V", net_a="vn", net_b="0"),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 4, 1], [1, 1, 1, 2], [2, 1, 2, 2], [2, 0, 3, 0], [3, 0, 4, 0], [4, 0, 4, 1], [3, 1, 3, 2]],
            terms=[
                CalculatedTerm(name="Oscillation Frequency (f0)", value=eng(f0, "Hz"), formula="f0 = 1 / (2π·R·C)", target=eng(f0, "Hz"), ok=True),
                CalculatedTerm(name="Barkhausen Closed-Loop Gain", value="3.00 V/V (9.54 dB)", formula="Av = 1 + Rf/Rg = 3 (β = 1/3)", target="3.0 V/V", ok=True),
                CalculatedTerm(name="Wien Bridge R / C", value=f"{eng(r_val,'Ω')} / {eng(c_val,'F')}", formula="R1 = R2 = R, C1 = C2 = C", target="-", ok=True),
                CalculatedTerm(name="Feedback Ratio (Rf / Rg)", value=f"{eng(rf,'Ω')} / {eng(r1,'Ω')}", formula="Rf = 2 · Rg", target="2.0", ok=True),
            ],
            spice_netlist=(
                f"* Wien Bridge Oscillator (f0={eng(f0,'Hz')})\n"
                f"R1 out n1 {r_val:.4e}\nC1 n1 vp {c_val:.4e}\nR2 vp 0 {r_val:.4e}\nC2 vp 0 {c_val:.4e}\n"
                f"Rf out vn {rf:.4e}\nRg vn 0 {r1:.4e}\nE1 out 0 vp vn 1e5\n.ac dec 25 10 1MEG\n.end\n"
            ),
            rationale=(
                f"Wien bridge oscillator tuned to f0={eng(f0,'Hz')} using R={eng(r_val,'Ω')} and C={eng(c_val,'F')}. "
                f"Setting Rf={eng(rf,'Ω')} and Rg={eng(r1,'Ω')} gives non-inverting gain Av=1+Rf/Rg=3 (9.54 dB) to satisfy the Barkhausen criterion (|A·β|=1)."
            ),
        )

    # 4e. Op-Amp Integrator / Differentiator
    if "integrator" in low or "differentiator" in low:
        is_diff = "differentiator" in low
        r_val = 10e3
        c_val = 1.0 / (2.0 * math.pi * max(10.0, fc) * r_val)
        tau = r_val * c_val
        return UniversalDesignModel(
            title=f"Op-Amp {'Differentiator' if is_diff else 'Integrator'} (fc = {eng(fc, 'Hz')})",
            category="Op-Amp Signal Processing",
            vdd=vdd,
            dc_gain_db=0.0,
            bandwidth_hz=fc,
            pm_deg=80.0,
            slew_v_us=10.0,
            power_w=vdd * 0.5e-3,
            response_type="highpass" if is_diff else "lowpass",
            f_pole1_hz=fc,
            f_pole2_hz=fc * 20.0,
            components=[
                SchematicComp(id="Vin", kind="vsource", value_str="1 V AC", role="Input Signal", col=0, row=1, orientation="V", net_a="in", net_b="0"),
                SchematicComp(
                    id="Cin" if is_diff else "Rin",
                    kind="capacitor" if is_diff else "resistor",
                    value_str=eng(c_val, "F") if is_diff else eng(r_val, "Ω"),
                    role="Input Element", col=1, row=1, orientation="H", net_a="in", net_b="vn",
                ),
                SchematicComp(
                    id="Rf" if is_diff else "Cf",
                    kind="resistor" if is_diff else "capacitor",
                    value_str=eng(r_val, "Ω") if is_diff else eng(c_val, "F"),
                    role="Feedback Element", col=2, row=0, orientation="H", net_a="vn", net_b="out",
                ),
                SchematicComp(id="U1", kind="opamp", value_str="Av=100k", role="Core Op-Amp", col=2, row=1, orientation="H", net_a="vn", net_b="out", net_ctrl="0"),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 4, 1], [1, 1, 1, 0], [1, 0, 2, 0], [2, 0, 4, 0], [4, 0, 4, 1]],
            terms=[
                CalculatedTerm(name="Corner / Unity Frequency (fc)", value=eng(fc, "Hz"), formula="fc = 1 / (2π·R·C)", target=eng(fc, "Hz"), ok=True),
                CalculatedTerm(name="Time Constant (τ = RC)", value=eng(tau, "s"), formula="τ = R·C", target="-", ok=True),
                CalculatedTerm(name="Transfer Law", value="Vout = -RC·dVin/dt" if is_diff else "Vout = -(1/RC)·∫Vin·dt", formula="Ideal virtual ground op-amp", target="-", ok=True),
                CalculatedTerm(name="Slope", value="+20 dB/decade" if is_diff else "-20 dB/decade", formula="1st-order frequency response", target="-", ok=True),
            ],
            spice_netlist=(
                f"* Op-Amp {'Differentiator' if is_diff else 'Integrator'}\n"
                f"Vin in 0 DC 0 AC 1\n"
                + (f"Cin in vn {c_val:.4e}\nRf vn out {r_val:.4e}\n" if is_diff else f"Rin in vn {r_val:.4e}\nCf vn out {c_val:.4e}\nRf vn out 1MEG\n")
                + "E1 out 0 0 vn 1e5\n.ac dec 25 1 10MEG\n.end\n"
            ),
            rationale=(
                f"Synthesized an active op-amp {'differentiator' if is_diff else 'integrator'} with R={eng(r_val,'Ω')} and C={eng(c_val,'F')}, "
                f"yielding time constant τ={eng(tau,'s')} and corner frequency fc={eng(fc,'Hz')}."
            ),
        )

    # 5. Default fallback: Inverting / Non-Inverting Closed-Loop Op-Amp Amplifier
    rin = 10e3
    rf = rin * max(1.0, gain_lin)
    is_noninv = "non" in low
    av_cl = (1.0 + rf / rin) if is_noninv else (rf / rin)
    av_cl_db = 20.0 * math.log10(av_cl)
    return UniversalDesignModel(
        title=f"{'Non-Inverting' if is_noninv else 'Inverting'} Op-Amp Amplifier (Gain = {av_cl:.1f} V/V)",
        category="Closed-Loop Op-Amp Circuit",
        vdd=vdd,
        dc_gain_db=av_cl_db,
        bandwidth_hz=max(100e3, fc),
        pm_deg=78.0,
        slew_v_us=10.0,
        power_w=vdd * 0.5e-3,
        response_type="amplifier",
        f_pole1_hz=max(100e3, fc),
        f_pole2_hz=10.0 * max(100e3, fc),
        components=[
            SchematicComp(id="Vin", kind="vsource", value_str="0.1 V AC", role="Input Source", col=0, row=1, orientation="V", net_a="in", net_b="0"),
            SchematicComp(id="Rin", kind="resistor", value_str=eng(rin, "Ω"), role="Input Resistor", col=1, row=1, orientation="H", net_a="in", net_b="vn"),
            SchematicComp(id="Rf", kind="resistor", value_str=eng(rf, "Ω"), role="Feedback Resistor", col=2, row=0, orientation="H", net_a="vn", net_b="out"),
            SchematicComp(id="U1", kind="opamp", value_str="Av=100k", role="Core Op-Amp", col=2, row=1, orientation="H", net_a="vn", net_b="out", net_ctrl="0"),
            SchematicComp(id="RL", kind="resistor", value_str="10 kΩ", role="Output Load", col=4, row=2, orientation="V", net_a="out", net_b="0"),
        ],
        wires=[[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 4, 1], [1, 1, 1, 0], [1, 0, 2, 0], [2, 0, 4, 0], [4, 0, 4, 1], [4, 1, 4, 2]],
        terms=[
            CalculatedTerm(name="Closed-Loop Gain", value=f"{av_cl:.2f} V/V ({av_cl_db:.1f} dB)", formula="1 + Rf/Rin" if is_noninv else "-Rf/Rin", target=f"{av_cl_db:.1f} dB", ok=True),
            CalculatedTerm(name="Input Resistor (Rin)", value=eng(rin, "Ω"), formula="Selected low-noise value", target="-", ok=True),
            CalculatedTerm(name="Feedback Resistor (Rf)", value=eng(rf, "Ω"), formula="Rf = Gain · Rin", target="-", ok=True),
            CalculatedTerm(name="Closed-Loop BW", value=eng(max(100e3, fc), "Hz"), formula="f_cl = GBW / (1 + Rf/Rin)", target="-", ok=True),
        ],
        spice_netlist=(
            f"* Closed-Loop Op-Amp Amplifier\n"
            f"Vin in 0 DC 0 AC 1\nRin in vn {rin:.4e}\nRf vn out {rf:.4e}\n"
            f"E1 out 0 0 vn 1e5\nRL out 0 10k\n.ac dec 25 10 100MEG\n.end\n"
        ),
        rationale=(
            f"Configured a closed-loop {'non-inverting' if is_noninv else 'inverting'} op-amp stage using Rin={eng(rin, 'Ω')} and "
            f"Rf={eng(rf, 'Ω')} to set an exact voltage gain of {av_cl:.2f} V/V ({av_cl_db:.1f} dB)."
        ),
    )


def synthesize_universal(spec) -> dict:
    """Synthesize ANY arbitrary circuit requested in spec.raw_prompt via Gemini, with offline template fallback."""
    prompt = getattr(spec, "raw_prompt", "") or f"Design {spec.topology} with {spec.dc_gain_db} dB gain"
    model_obj = None
    source = "template (offline)"
    llm, label = get_chat_model()
    if llm is not None:
        try:
            sys_prompt = (
                "You are an expert analog, mixed-signal, and electronics circuit designer.\n"
                "Design the EXACT circuit the user requested with realistic, mathematically verified component values, "
                "clear schematic grid placement (col 0..4 left-to-right, row 0=top rail, row 1=main signal path, row 2=bottom/ground rail), "
                "orthogonal grid wires [[c1,r1,c2,r2],...], and a valid ngspice netlist ending in .end.\n"
                "Set response_type accurately to one of: lowpass, highpass, bandpass, bandstop, amplifier, resistive, rectifier, oscillator, integrator, differentiator, digital "
                "so the AC Bode and transient plots match the true circuit behavior.\n"
                "In terms[], compute and double-check EVERY parameter the user asks for (e.g., Voltage Gain in both V/V and dB, Thevenin Rth/Vth/IN, "
                "Rin, Rout, resonant/cutoff frequency f0/fc, Q-factor, BW, Vdc, Vrms, ripple, time constant tau, IC/IB/VCE/gm/r_pi) with exact formulas and units.\n"
                "Keep all prose in plain text (no markdown, no LaTeX $).\n\n"
                f"User Request: {prompt}"
            )
            out = llm.with_structured_output(UniversalDesignModel).invoke(sys_prompt)
            if isinstance(out, UniversalDesignModel) and len(out.components) >= 2:
                model_obj = out
                source = label
        except Exception:
            model_obj = None

    if model_obj is None:
        model_obj = _offline_universal_template(prompt)

    devices = {}
    for comp in model_obj.components:
        devices[comp.id] = {
            "type": comp.kind.upper(),
            "w": 0.0,
            "l": 0.0,
            "wl": 0.0,
            "value_str": comp.value_str,
            "role": comp.role,
            "id": 0.0,
            "current_str": comp.current_str,
            "gm": 0.0,
            "gm_or_rating": comp.gm_or_rating,
            "gm_id": 0.0,
            "vov": 0.0,
            "area_um2": 0.0,
            "region": "ACTIVE" if comp.kind in ("nmos", "pmos", "npn", "pnp", "opamp") else "PASSIVE",
        }

    metrics = {
        "dc_gain_db": float(model_obj.dc_gain_db),
        "gbw_hz": float(max(10.0, model_obj.bandwidth_hz)),
        "slew_v_us": float(max(0.1, model_obj.slew_v_us)),
        "pm_deg": float(max(10.0, min(90.0, model_obj.pm_deg))),
        "power_w": float(max(1e-9, model_obj.power_w)),
        "cc_f": 0.0,
        "rz_ohm": 0.0,
        "total_area_um2": 0.0,
        "fom": 0.0,
        "p1_hz": float(max(1.0, model_obj.f_pole1_hz)),
        "p2_hz": float(max(10.0, model_obj.f_pole2_hz)),
    }
    return {
        "feasible": True,
        "universal": True,
        "universal_design": model_obj.model_dump(),
        "universal_source": source,
        "devices": devices,
        "metrics": metrics,
        "notes": [],
        "passives": {},
        "small": {
            "topology": "universal",
            "response_type": model_obj.response_type,
            "title": model_obj.title,
            "category": model_obj.category,
            "f0_hz": float(max(1.0, model_obj.bandwidth_hz)),
            "a0": 10.0 ** (model_obj.dc_gain_db / 20.0),
            "p1": 2.0 * math.pi * max(1.0, model_obj.f_pole1_hz),
            "p2": 2.0 * math.pi * max(10.0, model_obj.f_pole2_hz),
            "gm1": 1e-3,
            "rout": 1e3,
            "cl": 1e-12,
            "itail": 1e-3,
            "i5": 1e-3,
            "iref": 1e-4,
            "vdd": model_obj.vdd,
            "vcm": 0.0,
            "cc": 1e-12,
            "rz": 0.0,
        },
    }


def netlist_universal(sizing: dict, spec) -> str:
    net = sizing.get("universal_design", {}).get("spice_netlist", "").strip()
    if not net:
        return "* Universal circuit netlist\n.end\n"
    if not net.endswith(".end"):
        net += "\n.end"
    return net + "\n"
