---
date:                 # YYYY-MM-DD of the panel run
title: ""             # a few words naming the idea
status: open          # open | resolved
run_mode:             # subagents | single-context
pitch_source:         # verbatim | assembled
pitch_confirmed:      # yes | no (only for an assembled pitch)

scores:
  N:                  # NaySayer (counts against)
  F:                  # FirstPrinciplesThinker
  O:                  # IrrationalOptimist
  P:                  # Pragmatist
  R:                  # Reckless
  S:                  # SecondOrderThinker
verdict:              # Kill | Change | Pursue
scoreline: ""         # e.g. N4 F3 O2 P4 R3 S2 → Change
crux: ""

test:
  action: ""
  pass_line: ""
  due:                # YYYY-MM-DD
  result:             # pass | fail | not run

predictions:          # from the SecondOrderThinker, up to three
  - by:               # YYYY-MM-DD
    observable: ""
    result:           # happened | did not | too early

outcome: ""           # what actually happened, in a sentence
verdict_held:         # yes | no | unclear
---

## Pitch

The idea exactly as it was pitched.

## Reviews

- **NaySayer:** case. *Flips if:* fact.
- **FirstPrinciplesThinker:** case. *Flips if:* fact.
- **IrrationalOptimist:** case. *Flips if:* fact.
- **Pragmatist:** case. *Flips if:* fact.
- **Reckless:** case. *Flips if:* fact.
- **SecondOrderThinker:** case. *Flips if:* fact.

## Checks

- YYYY-MM-DD: what was checked and what happened.
