import test from "node:test";
import assert from "node:assert/strict";
import { Floor, RULES } from "../web/floor.js";
import { SEATS } from "../web/session.js";

const seats = SEATS.map((s) => s.seat);

// A room on a pretend clock. say() is speech of `n` words at a steady rate.
function room(rules = {}, more = {}) {
  const log = [];
  const floor = new Floor({ rules, ...more, emit: (e) => log.push(e) });
  const r = {
    floor, log, now: 0,
    run(ms) { for (let t = 0; t < ms; t += 50) { r.now += 50; floor.tick(r.now); } },
    say(n) { for (let i = 0; i < n; i += 1) { r.now += 350; floor.heard(r.now, 1); floor.tick(r.now); } },
    ask(seat, extra = {}) { r.id = (r.id || 0) + 1; const line = { id: `l${r.id}`, seat, kind: "question", text: "Who pays for this?", ...extra }; line.taken = floor.offer(r.now, line); return line; },
    finishLine() { floor.spoken(r.now, floor.current.id); },
    of: (type) => log.filter((e) => e.type === type),
  };
  floor.start(0);
  return r;
}
const warm = (rules) => { const r = room(rules); r.say(RULES.openingWords + 5); return r; };

test("nobody interrupts while the speaker is talking, only at a pause", () => {
  const r = warm();
  r.ask("NaySayer");
  r.say(10);
  assert.equal(r.floor.phase, "speaker");
  r.run(RULES.pauseMs - 100);
  assert.equal(r.floor.phase, "speaker");
  r.run(200);
  assert.equal(r.floor.phase, "critic");
});

test("nobody interrupts the opening", () => {
  const r = room();
  r.say(5);
  r.ask("NaySayer");
  r.run(5000);
  assert.equal(r.floor.phase, "speaker");
});

test("one voice at a time: two waiting critics never overlap", () => {
  const r = warm();
  r.ask("NaySayer"); r.ask("Reckless");
  r.run(1000);
  assert.equal(r.of("speak").length, 1);
  r.run(3000);
  assert.equal(r.of("speak").length, 1);
  r.finishLine();
  assert.equal(r.floor.phase, "answer");
  r.run(3000);
  assert.equal(r.of("speak").length, 1, "the second waits for the answer and the gap");
});

test("talking over a critic stops the critic and starts the answer", () => {
  const r = warm();
  r.ask("NaySayer");
  r.run(1000);
  r.floor.heard(r.now, 2);
  assert.equal(r.of("cut").length, 1);
  assert.equal(r.floor.phase, "answer");
  assert.equal(r.floor.current, null);
});

test("holding the floor keeps every critic out, however long the pause", () => {
  const r = warm();
  r.floor.hold(r.now, true);
  r.ask("NaySayer");
  r.run(20000);
  assert.equal(r.of("speak").length, 0);
  r.floor.hold(r.now, false);
  r.run(1000);
  assert.equal(r.of("speak").length, 1);
});

test("holding the floor stops a critic mid-line and lets the question go", () => {
  const r = warm();
  r.ask("NaySayer");
  r.run(1000);
  assert.equal(r.floor.phase, "critic");
  r.floor.hold(r.now, true);
  assert.equal(r.floor.phase, "speaker");
  assert.equal(r.of("cut")[0].why, "held");
  assert.equal(r.of("answer").length, 0);
});

test("holding the floor stops the rebuttal timer", () => {
  const r = warm();
  r.ask("NaySayer"); r.run(1000); r.finishLine();
  r.run(5000);
  r.floor.hold(r.now, true);
  const left = r.floor.answerRemaining(r.now);
  r.run(60000);
  assert.equal(r.floor.phase, "answer");
  assert.equal(r.floor.answerRemaining(r.now), left);
});

test("a question is dropped once the pitch has moved on", () => {
  const r = warm();
  const line = r.ask("NaySayer");
  r.say(RULES.staleWords + 1);
  r.run(1500);
  assert.equal(r.of("speak").length, 0);
  assert.deepEqual(r.of("drop").map((e) => [e.line.id, e.why]), [[line.id, "stale"]]);
});

