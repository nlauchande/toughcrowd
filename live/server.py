#!/usr/bin/env python3
"""Toughcrowd live: one local server and one page.

    python3 live/server.py                 then open http://127.0.0.1:8765
    python3 live/server.py --adapter 'your-command --flag'

The critics run through one command that takes a prompt on stdin and prints text
on stdout. It is started without a shell, in an empty folder, and nothing said in
the room is ever put on its command line. Python 3.9 or later, standard library only.
"""

import argparse
import datetime
import json
import os
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import critics  # noqa: E402
import record  # noqa: E402

WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml"}
FILES = {"/" + p.name: p for p in WEB.iterdir() if p.suffix in TYPES}
FILES["/"] = WEB / "index.html"
DEFAULT_ADAPTER = "claude -p --tools ''"
MAX_BODY = 200_000
MAX_ANSWER = 6_000
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
       "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


class AdapterError(Exception):
    def __init__(self, kind, detail):
        super().__init__(detail)
        self.kind = kind
        self.detail = detail


class Adapter:
    """The one door to a model."""

    def __init__(self, command, at_once=6):
        self.argv = shlex.split(command)
        if not self.argv:
            raise ValueError("the adapter command is empty")
        self.slots = threading.BoundedSemaphore(at_once)
        self.empty = tempfile.mkdtemp(prefix="toughcrowd-live-")

    @property
    def name(self):
        """What the page shows. The rest of the command may hold a key, so it stays here."""
        parts = [Path(self.argv[0]).name]
        if len(self.argv) > 1 and self.argv[1].endswith(".py"):
            parts.append(Path(self.argv[1]).name)
        return " ".join(parts)

    @property
    def found(self):
        return shutil.which(self.argv[0]) is not None

    def run(self, prompt, timeout, wait=True):
        if not self.slots.acquire(blocking=wait):
            raise AdapterError("busy", "every critic is already thinking")
        try:
            return self._run(prompt, timeout)
        finally:
            self.slots.release()

    def _run(self, prompt, timeout):
        try:
            process = subprocess.Popen(
                self.argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                cwd=self.empty, start_new_session=True)
        except OSError as error:
            raise AdapterError("not_found", "could not start %s: %s" % (self.name, error.strerror)) from None
        try:
            out, err = process.communicate(prompt.encode("utf-8"), timeout=timeout)
        except subprocess.TimeoutExpired:
            self._stop(process)
            raise AdapterError("timeout", "no answer within %g seconds" % timeout) from None
        if process.returncode != 0:
            said = (err or out).decode("utf-8", "replace").strip().splitlines()
            raise AdapterError("failed", "%s stopped with code %d%s" % (
                self.name, process.returncode, ": " + said[-1][:200] if said else ""))
        return out.decode("utf-8", "replace")

    @staticmethod
    def _stop(process):
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except (OSError, AttributeError):
            process.kill()
        process.wait()
        # Not communicate(): a child that left the group may hold these open for as long as it likes.
        for pipe in (process.stdin, process.stdout, process.stderr):
            try:
                pipe.close()
            except OSError:
                pass


class BadRequest(ValueError):
    pass


def text(body, key, limit=critics.MAX_TEXT, empty=False):
    value = body.get(key)
    if not isinstance(value, str) or (not empty and not value.strip()):
        raise BadRequest("%s is missing" % key)
    if len(value) > limit:
        raise BadRequest("%s is too long" % key)
    return value


def answer_of(body):
    """An answer can't be edited afterwards, so a very long one is cut and not refused."""
    answer = text(body, "answer", MAX_BODY, empty=True)
    return answer if len(answer) <= MAX_ANSWER else answer[:MAX_ANSWER] + " [cut here, it was too long]"


def seat_of(body, key="seat"):
    if body.get(key) not in critics.SEAT_NAMES:
        raise BadRequest("%s is not one of the six" % key)
    return body[key]


