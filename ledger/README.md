# Ledger

One markdown file per idea, so the panel's history travels with the panel.

## Adding a record

1. Copy `TEMPLATE.md` to `YYYY-MM-DD-short-name.md`, using the date of the panel run.
2. Fill in the front matter from the six reviewer returns and the conductor's four lines.
3. Paste the six cases under "Reviews".
4. Commit the file. Each later check is a new commit on the same file.

## Follow-up rules

- Check the test on its date and each prediction on its own date.
- Write what happened under "Checks", with the date, and set the matching `result` field.
- Do not judge an idea on its first few weeks. Record early results as early. Set `status: resolved` and fill in `outcome` only when the test has resolved or the longest prediction has come due.
- When a record resolves, set `verdict_held` to say whether the verdict turned out right.

## Learning from the ledger

After about twenty resolved records, compare each seat's scores with the outcomes. Tell the person which seats have earned more trust and which less, with the counts behind it. Until then the sample is too small to change how any seat is weighed.

Only the conductor reads the ledger. Reviewers stay blind to it.