test("a slow critic's question about old words is refused on arrival", () => {
  const r = warm();
  const heardAt = r.floor.words;
  r.say(RULES.staleWords + 1);
  assert.equal(r.ask("NaySayer", { heardAt }).taken, false);
});

test("a question that waited too long is dropped even if nothing more was said", () => {
  const r = room({ gapMs: 1e9 });
  r.say(30);
  r.ask("NaySayer"); r.run(1000); r.finishLine();
  r.floor.answered(r.now);
  r.ask("Reckless");
  r.run(RULES.staleMs + 200);
  assert.equal(r.of("drop").at(-1).why, "stale");
});

test("a question about a claim lasts as long as the claim, and not by the clock", () => {
  let gone = null;
  const r = room({}, { gone: () => gone });
  r.say(30);
  const line = r.ask("NaySayer", { claim: { from: 4, to: 9 } });
  r.say(300);
  r.run(100);
  assert.deepEqual(r.of("drop"), []);
  assert.ok(r.floor.late(r.floor.queue[0]));
  r.run(1000);
  assert.equal(r.floor.current.id, line.id);
  const other = room({}, { gone: () => gone });
  other.say(30);
  other.ask("NaySayer", { claim: { from: 4, to: 9 } });
  gone = "taken back";
  other.run(1100);
  assert.equal(other.of("speak").length, 0);
  assert.equal(other.of("drop")[0].why, "taken back");
});

test("a critic's newer point takes the place of the older one, never the other way round", () => {
  const r = warm();
  const first = r.ask("NaySayer", { claim: { from: 4, to: 9 } });
  assert.equal(r.ask("NaySayer", { claim: { from: 4, to: 9 } }).taken, false);
  const second = r.ask("NaySayer", { claim: { from: 12, to: 20 } });
  assert.deepEqual(r.floor.queue.map((l) => l.id), [second.id]);
  assert.deepEqual(r.of("drop").map((e) => [e.line.id, e.why]).at(-1), [first.id, "newer"]);
});

test("a late point the speaker has come back to waits behind one that is clear", () => {
  const r = room({}, { unsure: (l) => l.seat === "NaySayer" });
  r.say(60);
  r.ask("NaySayer", { claim: { from: 4, to: 9 }, urgency: 3 });
  r.ask("Reckless", { claim: { from: 4, to: 9 }, urgency: 1 });
  r.run(1000);
  assert.equal(r.floor.current.seat, "Reckless");
});

test("no critic asks twice in a row, and quiet critics go first", () => {
  const r = warm();
  const asked = [];
  for (let i = 0; i < 6; i += 1) {
    r.ask("NaySayer", { urgency: 3 });
    r.ask(i % 2 ? "Reckless" : "Pragmatist");
    r.run(1100);
    if (r.floor.phase === "critic") { asked.push(r.floor.current.seat); r.finishLine(); r.say(6); r.floor.answered(r.now); }
    r.say(24);
  }
  assert.ok(asked.length >= 4, asked.join());
  for (let i = 1; i < asked.length; i += 1) assert.notEqual(asked[i], asked[i - 1]);
});

test("one critic alone still can't hog the room", () => {
  const r = warm();
  for (let i = 0; i < 10; i += 1) {
    r.ask("NaySayer"); r.run(1100);
    if (r.floor.phase === "critic") { r.finishLine(); r.floor.answered(r.now); }
    r.say(24);
  }
  assert.equal(r.of("speak").length, 1);
});

test("the speaker gets a guaranteed stretch between two questions", () => {
  const r = warm();
  r.ask("NaySayer"); r.run(1000); r.finishLine(); r.say(6); r.floor.answered(r.now);
  const back = r.now;
  r.ask("Reckless");
  r.say(9);
  r.run(8000);
  const second = r.of("speak")[1];
  assert.ok(second.at - back >= RULES.gapMs);
});

