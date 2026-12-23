// Two brains with one shape. The script's brain says lines a person wrote.
// The live brain asks the local server, which runs the adapter command.

import { SEATS } from "./session.js";

// ---- the demo: written lines, no model

export class ScriptBrain {
  constructor(script) { this.script = script; this.byId = {}; }
  onWords() {}
  onQuestion(line, session) {
    if (line.entry?.counter) {
      session.offer(session.now, { kind: "counter", to: line.id, seat: line.entry.counter.seat, text: line.entry.counter.text });
    }
  }
  // Called by the scripted speaker when it reaches a phrase.
  cue(now, session, index) {
    for (const entry of this.script.questions.filter((q) => q.during === index)) {
      session.offer(now, { kind: "question", seat: entry.seat, text: entry.text, entry });
    }
  }
  async judge(note) { return note.line.entry.verdict; }
}

// ---- live: prepares questions while the speaker is still talking

const RIVAL = {
  NaySayer: "IrrationalOptimist", IrrationalOptimist: "NaySayer",
  FirstPrinciplesThinker: "Reckless", Reckless: "FirstPrinciplesThinker",
  Pragmatist: "SecondOrderThinker", SecondOrderThinker: "Pragmatist",
};

// A quick command is asked one critic at a time, several at once. A slow one gets
// one call for all six, because then six points arrive for one wait.
export class LiveBrain {
  constructor({ post, everyWords = 14, atOnce = 4, sayMs = 5000, slowMs = 12000, onTrouble = () => {} }) {
    Object.assign(this, { post, everyWords, atOnce, sayMs, slowMs, onTrouble });
    this.asked = 0;            // words heard when the last question was requested
    this.busy = new Map();     // seat -> when it was asked, or "all ..." for a call to all six
    this.slow = false;
    this.seconds = 0;          // how long the last reply took
    this.refused = 0;          // calls for all six that came to nothing
    this.failures = 0;
    this.turn = 0;
    this.counters = 0;
  }

  onWords(now, session) { this.#prepare(now, session); }

  tick(now, session) {
    const waited = Math.max(0, ...[...this.busy.values()].map((from) => now - from));
    if (waited > this.sayMs) this.#pace(waited, session);
    if (this.slow && session.floor.phase === "speaker") this.#prepare(now, session);
  }

  // Decide whom to ask, while the speaker goes on talking.
  #prepare(now, session) {
    const { floor } = session;
    const heard = floor.words;
    if (this.stopped || heard < 12) return;
    const waiting = floor.queue.filter((l) => l.kind === "question");
    if (this.slow && this.refused < 2) {
      // Two calls may overlap, so that the second one hears what the first one missed.
      const running = [...this.busy.keys()].filter((k) => k.startsWith("all"));
      if (running.length > 1 || (this.askedAll && heard - this.askedAll < this.everyWords)) return;
      this.askedAll = this.asked = heard;
      this.#react(now, session, SEATS.map((s) => s.seat).filter((s) => !session.conceded.has(s)), `all ${heard}`);
      return;
    }
    if (this.asked && heard - this.asked < this.everyWords) return;
    const recent = waiting.filter((l) => !floor.late(l));
    let more = !this.asked ? 1 : !waiting.length ? 2 : waiting.length < 3 || !recent.length ? 1 : 0;
    this.asked = heard;
    while (more > 0 && this.busy.size < this.atOnce) {
      const free = SEATS.map((s) => s.seat).filter((s) => !this.busy.has(s) && !session.conceded.has(s)
        && s !== floor.lastAsker && !recent.some((l) => l.seat === s));
      if (!free.length) return;
      this.turn += 1;
      const spoke = (s) => floor.lines[s] || 0;
      const rank = (s) => (SEATS.findIndex((x) => x.seat === s) + this.turn * 5) % SEATS.length;
      const seat = free.sort((a, b) => spoke(a) - spoke(b) || rank(a) - rank(b))[0];
      this.#react(now, session, [seat], seat);
      more -= 1;
    }
  }

  // Ask these critics for a point each. The points come back while the speaker goes
  // on, and the floor keeps each one for as long as its claim stands.
  async #react(now, session, seats, key) {
    if (!seats.length) return;
    const { floor } = session;
    const heardAt = floor.words;
    const waiting = floor.queue.filter((l) => l.kind === "question");
    this.busy.set(key, now);
    const reply = await this.#ask("/api/react", {
      seats, pitch: session.pitchText(),
      asked: session.notes.map((n) => ({ seat: n.seat, question: n.question, answer: n.answer })),
      waiting: waiting.map((l) => ({ seat: l.seat, line: l.text })),
    });
    this.busy.delete(key);
    if (reply) this.#pace(session.now - now, session);
    if (key.startsWith("all")) this.refused = reply ? 0 : this.refused + 1;
    if (!reply) return;
    // The critics have looked at the waiting points again, with everything said up to this call.
    waiting.forEach((line, i) => {
      if (reply.settled.includes(i + 1)) floor.withdraw(session.now, line.id);
      else line.heardAt = Math.max(line.heardAt, heardAt);
    });
    const counter = reply.counter;
    if (counter) this.ready = counter;
    for (const p of reply.points) {
      session.offer(session.now, { kind: "question", seat: p.seat, text: p.line, about: p.about, topic: p.topic, urgency: p.urgency, heardAt });
    }
    this.ready = null;
  }

  // Remember how long an answer takes, and say so when it is long.
  #pace(ms, session) {
    this.slow = ms > this.slowMs;
    const seconds = ms > this.sayMs ? Math.max(this.seconds, 5 * Math.round(ms / 5000)) : 0;
    if (seconds === this.seconds || this.failures) return;
    this.seconds = seconds;
    this.#sayPace();
  }

  #sayPace() { this.onTrouble(this.seconds ? { kind: "slow", seconds: this.seconds } : null); }

  // Every second question gets a rival who disagrees with it. A call for all six
  // brings its own.
  async onQuestion(line, session) {
    if (this.ready) {
      const { to, seat, line: text } = this.ready;
      if (to === line.seat && !session.conceded.has(seat)) session.offer(session.now, { kind: "counter", seat, text, to: line.id });
      return;
    }
    if (this.slow) return;
    this.counters += 1;
    const seat = RIVAL[line.seat];
    if (this.counters % 2 === 0 || session.conceded.has(seat) || this.stopped) return;
    const reply = await this.#ask("/api/counter", { seat, pitch: session.pitchText(), other: { seat: line.seat, line: line.text } });
    if (reply?.line) session.offer(session.now, { kind: "counter", seat, text: reply.line, to: line.id });
  }

  judge(note, session) {
    return this.#ask("/api/judge", { seat: note.seat, pitch: session.pitchText(), question: note.question, answer: note.answer });
  }

  async #ask(path, body) {
    const result = await this.post(path, body);
    if (result.ok) {
      if (this.failures) {
        this.failures = 0;
        this.#sayPace();
      }
      return result.data;
    }
    if (result.kind === "busy") return null;
    this.failures += 1;
    if (result.kind === "not_found" || this.failures >= 6) this.stopped = true;
    if (this.stopped || this.failures >= 2) this.onTrouble({ ...result, stopped: !!this.stopped });
    return null;
  }
}
