import json
import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["CIRCUITMIND_OFFLINE"] = "1"

from fastapi.testclient import TestClient
import agent
import app as web_app
from fmt import eng
from sizing import (
    size_two_stage,
    size_folded_cascode,
    size_common_source,
    size_current_mirror,
)
from spec import Spec, parse_regex

PROMPT = (
    "Design a two-stage op-amp with 70 dB gain, unity-gain bandwidth 10 MHz, "
    "slew rate 10 V/us, load capacitance 2 pF, supply 1.8 V, power under 1 mW"
)


def test_regex_parser_and_sky130():
    s = parse_regex(PROMPT)
    assert s.topology == "two_stage_opamp"
    assert s.dc_gain_db == 70 and s.gbw_hz == 10e6 and s.slew_v_us == 10
    assert abs(s.cl_f - 2e-12) < 1e-15 and s.vdd == 1.8 and abs(s.pmax_w - 1e-3) < 1e-9

    s130 = parse_regex("Two-stage op-amp in sky130 130nm, 72 dB gain, 15 MHz GBW, 1.8 V")
    assert s130.process == "sky130" and s130.gbw_hz == 15e6


def test_regex_detects_other_topologies():
    s_fc = parse_regex("Folded-cascode OTA, 70 dB gain, 20 MHz GBW, 15 V/us slew, 2 pF load, 1.8 V, under 2 mW")
    assert s_fc.topology == "folded_cascode_ota" and s_fc.gbw_hz == 20e6

    s_cs = parse_regex("Common-source amplifier, 25 dB gain, 20 MHz bandwidth, 1 pF load, 1.8 V, power under 500 uW")
    assert s_cs.topology == "common_source_amp" and s_cs.dc_gain_db == 25

    s_cm = parse_regex("Cascode current mirror, 100 uA output current, 1.8 V supply, power under 500 uW")
    assert s_cm.topology == "current_mirror" and abs(s_cm.iout_a - 100e-6) < 1e-9


def test_sizing_two_stage_with_rz_and_fom():
    out = size_two_stage(Spec())
    m = out["metrics"]
    assert m["dc_gain_db"] >= 70 and m["slew_v_us"] >= 10
    assert m["rz_ohm"] > 0 and m["pm_deg"] > out["small"]["pm_no_rz_deg"]
    assert m["pm_deg"] >= 60 and m["fom"] > 0 and m["total_area_um2"] > 0
    assert out["feasible"]
    assert all(d["w"] >= 0.22e-6 and d["gm_id"] > 0 for d in out["devices"].values())


def test_sizing_other_topologies():
    fc = size_folded_cascode(Spec(topology="folded_cascode_ota", dc_gain_db=70, gbw_hz=20e6, slew_v_us=15, pmax_w=2e-3))
    assert fc["metrics"]["dc_gain_db"] >= 70 and fc["metrics"]["pm_deg"] >= 65 and fc["feasible"]

    cs = size_common_source(Spec(topology="common_source_amp", dc_gain_db=24, gbw_hz=20e6, cl_f=1e-12, pmax_w=1e-3))
    assert cs["metrics"]["dc_gain_db"] >= 24 and cs["metrics"]["gbw_hz"] >= 19e6 and cs["feasible"]

    cm = size_current_mirror(Spec(topology="current_mirror", dc_gain_db=75, gbw_hz=30e6, iout_a=100e-6, pmax_w=1e-3))
    assert cm["metrics"]["dc_gain_db"] >= 75 and cm["feasible"]


