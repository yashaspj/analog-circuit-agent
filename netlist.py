"""SPICE netlist generation (ngspice dialect, level-1 models) for supported topologies."""
from tech import get_tech


def _m(d: dict, name: str, drain: str, gate: str, source: str, bulk: str, model: str) -> str:
    x = d[name]
    return f"{name} {drain} {gate} {source} {bulk} {model} W={x['w']:.4e} L={x['l']:.4e}"


def _header(title: str, t, vdd: float, length: float | None = None) -> list[str]:
    scale = (2.0 * t.lmin / length) if (length and length > 0) else 1.0
    lam_n = t.lam_n * scale
    lam_p = t.lam_p * scale
    return [
        f"* {title}",
        f".model nmos_t nmos level=1 vto={t.vtn} kp={t.kpn} lambda={lam_n:.4g}",
        f".model pmos_t pmos level=1 vto=-{t.vtp} kp={t.kpp} lambda={lam_p:.4g}",
        f"Vdd vdd 0 {vdd}",
    ]


def two_stage(sizing: dict, spec) -> str:
    t, d, s = get_tech(spec.process), sizing["devices"], sizing["small"]
    vcm = s["vcm"]
    lines = _header(f"CMOS two-stage Miller op-amp with Rz zero-nulling ({spec.process})", t, spec.vdd, s.get("length")) + [
        f"Iref vdd nb {s['iref']:.4e}",
        _m(d, "M8", "nb", "nb", "0", "0", "nmos_t"),
        _m(d, "M5", "ntail", "nb", "0", "0", "nmos_t"),
        _m(d, "M1", "n1", "inn", "ntail", "0", "nmos_t"),
        _m(d, "M2", "n2", "inp", "ntail", "0", "nmos_t"),
        _m(d, "M3", "n1", "n1", "vdd", "vdd", "pmos_t"),
        _m(d, "M4", "n2", "n1", "vdd", "vdd", "pmos_t"),
        _m(d, "M6", "out", "n2", "vdd", "vdd", "pmos_t"),
        _m(d, "M7", "out", "nb", "0", "0", "nmos_t"),
        f"Rz n2 nz {s['rz']:.4e}",
        f"Cc nz out {s['cc']:.4e}",
        f"CL out 0 {s['cl']:.4e}",
        f"Vinp inp 0 DC {vcm:.3f} AC 1",
        "Lfb out inn 1e9",
        "Cin inn 0 1e9",
        ".ac dec 25 1 1G",
    ]
    return "\n".join(lines) + "\n.end\n"


def folded_cascode(sizing: dict, spec) -> str:
    t, d, s = get_tech(spec.process), sizing["devices"], sizing["small"]
    vcm = s["vcm"]
    vbp = spec.vdd - (t.vtp + 0.2)
    vbcp = spec.vdd - (t.vtp + 0.45)
    vbcn = t.vtn + 0.45
    lines = _header(f"CMOS folded-cascode OTA ({spec.process})", t, spec.vdd, s.get("length")) + [
        f"Iref vdd nb {s['iref']:.4e}",
        f"Vbp vbp 0 {vbp:.3f}",
        f"Vbcp vbcp 0 {vbcp:.3f}",
        f"Vbcn vbcn 0 {vbcn:.3f}",
        _m(d, "M12", "nb", "nb", "0", "0", "nmos_t"),
        _m(d, "M3", "ntail", "nb", "0", "0", "nmos_t"),
        _m(d, "M1", "nf1", "inp", "ntail", "0", "nmos_t"),
        _m(d, "M2", "nf2", "inn", "ntail", "0", "nmos_t"),
        _m(d, "M4", "nf1", "vbp", "vdd", "vdd", "pmos_t"),
        _m(d, "M5", "nf2", "vbp", "vdd", "vdd", "pmos_t"),
        _m(d, "M6", "nc1", "vbcp", "nf1", "vdd", "pmos_t"),
        _m(d, "M7", "out", "vbcp", "nf2", "vdd", "pmos_t"),
        _m(d, "M8", "nc1", "vbcn", "ns1", "0", "nmos_t"),
        _m(d, "M9", "out", "vbcn", "ns2", "0", "nmos_t"),
        _m(d, "M10", "ns1", "nc1", "0", "0", "nmos_t"),
        _m(d, "M11", "ns2", "nc1", "0", "0", "nmos_t"),
        f"CL out 0 {s['cl']:.4e}",
        f"Vinp inp 0 DC {vcm:.3f} AC 1",
        "Lfb out inn 1e9",
        "Cin inn 0 1e9",
        ".ac dec 25 1 1G",
    ]
    return "\n".join(lines) + "\n.end\n"


def common_source(sizing: dict, spec) -> str:
    t, d, s = get_tech(spec.process), sizing["devices"], sizing["small"]
    vgs1 = d["M1"]["vgs"]
    lines = _header(f"CMOS common-source amplifier with active PMOS load ({spec.process})", t, spec.vdd, s.get("length")) + [
        f"Iref nbp 0 {s['iref']:.4e}",
        _m(d, "M3", "nbp", "nbp", "vdd", "vdd", "pmos_t"),
        _m(d, "M2", "out", "nbp", "vdd", "vdd", "pmos_t"),
        _m(d, "M1", "out", "inp", "0", "0", "nmos_t"),
        f"CL out 0 {s['cl']:.4e}",
        f"Vin inp 0 DC {vgs1:.3f} AC 1",
        ".ac dec 25 1 1G",
    ]
    return "\n".join(lines) + "\n.end\n"


def current_mirror(sizing: dict, spec) -> str:
    t, d, s = get_tech(spec.process), sizing["devices"], sizing["small"]
    vb = t.vtn + 0.45
    lines = _header(f"CMOS cascode current mirror ({spec.process})", t, spec.vdd, s.get("length")) + [
        f"Iin vdd nin {s['iref']:.4e}",
        f"Vbias vbc 0 {vb:.3f}",
        f"Vout out 0 DC {0.5 * spec.vdd:.3f} AC 1",
        _m(d, "M3", "nin", "vbc", "n1", "0", "nmos_t"),
        _m(d, "M1", "n1", "nin", "0", "0", "nmos_t"),
        _m(d, "M4", "out", "vbc", "n2", "0", "nmos_t"),
        _m(d, "M2", "n2", "nin", "0", "0", "nmos_t"),
        ".ac dec 25 1 1G",
    ]
    return "\n".join(lines) + "\n.end\n"