def exchanges_of(body, key, limit=12):
    items = body.get(key) or []
    if not isinstance(items, list) or len(items) > limit:
        raise BadRequest("%s is not a short list" % key)
    out = []
    for item in items:
        if not isinstance(item, dict):
            raise BadRequest("%s holds something odd" % key)
        entry = {"seat": seat_of(item), "question": text(item, "question", 400), "answer": answer_of(item)}
        if isinstance(item.get("counter"), dict):
            entry["counter"] = {"seat": seat_of(item["counter"]), "text": text(item["counter"], "text", 400)}
        if isinstance(item.get("reply"), str) and item["reply"]:
            entry["reply"] = text(item, "reply", 400)
        out.append(entry)
    return out


class Room:
    """Everything the page can ask for."""

    def __init__(self, adapter, quick, slow, prepare):
        self.adapter = adapter
        self.quick = quick
        self.prepare = prepare
        self.slow = slow
        self.agents = critics.load_agents()
        self.rules = critics.load_decide_rules()

    def status(self, _body=None):
        return {"adapter": self.adapter.name, "found": self.adapter.found}

    def _ask(self, prompt, check, timeout, wait=True, tries=1):
        for attempt in range(tries):
            reply = self.adapter.run(prompt, timeout, wait)
            try:
                return check(critics.find_object(reply))
            except critics.BadReply as error:
                if attempt + 1 == tries:
                    raise AdapterError("bad_reply", str(error)) from None

    def react(self, body):
        seats = body.get("seats")
        if not isinstance(seats, list) or not seats or len(set(map(str, seats))) != len(seats) \
                or any(s not in critics.SEAT_NAMES for s in seats):
            raise BadRequest("seats is not a list of the six")
        waiting = body.get("waiting") or []
        if not isinstance(waiting, list) or len(waiting) > 6 or not all(isinstance(w, dict) for w in waiting):
            raise BadRequest("waiting is not a short list")
        waiting = [{"seat": seat_of(w), "line": text(w, "line", 400)} for w in waiting]
        prompt = critics.react_prompt(self.agents, seats, text(body, "pitch"), exchanges_of(body, "asked"), waiting)
        return self._ask(prompt, lambda value: critics.check_react(value, seats, len(waiting)), self.prepare, wait=False)

    def counter(self, body):
        other = body.get("other")
        if not isinstance(other, dict):
            raise BadRequest("other is missing")
        other = {"seat": seat_of(other), "line": text(other, "line", 400)}
        prompt = critics.counter_prompt(self.agents, seat_of(body), text(body, "pitch"), other)
        return self._ask(prompt, critics.check_counter, self.quick, wait=False)

    def judge(self, body):
        prompt = critics.judge_prompt(self.agents, seat_of(body), text(body, "pitch"),
                                      text(body, "question", 400), answer_of(body))
        return self._ask(prompt, critics.check_judge, self.quick)

    def score(self, body):
        seat = seat_of(body)
        prompt = critics.score_prompt(self.agents, seat, text(body, "pitch"), exchanges_of(body, "exchanges"),
                                      datetime.date.today().isoformat())
        return self._ask(prompt, lambda value: critics.check_review(value, seat), self.slow, tries=2)

    def _reviews(self, body):
        reviews = body.get("reviews")
        if not isinstance(reviews, list) or not all(isinstance(r, dict) for r in reviews):
            raise BadRequest("reviews is missing")
        try:
            reviews = [critics.check_review(r) for r in reviews]
        except critics.BadReply as error:
            raise BadRequest(str(error)) from None
        if sorted(r["reviewer"] for r in reviews) != sorted(critics.SEAT_NAMES):
            raise BadRequest("the verdict needs one review from each of the six seats")
        return reviews

    def decide(self, body):
        reviews = self._reviews(body)
        today = datetime.date.today()
        prompt = critics.decide_prompt(self.rules, text(body, "pitch"), reviews, today.isoformat())
        return self._ask(prompt, lambda value: critics.check_decision(value, today), self.slow, tries=2)

    def record(self, body):
        today = datetime.date.today()
        try:
            decision = critics.check_decision(body.get("decision") or {}, today)
        except critics.BadReply as error:
            raise BadRequest(str(error)) from None
        moods = {}
        for seat, pair in (body.get("moods") or {}).items():
            if seat in critics.SEAT_NAMES and isinstance(pair, list) and len(pair) == 2 \
                    and all(type(n) is int and 0 <= n <= 4 for n in pair):
                moods[seat] = pair
        name, markdown = record.write({
            "title": text(body, "title", 120, empty=True),
            "pitch": text(body, "pitch"),
            "spoken": body.get("spoken") is True,
            "confirmed": body.get("confirmed") is True,
            "demo": body.get("demo") is True,
            "adapter": self.adapter.name,
            "reviews": self._reviews(body),
            "decision": decision,
            "exchanges": exchanges_of(body, "exchanges"),
            "moods": moods,
        }, today)
        return {"name": name, "markdown": markdown}