def test_agent_end_to_end_all_topologies_with_pvt_and_mc():
    s1 = agent.run(PROMPT)
    assert s1["passed"] and s1["netlist"].startswith("*") and len(s1["plot"]) > 1000
    assert s1["result"]["metrics"]["cc_f"] > 0 and s1["result"]["metrics"]["rz_ohm"] > 0
    assert len(s1["result"]["pvt"]) == 3
    assert s1["result"]["mc"]["runs"] == 40 and s1["result"]["mc"]["yield_pct"] > 0

    s2 = agent.run("Folded-cascode OTA, 70 dB gain, 20 MHz GBW, 15 V/us slew, 2 pF load, 1.8 V supply, power under 2 mW")
    assert s2["passed"] and len(s2["sizing"]["devices"]) == 12

    s3 = agent.run("Common-source amplifier, 24 dB gain, 20 MHz bandwidth, 1 pF load, 1.8 V, power under 1 mW")
    assert s3["passed"] and len(s3["sizing"]["devices"]) == 3

    s4 = agent.run("Cascode current mirror, 75 dB output resistance, 25 MHz bandwidth, 100 uA current, 1.8 V, power under 1 mW")
    assert s4["passed"] and len(s4["sizing"]["devices"]) == 4

    s5 = agent.run("Design a 2nd-order Butterworth Sallen-Key low-pass filter with 10 kHz cutoff")
    assert s5["passed"] and s5["sizing"]["universal"] and len(s5["sizing"]["universal_design"]["components"]) >= 5

    s6 = agent.run("Design an NPN BJT common-emitter amplifier with 20 dB gain and 12 V supply")
    assert s6["sizing"]["universal"] and "Q1" in s6["sizing"]["devices"]

    s7 = agent.run("Design a symmetric CMOS inverter at 1.8 V supply driving 50 fF load")
    assert s7["passed"] and s7["sizing"]["universal"] and "M1" in s7["sizing"]["devices"]

    s8 = agent.run("Design an RC low-pass filter at 15 kHz")
    assert s8["passed"] and s8["sizing"]["universal"] and len(s8["checks"]) >= 3


def test_agent_relaxes_when_power_is_tight():
    s = agent.run(PROMPT.replace("1 mW", "40 uW"))
    assert s["iteration"] >= 1


def test_fastapi_pro_endpoints_and_sse():
    client = TestClient(web_app.app)
    assert client.get("/").status_code == 200
    for asset in ("/static/styles.css", "/static/app.js", "/static/schematics.js", "/static/charts.js", "/static/scene3d.js"):
        assert client.get(asset).status_code == 200
    assert client.get("/api/health").json()["status"] == "ok"
    assert "two_stage_opamp" in client.get("/api/topologies").json()["topologies"]

    r = client.post("/api/design", json={"prompt": PROMPT})
    assert r.status_code == 200
    design = r.json()
    assert design["passed"] and len(design["result"]["pvt"]) == 3
    assert len(design["round_history"]) >= 1

    # Arena comparison
    arena = client.post("/api/arena", json={"prompt": PROMPT}).json()
    assert len(arena["entries"]) == 3 and arena["winner"] in ("two_stage_opamp", "folded_cascode_ota")

    # What-if slider evaluation (Rz=0 reduces PM vs Rz=1/gm6)
    wi_no_rz = client.post("/api/whatif", json={"small": design["sizing"]["small"], "rz_ohm": 0.0}).json()
    assert wi_no_rz["metrics"]["pm_deg"] < design["result"]["metrics"]["pm_deg"]

    # Follow-up Q&A and modification
    fu_q = client.post("/api/followup", json={"design": design, "question": "Why is M6 sized this way?"}).json()
    assert fu_q["mode"] == "answer" and "M6" in fu_q["answer"]

    fu_m = client.post("/api/followup", json={"design": design, "question": "Port to sky130"}).json()
    assert fu_m["mode"] == "redesign" and fu_m["design"]["spec"]["process"] == "sky130"

    with client.stream("POST", "/api/design/stream", json={"prompt": PROMPT}) as resp:
        assert resp.status_code == 200
        events = [json.loads(line[6:]) for line in resp.iter_lines() if line.startswith("data: ")]
    assert any(e["type"] == "step" and e["node"] == "parse" for e in events)
    assert events[-1]["type"] == "result" and events[-1]["data"]["passed"]


def test_eng_format():
    assert eng(2e-12, "F") == "2 pF" and eng(1.5e7, "Hz") == "15 MHz"


