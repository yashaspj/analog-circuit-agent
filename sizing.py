"""Hand-calculation sizing equations for analog CMOS topologies (SI units)."""
import math
from tech import get_tech

WMIN = 0.22e-6
VOV = 0.2  # balanced overdrive target keeps mirrors and stages matched


def _dev(kind: str, wl: float, i_d: float, length: float, vth: float, kp: float, vds: float) -> dict:
    wl = max(wl, 0.25)
    w = wl * length
    if w < WMIN:
        w = WMIN
        length = w / wl
    eff_wl = w / length
    vov = math.sqrt(2.0 * i_d / (kp * eff_wl))
    vgs = vth + vov
    gm = 2.0 * i_d / max(vov, 1e-3)
    gm_id = gm / max(i_d, 1e-12)
    area_um2 = (w * 1e6) * (length * 1e6)
    region = "SAT" if vds >= vov - 5e-3 else "TRIODE"
    return {
        "type": kind, "w": w, "l": length, "wl": eff_wl, "id": i_d,
        "gm": gm, "gm_id": gm_id, "vov": vov, "vgs": vgs, "vds": vds,
        "area_um2": area_um2, "region": region,
    }


def _vcm_bias(spec, t) -> float:
    low = t.vtn + 2.0 * VOV + 0.05
    high = spec.vdd - t.vtp - VOV - 0.05
    mid = 0.5 * spec.vdd
    if low <= high:
        return min(high, max(low, mid))
    return mid


def _fom(gbw_hz: float, cl_f: float, power_w: float) -> float:
    """Standard analog figure of merit: (GBW_MHz * CL_pF) / Power_mW."""
    return (gbw_hz / 1e6) * (cl_f * 1e12) / max(power_w * 1e3, 1e-9)


