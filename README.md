# toughcrowd

A panel of six reviewers that judges an idea from six different seats, a conductor that names the disagreement that decides it, and a ledger that records what the panel said and what happened afterwards.

Nothing here is tied to a technology. The briefs are plain markdown prompts, the reviewer return is a JSON Schema, and the ledger is one markdown file per idea. Any agent framework can run it, and so can a person with six chat windows.

## Layout

```
briefs/
  shared-rules.md               given to every reviewer
  naysayer.md                   why did it fail?
  first-principles-thinker.md   what must be true?
  irrational-optimist.md        what if it goes ten times better?
  pragmatist.md                 what is the smallest real test?
  reckless.md                   what ships in 48 hours?
  second-order-thinker.md       and then what?
conductor.md                    triage, crux, verdict, ledger
schemas/review.schema.json      what every reviewer returns
ledger/                         one record per idea
```

## How a run works

1. A pitch arrives. The conductor triages it (see `conductor.md`).
2. The conductor sends the pitch to the six reviewers in parallel. Each reviewer gets the pitch, `briefs/shared-rules.md` and its own brief, and nothing else.
3. Each reviewer returns a score, a case and a "flips if" fact in the shape of `schemas/review.schema.json`. The SecondOrderThinker also returns dated predictions.
4. The conductor names the crux, sets the cheapest test, gives a verdict and writes a record in `ledger/`.
5. On the test date and on each prediction date, the conductor checks what happened and updates the record.

## Rules that keep the panel worth having

- **Reviewers stay blind.** A reviewer never sees another reviewer's brief or answer. The panel is only worth more than one opinion while its members think differently.
- **No panel-wide context file.** Do not add an agent context file, such as `AGENTS.md` or `CLAUDE.md`, that describes the panel. Many agent runners load those files into every subagent, which would show each reviewer the whole design.
- **One method per seat.** A thinking pattern lives in one brief only. A method that every seat shares makes every seat think alike.
- **A new pattern has to earn its seat.** It gets a seat only if it asks a question that no current seat asks. Otherwise it becomes a method inside an existing brief.
- **Outcomes are judged late.** Good decisions often look wrong at first, so an idea is not scored on its first few weeks (see `ledger/README.md`).

## What a runner has to provide

Any agent framework can run the panel if it can do four things:

- start six reviewers in parallel, each with a fresh context that holds only the pitch, the shared rules and one brief
- make each reviewer return the fields in `schemas/review.schema.json`
- let the conductor read and write files in `ledger/`
- wake the conductor on a date, so it can check a test or a prediction

Set a limit on turns or spend per run in whatever runner you use, because six reviewers multiply the cost of every pitch.

## Sources

The first-principles and second-order methods in the briefs were adapted from two BookNote posts:

- [How to use First Principles Thinking to solve any problem](https://x.com/BookNoteApp/status/2132830542512943392)
- [How to use Second-Order Thinking to get ahead of 99% of people](https://x.com/BookNoteApp/status/2133555315786576171)

The briefs restate the methods in their own words. Read the posts for the full explanations and examples.
