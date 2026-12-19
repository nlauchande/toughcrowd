# Ledger

One markdown file per idea. The ledger is how the panel finds out whether it was right.

## Where records go

Use the first of these that applies:

1. The folder the person told you they keep their ledger in.
2. The folder named in the `TOUGHCROWD_LEDGER` environment variable.
3. `ledger/` in the working directory.

If the working directory will not outlast the session, ask the person where to keep the ledger or use the runner's lasting storage, and tell them the path. A record that is wiped with the session cannot be followed up.

## Adding a record

1. Copy `assets/ledger-template.md` to `<ledger folder>/YYYY-MM-DD-short-name.md`, using the date of the panel run.
2. Fill in the front matter from the six returns and the conductor's four lines.
3. Set `run_mode` to `subagents` if every seat ran as its own subagent, and to `single-context` if not.
4. Set `pitch_source` to `verbatim` if the person wrote the pitch, and to `assembled` if you wrote it from their words. For an assembled pitch, set `pitch_confirmed` to `yes` if the person approved it before dispatch, and to `no` if not.
5. Paste the pitch exactly as the reviewers got it, then the six cases under "Reviews".

## Following up

- Check the test on its date and each prediction on its own date.
- Write what happened under "Checks", with the date, and set the matching `result` field.
- Do not judge an idea on its first few weeks. Good decisions often look wrong early, so record early results as early. Set `status: resolved` and fill in `outcome` only when the test has resolved or the longest prediction has come due.
- When a record resolves, set `verdict_held` to say whether the verdict turned out right.

## Learning from the ledger

After about twenty resolved records, compare each seat's scores with the outcomes. Tell the person which seats have earned more trust and which less, with the counts behind it. Leave `single-context` records out of that comparison, because their seats were not independent. Count records with `pitch_confirmed: no` separately, because the conductor's wording may have steered them. Until there are about twenty, the sample is too small to change how any seat is weighed.

Only the conductor reads the ledger. Reviewers stay blind to it.
