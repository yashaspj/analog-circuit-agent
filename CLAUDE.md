# CLAUDE.md: project rules for AI coding agents

## Project
CircuitMind: prompt-to-circuit design agent. Python 3.10+, LangGraph, FastAPI, plain HTML frontend.

## Commands
- Run: `python app.py`
- Test: `pytest` (must pass before any commit)
- Install: `pip install -r requirements.txt`

## Architecture rules
- The graph lives in `agent.py`. Nodes return partial state dicts and append to `log`.
- `spec` (user request) is never mutated; the refine node edits `work` only.
- New circuit = size function + netlist function + simulate function + one `REGISTRY` entry. Do not special-case topologies inside nodes.
- Keep sizing equations in `sizing.py`, process numbers in `tech.py`. No magic numbers elsewhere.
- Units are SI everywhere internally (Hz, F, V, W, A, m). Convert only in `fmt.py` and the UI.
- Simulation must degrade gracefully: if ngspice is missing or fails, use the analytic model and report the engine used.

## Code style
- Type hints on public functions, short docstrings, no dead code.
- Prefer small pure functions; no global mutable state besides the compiled `GRAPH`.
- Frontend: no frameworks, no build step. Render server data with `textContent`, never `innerHTML`.

## UI design tokens (do not change without a reason)
substrate #E9EFEA, paper #F8FAF7, ink #14201B, solder-mask green #0E4D3C, gold #E3A82B, trace blue #2A5BD7.
Fonts: Bricolage Grotesque (headings), Source Sans 3 (body). Support light and dark, keyboard focus and mobile.

## Testing rules
- Every new topology needs a sizing test (meets its specs) and an end-to-end agent test.
- Tests must run offline with no API key.

## Honesty rules
- Never claim a spec passed unless `verify_node` computed it from simulation results.
- If targets cannot be met after refinement, say so plainly in the UI.
