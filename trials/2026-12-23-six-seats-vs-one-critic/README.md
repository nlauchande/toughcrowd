# Do six different critics beat one critic asked six times?

**Yes, on this test. toughcrowd found all 36 planted flaws, and one plain critic asked six times found 22.** But one critic asked once for six *different* problems also found all 36, in one call instead of six. So the win comes from making the reviewers look in different places, and this test doesn't show that you need six reviewers for that.

Run on 23 December 2026 with toughcrowd 0.3.0. Every review is a real answer from a fresh subagent.

## The numbers

| 12 flawed pitches, 3 flaws each | toughcrowd | One critic, asked 6 times | One critic, asked once for 6 problems* |
| --- | --- | --- | --- |
| Calls per pitch | 6 | 6 | 1 |
| Planted flaws found | **36 of 36** | **22 of 36** | **36 of 36** |
| Numbers or dates that don't add up | 12 of 12 | 12 of 12 | 12 of 12 |
| Evidence that doesn't show the claim | 12 of 12 | 4 of 12 | 12 of 12 |
| Later effects that undo the win | 12 of 12 | 6 of 12 | 12 of 12 |
| Words to read per pitch | 713 | 663 | 461 |
| False alarms on the 4 clean pitches | 0 of 24 reviews | 0 of 24 reviews | 0 of 24 points |

\* Added after the main result was in, so it is a lead to follow and not a planned comparison.

- **Size of the win:** 1.2 more flaws per pitch than the repeated critic (95% interval 0.8 to 1.5). toughcrowd was ahead on 11 pitches and level on 1. The plan asked for 0.3.
- **Counting half-mentions too:** 36 against 26, so the result holds under looser scoring.
- **Verdicts:** identical. Both said Change on all 12 flawed pitches and Pursue on all 4 clean ones.
- **My prediction was wrong.** I expected a gap of about 0.3 that could have been chance.

## Why the repeated critic lost

It gave nearly the same answer six times. All 72 of its reviews named the numbers that didn't add up. One call found 1.6 flaws on average, and five more calls added only 0.2. One toughcrowd reviewer also found about 1.7 on average, but the other five took it to 3.

## What this says about the seats

| Seat | Flaws found, of 36 | Found by no other seat |
| --- | --- | --- |
| FirstPrinciplesThinker | 27 | 3 |
| SecondOrderThinker | 25 | 5 |
| NaySayer | 23 | 2 |
| Pragmatist | 19 | 0 |
| Reckless | 18 | 0 |
| IrrationalOptimist | 8 | 0 |

- **Three seats did all the finding.** NaySayer, FirstPrinciplesThinker and SecondOrderThinker found all 36 between them. The other three aren't asked to look for flaws, so this isn't a case for dropping them. It only means this test can't show what they add.
- **The conductor loses about a third.** Its opening line, crux, test and verdict carried 24 or 25 of the 36 flaws (the scorers split on one). With the repeated critic they carried 18 of 22. On the restaurant pitch, toughcrowd's top lines left out that the bonus budget was about four times too small, though five of its six reviewers said so.

## What I'd do next

1. **Keep the different seats.** Asking the same prompt again is close to wasted.
2. **Have the conductor list every flaw it was given** that contradicts the pitch's own numbers or dates, under the crux.
3. **Run a harder test against the one-call critic.** Both found everything here, so this test can't rank them. Longer pitches with subtler flaws would.

## What this can't show

- **It leaned toward toughcrowd on purpose.** Two of the three flaw types match a seat's job, and I had read the seat files before I wrote the flaws. On the one type no seat owns, both setups scored the same.
- **Short, made-up pitches are not real decisions.** Twelve pitches of about 120 words, one panel per pitch, one model.
- **The same kind of model wrote, reviewed and scored everything.** The two scorers agreed on 429 of 432 judgements, but they could share a blind spot. No person has checked the scores. I read the flaws that only one reviewer found and the critic's near misses, knowing which setup wrote them, and I agreed with the scoring.
- **Some setups are easy to recognise.** The scorers weren't told that two setups existed, but a line like "ship it in 48 hours" gives a seat away.
- **Zero false alarms says little.** It counts only claims that the pitch itself rules out, on four pitches.
- **Tokens weren't metered.** The two setups had the same number of calls and the same word limits, and their reviewers used contexts of about the same size. The exact totals aren't available here.

## How it was run

The plan, the pitches and the planted flaws were saved before the first scored run, and their fingerprints still match. The dispatcher sent out shuffled numbers without setups. Two scorers judged each review with the reviewer's name removed, and a third settled the 3 splits. The departures from the skill as written are listed in the plan. The main one is that reviewers got their task from a file, so every pitch was identical to the letter. No ledger records were written.

**Files:** `PLAN.md`, `PLAN-ADDENDUM.md` (the one-call critic), `critic.md` and `critic-list.md` (what the plain critics were told), `pitches/`, `planted-flaws.json`, `raw-answers.jsonl` and `scores.csv`. `python3 recount.py` recounts the flaws found from the scores.