def make_handler(room, allowed_hosts):
    class Handler(BaseHTTPRequestHandler):
        server_version = "toughcrowd-live"
        sys_version = ""
        posts = {"/api/" + name: getattr(room, name) for name in ("react", "counter", "judge", "score", "decide", "record")}

        def _send(self, code, payload, kind="application/json"):
            data = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", kind + "; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Security-Policy", CSP)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def _host_ok(self):
            # A name that merely resolves to this machine is not good enough.
            return self.headers.get("Host") in allowed_hosts

        def do_GET(self):
            if not self._host_ok():
                return self._send(403, {"error": "wrong host"})
            path = self.path.split("?", 1)[0]
            if path == "/api/status":
                return self._send(200, room.status())
            file = FILES.get(path)
            if not file:
                return self._send(404, {"error": "not found"})
            return self._send(200, file.read_bytes(), TYPES[file.suffix])

        def do_POST(self):
            self.close_connection = True
            origins = {"http://" + host for host in allowed_hosts}
            if not self._host_ok() or self.headers.get("Origin") not in origins:
                return self._send(403, {"error": "this page may not call the server"})
            if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
                return self._send(415, {"error": "send JSON"})
            action = self.posts.get(self.path)
            if not action:
                return self._send(404, {"error": "not found"})
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self._send(411, {"error": "no length"})
            if not 0 <= length <= MAX_BODY:
                return self._send(413, {"error": "too long"})
            try:
                body = json.loads(self.rfile.read(length))
                if not isinstance(body, dict):
                    raise BadRequest("send one JSON object")
                return self._send(200, action(body))
            except AdapterError as error:
                return self._send(429 if error.kind == "busy" else 502, {"kind": error.kind, "error": error.detail})
            except (ValueError, RecursionError) as error:
                return self._send(400, {"kind": "bad_request", "error": str(error)[:200]})

        def log_message(self, *args):
            pass  # what is said in the room stays out of the terminal

    return Handler


def make_server(command=DEFAULT_ADAPTER, port=8765, quick=25, slow=120, prepare=60):
    room = Room(Adapter(command), quick, slow, prepare)
    allowed = set()
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(room, allowed))
    server.daemon_threads = True
    allowed.update("%s:%d" % (name, server.server_port) for name in ("127.0.0.1", "localhost"))
    server.room = room
    return server


def main(argv=None):
    parser = argparse.ArgumentParser(description="Toughcrowd live, on this machine only.")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--adapter", default=os.environ.get("TOUGHCROWD_ADAPTER", DEFAULT_ADAPTER),
                        help="command that reads a prompt on stdin and prints the reply (default: %(default)s)")
    parser.add_argument("--quick", type=float, default=25, help="seconds to wait for a critic's judgement of an answer")
    parser.add_argument("--prepare", type=float, default=60, help="seconds to wait for questions, which are asked for ahead of time")
    parser.add_argument("--slow", type=float, default=120, help="seconds to wait for a score or the verdict")
    args = parser.parse_args(argv)
    try:
        server = make_server(args.adapter, args.port, args.quick, args.slow, args.prepare)
    except OSError as error:
        print("Could not open port %d: %s. Try --port with another number." % (args.port, error.strerror), file=sys.stderr)
        return 1
    print("Toughcrowd live: http://127.0.0.1:%d" % server.server_port)
    if server.room.adapter.found:
        print("Critics run through: %s" % server.room.adapter.name)
    else:
        print("%s isn't on this machine, so only the demo works. Name another command with --adapter." % server.room.adapter.name)
    print("Stop with Ctrl+C.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
