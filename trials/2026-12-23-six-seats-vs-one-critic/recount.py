"""Recount the headline numbers from scores.csv. Needs Python 3.8 or later and nothing else."""
import csv
import os

here = os.path.dirname(os.path.abspath(__file__))
found, alarms = {}, {}
for r in csv.DictReader(open(os.path.join(here, "scores.csv"), encoding="utf-8")):
    key = r["setup"] + (" (conductor)" if r["seat"] == "conductor" else "")
    if r["flaw"] == "false_alarm":
        alarms[key] = alarms.get(key, 0) + ("True" in (r["scorer_1"], r["scorer_2"]))
        continue
    votes = [r["scorer_1"], r["scorer_2"]]
    # A flaw counts when both scorers say "full", or the tie-break does.
    if votes == ["full", "full"] or r["tie_break"] == "full":
        found.setdefault(key, set()).add((r["pitch"], r["flaw"]))
for key in sorted(found):
    print(f"{key}: {len(found[key])} of 36 flaws, {alarms.get(key, 0)} false alarms")
