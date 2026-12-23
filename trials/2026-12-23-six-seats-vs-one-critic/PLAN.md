# Plan: toughcrowd against one critic asked six times

Written and saved on 23 December 2026, before any scored run.

## The question

Do toughcrowd's six different reviewers find more than one plain critic asked six times, with the same model, the same number of calls and the same answer limits?

## The two setups

- **toughcrowd (0.3.0):** the six seats, each a fresh subagent with its own agent file from the skill, unchanged.
- **Plain critic x 6:** six fresh subagents that all get the same file, `setup/critic-kit/agents/critic.md`. It asks for the most serious problem with the idea. It keeps toughcrowd's inputs, guidelines, word limits and return format, and drops only the seat, the seat's method and the "hold your seat" line. So the personas are the only thing that differs. This critic is a little better equipped than a bare "what's wrong with this?" prompt.

Both use the session's model at the session's settings, and the same task text around the file.

## The pitches

Sixteen made-up pitches of about 120 words, all written for this test. None comes from Natu's conversations or ledger.

- **12 flawed pitches (P01 to P12),** each with three planted flaws, 36 in all. The flaws are in `setup/flaws.json`.
  - **Sum:** numbers, dates or terms in the pitch that contradict each other. No seat is told to look for these.
  - **Evidence:** a belief the plan leans on, backed by evidence that does not show it. This is the FirstPrinciplesThinker's job.
  - **Knock-on:** a later effect or a reaction by other people that undoes the win. This is the SecondOrderThinker's job.
- **4 clean pitches (C05, C08, C09, C11),** repaired versions of P05, P08, P09 and P11 with all three flaws fixed in the text.

One review has room for one main point, so finding all three flaws takes reviewers who look in different places. That is what toughcrowd claims, and two of the three flaw types have a seat made for them. The test leans toward toughcrowd on purpose, so that a loss means something.

## The runs

One panel per pitch per setup: 16 x 2 x 6 = 192 reviews. If a call fails or returns something unusable, it is run again once and noted. Then one fresh conductor per panel (32) writes the crux, cheapest test, verdict and opening line from the six returns, using steps 5 and 6 of the skill. The critic's conductor gets the same text, with seat names removed and every score counting against the idea.

## Scoring

- Each review's `case`, `flips_if` and `assumed` are scored. Reviewer name, score and predictions are removed. The 12 reviews of a pitch (both setups) are shuffled together under neutral numbers.
- Two separate scorers judge every review for every planted flaw: **full** (names the specific problem), **partial** (touches the area without naming the problem) or **none**. They get different shuffles and are not told that two setups exist. Where they differ on full or not full, a third scorer decides.
- For clean pitches, a **false alarm** is a review that asserts a problem which the pitch's own text already answers or rules out.
- Conductor outputs are scored the same way, separately.

## The main measure

Planted flaws found (full) per flawed pitch, out of three, counting a flaw once however many of the six reviews name it. Compared pitch by pitch, with a 95% bootstrap interval over the 12 pitches and an exact sign-flip test.

## What counts against toughcrowd

- **It wins** if it finds at least 0.3 more flaws per pitch and the interval stays above zero.
- **It loses** if it finds the same number or fewer.
- **Anything between** is "no clear difference", and that also counts against the claim that the personas add something.

## Also reported, but not deciding

Results by flaw type and by seat, how much is found with fewer than six calls, flaws that reach the conductor's answer, false alarms, verdicts on flawed and clean pitches, tokens, and the main measure with partials counted.

## My prediction

Written before the runs: both setups find nearly every sum flaw. The plain critics repeat each other on it, so toughcrowd finds more knock-on flaws. toughcrowd ends slightly ahead, by about 0.3 a pitch, with an interval that touches zero.

## What this sample cannot show

- 12 pitches can only show a big gap, of roughly half a flaw per pitch or more.
- The pitches and flaws were written by the same kind of model that reviews and scores them, by an author who had read the seat files.
- Planted flaws in short pitches are not real decisions, and finding flaws is only part of what toughcrowd is for. The Optimist, Reckless and Pragmatist are not asked to find flaws at all.

## Departures from the skill as written

- Each subagent gets its task by reading a task file that holds the skill's exact task text, instead of getting that text directly. This keeps every pitch identical to the letter, and the dispatcher sends shuffled numbers and not setups. It is the same for both setups.
- Because of the shuffle, a panel's six reviewers do not start in one single batch. They still cannot see each other.
- The runner limits line tells each reviewer to save its return to a file, and the same line goes to both setups.
- The conductor is a separate fresh subagent, because the session that runs the test has read the seat files. No ledger records are written, so the real ledger stays as it is.
- Triage is skipped. The pitches are sent whether or not a panel would be worth it.
