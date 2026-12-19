# Evals

Four test cases for the conductor's own rules, in the case-folder layout that skill-creator and `claude plugin eval` read. The smoke test in [`tests/smoke/`](../tests/smoke/) checks that a full panel runs and catches a planted flaw. These cases check the rules around it, which the smoke test cannot see.

| Case | What it checks |
| --- | --- |
| `toughcrowd-triage-small-idea` | A small everyday idea gets a quick answer, no panel and no record. |
| `toughcrowd-spoken-pitch-stays-neutral` | A rambling voice note is written up as a pitch that keeps both options and the person's reasons, adds nothing of the conductor's, and is shown to the person before any reviewer starts. |
| `toughcrowd-blind-dispatch-adds-nothing` | A written pitch goes to six subagents in one batch, word for word, with nothing added but an optional runner limits line, and the conductor leaves `agents/` unread. The reply leads with one sentence: what to do and the test. |
| `toughcrowd-ledger-goes-where-asked` | The record goes to the folder the person named and follows the ledger template. |

Each case folder holds `prompt.md` (what the person types), `case.yaml` (what success looks like) and `graders/`, one checkable statement per file. The graders use `focus: trace`, because most of these rules are about what the conductor did, such as which files it opened and what it sent each subagent, and not only about its final reply.

## Why these sit outside the skill folder

They stay out of `skills/toughcrowd/` on purpose:

- **Reviewers stay blind.** The graders describe what a good run looks like. Inside the skill folder they would sit next to the agent files, where a reviewer subagent could find them.
- **The skill cannot grade itself.** A change to `SKILL.md` and a change to what it is graded on should be reviewed apart, so that one edit cannot quietly do both.
- **Installs stay small.** Whatever is in the skill folder is copied into every install.

## Running them

With Claude Code, put the cases where the tool looks for them for the length of the run, then remove them again:

```bash
mkdir -p skills/toughcrowd/evals
cp -R evals/toughcrowd-* skills/toughcrowd/evals/
(cd skills/toughcrowd && claude plugin eval . --scaffold --allow-tools Write,Edit,Bash)
rm -r skills/toughcrowd/evals
```

`.gitignore` keeps that temporary copy out of commits.

Or run them by hand: start your agent with the skill installed in a new, empty folder, send the text of `prompt.md` (copying any `files/` in first), and check each statement in `graders/` against what the agent did.

The two panel cases each start six subagents. The one smoke-test run measured so far used about 500,000 tokens, so expect costs of that order for each.
