# Features

## Shipped (CircuitMind Studio)
| Feature | Where |
|---|---|
| **Universal AI Circuit Synthesizer** (arbitrary prompts -> components, formulas, schematic, SPICE netlist) + offline templates | `universal.py`, `agent.py` |
| Gemini (`gemini-3.5-flash-lite`) & Claude structured spec extraction + offline regex fallback | `spec.py` |
| Precision CMOS topologies: Two-Stage Miller Op-Amp (`Rz` zero-nulling), Folded-Cascode OTA, Common-Source Amp, Cascode Current Mirror | `sizing.py`, `agent.py` |
| Process cards: `generic180`, `sky130` (130 nm), `generic65` | `tech.py` |
| `gm/ID`, gate area (`µm²`), analog FoM (`MHz·pF/mW`), pole-zero locations, CMRR, PSRR, ICMR, output swing | `sizing.py` |
| `ngspice` AC + `.op` simulation with analytic AC + transient step response fallback | `simulate.py` |
| PVT Corner sweep (`TT`, `SS`, `FF`) & 40-run Monte Carlo mismatch yield analysis | `simulate.py` |
| Live What-If recalculation (`CL`, `Rz`, `Itail`) & Multi-Topology AI Arena (`/api/arena`) | `simulate.py`, `agent.py`, `app.py` |
| Conversational follow-up Q&A & iterative re-design co-pilot (`/api/followup`) | `agent.py`, `spec.py`, `app.py` |
| Obsidian Silicon animated dark-first UI (with light mode toggle), animated LangGraph SVG flowchart, interactive IEEE SVG schematic & click-to-inspect, hoverable Canvas Bode/Step charts, Pole-Zero map, `.cir`/JSON/Print exports | `static/index.html` |
