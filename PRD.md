# Product Requirements: CircuitMind

## Problem
Sizing an analog circuit by hand is slow and error-prone. Students and junior engineers repeat the same loop: pick equations, size, simulate, miss a spec, adjust. Existing tools need expert SPICE knowledge.

## Goal
Turn a plain-English spec into a simulated, verified design in under a minute, and show the work so the user learns from it.

## Users
- Electronics and VLSI students (primary, and the project evaluator)
- Junior analog designers who want a fast first-cut starting point

## Core user story
As a student, I type "70 dB gain, 10 MHz GBW, 10 V/us slew, 2 pF load, 1.8 V, under 1 mW", and I get transistor sizes, a netlist, a Bode plot and a clear pass/miss table.

## Requirements
| ID | Requirement | Priority |
|---|---|---|
| R1 | Accept free-text prompts and extract DC gain, GBW, slew rate, CL, VDD, power limit, PM | Must |
| R2 | Size a CMOS two-stage op-amp and report W, L and current for all 8 transistors | Must |
| R3 | Generate a valid SPICE netlist the user can copy | Must |
| R4 | Simulate AC response; report gain, GBW, PM; show a Bode plot | Must |
| R5 | Compare every result to its target and show pass or miss | Must |
| R6 | Retry automatically when targets are missed; stop after 3 rounds and say so honestly | Must |
| R7 | Work offline without an LLM key | Should |
| R8 | New topologies added through a registry without changing the graph | Should |
| R9 | Show the agent's steps to the user | Should |
| R10 | Responsive, accessible UI with light and dark themes | Should |

## Out of scope for v1
Layout, parasitic extraction, PVT corners, user accounts.

## Success criteria
- Default example passes all checks in one round.
- A deliberately tight-power prompt triggers refinement and reports the best effort clearly.
- All tests pass; the app runs from a clean clone in under 5 minutes.

## Visual direction
Substrate green-grey background, deep solder-mask green primary, gold pad accent for the agent trace and warnings, trace blue for data. Display font Bricolage Grotesque, body Source Sans 3. The prompt box is the hero.