def test_noise_drc_power_and_benchmark():
    client = TestClient(web_app.app)
    r = client.post("/api/design", json={"prompt": PROMPT}).json()
    assert r["result"]["metrics"]["noise_nv_rt_hz"] > 0
    assert len(r["result"]["power_breakdown"]) == 3
    assert len(r["result"]["drc"]) >= 3

    bm = client.get("/api/benchmark")
    assert bm.status_code == 200
    data = bm.json()
    assert data["total"] == 6 and data["pass_rate_pct"] >= 80.0


def test_exact_thevenin_and_voltage_gain_calculations():
    import calc

    # 1. Explicit Thevenin divider math: Vs=12V, R1=6k, R2=3k -> Rth=2k, Vth=4V, IN=2mA, RL=2k -> VL=2V
    div = calc.parse_divider_from_text("Find Thevenin resistance and voltage for Vs = 12 V, R1 = 6 kOhm, R2 = 3 kOhm, RL = 2 kOhm")
    assert div is not None
    assert abs(div["r_th"] - 2000.0) < 1e-6
    assert abs(div["v_th"] - 4.0) < 1e-6
    assert abs(div["i_norton"] - 2e-3) < 1e-9
    assert abs(div["v_load"] - 2.0) < 1e-6

    # 2. Universal Thevenin circuit synthesis produces exact Vth/Rth/IN terms
    s_th = agent.run("Calculate Thevenin equivalent for Vs = 12 V, R1 = 6 kOhm, R2 = 3 kOhm")
    assert s_th["sizing"]["universal"]
    assert any("2 kΩ" in qa["result"] for qa in s_th["qa_answers"])
    assert any("4 V" in qa["result"] for qa in s_th["qa_answers"])

    # 3. Follow-up questions for voltage gain and Thevenin resistance return exact answers (NOT redesign)
    client = TestClient(web_app.app)
    design = client.post("/api/design", json={"prompt": PROMPT}).json()

    fu_gain = client.post("/api/followup", json={"design": design, "question": "Calculate voltage gain"}).json()
    assert fu_gain["mode"] == "answer" and fu_gain["source"] == "exact-calc"
    assert "V/V" in fu_gain["answer"] and "dB" in fu_gain["answer"]

    fu_th = client.post(
        "/api/followup",
        json={"design": design, "question": "Find Thevenin resistance for Vs = 12 V, R1 = 6 kOhm, R2 = 3 kOhm"},
    ).json()
    assert fu_th["mode"] == "answer" and fu_th["source"] == "exact-calc"
    assert "2 kΩ" in fu_th["answer"] and "4 V" in fu_th["answer"]

    # 4. BJT base bias Thevenin equivalent is computed in exact facts
    s_bjt = agent.run("Design an NPN BJT common-emitter amplifier with 20 dB gain and 12 V supply")
    _, facts = calc.compute_circuit_facts(s_bjt)
    assert "Thevenin" in facts and "r_pi" in facts

    # 5. Additional EDC / Network Analysis topics produce proper schematics & exact calculations
    s_rlc = agent.run("Design a series RLC resonant circuit with R = 100 Ohm, L = 10 mH, C = 100 nF")
    assert s_rlc["sizing"]["universal"] and "L1" in s_rlc["sizing"]["devices"]
    assert any("Resonant Frequency" in t["name"] for t in s_rlc["sizing"]["universal_design"]["terms"])

    s_rect = agent.run("Design a full-wave bridge rectifier with Vp = 12 V, RL = 1 kOhm, Cf = 100 uF")
    assert s_rect["sizing"]["universal"] and "D1" in s_rect["sizing"]["devices"]
    assert any("Average DC Output" in t["name"] for t in s_rect["sizing"]["universal_design"]["terms"])

    s_wien = agent.run("Design a Wien bridge oscillator at 1 kHz")
    assert s_wien["sizing"]["universal"] and "U1" in s_wien["sizing"]["devices"]
    assert any("Barkhausen" in t["name"] for t in s_wien["sizing"]["universal_design"]["terms"])

    s_int = agent.run("Design an op-amp integrator with 1 kHz corner frequency")
    assert s_int["sizing"]["universal"] and "Cf" in s_int["sizing"]["devices"]