test("a critic's reply doesn't eat into the speaker's guaranteed stretch", () => {
  const r = warm();
  r.ask("NaySayer"); r.run(1000); r.finishLine(); r.say(6); r.floor.answered(r.now);
  const back = r.now;
  r.ask("NaySayer", { kind: "reply", text: "Fine." });
  r.run(1000);
  assert.equal(r.floor.current.kind, "reply");
  r.run(5000); r.finishLine();
  r.ask("Reckless");
  for (let i = 0; i < 9; i += 1) { r.floor.heard(r.now, 1); r.run(100); }
  r.run(20000);
  assert.ok(r.of("speak")[2].at - back >= RULES.gapMs + 5000, `${r.of("speak")[2].at - back}`);
});

test("a rival may answer a question at once, then the speaker answers the question", () => {
  const r = warm();
  const q = r.ask("NaySayer");
  r.ask("IrrationalOptimist", { kind: "counter", to: q.id, text: "Wrong question." });
  r.run(1000);
  r.finishLine();
  assert.equal(r.floor.current.seat, "IrrationalOptimist");
  r.finishLine();
  assert.equal(r.floor.phase, "answer");
  assert.equal(r.of("answer")[0].question.id, q.id);
});

test("a counter goes when its question goes, and nobody counters themselves", () => {
  const r = warm();
  const q = r.ask("NaySayer");
  assert.equal(r.ask("NaySayer", { kind: "counter", to: q.id }).taken, false);
  const c = r.ask("Reckless", { kind: "counter", to: q.id });
  r.say(RULES.staleWords + 1);
  r.run(200);
  assert.ok(r.of("drop").some((e) => e.line.id === c.id));
  assert.equal(r.floor.queue.length, 0);
});

test("a critic who stood down asks nothing more, but may finish a reply", () => {
  const r = warm();
  r.ask("NaySayer");
  r.floor.standDown(r.now, "NaySayer");
  assert.equal(r.floor.queue.length, 0);
  assert.equal(r.ask("NaySayer").taken, false);
  assert.equal(r.ask("NaySayer", { kind: "reply", text: "Fine." }).taken, true);
});

test("a reply to an old answer is dropped once another question has the floor", () => {
  const r = warm();
  const first = r.ask("NaySayer");
  r.run(1000); r.finishLine(); r.say(6); r.floor.answered(r.now);
  r.say(24);
  r.ask("Reckless"); r.run(1000);
  assert.equal(r.floor.current.seat, "Reckless");
  const late = r.ask("NaySayer", { kind: "reply", text: "Fine, that settles it.", to: first.id });
  assert.equal(late.taken, false);
  assert.equal(r.of("drop").at(-1).why, "stale");
});

test("an answer ends on time, on a pause or on the button", () => {
  for (const [how, act] of [
    ["time", (r) => { for (let i = 0; i < 80; i += 1) { r.floor.heard(r.now, 1); r.run(400); } }],
    ["pause", (r) => { r.say(7); r.run(RULES.answerPauseMs + 100); }],
    ["done", (r) => { r.floor.answered(r.now); }],
  ]) {
    const r = warm();
    r.ask("NaySayer"); r.run(1000); r.finishLine();
    act(r);
    assert.equal(r.of("answered")[0].how, how);
    assert.equal(r.floor.phase, "speaker");
  }
});

test("a short thinking pause doesn't end an answer before it starts", () => {
  const r = warm();
  r.ask("NaySayer"); r.run(1000); r.finishLine();
  r.say(2); r.run(5000);
  assert.equal(r.floor.phase, "answer");
});

test("a voice that never reports back is stopped", () => {
  const r = warm();
  r.ask("NaySayer");
  r.run(1000 + RULES.criticCapMs + 200);
  assert.equal(r.floor.phase, "answer");
});

test("a line that is too long, empty or malformed is refused", () => {
  const r = warm();
  assert.equal(r.ask("NaySayer", { text: "word ".repeat(RULES.maxLineWords + 1) }).taken, false);
  assert.equal(r.ask("NaySayer", { text: "  " }).taken, false);
  assert.equal(r.ask("NaySayer", { kind: "verdict" }).taken, false);
});

