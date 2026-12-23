import test from "node:test";
import assert from "node:assert/strict";
import { play, script } from "./play.mjs";
import { SEATS, Session, mindChanges } from "../web/session.js";
import { countWords, RULES } from "../web/floor.js";

test("the demo plays by itself, says every planned line and ends", async () => {
  const { session, events, ms } = await play();
  const spoken = events.filter((e) => e.type === "speak").map((e) => e.line.text);
  const planned = script.questions.filter((q) => q.answer).flatMap((q) => [q.text, q.counter?.text, q.verdict.line].filter(Boolean));
  assert.deepEqual([...spoken].sort(), [...planned].sort());
  assert.equal(events.at(-1).type, "end");
  assert.equal(events.at(-1).reason, "finished");
  assert.ok(ms > 120000 && ms < 200000, `about three minutes, was ${ms}`);
  assert.equal(session.pitchText().replace(/\s+/g, " "), script.pitch.map((p) => p.text).join(" "));
});

test("the demo shows a hold and a question dropped because the pitch moved on", async () => {
  const { events } = await play();
  assert.ok(events.some((e) => e.type === "hold" && e.on));
  const drops = events.filter((e) => e.type === "drop");
  assert.deepEqual(drops.map((d) => [d.line.seat, d.why]), [["FirstPrinciplesThinker", "stale"]]);
});

test("moods move, critics concede and the answers land under the right question", async () => {
  const { session } = await play();
  assert.deepEqual([...session.conceded].sort(), ["NaySayer", "Pragmatist", "Reckless"]);
  assert.equal(session.moods.SecondOrderThinker, 0);
  assert.equal(session.moods.IrrationalOptimist, 3);
  for (const n of session.exchanges()) assert.equal(n.answer, script.questions.find((q) => q.text === n.question).answer);
  const changed = mindChanges(session).map((c) => c.seat);
  assert.deepEqual(changed, ["NaySayer", "FirstPrinciplesThinker", "Pragmatist", "Reckless", "SecondOrderThinker"]);
});

test("holding the floor for the whole demo means nobody speaks and it still ends", async () => {
  const { session, events } = await play({ at: (now, s) => { if (!s.floor.held) s.floor.hold(now, true); } });
  assert.equal(events.filter((e) => e.type === "speak").length, 0);
  assert.equal(session.floor.phase, "ended");
});

test("every line in the script fits the rules, and the scores fit the schema's seats", () => {
  for (const q of script.questions) {
    for (const line of [q.text, q.counter?.text, q.verdict?.line].filter(Boolean)) assert.ok(countWords(line) <= 15, line);
    if (q.counter) assert.notEqual(q.counter.seat, q.seat);
  }
  assert.ok(RULES.maxLineWords >= 15);
  assert.deepEqual(script.reviews.map((r) => r.reviewer), SEATS.map((s) => s.seat));
  assert.equal(script.label, "demo, written lines");
});

test("a voice that is still talking when its time is up is stopped before anyone else speaks", () => {
  const heard = [];
  const voice = { say: (line) => heard.push(line.kind), tick: () => false, stop: () => heard.push("stop") };
  const brain = { onWords() {}, judge: async () => null, onQuestion: (line, s) => s.offer(s.now, { kind: "counter", to: line.id, seat: "Reckless", text: "Wrong question." }) };
  const session = new Session({ voice, brain });
  session.start(0);
  for (let t = 0; t < 7000; t += 100) { session.tick(t); session.say(t, "word"); }
  session.offer(7000, { kind: "question", seat: "NaySayer", text: "Who pays?" });
  for (let t = 7000; session.floor.phase !== "answer"; t += 100) session.tick(t);
  assert.deepEqual(heard, ["question", "stop", "counter", "stop"]);
});
