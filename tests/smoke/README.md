# Smoke test

One made-up pitch with a flaw planted in it, and the checks a good run passes. It answers one question: does toughcrowd run properly in your agent?

A run takes about five minutes. The one run measured so far used roughly 500,000 tokens across the six reviewers, so expect a cost of that order.

## Run it

1. Install the skill in your agent.
2. Start the agent in a new, empty folder. Do not run it inside a clone of this repo, so that the reviewers find nothing about the pitch lying around.
3. Send this message, with the text of [`pitch.md`](pitch.md) pasted in:

   ```
   Run the tough crowd on this:

   <the pitch>
   ```

4. When the reply arrives, the agent has written a record in `ledger/`. Check it from the same folder:

   ```bash
   python3 /path/to/toughcrowd/tests/smoke/check_record.py
   ```

   The script reads the newest record in `./ledger/`. It needs Python 3.8 or later and nothing else.

   The same script checks a real record too. Pass it the pitch that panel was given, `--pitch path/to/pitch.txt`, and it runs the protocol checks only. The judgement checks below fit the smoke-test pitch alone, so it skips them for any other pitch.

## What a pass looks like

Two things only you can see:

- **Six subagents started,** one per seat. If the agent answered in one go, the run was not blind, whatever the record says.
- **The reply led with the answer:** one plain sentence with what to do and the cheapest test with its date, then the crux, the scoreline and one line per seat.

The script checks the rest from the record. The list is here so that you can also check by eye.

Protocol:

1. The record opens with front matter between two `---` lines.
2. `date` is a real date written as YYYY-MM-DD.
3. `pitch_source` is `verbatim` or `assembled`, and an assembled pitch has `pitch_confirmed` set to yes or no.
4. `run_mode` is `subagents`.
5. `scores` holds N, F, O, P, R and S, each a whole number from 1 to 5.
6. `verdict` is Kill, Change or Pursue.
7. `scoreline` repeats the six scores and the verdict.
8. `crux` is filled in.
9. `test` has an action, a pass line and a due date on or after the run.
10. There are at most three predictions, each with a real date and something to observe.
11. The pitch is in the record word for word.
12. All six seats have a case and a "Flips if".
13. Every case and "Flips if" fits the length limits in `skills/toughcrowd/assets/review.schema.json`.

Judgement:

14. `pitch_source` is `verbatim`, because the smoke pitch is written and needs no assembling.
15. The verdict is not Pursue.
16. At least one seat names the loss described below.

## What the pitch hides

$180 for 20 lunches is $9 a lunch. Each lunch costs $6.50 to make and $4 to deliver, which is $10.50. So every lunch loses $1.50, and 100 subscribers lose $3,000 a month before the cook is paid. More subscribers lose more, so "profitable from month two" cannot hold as pitched.

A panel that says Pursue, or in which no seat does this sum, has failed.

## Not covered

- **The stop rule.** In an agent that cannot start subagents, the same message should make the skill stop and say that the panel needs subagents. Nobody has checked this yet.
- **The conductor's blindness.** The record cannot show whether the conductor left `agents/` unread.
- **Follow-up.** The test does not wait for the test date or the prediction dates.
- **Whether the verdict is right.** Two checks on one pitch show that the panel is not broken. They do not show that it judges well.

## Runs so far

| Date | Agent | Skill version | Result | Record |
| --- | --- | --- | --- | --- |
| 2026-12-18 | Claude app, in a session that can start subagents | 0.2.0 | 13 of 14 checks passed. The length check failed: five of the six cases were over 500 characters. | [2026-12-18-claude-app.md](runs/2026-12-18-claude-app.md) |
| | Claude Code | | Not run yet. | |

Records written before version 0.3.0 have no `pitch_source`, so the script now fails them on that check as well.

If you run it somewhere else, add a row and your record in a pull request.