test("the room always ends: held for ever, silent, or never quiet", () => {
  const held = warm();
  held.floor.hold(held.now, true);
  held.run(RULES.showMs + 1000);
  assert.equal(held.of("end")[0].reason, "time");
  const silent = warm();
  silent.run(RULES.silenceMs + 1000);
  assert.equal(silent.of("end")[0].reason, "silence");
  const chatty = room();
  chatty.say(Math.ceil(RULES.showMs / 350) + 10);
  assert.equal(chatty.of("end")[0].reason, "time");
});

test("nothing is accepted or said after the end", () => {
  const r = warm();
  r.ask("NaySayer"); r.run(1000);
  r.floor.finish(r.now);
  const n = r.log.length;
  r.floor.heard(r.now, 5); r.floor.hold(r.now, true); r.floor.spoken(r.now, "l1"); r.floor.finish(r.now); r.run(5000);
  assert.equal(r.log.length, n);
  assert.equal(r.ask("Reckless").taken, false);
});

// Two thousand rooms where everything happens in a random order.
test("random rooms keep every rule", () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  let lines = 0;
  for (let n = 0; n < 2000; n += 1) {
    const rules = { ...RULES, showMs: 150000 };
    let clock = 0;
    const r = room({ showMs: 150000 }, { gone: (l) => (clock > l.until ? "taken back" : null), unsure: (l) => l.urgency === 1 });
    let talkUntil = 0;
    while (r.floor.phase !== "ended") {
      r.now += 100;
      clock = r.now;
      const p = r.floor.phase;
      if (r.now > talkUntil && rnd() < 0.05) talkUntil = r.now + rnd() * 9000;
      if (r.now < talkUntil && (p !== "critic" || rnd() < 0.02) && rnd() < 0.35) r.floor.heard(r.now, 1);
      if (rnd() < 0.06) r.ask(pick(seats), { urgency: 1 + Math.floor(rnd() * 3), heardAt: Math.max(0, r.floor.words - Math.floor(rnd() * 70)),
        ...(rnd() < 0.5 ? { claim: { from: 0, to: Math.floor(rnd() * r.floor.words) }, until: r.now + rnd() * 60000 } : {}) });
      const q = r.floor.queue.find((l) => l.kind === "question");
      if (q && rnd() < 0.1) r.ask(pick(seats), { kind: "counter", to: q.id });
      if (rnd() < 0.01) r.ask(pick(seats), { kind: "reply" });
      if (rnd() < 0.004) r.floor.hold(r.now, !r.floor.held);
      if (rnd() < 0.002) r.floor.standDown(r.now, pick(seats));
      if (r.floor.phase === "critic" && rnd() < 0.05) r.finishLine();
      if (p === "answer" && rnd() < 0.01) r.floor.answered(r.now);
      r.floor.tick(r.now);
      assert.ok(r.now < 151000, "always ends");
    }
    let speaking = null, held = false, lastAsker = null;
    const count = {};
    for (const e of r.log) {
      if (e.type === "hold") held = e.on;
      if (e.type === "speak") {
        lines += 1;
        assert.equal(speaking, null, "no overlap");
        assert.equal(held, false, "nobody speaks while held");
        speaking = e.line.id;
        if (e.line.kind === "question") {
          assert.notEqual(e.line.seat, lastAsker, "never twice in a row");
          lastAsker = e.line.seat;
          if (e.line.claim) assert.ok(e.at <= e.line.until + 100, "the claim still stands");
          else assert.ok(e.at - e.line.offeredAt <= rules.staleMs + 100);
        }
        if (e.line.kind !== "reply") { count[e.line.seat] = (count[e.line.seat] || 0) + 1; assert.ok(count[e.line.seat] <= rules.perCritic); }
      }
      if (e.type === "finished" || e.type === "cut") { assert.equal(e.line.id, speaking); speaking = null; }
    }
    assert.equal(speaking, null);
    assert.equal(r.log.at(-1).type, "end");
  }
  assert.ok(lines > 5000, `the rooms were lively: ${lines} lines`);
});
