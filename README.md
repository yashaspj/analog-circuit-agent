# CIRCUITMIND AI — Universal Agentic AI Circuit Design Platform

Describe **any** electronic or CMOS analog circuit in plain English. A **LangGraph + Gemini (`gemini-3.5-flash-lite`)** multi-agent system extracts specifications, selects a precision CMOS topology or routes to the **Universal AI Circuit Synthesizer**, sizes every MOSFET/component, generates a SPICE netlist, simulates AC/Transient/PVT/Monte Carlo/Noise/DRC metrics, renders interactive 2D schematics + **4 Three.js 3D Visualization Modes**, and verifies every calculated target through an automatic self-refinement loop (`MAX_ITERS = 3`).

## Flagship Supported Topologies & Universal AI Synthesis
- **CMOS Two-Stage Miller Op-Amp (`two_stage_opamp`)**: Allen–Holberg sizing with $R_z = 1/g_{m6}$ zero-nulling resistor across `generic180`, `sky130`, and `generic65`.
- **Folded-Cascode OTA (`folded_cascode_ota`)**
- **Common-Source Amplifier (`common_source_amp`)**
- **Cascode Current Mirror (`current_mirror`)**
- **Universal AI Synthesizer (`universal`)**: Sallen-Key active filters, BJT Common-Emitter amplifiers, CMOS inverters, Wien Bridge oscillators, RC/RLC stages, and custom prompts via Gemini structured output + offline templates.

## Quick Start

### Local Python Setup
```powershell
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env                                # optional: add GEMINI_API_KEY
.\.venv\Scripts\uvicorn.exe app:app --host 127.0.0.1 --port 8000
pytest tests\test_agent.py -v
```
Without an API key (or with `CIRCUITMIND_OFFLINE=1`), the platform automatically uses deterministic regex parsing and physics templates so all core features run offline.

### Docker Deployment (Includes `ngspice`)
```bash
docker build -t circuitmind-ai .
docker run -p 8000:8000 circuitmind-ai
```

## Architecture Highlights
- **Stateful LangGraph Pipeline (`agent.py`)**: `parse -> topology -> size -> netlist -> simulate -> verify -> (refine loop) -> report`, streamed in real time over SSE (`/api/design/stream`) with per-stage timing.
- **Physics, Reliability & Simulation (`sizing.py`, `netlist.py`, `simulate.py`)**:
  - Level-1 SPICE deck generation (`ngspice` auto-detected with analytic AC/transient fallback).
  - TT/SS/FF **PVT Corner** matrix and 40-run **Monte Carlo** yield simulation.
  - Input-referred thermal **Noise ($\text{nV}/\sqrt{\text{Hz}}$)**, stage-by-stage **Power Breakdown**, and **Analog DRC/ERC Reliability Audit** (saturation $|V_{ov}|$, PM stability, PVT signoff, EM $I_D/W$ check).
- **4-Mode Interactive Three.js 3D Graphics (`static/scene3d.js`)**:
  - **3D Hero Motherboard**: Procedural silicon trace texture, `ACESFilmicToneMapping`, GLSL laser-scan wave shader, levitating crystal AI core, and dual particle clouds with scroll parallax.
  - **Whole 3D Circuit View (`mount3DCircuit`)**: Multi-level 3D volumetric topology placing actual 3D components across `+VDD`, `Feedback`, `Signal`, and `GND` planes with netlist-parsed `TubeGeometry` wiring and electron pulses.
  - **Cyber 3D PCB View (`mount3DPCB`)**: Interactive PCB explorer with `Explode 3D`, GLSL wave sweep, 3D output waveform ribbon, and laser selection probe.
  - **Realistic CAD 3D Model View (`mount3DModel`)**: DPAK MOSFETs, Pin-1 notched ICs, SMA RF jacks, toroidal wound inductors, FR-4 ENIG board, **X-Ray mode**, and **Split `2D + 3D`** live selection sync.
- **EDA Exports & Productivity (`static/app.js`, `app.py`)**:
  - **`Ctrl+K`** Spotlight Command Palette, Framer Motion (`motion@11.15.0`) page/nav/magnetic transitions, interactive AI loading ring, rich notifications, and reduced-motion accessibility.
  - Export **SPICE (`.cir`)**, **BOM (`.csv`)**, **LTspice (`.asc`)**, **KiCad (`.kicad_sch`)**, and **JSON**.
  - **Multi-Topology AI Arena (`/api/arena`)**, **Live What-If Sliders (`/api/whatif`)**, **AI Co-Pilot (`/api/followup`)**, and **Automated Agent Eval Benchmark (`/api/benchmark`)**.