def size_two_stage(spec) -> dict:
    """Miller-compensated CMOS two-stage op-amp (Allen-Holberg) with Rz zero-nulling."""
    t = get_tech(spec.process)
    notes = []
    cl_f = max(float(spec.cl_f), 1e-15)
    cc = spec.cc_f if (getattr(spec, "cc_f", None) and spec.cc_f > 0) else (0.22 + max(0.0, spec.pm_deg - 60.0) * 0.01) * cl_f
    gm_id_1 = max(float(getattr(spec, "gm_id_1", None) or (2.0 / VOV)), 1e-3)
    gm_id_2 = max(float(getattr(spec, "gm_id_2", None) or (2.0 / VOV)), 1e-3)
    vov1 = 2.0 / gm_id_1
    vov2 = 2.0 / gm_id_2
    gm1 = 1.09 * 2.0 * math.pi * max(float(spec.gbw_hz), 1.0) * cc  # 9% margin offsets p2 rolloff at unity gain
    i5 = max(1.05 * spec.slew_v_us * 1e6 * cc, 2.0 * gm1 / gm_id_1, 1e-9)
    gm6 = 2.2 * (2.0 * math.pi * max(float(spec.gbw_hz), 1.0) * cl_f) if (getattr(spec, "cc_f", None) and spec.cc_f > 0) else (2.2 * gm1 * cl_f / cc)
    i6 = max(gm6 / gm_id_2, 1e-9)
    rz = 1.0 / max(gm6, 1e-12)  # cancels the RHP zero (z = 1 / (Cc * (1/gm6 - Rz)) -> inf)
    iref = max(float(spec.extra_ibias_a), 1e-9) if (getattr(spec, "extra_ibias_a", None) is not None) else max(2e-6, min(10e-6, i5))

    for mult in (2, 3, 4, 6, 8, 10, 12, 16):
        length = mult * t.lmin
        scale = 2.0 * t.lmin / length
        gds_sum = (t.lam_n + t.lam_p) * scale
        r1 = 1.0 / (gds_sum * i5 / 2.0)
        r2 = 1.0 / (gds_sum * i6)
        a0 = gm1 * r1 * gm6 * r2
        if 20.0 * math.log10(a0) >= spec.dc_gain_db + 1.0:
            break
    else:
        notes.append("Gain target pushes level-1 channel length limit; consider folded-cascode or cascoding.")

    wl_n = lambda i: 2.0 * i / (t.kpn * VOV ** 2)
    wl_p = lambda i: 2.0 * i / (t.kpp * VOV ** 2)
    wl_p2 = lambda i: 2.0 * i / (t.kpp * vov2 ** 2)
    wl_in = gm1 ** 2 / (2.0 * t.kpn * (i5 / 2.0))

    vcm = _vcm_bias(spec, t)
    vgs1 = t.vtn + math.sqrt(i5 / (t.kpn * max(wl_in, 0.25)))
    vtail = max(VOV, vcm - vgs1)
    vgs3 = t.vtp + VOV
    vn1 = spec.vdd - vgs3
    vout = max(VOV, min(spec.vdd - vov2, vcm))
    vnb = t.vtn + VOV

    devices = {
        "M1": _dev("nmos", wl_in, i5 / 2.0, length, t.vtn, t.kpn, vn1 - vtail),
        "M2": _dev("nmos", wl_in, i5 / 2.0, length, t.vtn, t.kpn, vn1 - vtail),
        "M3": _dev("pmos", wl_p(i5 / 2.0), i5 / 2.0, length, t.vtp, t.kpp, spec.vdd - vn1),
        "M4": _dev("pmos", wl_p(i5 / 2.0), i5 / 2.0, length, t.vtp, t.kpp, spec.vdd - vn1),
        "M5": _dev("nmos", wl_n(iref) * i5 / iref, i5, length, t.vtn, t.kpn, vtail),
        "M6": _dev("pmos", wl_p2(i6), i6, length, t.vtp, t.kpp, spec.vdd - vout),
        "M7": _dev("nmos", wl_n(iref) * i6 / iref, i6, length, t.vtn, t.kpn, vout),
        "M8": _dev("nmos", wl_n(iref), iref, length, t.vtn, t.kpn, vnb),
    }

    gbw = gm1 / (2.0 * math.pi * cc)
    wu = 2.0 * math.pi * gbw
    p1 = 1.0 / (gm6 * r1 * r2 * cc)
    p2 = gm6 / spec.cl_f
    z_no_rz = gm6 / cc
    pm_no_rz = 90.0 - math.degrees(math.atan(wu / p2)) - math.degrees(math.atan(wu / z_no_rz))
    pm = 90.0 - math.degrees(math.atan(wu / p2))
    power = spec.vdd * (i5 + i6 + iref)
    total_area_um2 = sum(d["area_um2"] for d in devices.values())

    r5 = 1.0 / (t.lam_n * (2.0 * t.lmin / length) * i5)
    cmrr_db = 20.0 * math.log10(max(1.0, 2.0 * gm1 * r5 * devices["M3"]["gm"] * r1))
    psrr_db = 20.0 * math.log10(max(1.0, a0 * 0.6))
    icmr_min = t.vtn + devices["M1"]["vov"] + devices["M5"]["vov"]
    icmr_max = spec.vdd - t.vtp - devices["M3"]["vov"] + t.vtn
    vout_min = devices["M7"]["vov"]
    vout_max = spec.vdd - devices["M6"]["vov"]

    if spec.vdd < t.vtn + t.vtp + 0.4:
        notes.append("Supply is tight for this process; expect reduced swing.")
    if any(d["region"] != "SAT" for d in devices.values()):
        notes.append("One or more devices are near triode boundary; verify Vcm and supply headroom.")

    metrics = {
        "dc_gain_db": 20.0 * math.log10(a0), "gbw_hz": gbw, "slew_v_us": i5 / cc / 1e6,
        "pm_deg": pm, "power_w": power, "cc_f": cc, "rz_ohm": rz,
        "cmrr_db": cmrr_db, "psrr_db": psrr_db,
        "icmr_min_v": icmr_min, "icmr_max_v": icmr_max,
        "vout_min_v": vout_min, "vout_max_v": vout_max,
        "total_area_um2": total_area_um2, "fom": _fom(gbw, spec.cl_f, power),
        "p1_hz": p1 / (2.0 * math.pi), "p2_hz": p2 / (2.0 * math.pi),
        "z_no_rz_hz": z_no_rz / (2.0 * math.pi),
    }
    return {
        "feasible": power <= spec.pmax_w,
        "devices": devices,
        "metrics": metrics,
        "notes": notes,
        "passives": {"Cc": cc, "Rz": rz, "CL": spec.cl_f},
        "small": {
            "topology": "two_stage_opamp", "gm1": gm1, "gm6": gm6, "r1": r1, "r2": r2,
            "cc": cc, "rz": rz, "cl": spec.cl_f, "i5": i5, "i6": i6, "iref": iref,
            "pm_no_rz_deg": pm_no_rz, "vdd": spec.vdd, "vcm": vcm, "itail": i5,
            "length": length, "process": spec.process,
        },
    }


