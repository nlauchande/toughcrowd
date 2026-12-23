"""Writes the evening as a ledger record, in the shape of assets/ledger-template.md."""

import datetime
import json
import re

from critics import SEATS

MOODS = ("Cold", "Doubtful", "Listening", "Warming", "Won over")


def _q(text):
    return json.dumps(" ".join(str(text).split()), ensure_ascii=False)


def _one_line(text):
    return " ".join(str(text).split())


def _paragraphs(text):
    """The words as said. A paragraph that starts like a heading, a rule or a tag gets
    four spaces in front, which Markdown shows as plain text, so that nothing in a
    pitch can open a section of the record."""
    out = []
    for part in re.split(r"\n\s*\n", str(text)):
        part = _one_line(part)
        if part:
            out.append("    " + part if part[0] in "#-*=>`~<" else part)
    return "\n\n".join(out)


def scoreline(reviews, verdict):
    by_seat = {r["reviewer"]: r["score"] for r in reviews}
    return " ".join("%s%d" % (letter, by_seat[name]) for letter, name, _ in SEATS) + " → " + verdict


def slug(title):
    words = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return "-".join(words.split("-")[:6])[:48].strip("-") or "live-pitch"


def write(evening, today=None):
    """evening: title, pitch, spoken, confirmed, demo, adapter, reviews, decision,
    exchanges, moods. Returns (filename, markdown)."""
    today = today or datetime.date.today()
    reviews = {r["reviewer"]: r for r in evening["reviews"]}
    if sorted(reviews) != sorted(name for _, name, _ in SEATS) or len(evening["reviews"]) != 6:
        raise ValueError("a record needs one review from each of the six seats")
    decision = evening["decision"]
    demo = bool(evening.get("demo"))
    title = _one_line(evening.get("title") or "") or " ".join(evening["pitch"].split()[:6])
    if demo:
        title = "Demo, written lines: " + title
    assembled = bool(evening.get("spoken")) and not demo

    lines = ["---"]
    if demo:
        lines.append("# demo: a person wrote every line in this record and no model ran")
    lines += [
        "date: %s" % today.isoformat(),
        "title: %s" % _q(title),
        "status: open",
        "run_mode: single-context   # not blind: the critics heard each other in the room",
    ]
    if assembled:
        lines += ["pitch_source: assembled   # written down by speech recognition",
                  "pitch_confirmed: %s" % ("yes" if evening.get("confirmed") else "no")]
    else:
        lines += ["pitch_source: verbatim"]
    lines += ["", "scores:"]
    lines += ["  %s: %d" % (letter, reviews[name]["score"]) for letter, name, _ in SEATS]
    lines += [
        "verdict: %s" % decision["verdict"],
        "scoreline: %s" % _q(scoreline(evening["reviews"], decision["verdict"])),
        "crux: %s" % _q(decision["crux"]),
        "",
        "test:",
        "  action: %s" % _q(decision["test"]["action"]),
        "  pass_line: %s" % _q(decision["test"]["pass_line"]),
        "  due: %s" % decision["test"]["due"],
        "  result: not run",
        "",
    ]
    predictions = reviews["SecondOrderThinker"].get("predictions") or []
    lines.append("predictions:" if predictions else "predictions: []")
    for item in predictions:
        lines += ["  - by: %s" % item["by"], "    observable: %s" % _q(item["observable"]), "    result: too early"]
    lines += ["", 'outcome: ""', "verdict_held:", "---", "", "## Pitch", "", _paragraphs(evening["pitch"]), "", "## Reviews", ""]
    for _, name, _ in SEATS:
        r = reviews[name]
        lines.append("- **%s:** %s *Flips if:* %s" % (name, _one_line(r["case"]), _one_line(r["flips_if"])))
    lines += ["", "## Checks", "", "Nothing checked yet.", "", "## Live room", ""]
    if demo:
        lines.append("Demo, written lines. A person wrote the pitch, the questions, the scores and the verdict. No model ran.")
    else:
        lines.append("Run live. The critics ran through `%s`." % _one_line(evening.get("adapter") or "unknown").replace("`", "'"))
    lines += ["", "The question that decides it: %s" % _one_line(decision["question"]), ""]
    moods = evening.get("moods") or {}
    for _, name, _ in SEATS:
        start, end = moods.get(name, (None, None))
        if start is not None:
            lines.append("- **%s** went from %s to %s." % (name, MOODS[start], MOODS[end]))
    for i, e in enumerate(evening.get("exchanges") or [], 1):
        lines += ["", "%d. %s: %s" % (i, e["seat"], _one_line(e["question"]))]
        if e.get("counter"):
            lines.append("   - %s: %s" % (e["counter"]["seat"], _one_line(e["counter"]["text"])))
        lines.append("   - Speaker: %s" % (_one_line(e.get("answer") or "") or "(no answer)"))
        if e.get("reply"):
            lines.append("   - %s: %s" % (e["seat"], _one_line(e["reply"])))
    return "%s-%s.md" % (today.isoformat(), slug(title)), "\n".join(lines) + "\n"
