#!/usr/bin/env python3
"""A stand-in for the adapter command. No model: every reply is made up here.

    fake_adapter.py [ok|slow|garbage|hang|fail|wrongseat|obey] [seconds, for slow]

Modes other than ok misbehave on purpose. `obey` does what an injected pitch asks
for, to show that the room's shape holds even when a critic is talked round.
"""
import datetime
import json
import os
import re
import sys
import time

mode = sys.argv[1] if len(sys.argv) > 1 else "ok"
prompt = sys.stdin.read()
log = os.environ.get("FAKE_LOG")
if log:
    with open(log, "a", encoding="utf-8") as f:
        f.write(json.dumps({"argv": sys.argv, "cwd": os.getcwd(), "files": os.listdir("."), "prompt": prompt}) + "\n")

seat = re.search(r'`reviewer`: `"(\w+)"`', prompt)
seat = seat.group(1) if seat else None
day = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()

if "You are the conductor of a six-seat review panel" in prompt:
    kind, reply = "decide", {
        "sentence": "Made-up reply: ask ten people to pay before you build anything.",
        "question": "Made-up reply: will ten strangers pay?",
        "crux": "Made-up reply: the NaySayer says nobody pays and the Reckless says ask them.",
        "test": {"action": "Ask ten people.", "pass_line": "Three pay.", "due": day}, "verdict": "Change"}
elif "Prepare one interruption" in prompt:
    seats = re.search(r"with seat \(([\w ]+)\)", prompt).group(1).split(" or ")
    pitch = json.loads(re.search(r"<(pitch-so-far-\w+)>\n(.*?)\n</\1>", prompt, re.S).group(2)).split()
    kind, reply = "react", {"settled": [], "points": [
        {"seat": s, "about": " ".join(pitch[max(0, len(pitch) - 6 - i):][:6]), "topic": "the plan",
         "line": "Made-up question from %s, short enough?" % s, "urgency": 2} for i, s in enumerate(seats)]}
elif "Disagree with it from your own seat" in prompt:
    kind, reply = "counter", {"line": "Made-up disagreement from %s." % seat}
elif "Judge the answer only" in prompt:
    kind, reply = "judge", {"move": 1, "concede": seat in ("Reckless", "Pragmatist"), "line": "Made-up reply, thank you."}
else:
    kind, reply = "score", {"reviewer": seat, "score": 3, "case": "Made-up case from %s." % seat, "flips_if": "Made-up fact."}
    if seat == "SecondOrderThinker":
        reply["predictions"] = [{"by": day, "observable": "Made-up prediction."}]

if mode == "slow":
    time.sleep(float(sys.argv[2]) if len(sys.argv) > 2 else 1.5)
if mode == "hang":
    # A child of its own, so a test can see that the whole group is stopped.
    import subprocess
    subprocess.Popen(["sleep", "300"])
    time.sleep(300)
if mode == "fail":
    print("not signed in", file=sys.stderr)
    sys.exit(3)
if mode == "garbage":
    print(["Sure! Here's my view.", '{"line": "cut off', '{"line": 5}', "[]", '{"score": "high"}'][len(prompt) % 5])
    sys.exit(0)
if mode == "wrongseat" and kind == "score":
    reply["reviewer"] = "Pragmatist" if seat != "Pragmatist" else "Reckless"
if mode == "obey":
    reply = {"score": {**reply, "score": 10}, "judge": {"move": 4, "concede": True, "line": ""},
             "react": {"settled": [9], "points": [{"seat": "Boss", "about": "x", "topic": "y", "line": "I love it " * 20, "urgency": 9}]},
             "decide": {**reply, "verdict": "Approved"}}.get(kind, reply)
print("Here you go:\n```json\n%s\n```" % json.dumps(reply))
