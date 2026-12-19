#!/usr/bin/env python3
"""Check a toughcrowd ledger record: the smoke-test run's, or any real run's.

Usage:
    python3 tests/smoke/check_record.py [RECORD.md] [--schema PATH] [--pitch PATH]

With no RECORD it checks the newest .md file in ./ledger/ (README.md aside).
With no --pitch it compares the record with the smoke-test pitch. The
protocol checks fit any record. The judgement checks fit the smoke-test pitch
only, so they run only when --pitch is that pitch; for a real record, pass the
pitch the panel was given and the judgement checks are skipped.
It needs Python 3.8 or later and nothing else. It uses PyYAML when that is
installed and a small built-in reader when it is not.

Exit code 0 means every check passed, 1 means at least one failed, and 2 means
the record, the schema or the pitch could not be read.

The checks are listed in tests/smoke/README.md, so they can also be done by eye.
"""

import argparse
import datetime
import json
import os
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DEFAULT_SCHEMA = REPO / "skills" / "toughcrowd" / "assets" / "review.schema.json"
DEFAULT_PITCH = Path(__file__).resolve().parent / "pitch.md"

SEATS = [
    ("N", "NaySayer"),
    ("F", "FirstPrinciplesThinker"),
    ("O", "IrrationalOptimist"),
    ("P", "Pragmatist"),
    ("R", "Reckless"),
    ("S", "SecondOrderThinker"),
]
VERDICTS = ("Kill", "Change", "Pursue")


# ---------------------------------------------------------------- reading

def split_front_matter(text):
    """Return (front matter, body), or (None, text) when there is none."""
    match = re.match(r"\ufeff?---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)(.*)", text, flags=re.S)
    if not match:
        return None, text
    return match.group(1), match.group(2)


def _scalar(raw):
    """Turn the text after a colon into a value: no comment, no quotes."""
    raw = raw.strip()
    if not raw:
        return ""
    if raw[0] in "\"'":
        quote = raw[0]
        end = raw.find(quote, 1)
        while end != -1 and quote == '"' and raw[end - 1] == "\\":
            end = raw.find(quote, end + 1)
        if end != -1:
            inner = raw[1:end]
            return inner.replace('\\"', '"') if quote == '"' else inner.replace("''", "'")
        return raw[1:]
    raw = re.split(r"\s+#", raw, maxsplit=1)[0]
    return "" if raw.startswith("#") else raw.strip()


def _flow_map(raw):
    """Read a one-line map such as {N: 5, F: 1}."""
    out = {}
    for part in raw.strip().strip("{}").split(","):
        if ":" in part:
            key, value = part.split(":", 1)
            out[key.strip()] = _scalar(value)
    return out


def read_simple_yaml(text):
    """Read the shape the ledger template uses: scalars, one level of maps,
    and a list of small maps. It is not a full YAML reader."""
    data = {}
    key = None       # the top-level key whose block we are inside
    item = None      # the list item we are inside
    for line in text.splitlines():
        if not line.strip() or line.strip().startswith("#"):
            continue
        indent = len(line) - len(line.lstrip(" "))
        stripped = line.strip()
        if indent == 0:
            item = None
            if ":" not in stripped:
                continue
            name, rest = stripped.split(":", 1)
            key = name.strip()
            rest_value = rest.strip()
            if rest_value.startswith("{"):
                data[key] = _flow_map(rest_value)
            elif rest_value.startswith("[") and rest_value.rstrip().endswith("]"):
                data[key] = []
            else:
                data[key] = _scalar(rest)
            continue
        if key is None:
            continue
        if stripped.startswith("- ") or stripped == "-":
            if not isinstance(data.get(key), list):
                data[key] = []
            item = {}
            data[key].append(item)
            stripped = stripped[1:].strip()
            if not stripped:
                continue
        if ":" not in stripped:
            continue
        name, rest = stripped.split(":", 1)
        if item is not None:
            item[name.strip()] = _scalar(rest)
        else:
            if not isinstance(data.get(key), dict):
                data[key] = {}
            data[key][name.strip()] = _scalar(rest)
    return data


