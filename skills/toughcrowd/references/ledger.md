# Ledger

One markdown file per idea. The ledger is how the panel finds out whether it was right.

## Adding a record

1. Copy `assets/ledger-template.md` to `ledger/YYYY-MM-DD-short-name.md`, using the date of the panel run.
2. Fill in the front matter from the six returns and the conductor's four lines.
3. Set `run_mode` to `subagents` if every seat ran as its own subagent, and to `single-context` if not.
4. Paste the pitch exactly as it was given, then the six cases under "Reviews".

## Following up

- Check the test on its date and each prediction on its own date.
- Write what happened under "Checks", with the date, and set the matching `result` field.
- Do not judge an idea on its first few weeks. Good decisions often look wrong early, so record early results as early. Set `status: resolved` and fill in `outcome` only when the test has resolved or the longest prediction has come due.
- When a record resolves, set `verdict_held` to say whether the verdict turned out right.

## Learning from the ledger

After about twenty resolved records, compare each seat's scores with the outcomes. Tell the person which seats have earned more trust and which less, with the counts behind it. Leave `single-context` records out of that comparison, because their seats were not independent. Until there are about twenty, the sample is too small to change how any seat is weighed.

Only the conductor reads the ledger. Reviewers stay blind to it.
