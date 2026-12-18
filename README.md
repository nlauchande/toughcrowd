# toughcrowd

A panel of six reviewers that judges an idea from six different seats, a conductor that names the disagreement that decides it, and a ledger that records what the panel said and what happened afterwards.

It is packaged as one [Agent Skill](https://agentskills.io), so any agent that reads `SKILL.md` can run it. Nothing else here is tied to a technology: the briefs are plain markdown, the reviewer return is a JSON Schema, and the ledger is one markdown file per idea.

## Use it

1. Copy or link `skills/toughcrowd/` into the skills folder your agent reads.
2. Pitch an idea and ask for the tough crowd: "Run the tough crowd on this: ...".
3. Later, tell the agent how it turned out. It updates the record in `ledger/`.

The agent needs to be able to start subagents. Without them the reviewers cannot be blind, and the skill stops and says so.

## Layout

```
skills/toughcrowd/
  SKILL.md                         the conductor: triage, dispatch, verdict, ledger
  references/
    shared-rules.md                given to every reviewer
    naysayer.md                    why did it fail?
    first-principles-thinker.md    what must be true?
    irrational-optimist.md         what if it goes ten times better?
    pragmatist.md                  what is the smallest real test?
    reckless.md                    what ships in 48 hours?
    second-order-thinker.md        and then what?
    ledger.md                      record format and follow-up rules
  assets/
    review.schema.json             what every reviewer returns
    ledger-template.md             a blank record
ledger/                            one record per idea
```

## How a run works

1. A pitch arrives. The conductor triages it.
2. The conductor starts six subagents in one batch. Each gets the pitch word for word and the paths to the shared rules and its own brief, and nothing else.
3. Each reviewer returns a score, a case and a "flips if" fact. The SecondOrderThinker also returns dated predictions.
4. The conductor checks that six seats answered, names the crux, sets the cheapest test, gives a verdict and writes a record in `ledger/`.
5. On the test date and on each prediction date, the conductor checks what happened and updates the record.

## Rules that keep the panel worth having

- **Reviewers stay blind.** A reviewer never sees another reviewer's brief or answer. The panel is only worth more than one opinion while its members think differently.
- **The conductor does not read the briefs.** It passes file paths, so it cannot blend or paraphrase the methods.
- **No silent downgrade.** A run without subagents is labelled "not blind" in the reply and `single-context` in the ledger.
- **No panel-wide context file.** Do not add an agent context file, such as `AGENTS.md` or `CLAUDE.md`, that describes the panel. Many agent runners load those files into every subagent, which would show each reviewer the whole design.
- **One method per seat.** A thinking pattern lives in one brief only. A method that every seat shares makes every seat think alike.
- **A new pattern has to earn its seat.** It gets a seat only if it asks a question that no current seat asks. Otherwise it becomes a method inside an existing brief.
- **Outcomes are judged late.** Good decisions often look wrong at first, so an idea is not scored on its first few weeks.

## Adding a seat

1. Write `skills/toughcrowd/references/<seat>.md` with a question, a method and a score definition.
2. Add the seat and a letter to the table in `SKILL.md`.
3. Add the seat name to `reviewer` in `assets/review.schema.json`.
4. Add the letter to `scores` in `assets/ledger-template.md`.

## Sources

The first-principles and second-order methods in the briefs were adapted from two BookNote posts:

- [How to use First Principles Thinking to solve any problem](https://x.com/BookNoteApp/status/2132830542512943392)
- [How to use Second-Order Thinking to get ahead of 99% of people](https://x.com/BookNoteApp/status/2133555315786576171)

The briefs restate the methods in their own words. Read the posts for the full explanations and examples.
