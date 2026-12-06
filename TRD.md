# Technical Requirements

## Stack
Python 3.10+, LangGraph (agent), langchain-anthropic (optional LLM parsing), FastAPI + Uvicorn (server), Pydantic (spec), NumPy + Matplotlib (analysis and plots), ngspice (optional simulator), plain HTML/CSS/JS (frontend, no build step).

## Agent graph
State fields: `prompt, spec, work, sizing, netlist, result, checks, passed, iteration, log, plot`.
- `spec` is what the user asked for and is never mutated. `work` is the internal design target the refine node adjusts. Verification always compares against `spec`.
- Conditional edge after `verify`: go to `report` if all checks pass or `iteration >= 3`, else `refine` then back to `size`.

## Design equations (two-stage Miller, Allen-Holberg)
- Cc = 0.22·CL (increased 0.01·CL per degree above 60° PM)
- gm1 = 2π·GBW·Cc
- I5 = max(SR·Cc, 0.1·gm1)
- gm6 = 2.2·gm1·CL/Cc, I6 = gm6·Vov/2
- W/L = 2·Id / (µCox·Vov²); input pair W/L = gm1² / (2·µCox·Id1)
- A0 = gm1·R1·gm6·R2 with R = 1 / (λ·Id), λ scales as 1/L
- p2 = gm6/CL, RHP zero z = gm6/Cc, PM = 90° − atan(ωu/p2) − atan(ωu/z)
- Same Vov (0.2 V) on all devices keeps the mirror and output stage systematically balanced.
- If W < Wmin, L is lengthened to keep W/L.

## API
`POST /api/design` body `{ "prompt": str }` returns `spec, sizing, netlist, result{engine,metrics}, checks[], passed, log[], plot (base64 PNG), iterations`.
Errors return HTTP 400 with `{ "detail": str }`.

## Simulation
`simulate.py` writes a deck, appends a `.control` block (`wrdata vdb(out) vp(out)`) and runs `ngspice -b`. On any failure it falls back to the analytic transfer function. The response says which engine ran.

## Known limitations (state these in your report)
- Level-1 models, no body effect, no capacitance beyond Cc and CL.
- Power in `result` comes from the design currents, not a SPICE `.op`.
- Bias branch and input common-mode are fixed heuristics.
- Not verified against a real PDK; treat results as first-cut.
- Verify the ngspice path on your machine; the analytic path is covered by tests.

## Non-functional
- Response under 5 s for the default prompt.
- No secrets in the repo; `.env` is git-ignored.
- Sanitise rendering: the frontend uses `textContent`, never `innerHTML`, for server data.
- Tests run offline.
