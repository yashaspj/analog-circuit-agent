# Project structure
```
circuitmind/
├── app.py            FastAPI server, serves UI and /api/design
├── agent.py          LangGraph graph, nodes, REGISTRY
├── spec.py           Spec model, LLM and regex parsing
├── sizing.py         Topology sizing equations
├── netlist.py        SPICE deck generation
├── simulate.py       ngspice runner + analytic fallback + measurements
├── plots.py          Bode plot (base64 PNG)
├── tech.py           Process cards
├── fmt.py            Engineering-notation formatting
├── static/index.html Web UI
├── tests/test_agent.py
├── requirements.txt  .env.example
└── README.md FEATURES.md PRD.md TRD.md TASKS.md STRUCTURE.md CLAUDE.md ANTIGRAVITY_PROMPT.md
```
Dependency direction: `app -> agent -> {spec, sizing, netlist, simulate, plots} -> {tech, fmt}`. Nothing imports `app` or `agent`.
