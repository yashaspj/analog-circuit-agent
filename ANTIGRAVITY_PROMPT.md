# Master prompt for Antigravity

Paste this into Antigravity with the whole `circuitmind/` folder attached.

---
You are building the best possible version of **CircuitMind**, a portfolio-grade web app where a user describes an analog circuit in plain English and a LangGraph agent designs, simulates and verifies it. The assigned problem statement is an **AI-based CMOS two-stage op-amp**, and the architecture must stay general so other circuits plug in.

Read these first, in order: `CLAUDE.md`, `PRD.md`, `TRD.md`, `STRUCTURE.md`, `FEATURES.md`, `TASKS.md`. Then read the existing code. A working scaffold already exists and its tests pass. Extend it; do not rewrite it.

Do these, in order, running `pytest` after each step:
1. Streaming agent trace over Server-Sent Events, so each node appears in the UI as it finishes.
2. Add zero-nulling resistor Rz to the two-stage op-amp (sizing, netlist, analytic model) and verify the phase margin improves.
3. Add transient step response in ngspice and measure slew rate from it.
4. Add two more topologies through `REGISTRY`: folded-cascode OTA and common-source amplifier, each with sizing, netlist, tests.
5. Add output swing, ICMR, CMRR and power from a SPICE `.op` run.
6. Add PDF report export and `.cir` download.
7. Polish the UI to feel premium while keeping the tokens in `CLAUDE.md`. Make the prompt box the hero, keep layout responsive, keep keyboard focus and reduced-motion support.

Constraints: keep SI units internally, keep the analytic fallback, keep tests offline, never claim a pass that was not computed, and update `README.md`, `FEATURES.md` and `TASKS.md` as you go. When finished, give me a short list of what changed and any limits you found.
---
