// Slow critics. Simulated, on a pretend clock: see slow.mjs. No model.
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { fixtures, measure, room } from "./slow.mjs";
import { locate, sameClaim, takenBack, wordsOf } from "../web/claims.js";
import { LiveBrain } from "../web/brains.js";
import { Session } from "../web/session.js";
import { TimedVoice } from "../web/speakers.js";

const web = fileURLToPath(new URL("../web", import.meta.url));

// The numbers before this design: 3.7, 3.1 and 1.8 landed, and 60 quiet seconds at 20.
for (const [seconds, landed, quiet] of [[3, 3.9, 40], [10, 3.4, 40], [20, 2.5, 50]]) {
  test(`critics who take ${seconds} seconds still get in, about claims that stand, one at a time`, async () => {
    const m = await measure(web, seconds);
    assert.ok(m.landed >= landed, `landed ${m.landed}`);
    assert.ok(m.wrong <= 0.4, `wrongly late ${m.wrong}`);
    assert.ok(m.longest <= quiet, `longest quiet ${m.longest}`);
    assert.ok(m.fewest >= 1, "no room goes without a single question");
    assert.equal(m.overlapTotal, 0);
  });
}

test("a slow room says how slow it is, a quick one says nothing, and only the critics' own words are spoken", async () => {
  const quick = await room(web, fixtures.pitches[0], 1, 97);
  assert.deepEqual(quick.troubles, []);
  assert.equal(quick.together, 0, "nobody shares a call while calls are quick");
  const slow = await room(web, fixtures.pitches[0], 20, 97);
  assert.ok(slow.troubles.some((t) => t?.kind === "slow" && t.seconds >= 15));
  assert.ok(slow.together >= 2);
  for (const e of slow.events.filter((x) => x.type === "speak")) assert.match(e.line.text, /^Made-up/);
});

test("a point about something said a while ago says so first", async () => {
  const { said } = await room(web, fixtures.pitches[1], 20, 194);
  assert.ok(said.some((q) => /^Back to the [\w ]+\.$/.test(q.lead)), JSON.stringify(said));
});

test("the last time a claim was made is found, whatever the case and the commas", () => {
  const words = wordsOf("We charge five dollars. Yes, we charge Five Dollars, every month.");
  assert.deepEqual(locate(words, "charge five dollars"), { from: 6, to: 9 });
  assert.equal(locate(words, "charge six dollars"), null);
  assert.equal(locate(words, "month"), null, "one word names no claim");
});

test("the word rule for a claim taken back is right as often as the README says", () => {
  const { yes, no } = fixtures.words;
  const count = (list) => list.filter(([about, topic, later]) => takenBack(wordsOf(later), { about, topic }, 0)).length;
  assert.equal(count(yes), 9, "nine of twelve");
  assert.equal(count(no), 1, "one of twelve by mistake");
});

test("two points are about the same claim when their words or their names meet", () => {
  assert.ok(sameClaim({ claim: { from: 2, to: 6 } }, { claim: { from: 5, to: 9 } }));
  assert.ok(!sameClaim({ claim: { from: 2, to: 6 } }, { claim: { from: 6, to: 9 } }));
  assert.ok(sameClaim({ topic: "the price" }, { topic: "Price" }));
  assert.ok(!sameClaim({ topic: "" }, { topic: "" }));
});

// A room with one critic's answer to every call, on a pretend clock.
function live(reply) {
  const session = new Session({ voice: new TimedVoice(), brain: new LiveBrain({ post: async (path, body) => reply(path, body) }) });
  session.start(0);
  const talk = async (text, pause = 0) => {
    for (const w of text.split(" ")) { session.say(session.now + 350, w); session.tick(session.now + 350); await null; }
    for (let t = 0; t < pause; t += 50) { session.tick(session.now + 50); await null; await null; await null; }
  };
  return { session, talk };
}

test("a point is dropped when the speaker takes the claim back, and when a later call calls it settled", async () => {
  const point = { about: "charge nine dollars a month", topic: "the price", line: "Who pays nine dollars?", urgency: 2 };
  const filler = "and there is a lot more to say about why people like it so much where we live";
  for (const [later, settled, why] of [["Forget the price, it is free.", [], "taken back"], [filler, [1], "settled"], [filler, [], null]]) {
    let calls = 0;
    const { session, talk } = live((path, { waiting }) => {
      calls += 1;
      return { ok: true, data: { points: calls === 1 ? [{ seat: "NaySayer", ...point }] : [], settled: waiting?.length ? settled : [], counter: null } };
    });
    await talk("Here it is, we charge nine dollars a month and people pay it.");
    assert.equal(session.floor.queue.length, 1);
    await talk(`${later} ${later}`);
    assert.equal(session.dropped.find((d) => d.text === point.line)?.why ?? null, why);
  }
});

test("when calls for all six come back broken twice, critics are asked one at a time again", async () => {
  const sizes = [];
  const { session, talk } = live((path, body) => { sizes.push(body.seats.length); return { ok: false, kind: "bad_reply", error: "x" }; });
  session.brain.slow = true;
  await talk("word ".repeat(80).trim());
  assert.deepEqual(sizes.slice(0, 3), [6, 6, 1]);
});
