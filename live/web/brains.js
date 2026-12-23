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

export class LiveBrain {
  constructor({ post, everyWords = 14, atOnce = 3, onTrouble = () => {} }) {
    Object.assign(this, { post, everyWords, atOnce, onTrouble });
    this.asked = 0;            // words heard when the last question was requested
    this.busy = new Set();
    this.failures = 0;
    this.turn = 0;
    this.counters = 0;
  }

  onWords(now, session) {
    const heard = session.floor.words;
    if (heard < 12 || (this.asked && heard - this.asked < this.everyWords)) return;
    this.asked = heard;
    this.#prepare(session);
    if (session.floor.queue.length === 0) this.#prepare(session);
  }

  // Ask one more critic. The line comes back while the speaker goes on, and the
  // floor drops it if the pitch has moved on by then.
  async #prepare(session) {
    const { floor } = session;
    if (this.stopped || this.busy.size >= this.atOnce || floor.queue.length >= 3) return;
    const free = SEATS.map((s) => s.seat).filter((s) => !this.busy.has(s) && !session.conceded.has(s)
      && s !== floor.lastAsker && !floor.queue.some((l) => l.seat === s));
    if (!free.length) return;
    this.turn += 1;
    const spoke = (s) => floor.lines[s] || 0;
    const rank = (s) => (SEATS.findIndex((x) => x.seat === s) + this.turn * 5) % SEATS.length;
    const seat = free.sort((a, b) => spoke(a) - spoke(b) || rank(a) - rank(b))[0];
    const heardAt = floor.words;
    this.busy.add(seat);
    const reply = await this.#ask("/api/react", {
      seat, pitch: session.pitchText(), asked: session.notes.map((n) => ({ seat: n.seat, question: n.question, answer: n.answer })),
    });
    this.busy.delete(seat);
    if (reply?.line) session.offer(session.now, { kind: "question", seat, text: reply.line, urgency: reply.urgency, heardAt });
  }

  // Every second question gets a rival who disagrees with it.
  async onQuestion(line, session) {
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
      this.failures = 0;
      this.onTrouble(null);
      return result.data;
    }
    if (result.kind === "busy") return null;
    this.failures += 1;
    if (result.kind === "not_found" || this.failures >= 6) this.stopped = true;
    if (this.stopped || this.failures >= 2) this.onTrouble({ ...result, stopped: !!this.stopped });
    return null;
  }
}
