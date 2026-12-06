# Tasks

## Phase 1: Foundations
- [x] Spec model and parser
- [x] Two-stage sizing
- [x] Netlist, simulate, plots
- [x] LangGraph loop with refine
- [x] FastAPI + UI
- [x] Tests

## Phase 2 & 3: Upgrades Implemented
- [x] Run `pytest` and verify offline test suite
- [x] SSE streaming of LangGraph agent steps (`/api/design/stream`)
- [x] Zero-nulling resistor `Rz` in two-stage op-amp + PM improvement check
- [x] Transient step response and measured slew rate + 2% settling time
- [x] Folded-cascode OTA, common-source amplifier, and cascode current mirror through `REGISTRY`
- [x] Output swing, ICMR, CMRR, PSRR, and device saturation (`SAT`/`TRIODE`) checks
- [x] Live annotated SVG schematic, `.cir` & JSON downloads, print/PDF view, design history & comparison

## Next (Optional / Future)
- [ ] Install `ngspice` on host to run live SPICE decks (`engine: ngspice`)
- [ ] Add personal name, college, and project title to header/report when ready
- [ ] Real PDK model cards (e.g., SkyWater 130 nm) and PVT corner sweeps