def size_folded_cascode(spec) -> dict:
    """Single-stage NMOS-input folded-cascode OTA (M1-M11 + bias M12)."""
    t = get_tech(spec.process)
    notes = []
    gm1 = 1.04 * 2.0 * math.pi * spec.gbw_hz * spec.cl_f
    i_tail = max(2.1 * spec.slew_v_us * 1e6 * spec.cl_f, 0.1 * gm1)
    i_branch = i_tail / 2.0
    iref = max(2e-6, min(10e-6, i_branch))

    for mult in (2, 3, 4, 6, 8, 10):
        length = mult * t.lmin
        scale = 2.0 * t.lmin / length
        ro_n = 1.0 / (t.lam_n * scale * i_branch)
        ro_p = 1.0 / (t.lam_p * scale * i_branch)
        ro_p_src = 1.0 / (t.lam_p * scale * i_tail)
        gm_casc_p = 2.0 * i_branch / VOV
        gm_casc_n = 2.0 * i_branch / VOV
        r_up = gm_casc_p * ro_p * (ro_p_src * ro_n / (ro_p_src + ro_n))
        r_down = gm_casc_n * ro_n * ro_n
        rout = (r_up * r_down) / (r_up + r_down)
        a0 = gm1 * rout
        if 20.0 * math.log10(a0) >= spec.dc_gain_db + 1.0:
            break
    else:
        notes.append("Gain target is at the limit of single-stage folded-cascode sizing.")

    wl_n = lambda i: 2.0 * i / (t.kpn * VOV ** 2)
    wl_p = lambda i: 2.0 * i / (t.kpp * VOV ** 2)
    wl_in = gm1 ** 2 / (2.0 * t.kpn * i_branch)

    vcm = _vcm_bias(spec, t)
    vtail = max(VOV, vcm - (t.vtn + VOV))
    vfold = spec.vdd - VOV - 0.05
    vout = 0.5 * spec.vdd
    vnb = t.vtn + VOV

    devices = {
        "M1": _dev("nmos", wl_in, i_branch, length, t.vtn, t.kpn, vfold - vtail),
        "M2": _dev("nmos", wl_in, i_branch, length, t.vtn, t.kpn, vfold - vtail),
        "M3": _dev("nmos", wl_n(i_tail), i_tail, length, t.vtn, t.kpn, vtail),
        "M4": _dev("pmos", wl_p(i_tail), i_tail, length, t.vtp, t.kpp, spec.vdd - vfold),
        "M5": _dev("pmos", wl_p(i_tail), i_tail, length, t.vtp, t.kpp, spec.vdd - vfold),
        "M6": _dev("pmos", wl_p(i_branch), i_branch, length, t.vtp, t.kpp, vfold - vout),
        "M7": _dev("pmos", wl_p(i_branch), i_branch, length, t.vtp, t.kpp, vfold - vout),
        "M8": _dev("nmos", wl_n(i_branch), i_branch, length, t.vtn, t.kpn, vout - VOV),
        "M9": _dev("nmos", wl_n(i_branch), i_branch, length, t.vtn, t.kpn, vout - VOV),
        "M10": _dev("nmos", wl_n(i_branch), i_branch, length, t.vtn, t.kpn, VOV + 0.05),
        "M11": _dev("nmos", wl_n(i_branch), i_branch, length, t.vtn, t.kpn, VOV + 0.05),
        "M12": _dev("nmos", wl_n(iref), iref, length, t.vtn, t.kpn, vnb),
    }

    gbw = gm1 / (2.0 * math.pi * spec.cl_f)
    wu = 2.0 * math.pi * gbw
    c_fold = max(30e-15, 0.12 * spec.cl_f)
    p1 = 1.0 / (rout * spec.cl_f)
    p2 = gm_casc_p / c_fold
    pm = 90.0 - math.degrees(math.atan(wu / p2))
    power = spec.vdd * (2.0 * i_tail + iref)
    total_area_um2 = sum(d["area_um2"] for d in devices.values())
    if spec.vdd < 4.0 * VOV + 0.4:
        notes.append("Supply headroom is tight for four stacked cascode devices.")

    metrics = {
        "dc_gain_db": 20.0 * math.log10(a0), "gbw_hz": gbw, "slew_v_us": i_branch / spec.cl_f / 1e6,
        "pm_deg": pm, "power_w": power, "cc_f": 0.0, "rz_ohm": 0.0,
        "cmrr_db": 85.0, "psrr_db": 72.0,
        "icmr_min_v": t.vtn + 2.0 * VOV, "icmr_max_v": spec.vdd - VOV,
        "vout_min_v": 2.0 * VOV, "vout_max_v": spec.vdd - 2.0 * VOV,
        "total_area_um2": total_area_um2, "fom": _fom(gbw, spec.cl_f, power),
        "p1_hz": p1 / (2.0 * math.pi), "p2_hz": p2 / (2.0 * math.pi),
    }
    return {
        "feasible": power <= spec.pmax_w,
        "devices": devices,
        "metrics": metrics,
        "notes": notes,
        "passives": {"CL": spec.cl_f},
        "small": {
            "topology": "folded_cascode_ota", "a0": a0, "p1": p1, "p2": p2,
            "gm1": gm1, "rout": rout, "cl": spec.cl_f, "itail": i_branch, "i5": i_tail,
            "iref": iref, "vdd": spec.vdd, "vcm": vcm, "cc": spec.cl_f, "rz": 0.0,
            "length": length, "process": spec.process,
        },
    }


