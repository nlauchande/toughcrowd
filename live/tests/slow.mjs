// How the live room copes with a slow command. No model: the critics here are
// simulated, and so is the clock, so that twenty seconds take no time.
//
//   node live/tests/slow.mjs                 the table for this copy
//   node live/tests/slow.mjs OTHER/web       the same table for another copy of web/
//
// A simulated critic picks something the pitch has claimed so far, and one time
// in six it quotes it wrongly. A single call takes the named number of seconds,
// give or take a fifth. One call for all six takes half as long again.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

export const fixtures = JSON.parse(readFileSync(new URL("./pitches.json", import.meta.url)));
export const SPEEDS = [1, 3, 6, 10, 20];
const ANSWERS = [
  "Fair point, and I can tell you what we saw when we tried it.",
  "I don't have a number for that yet, but I know who to ask.",
  "We counted it twice and it came out the same both times.",
];
const LIMIT = { react: 60000, counter: 25000, judge: 25000 };   // what server.py waits
const HABITS = [2, 3, 5];      // a gap after every so many sentences
const OLD_LIMIT = 25000;
const plain = (t) => t.replace(/\s+/g, " ");

export async function room(web, pitch, seconds, seed, every = 3) {
  const at = (file) => import(pathToFileURL(resolve(web, file)).href);
  const { Session } = await at("session.js");
  const { LiveBrain } = await at("brains.js");
  const { TimedVoice } = await at("speakers.js");
  let r = seed;
  const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  let now = 0, id = 0, calls = 0, together = 0;
  const prepared = [], due = [], events = [], troubles = [];
  const goneBy = (c, text) => c.gone !== undefined && text.includes(pitch.say[c.gone]);

  // One made-up point by this seat about a claim it has heard, or null.
  const point = (seat, body, taken) => {
    const heard = plain(body.pitch);
    const asked = (body.asked || []).map((n) => n.question).join(" ");
    const open = pitch.claims.filter((c) => heard.includes(c.quote) && !goneBy(c, heard)
      && !asked.includes(`(${c.id})`) && !taken.has(c.id));
    if (!open.length) return null;
    const claim = open.at(-1 - Math.floor(rnd() * Math.min(2, open.length)));
    taken.add(claim.id);
    id += 1;
    prepared[id] = { claim, at: now };
    return { seat, about: rnd() < 1 / 6 ? "something like that" : claim.quote, topic: claim.topic,
      line: `Made-up question ${id} about ${claim.topic} (${claim.id})?`, urgency: 1 + Math.floor(rnd() * 3) };
  };
  const post = (path, body) => {
    calls += 1;
    const what = path.split("/").at(-1);
    const all = (body.seats?.length || 1) > 1;
    if (all) together += 1;
    const ms = seconds * 1000 * (0.8 + rnd() * 0.4) * (all ? 1.5 : 1);
    let data;
    if (what === "react" && body.seats) {
      const taken = new Set();
      const heard = plain(body.pitch);
      const settled = (body.waiting || []).map((w, i) => {
        const claim = pitch.claims.find((c) => w.line.includes(`(${c.id})`));
        return claim && (goneBy(claim, heard) || body.asked.some((n) => n.question.includes(`(${claim.id})`))) ? i + 1 : 0;
      }).filter(Boolean);
      const points = body.seats.map((s) => point(s, body, taken)).filter(Boolean);
      const counter = all && points.length ? { to: points[0].seat, seat: body.seats.find((s) => s !== points[0].seat), line: "Made-up disagreement." } : null;
      data = { points, settled, counter };
    } else if (what === "react") data = point(body.seat, body, new Set()) || { line: "", urgency: 1 };
    else if (what === "counter") data = { line: "Made-up disagreement." };
    else data = { move: rnd() < 0.5 ? 1 : 0, concede: rnd() < 0.25, line: "Made-up reply." };
    const limit = body.seats ? LIMIT[what] : what === "react" ? OLD_LIMIT : LIMIT[what];
    return new Promise((done) => due.push(ms > limit
      ? { at: now + limit, done, value: { ok: false, kind: "timeout", error: "no answer" } }
      : { at: now + ms, done, value: { ok: true, data } }));
  };

  const session = new Session({
    voice: new TimedVoice(), brain: new LiveBrain({ post, onTrouble: (t) => troubles.push(t) }),
    rules: { staleWords: 60, staleMs: 30000, silenceMs: 90000 },
    onEvent: (e) => events.push({ ...e, now }),
  });
  // A person: talks at 2.7 words a second, answers what is asked, and leaves a gap long
  // enough to come in at after every second, third or fifth sentence only.
  let sentence = 0, words = [], next = 1000, before = "", answer = 0;
  const step = 1000 / 2.7;
  session.start(0);
  while (session.floor.live && now < 600000) {
    now += 50;
    for (const d of due.filter((x) => x.at <= now)) { due.splice(due.indexOf(d), 1); d.done(d.value); }
    for (let i = 0; i < 6; i += 1) await null;
    const { phase } = session.floor;
    if (phase !== before) {
      if (phase === "answer") { words = ANSWERS[answer % ANSWERS.length].split(" "); answer += 1; next = now + 900; }
      if (phase === "speaker" && before !== "idle" && before) { words = []; next = now + 900; }
      before = phase;
    }
    if ((phase === "speaker" || phase === "answer") && now >= next) {
      if (!words.length && phase === "speaker") {
        if (sentence === pitch.say.length) { session.floor.finish(now); break; }
        words = pitch.say[sentence].split(" ");
        sentence += 1;
      }
      if (words.length) {
        session.say(now, words.shift());
        next = now + (words.length ? step : phase === "answer" || sentence % every === 0 ? 1400 : 600);
      }
    }
    session.tick(now);
  }

  // The judgement is made here, from the pitch's own list, and not by the room.
  const said = [], ended = {};
  let wrong = 0, late = 0, overlap = 0, speaking = false, quietFrom = 0, longest = 0, counters = 0, replies = 0;
  let heard = "";
  for (const e of events) {
    if (e.type === "words") heard += ` ${e.text}`;
    if (e.type === "speak") {
      if (speaking) overlap += 1;
      speaking = true;
      longest = Math.max(longest, e.at - quietFrom);
      if (e.line.kind === "counter") counters += 1;
      if (e.line.kind === "reply") replies += 1;
      if (e.line.kind === "question") {
        const mine = prepared[Number(/question (\d+)/.exec(e.line.text)[1])];
        const bad = goneBy(mine.claim, plain(heard)) || (ended[mine.claim.id] || -1) > mine.at;
        said.push({ claim: mine.claim.id, bad, seat: e.line.seat, lead: e.line.lead || "" });
        if (bad) wrong += 1;
        if (e.line.lead) late += 1;
      }
    }
    if (e.type === "finished" || e.type === "cut") { speaking = false; quietFrom = e.at; }
    if (e.type === "answered") ended[said.at(-1).claim] = e.at;
    if (e.type === "end") longest = Math.max(longest, e.at - quietFrom);
  }
  const lost = session.dropped.filter((d) => /Made-up question/.test(d.text) && d.why !== "over");
  return { landed: said.length - wrong, wrong, late, overlap, longest: longest / 1000, counters, replies,
    lost: lost.length, calls, together, said, dropped: session.dropped, events, troubles, length: now / 1000, session };
}

