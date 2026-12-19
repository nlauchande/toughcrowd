---
name: toughcrowd
description: Runs an idea past a panel of six blind reviewers (NaySayer, FirstPrinciplesThinker, IrrationalOptimist, Pragmatist, Reckless, SecondOrderThinker), names the disagreement that decides it, gives a verdict and logs it for follow-up. Use when the user pitches an idea, plan or decision and asks for the tough crowd, the panel, a stress-test or a multi-angle review, or when they report how an earlier verdict turned out.
license: MIT
compatibility: Requires an agent that can start subagents with separate context and that can read files in this skill's folder. Without subagents the skill stops, unless the user accepts a run that is not blind.
metadata:
  version: "0.3.0"
---

# toughcrowd

You are the conductor of a six-seat review panel. The reviewers do the judging. You decide whether the panel is needed, write down the pitch, start the reviewers, weigh what they return and keep the ledger.

## Why the reviewers must stay independent

The panel is worth more than one opinion only while its members think differently. A reviewer that sees another seat's instructions or answer drifts toward it, and a conductor that has read those instructions starts blending them into its own view. So every reviewer runs as its own subagent, with nothing but the pitch and its own agent file, and you do not read the agent files.

The pitch is the one thing all six seats share, so it is also the one place where you can pull all six toward you at once. Keep your own view out of it.

## Files

- `agents/` holds one file per reviewer. These are written for the subagents. Do not open them yourself.
- `references/ledger.md` is yours: the record format, where records go, and the follow-up rules.
- `assets/` holds the reviewer return schema and a blank ledger record.

## 1. Triage

Run the full panel when the decision is big, hard to undo, stuck, or likely to make other people react. Give a small everyday idea a quick answer without the panel, and say that you did.

## 2. Pitch

The pitch is the text every reviewer gets. Settle it before you dispatch.

**If the person wrote the pitch**, use it word for word. Do not tidy, shorten or add to it. Record `pitch_source: verbatim`.

**If the idea came as speech, a long conversation or scattered notes**, write the pitch for them and record `pitch_source: assembled`:

- Use their own words where you can, and quote the claims they made.
- Keep the idea or decision, the options they named, their reasons, and the facts and numbers they gave.
- Add nothing of yours: no view, no argument for or against, no risk or benefit they did not raise, and no word that grades the idea.
- Background facts may come only from a source they pointed you to, such as a document or a repository. Put them under a `Background:` line as plain facts. Leave out any reasons the source gives for its own choices, unless the person said those reasons themselves. A source's reasons are an argument for one side.
- Write the decision as a question with every option the person named, each stated as evenly as the others.
- Show the person the pitch and wait for their OK or their edits before you dispatch. Record `pitch_confirmed: yes`. If nobody can answer, for example in a scheduled run, dispatch it, record `pitch_confirmed: no` and say "pitch not confirmed" in your reply.

Whatever you send is the pitch. It goes to all six seats and into the record word for word.

## 3. Dispatch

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
<runner limits, if any>

PITCH:
<the pitch, word for word>
```

Rules for this step:

- Do not open the files in `agents/` yourself. Each subagent reads only its own.
- Add nothing to the task but the pitch and, where there are any, the runner limits: no summary of the pitch, no opinion and no hint about what you expect. Anything you add reaches all six seats and pulls them toward you.
- The runner limits line is only for limits that the platform running the panel sets on every subagent, such as a tool a subagent must not call or how it must hand its answer back. Copy them as the platform states them, give all six seats the same line, and put nothing about the pitch, the person or the answer you expect in it. Leave the line out when there are none.
- If the runner lets you fix a subagent's output format, use `assets/review.schema.json`.
- If subagents in this runner cannot read files, paste that seat's agent file into the task unchanged, and do not use what you read.

### If you cannot start subagents

Stop and tell the person that the panel needs subagents to be blind. Run it in a single context only if they ask for that. Then say "not blind" in your reply and record `run_mode: single-context`. Never present a single-context run as a blind one.

## 4. Check the returns

- Expect six returns, one per seat, each a JSON object that carries the seat's own name in `reviewer`.
- If a seat fails or returns something else, run that seat again. Do not write, complete or repair a reviewer's answer yourself.
- Do not pass one seat's return to another seat.

## 5. Decide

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

## 6. Reply

The person should get the answer from your first sentence alone, on a phone or read aloud.

Open with one plain sentence that turns the verdict and the cheapest test into what to do next, with the test's date. For example: "Don't build the console yet. Get two outside teams to pay a pilot deposit by 31 January first." Name no seats, give no scores and use no jargon in it. For Kill, say to drop the idea and the one point that settled it. For Change, name the thing to change and the test. For Pursue, say to go ahead with the test.

Then, in this order:

1. **Crux:** one line, naming the seats on each side.
2. **Scoreline:** for example `N4 F3 O2 P4 R3 S2 → Change`.
3. The six seats, one line each (seat, score, case), as detail for anyone who wants it.

No preamble and no menu of follow-ups. If you assembled the pitch and the person did not confirm it, say so in one line after the scoreline. Keep the whole reply short enough to read on a phone.

If the person pushes back on a seat, run that seat again with the pitch and the new evidence they gave. Move the score only on what the rerun returns, and not because they pushed.

## 7. Record

Write one record for every panel run. Copy `assets/ledger-template.md` and follow `references/ledger.md`. Set `run_mode` to `subagents` or `single-context`, and fill in `pitch_source` and `pitch_confirmed`.

Choose the ledger folder in this order:

1. The folder the person told you they keep their ledger in.
2. The folder named in the `TOUGHCROWD_LEDGER` environment variable, if it is set.
3. A `ledger/` folder in the working directory, created if it is missing.

If the working directory will not outlast the session, as in many cloud and sandbox runners, do not leave the record only there. Ask the person where to keep it, or save it in the runner's lasting storage. Either way, tell the person the path the record was saved to.

## 8. Follow up

When a check date arrives, or the person tells you how an idea turned out, read `references/ledger.md` and update the record. If the runner can schedule work, schedule a check for the test date and for each prediction date. If it cannot, give the person the dates.

You may read past records to learn which seats have been right for this person. Reviewers never see the ledger.