def size_common_source(spec) -> dict:
    """Single-stage NMOS common-source amplifier with PMOS current-source load."""
    t = get_tech(spec.process)
    notes = []
    gm1 = 1.04 * 2.0 * math.pi * spec.gbw_hz * spec.cl_f
    id1 = max(gm1 * VOV / 2.0, spec.slew_v_us * 1e6 * spec.cl_f)
    iref = max(2e-6, min(10e-6, id1))

    for mult in (2, 3, 4, 6, 8, 10, 12, 16):
        length = mult * t.lmin
        scale = 2.0 * t.lmin / length
        rout = 1.0 / ((t.lam_n + t.lam_p) * scale * id1)
        a0 = gm1 * rout
        if 20.0 * math.log10(a0) >= spec.dc_gain_db + 0.5:
            break
    else:
        notes.append("Single-stage intrinsic gain limit reached (~35-42 dB); use two-stage or cascode for higher gain.")

    wl_n = 2.0 * id1 / (t.kpn * VOV ** 2)
    wl_p = 2.0 * id1 / (t.kpp * VOV ** 2)
    wl_ref = 2.0 * iref / (t.kpp * VOV ** 2)
    vout = 0.5 * spec.vdd

    devices = {
        "M1": _dev("nmos", max(wl_n, gm1 ** 2 / (2.0 * t.kpn * id1)), id1, length, t.vtn, t.kpn, vout),
        "M2": _dev("pmos", wl_p, id1, length, t.vtp, t.kpp, spec.vdd - vout),
        "M3": _dev("pmos", wl_ref, iref, length, t.vtp, t.kpp, t.vtp + VOV),
    }

    gbw = gm1 / (2.0 * math.pi * spec.cl_f)
    p1 = 1.0 / (rout * spec.cl_f)
    p2 = 10.0 * 2.0 * math.pi * gbw
    pm = 90.0 - math.degrees(math.atan((2.0 * math.pi * gbw) / p2))
    power = spec.vdd * (id1 + iref)
    total_area_um2 = sum(d["area_um2"] for d in devices.values())

    metrics = {
        "dc_gain_db": 20.0 * math.log10(a0), "gbw_hz": gbw, "slew_v_us": id1 / spec.cl_f / 1e6,
        "pm_deg": pm, "power_w": power, "cc_f": 0.0, "rz_ohm": 0.0,
        "cmrr_db": 0.0, "psrr_db": 20.0 * math.log10(max(1.0, a0 * 0.5)),
        "icmr_min_v": t.vtn + VOV, "icmr_max_v": spec.vdd,
        "vout_min_v": devices["M1"]["vov"], "vout_max_v": spec.vdd - devices["M2"]["vov"],
        "total_area_um2": total_area_um2, "fom": _fom(gbw, spec.cl_f, power),
        "p1_hz": p1 / (2.0 * math.pi), "p2_hz": p2 / (2.0 * math.pi),
    }
    return {
        "feasible": power <= spec.pmax_w,
        "devices": devices,
        "metrics": metrics,
        "notes": notes,
        "passives": {"CL": spec.cl_f},
        "small": {
            "topology": "common_source_amp", "a0": a0, "p1": p1, "p2": p2,
            "gm1": gm1, "rout": rout, "cl": spec.cl_f, "itail": id1, "i5": id1,
            "iref": iref, "vdd": spec.vdd, "vcm": t.vtn + VOV, "cc": spec.cl_f, "rz": 0.0,
            "length": length, "process": spec.process,
        },
    }