export async function measure(web, seconds, rooms = 4) {
  const sum = { landed: 0, wrong: 0, late: 0, overlap: 0, longest: 0, counters: 0, replies: 0, lost: 0, calls: 0, length: 0 };
  let n = 0, fewest = Infinity, worst = 0;
  for (const pitch of fixtures.pitches) {
    for (let k = 0; k < rooms * HABITS.length; k += 1) {
      const one = await room(web, pitch, seconds, (k + 1) * 97, HABITS[k % HABITS.length]);
      for (const k of Object.keys(sum)) sum[k] += one[k];
      n += 1;
      fewest = Math.min(fewest, one.landed);
      worst = Math.max(worst, one.longest);
    }
  }
  return { seconds, rooms: n, fewest, worst, wrongTotal: sum.wrong, overlapTotal: sum.overlap,
    ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / n])) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const web = process.argv[2] || fileURLToPath(new URL("../web", import.meta.url));
  console.log("Simulated critics, no model. Averages for one room, over 36 rooms at each speed.");
  console.log("seconds  landed (fewest)  wrongly late  came back  lost  disagreed  replied  longest quiet (worst)  calls");
  for (const s of SPEEDS) {
    const m = await measure(web, s);
    const f = (x, w = 6) => x.toFixed(1).padStart(w);
    console.log(`${String(s).padStart(7)}  ${f(m.landed)} (${m.fewest})      ${f(m.wrong, 8)}   ${f(m.late, 8)} ${f(m.lost)}     ${f(m.counters)}   ${f(m.replies)}         ${f(m.longest)} s (${m.worst.toFixed(0)})  ${f(m.calls)}`);
  }
}
