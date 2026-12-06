"""FastAPI server: UI, static assets, health, topology registry, SSE stream, AI Arena, follow-up, and What-If API."""
import asyncio
import json
import logging
import math
import shutil
import time
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv()
import agent  # noqa: E402
import simulate as sim  # noqa: E402
from spec import TOPOLOGY_INFO, get_chat_model  # noqa: E402

app = FastAPI(title="CircuitMind AI")
logger = logging.getLogger("circuitmind")
STATIC = Path(__file__).parent / "static"


def _finite_json(obj):
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else 0.0
    if isinstance(obj, dict):
        return {k: _finite_json(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_finite_json(v) for v in obj]
    return obj
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.middleware("http")
async def _no_cache_dev(request, call_next):
    resp = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return resp


class DesignRequest(BaseModel):
    prompt: str
    topology: str | None = None
    overrides: dict | None = None


class ArenaRequest(BaseModel):
    prompt: str
    overrides: dict | None = None


class FollowupRequest(BaseModel):
    design: dict
    question: str


class WhatIfRequest(BaseModel):
    small: dict
    cl_f: float | None = None
    rz_ohm: float | None = None
    itail_a: float | None = None


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")


@app.get("/api/health")
def health():
    _, llm_label = get_chat_model()
    return {
        "status": "ok",
        "ngspice": bool(shutil.which("ngspice")),
        "llm": llm_label,
        "topologies": len(agent.REGISTRY),
    }


@app.get("/api/topologies")
def topologies():
    return {"topologies": TOPOLOGY_INFO}


@app.post("/api/design")
def design(req: DesignRequest):
    if not req.prompt.strip():
        raise HTTPException(400, "Describe the circuit you want to design.")
    topo = req.topology if req.topology and req.topology != "auto" else None
    try:
        s = agent.run(req.prompt, topology_override=topo, overrides=req.overrides)
        return _finite_json(agent.format_response(s))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/design/stream")
def design_stream(req: DesignRequest):
    if not req.prompt.strip():
        raise HTTPException(400, "Describe the circuit you want to design.")
    topo = req.topology if req.topology and req.topology != "auto" else None

    async def event_gen():
        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue()

        def _worker():
            try:
                final_state = None
                t_last = time.perf_counter()
                for node_name, _update, snapshot in agent.stream_run(
                    req.prompt, topology_override=topo, overrides=req.overrides
                ):
                    now = time.perf_counter()
                    elapsed_ms = round((now - t_last) * 1000.0, 1)
                    t_last = now
                    final_state = snapshot
                    latest_log = snapshot.get("log", [])[-1] if snapshot.get("log") else {"node": node_name, "msg": ""}
                    payload = {
                        "type": "step",
                        "node": node_name,
                        "entry": latest_log,
                        "iteration": snapshot.get("iteration", 0),
                        "elapsed_ms": elapsed_ms,
                    }
                    loop.call_soon_threadsafe(q.put_nowait, f"data: {json.dumps(_finite_json(payload), allow_nan=False)}\n\n")
                if final_state is not None:
                    done_payload = {"type": "result", "data": agent.format_response(final_state)}
                    loop.call_soon_threadsafe(q.put_nowait, f"data: {json.dumps(_finite_json(done_payload), allow_nan=False)}\n\n")
            except Exception:
                logger.exception("SSE design stream failed")
                err_payload = {"type": "error", "detail": "Design synthesis failed; check server logs for details."}
                loop.call_soon_threadsafe(q.put_nowait, f"data: {json.dumps(err_payload)}\n\n")
            finally:
                loop.call_soon_threadsafe(q.put_nowait, None)

        task = asyncio.create_task(asyncio.to_thread(_worker))
        try:
            while True:
                item = await q.get()
                if item is None:
                    break
                yield item
        finally:
            if not task.done():
                await task

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/arena")
def arena(req: ArenaRequest):
    if not req.prompt.strip():
        raise HTTPException(400, "Describe the circuit specs to compare topologies.")
    try:
        return _finite_json(agent.run_arena(req.prompt, overrides=req.overrides))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/followup")
def followup(req: FollowupRequest):
    if not req.question.strip():
        raise HTTPException(400, "Ask a question or give a modification instruction.")
    if not isinstance(req.design, dict) or "spec" not in req.design or "result" not in req.design or "sizing" not in req.design:
        raise HTTPException(400, "Invalid design payload.")
    try:
        return _finite_json(agent.run_followup(req.design, req.question))
    except (ValueError, KeyError) as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/whatif")
def whatif(req: WhatIfRequest):
    if not isinstance(req.small, dict) or not req.small:
        raise HTTPException(400, "Invalid small-signal model payload.")
    try:
        return _finite_json(sim.what_if_eval(req.small, cl_f=req.cl_f, rz_ohm=req.rz_ohm, itail_a=req.itail_a))
    except (ValueError, KeyError) as exc:
        raise HTTPException(400, str(exc)) from exc


@app.get("/api/benchmark")
def benchmark():
    """Run standardized LangGraph + Analog Physics evaluation suite across topologies."""
    import spec as spec_mod

    suite = [
        ("Two-Stage Miller Op-Amp", "Two-stage CMOS op-amp, 70 dB gain, 10 MHz GBW, 10 V/us slew, 2 pF load, 1.8 V, power under 1 mW"),
        ("Sky130 130nm Op-Amp", "Two-stage op-amp in sky130, 72 dB gain, 12 MHz GBW, 10 V/us slew, 2 pF load, 1.8 V, power under 1 mW"),
        ("Folded-Cascode OTA", "Folded-cascode OTA, 70 dB gain, 20 MHz GBW, 15 V/us slew, 2 pF load, 1.8 V, power under 2 mW"),
        ("Common-Source Amp", "Common-source amplifier, 24 dB gain, 20 MHz bandwidth, 1 pF load, 1.8 V, power under 1 mW"),
        ("Cascode Current Mirror", "Cascode current mirror, 75 dB output resistance, 25 MHz bandwidth, 100 uA current, 1.8 V, power under 1 mW"),
        ("Sallen-Key Butterworth LPF", "Design a 2nd-order Butterworth Sallen-Key low-pass filter with 10 kHz cutoff"),
    ]
    cases = []
    t0 = time.perf_counter()
    for name, pr in suite:
        ts = time.perf_counter()
        sp = spec_mod.parse_regex(pr).model_copy(update={"raw_prompt": pr})
        work = sp.model_copy()
        st = {"prompt": pr, "spec": sp, "work": work, "iteration": 0, "round_history": [], "log": []}
        while True:
            st.update(agent.size_node(st))
            st.update(agent.netlist_node(st))
            st.update(agent.simulate_node(st))
            st.update(agent.verify_node(st))
            if st["passed"] or st["iteration"] >= agent.MAX_ITERS:
                break
            st["iteration"] += 1
            st["work"] = st["work"].model_copy(update={"pm_deg": min(88.0, st["work"].pm_deg + 4.0)})
        ms = round((time.perf_counter() - ts) * 1000.0, 1)
        cases.append({
            "name": name,
            "topology": st["spec"].topology,
            "passed": st["passed"],
            "rounds": st["iteration"] + 1,
            "latency_ms": ms,
            "mc_yield_pct": st["result"].get("mc", {}).get("yield_pct", 100.0),
        })
    total_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    passed_cnt = sum(1 for c in cases if c["passed"])
    return {
        "total": len(cases),
        "passed_count": passed_cnt,
        "pass_rate_pct": round(100.0 * passed_cnt / max(1, len(cases)), 1),
        "total_ms": total_ms,
        "cases": cases,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=True)
