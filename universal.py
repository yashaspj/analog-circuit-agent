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
    response_type: Literal["lowpass", "highpass", "bandpass", "amplifier"] = "amplifier"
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

    # 2. RC Low-Pass / High-Pass Filter
    if "rc" in low or "low-pass" in low or "lowpass" in low or "high-pass" in low or "highpass" in low or "filter" in low:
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
        re = max(100.0, rc / max(av, 1.0) - re_unbypass)
        r2 = 10e3
        vb = ic * (re + 1e3) + 0.7
        r1 = r2 * (vcc - vb) / max(vb, 0.2)
        av_db = 20.0 * math.log10(gm * rc / (1.0 + gm * max(0.0, re * 0.2)))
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
                SchematicComp(id="RE", kind="resistor", value_str=eng(re, "Ω"), role="Emitter Degeneration", col=3, row=2, orientation="V", net_a="ve", net_b="0"),
                SchematicComp(id="Cout", kind="capacitor", value_str="1 µF", role="Output Coupling", col=4, row=1, orientation="H", net_a="vc", net_b="out"),
            ],
            wires=[[0, 1, 1, 1], [1, 1, 3, 1], [3, 1, 4, 1], [1, 0, 1, 1], [1, 1, 1, 2], [3, 0, 3, 1], [3, 1, 3, 2]],
            terms=[
                CalculatedTerm(name="Midband Gain (Av)", value=f"{av_db:.1f} dB", formula="Av ≈ gm·RC / (1 + gm·RE_eff)", target=f"{gain_db:.1f} dB", ok=av_db >= gain_db - 2),
                CalculatedTerm(name="Collector Current (IC)", value=eng(ic, "A"), formula="Q-point quiescent current", target="-", ok=True),
                CalculatedTerm(name="Transconductance (gm)", value=eng(gm, "S"), formula="gm = IC / VT (VT ≈ 25.85 mV)", target="-", ok=True),
                CalculatedTerm(name="Bias Divider (R1 / R2)", value=f"{eng(r1,'Ω')} / {eng(r2,'Ω')}", formula="VB = VE + 0.7 V", target="-", ok=True),
                CalculatedTerm(name="DC Power", value=eng(vcc * ic, "W"), formula="P = VCC · (IC + Ibias)", target="-", ok=True),
            ],
            spice_netlist=(
                f"* Voltage-Divider Biased BJT Common-Emitter Amplifier\n"
                f".model qnpn npn (bf=150 is=1e-14 vaf=100)\n"
                f"Vcc vcc 0 {vcc}\nVin in 0 DC 0 AC 1\nCin in vb 1u\n"
                f"R1 vcc vb {r1:.4e}\nR2 vb 0 {r2:.4e}\nRC vcc vc {rc:.4e}\n"
                f"Q1 vc vb ve qnpn\nRE ve 0 {re:.4e}\nCE ve 0 100u\nCout vc out 1u\nRL out 0 100k\n"
                ".ac dec 25 10 100MEG\n.end\n"
            ),
            rationale=(
                f"Biased an NPN common-emitter stage at IC={eng(ic, 'A')} (gm={eng(gm, 'S')}) from VCC={vcc:.1f} V using "
                f"voltage divider R1={eng(r1, 'Ω')} and R2={eng(r2, 'Ω')}. Collector resistor RC={eng(rc, 'Ω')} and emitter resistor "
                f"RE={eng(re, 'Ω')} achieve ~{av_db:.1f} dB midband gain with stable Q-point."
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
                "orthogonal grid wires [[c1,r1,c2,r2],...], calculated terms with formulas, and a valid ngspice netlist ending in .end.\n"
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