def size_current_mirror(spec) -> dict:
    """High-swing 4-transistor NMOS cascode current mirror."""
    t = get_tech(spec.process)
    notes = []
    iout = max(5e-6, min(spec.iout_a, spec.pmax_w / max(2.0 * spec.vdd, 0.5) * 0.9 if spec.pmax_w < 1e-3 else spec.iout_a))
    iref = iout

    for mult in (2, 3, 4, 6, 8, 10):
        length = mult * t.lmin
        scale = 2.0 * t.lmin / length
        ro_n = 1.0 / (t.lam_n * scale * iout)
        gm4 = 2.0 * iout / VOV
        rout = gm4 * ro_n * ro_n
        rout_db = 20.0 * math.log10(rout)
        if rout_db >= spec.dc_gain_db:
            break
    else:
        notes.append("Maximum channel length reached for cascode mirror output resistance.")

    wl_n = 2.0 * iout / (t.kpn * VOV ** 2)
    vgs = t.vtn + VOV
    vout = max(2.0 * VOV + 0.05, 0.5 * spec.vdd)
    devices = {
        "M1": _dev("nmos", wl_n, iref, length, t.vtn, t.kpn, VOV + 0.02),
        "M2": _dev("nmos", wl_n, iout, length, t.vtn, t.kpn, VOV + 0.02),
        "M3": _dev("nmos", wl_n, iref, length, t.vtn, t.kpn, vgs),
        "M4": _dev("nmos", wl_n, iout, length, t.vtn, t.kpn, vout - VOV),
    }

    c_gate = max(10e-15, devices["M1"]["w"] * devices["M1"]["l"] * 8e-3)
    bw_hz = devices["M1"]["gm"] / (2.0 * math.pi * (c_gate + spec.cl_f * 0.1))
    power = spec.vdd * (iref + iout)
    mirror_err_pct = (vout - vgs) / rout / max(iout, 1e-9) * 100.0
    mirror_acc_pct = max(95.0, min(99.99, 100.0 - abs(mirror_err_pct)))
    total_area_um2 = sum(d["area_um2"] for d in devices.values())
    p1 = 2.0 * math.pi * bw_hz
    p2 = 10.0 * p1

    metrics = {
        "dc_gain_db": rout_db, "gbw_hz": bw_hz, "slew_v_us": iout / max(spec.cl_f, 1e-13) / 1e6,
        "pm_deg": 88.0, "power_w": power, "cc_f": 0.0, "rz_ohm": 0.0,
        "rout_ohm": rout, "mirror_acc_pct": mirror_acc_pct,
        "vout_min_v": 2.0 * VOV, "vout_max_v": spec.vdd,
        "total_area_um2": total_area_um2, "fom": _fom(bw_hz, spec.cl_f, power),
        "p1_hz": bw_hz, "p2_hz": 10.0 * bw_hz,
    }
    return {
        "feasible": power <= spec.pmax_w,
        "devices": devices,
        "metrics": metrics,
        "notes": notes,
        "passives": {},
        "small": {
            "topology": "current_mirror", "a0": rout, "p1": p1, "p2": p2,
            "gm1": devices["M1"]["gm"], "rout": rout, "cl": spec.cl_f, "itail": iout, "i5": iref + iout,
            "iref": iref, "vdd": spec.vdd, "vcm": vgs, "cc": spec.cl_f, "rz": 0.0, "iout": iout,
            "length": length, "process": spec.process,
        },
    }