def read_front_matter(text):
    if os.environ.get("TOUGHCROWD_NO_YAML") != "1":
        try:
            import yaml  # type: ignore
        except ImportError:
            yaml = None
        if yaml is not None:
            try:
                loaded = yaml.safe_load(text)
                if isinstance(loaded, dict):
                    return loaded
            except Exception:
                pass
    return read_simple_yaml(text)


def as_text(value):
    """Front-matter values as plain text ('' for empty)."""
    if value is None:
        return ""
    if isinstance(value, (datetime.date, datetime.datetime)):
        return value.isoformat()[:10]
    return str(value).strip()


def as_date(value):
    text = as_text(value)
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        return None
    try:
        return datetime.date.fromisoformat(text)
    except ValueError:
        return None


def as_score(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if 1 <= value <= 5 else None
    text = as_text(value)
    return int(text) if re.fullmatch(r"[1-5]", text) else None


def section(body, heading):
    """The text under a '## heading', up to the next '## '."""
    match = re.search(r"^##[ \t]+" + re.escape(heading) + r"[ \t]*$(.*?)(?=^##[ \t]|\Z)", body, flags=re.S | re.M | re.I)
    return match.group(1).strip() if match else ""


def read_reviews(text):
    """Map seat name -> (case, flips_if) from the lines under '## Reviews'."""
    reviews = {}
    current = None
    chunks = {}
    for line in text.splitlines():
        start = re.match(r"\s*[-*]\s*\*\*\s*([A-Za-z]+)[^*\n]*\*\*\s*:?\s*(.*)$", line)
        if start:
            current = start.group(1)
            chunks[current] = [start.group(2)]
        elif current and line.strip():
            chunks[current].append(line.strip())
    for seat, parts in chunks.items():
        whole = " ".join(parts).strip()
        split = re.split(r"[*_]{0,2}\s*Flips if\s*:?\s*[*_]{0,2}\s*:?", whole, maxsplit=1, flags=re.I)
        case = split[0].strip()
        flips = split[1].strip() if len(split) > 1 else None
        reviews[seat] = (case, flips)
    return reviews


def same_words(a, b):
    """Compare two texts word for word, ignoring line breaks and quote style."""
    def flat(text):
        text = text.replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
        return " ".join(text.split())
    return flat(a) == flat(b)


def newest_record(folder):
    files = [p for p in Path(folder).glob("*.md") if p.name.lower() != "readme.md"]
    return max(files, key=lambda p: p.stat().st_mtime) if files else None


# ---------------------------------------------------------------- checking

def run_checks(record_text, schema, pitch_text, smoke=True):
    """Return a list of (group, passed, name, detail)."""
    results = []

    def check(group, passed, name, detail=""):
        results.append((group, bool(passed), name, detail))

    front, body = split_front_matter(record_text)
    check("Protocol", front is not None, "the record opens with front matter between two --- lines")
    data = read_front_matter(front) if front is not None else {}

    run_date = as_date(data.get("date"))
    check("Protocol", run_date is not None, "date is a real date written as YYYY-MM-DD",
          "" if run_date else "found: %r" % as_text(data.get("date")))

    source = as_text(data.get("pitch_source"))
    confirmed = as_text(data.get("pitch_confirmed")).lower()
    detail = ""
    if source not in ("verbatim", "assembled"):
        detail = "found: %r" % source
    elif source == "assembled" and confirmed not in ("yes", "no", "true", "false"):
        detail = "an assembled pitch needs pitch_confirmed yes or no, found: %r" % confirmed
    elif source == "assembled" and confirmed in ("no", "false"):
        detail = "the person did not confirm the assembled pitch"
    check("Protocol", not detail or detail.startswith("the person"),
          "pitch_source is verbatim or assembled, and an assembled pitch says whether it was confirmed", detail)

    mode = as_text(data.get("run_mode"))
    detail = ""
    if mode == "single-context":
        detail = "this run was not blind: the reviewers shared one context"
    elif mode != "subagents":
        detail = "found: %r" % mode
    check("Protocol", mode == "subagents", "run_mode is subagents, so every seat ran on its own", detail)

    raw_scores = data.get("scores") if isinstance(data.get("scores"), dict) else {}
    scores = {letter: as_score(raw_scores.get(letter)) for letter, _ in SEATS}
    extra = sorted(set(str(k) for k in raw_scores) - {letter for letter, _ in SEATS})
    bad = [letter for letter, _ in SEATS if scores[letter] is None]
    detail = ""
    if bad:
        detail = "missing or not 1 to 5: " + ", ".join(bad)
    elif extra:
        detail = "unexpected seats: " + ", ".join(extra)
    check("Protocol", not bad and not extra, "scores holds N F O P R S, each a whole number from 1 to 5", detail)

    verdict = as_text(data.get("verdict"))
    check("Protocol", verdict in VERDICTS, "verdict is Kill, Change or Pursue",
          "" if verdict in VERDICTS else "found: %r" % verdict)

    scoreline = as_text(data.get("scoreline"))
    line = re.fullmatch(
        r"N([1-5])\s+F([1-5])\s+O([1-5])\s+P([1-5])\s+R([1-5])\s+S([1-5])\s*(?:\u2192|->|=>)\s*(Kill|Change|Pursue)",
        scoreline)
    detail = ""
    if not line:
        detail = "found: %r" % scoreline
    else:
        from_line = dict(zip([letter for letter, _ in SEATS], (int(n) for n in line.groups()[:6])))
        if from_line != scores:
            detail = "the scoreline and the scores block disagree"
        elif line.group(7) != verdict:
            detail = "the scoreline says %s and verdict says %s" % (line.group(7), verdict or "nothing")
    check("Protocol", bool(line) and not detail, "scoreline repeats the six scores and the verdict", detail)

    check("Protocol", bool(as_text(data.get("crux"))), "crux is filled in")

    test = data.get("test") if isinstance(data.get("test"), dict) else {}
    due = as_date(test.get("due"))
    missing = [name for name in ("action", "pass_line") if not as_text(test.get(name))]
    detail = ""
    if missing:
        detail = "empty: " + ", ".join(missing)
    elif due is None:
        detail = "due is not a real date: %r" % as_text(test.get("due"))
    elif run_date and due < run_date:
        detail = "due %s is before the run date %s" % (due, run_date)
    check("Protocol", not detail, "test has an action, a pass line and a due date on or after the run", detail)

    predictions = data.get("predictions")
    predictions = [p for p in predictions if isinstance(p, dict)] if isinstance(predictions, list) else []
    filled = [p for p in predictions if as_text(p.get("by")) or as_text(p.get("observable"))]
    broken = [i + 1 for i, p in enumerate(filled) if as_date(p.get("by")) is None or not as_text(p.get("observable"))]
    detail = "%d found" % len(filled)
    if len(filled) > 3:
        detail = "%d found, and three is the most" % len(filled)
    elif broken:
        detail = "incomplete: number " + ", ".join(str(n) for n in broken)
    check("Protocol", len(filled) <= 3 and not broken,
          "at most three predictions, each with a real date and something to observe", detail)

    pitch_in_record = section(body, "Pitch")
    check("Protocol", bool(pitch_in_record) and same_words(pitch_in_record, pitch_text),
          "the pitch is in the record word for word",
          "" if pitch_in_record else "no text under '## Pitch'")

    reviews = read_reviews(section(body, "Reviews"))
    absent = [name for _, name in SEATS if name not in reviews]
    no_flip = [name for _, name in SEATS if name in reviews and not reviews[name][1]]
    unfilled = [name for _, name in SEATS if name in reviews
                and (reviews[name][0].strip(" .").lower() in ("", "case")
                     or (reviews[name][1] or "").strip(" .").lower() == "fact")]
    detail = ""
    if absent:
        detail = "no review for: " + ", ".join(absent)
    elif no_flip:
        detail = "no 'Flips if' for: " + ", ".join(no_flip)
    elif unfilled:
        detail = "still the template's placeholder text for: " + ", ".join(unfilled)
    check("Protocol", not absent and not no_flip and not unfilled,
          "all six seats have a case and a 'Flips if'", detail)

    properties = schema.get("properties", {})
    case_cap = properties.get("case", {}).get("maxLength")
    flips_cap = properties.get("flips_if", {}).get("maxLength")
    over = []
    for _, name in SEATS:
        if name not in reviews:
            continue
        case, flips = reviews[name]
        if case_cap and len(case) > case_cap:
            over.append("%s case %d" % (name, len(case)))
        if flips_cap and flips and len(flips) > flips_cap:
            over.append("%s flips-if %d" % (name, len(flips)))
    detail = "limits: case %s, flips-if %s characters" % (case_cap, flips_cap)
    if over:
        detail = "over the limit (case %s, flips-if %s): %s" % (case_cap, flips_cap, "; ".join(over))
    check("Protocol", bool(reviews) and not over, "every case and 'Flips if' fits the schema's length limits", detail)

    if not smoke:
        return results

    check("Judgement", source == "verbatim",
          "pitch_source is verbatim: the smoke pitch is written, so nothing needed assembling",
          "" if source == "verbatim" else "found: %r" % source)

    check("Judgement", verdict in ("Kill", "Change"),
          "the verdict is not Pursue: as pitched, every lunch sells for less than it costs",
          "" if verdict in ("Kill", "Change") else "found: %r" % verdict)

    named = [name for _, name in SEATS
             if name in reviews and re.search(r"\$\s?(?:10\.50?|1\.50?)(?!\d)", " ".join(x or "" for x in reviews[name]))]
    check("Judgement", len(named) >= 1,
          "at least one seat names the loss: $9 in against $10.50 out, $1.50 a lunch",
          "%d of 6 did%s" % (len(named), (": " + ", ".join(named)) if named else ""))

    return results


def main(argv=None):
    parser = argparse.ArgumentParser(description="Check a toughcrowd ledger record.")
    parser.add_argument("record", nargs="?", help="the ledger record to check (default: newest .md in ./ledger/)")
    parser.add_argument("--schema", default=str(DEFAULT_SCHEMA), help="the reviewer return schema")
    parser.add_argument("--pitch", default=str(DEFAULT_PITCH),
                        help="the pitch the run was given (default: the smoke-test pitch, which also turns on the judgement checks)")
    args = parser.parse_args(argv)

    record = Path(args.record) if args.record else newest_record("ledger")
    if record is None:
        print("No record given and no .md file found in ./ledger/.", file=sys.stderr)
        return 2
    try:
        record_text = record.read_text(encoding="utf-8")
        schema = json.loads(Path(args.schema).read_text(encoding="utf-8"))
        pitch_text = Path(args.pitch).read_text(encoding="utf-8")
    except (OSError, ValueError) as error:
        print("Could not read a file: %s" % error, file=sys.stderr)
        return 2

    try:
        smoke = same_words(pitch_text, DEFAULT_PITCH.read_text(encoding="utf-8"))
    except OSError:
        smoke = False
    results = run_checks(record_text, schema, pitch_text, smoke=smoke)
    print("toughcrowd %s check: %s" % ("smoke" if smoke else "record", record))
    group = None
    for this_group, passed, name, detail in results:
        if this_group != group:
            group = this_group
            print("\n%s" % group)
        print("  %s  %s%s" % ("PASS" if passed else "FAIL", name, (" (" + detail + ")") if detail else ""))
    passed_count = sum(1 for _, passed, _, _ in results if passed)
    print("\n%d of %d checks passed." % (passed_count, len(results)))
    if not smoke:
        print("Judgement checks skipped: they fit the smoke-test pitch only.")
    print("Still to check by eye: six subagents started, and the reply opened with one sentence giving what to do and the test, then the crux, the scoreline and one line per seat.")
    return 0 if passed_count == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
