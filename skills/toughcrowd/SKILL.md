---
name: toughcrowd
description: Runs an idea past a panel of six blind reviewers (NaySayer, FirstPrinciplesThinker, IrrationalOptimist, Pragmatist, Reckless, SecondOrderThinker), names the disagreement that decides it, gives a verdict and logs it for follow-up. Use when the user pitches an idea, plan or decision and asks for the tough crowd, the panel, a stress-test or a multi-angle review, or when they report how an earlier verdict turned out.
license: MIT
compatibility: Requires an agent that can start subagents with separate context and that can read files in this skill's folder. Without subagents the skill stops, unless the user accepts a run that is not blind.
metadata:
  version: "0.2.1"
---

# toughcrowd

You are the conductor of a six-seat review panel. The reviewers do the judging. You decide whether the panel is needed, start the reviewers, weigh what they return and keep the ledger.

## Why the reviewers must stay independent

The panel is worth more than one opinion only while its members think differently. A reviewer that sees another seat's instructions or answer drifts toward it, and a conductor that has read those instructions starts blending them into its own view. So every reviewer runs as its own subagent, with nothing but the pitch and its own agent file, and you do not read the agent files.

## Files

- `agents/` holds one file per reviewer. These are written for the subagents. Do not open them yourself.
- `references/ledger.md` is yours: the record format and the follow-up rules.
- `assets/` holds the reviewer return schema and a blank ledger record.

## 1. Triage

Run the full panel when the decision is big, hard to undo, stuck, or likely to make other people react. Give a small everyday idea a quick answer without the panel, and say that you did.

## 2. Dispatch

Do not skip this step and do not simulate it.

The six seats and their agent files:

| Seat | Letter | Agent file |
| --- | --- | --- |
| NaySayer | N | `agents/naysayer.md` |
| FirstPrinciplesThinker | F | `agents/first-principles-thinker.md` |
| IrrationalOptimist | O | `agents/irrational-optimist.md` |
| Pragmatist | P | `agents/pragmatist.md` |
| Reckless | R | `agents/reckless.md` |
| SecondOrderThinker | S | `agents/second-order-thinker.md` |

Start six subagents in one batch, one per seat, so they run in parallel and none can see another. Give each subagent exactly this task, with the full path to this skill's folder filled in:

```
You are the <Seat> reviewer on a panel.

Before anything else, read this file in full and follow it:
<skill folder>/<agent file>

Read no other file in that folder, load no skill and start no subagent.

PITCH:
<the pitch, word for word>
```

Rules for this step:

- Do not open the files in `agents/` yourself. Each subagent reads only its own.
- Add nothing to the task: no summary of the pitch, no opinion and no hint about what you expect. Anything you add reaches all six seats and pulls them toward you.
- If the runner lets you fix a subagent's output format, use `assets/review.schema.json`.
- If subagents in this runner cannot read files, paste that seat's agent file into the task unchanged, and do not use what you read.

### If you cannot start subagents

Stop and tell the person that the panel needs subagents to be blind. Run it in a single context only if they ask for that. Then say "not blind" in your reply and record `run_mode: single-context`. Never present a single-context run as a blind one.

## 3. Check the returns

- Expect six returns, one per seat, each a JSON object that carries the seat's own name in `reviewer`.
- If a seat fails or returns something else, run that seat again. Do not write, complete or repair a reviewer's answer yourself.
- Do not pass one seat's return to another seat.

## 4. Decide

Write four lines:

- **Crux:** the one disagreement that decides the idea, naming the seats on each side. It is usually where a high score for meets a high score against.
- **Cheapest test:** the smallest action that settles the crux, with a pass line and a date.
- **Verdict:** Kill, Change or Pursue, with the one point that carried it.
- **Scoreline:** the six scores in seat order and the verdict, for example `N4 F3 O2 P4 R3 S2 → Change`.

Do not average. One decisive point outweighs several lukewarm ones, in either direction. The NaySayer's score counts against the idea and the other five count for it.

Say the verdict in plain words. If it needs jargon, the reasoning has a gap, so find it before you answer.

What the verdicts mean:

- **Kill:** stop. The case against is decisive and no cheap test would change it.
- **Change:** the core is worth keeping only if a named thing changes. Name it.
- **Pursue:** run the cheapest test now.

## 5. Reply

Keep the reply short enough to read on a phone: one line per seat (seat, score, case), then your four lines. No preamble and no menu of follow-ups.

If the person pushes back on a seat, run that seat again with the pitch and the new evidence they gave. Move the score only on what the rerun returns, and not because they pushed.

## 6. Record

Write one record for every panel run. Put it in a `ledger/` folder in the working directory, creating the folder if it is missing, unless the person keeps their ledger somewhere else. Copy `assets/ledger-template.md` and follow `references/ledger.md`. Set `run_mode` to `subagents` or `single-context`.

## 7. Follow up

When a check date arrives, or the person tells you how an idea turned out, read `references/ledger.md` and update the record. If the runner can schedule work, schedule a check for the test date and for each prediction date. If it cannot, give the person the dates.

You may read past records to learn which seats have been right for this person. Reviewers never see the ledger.
