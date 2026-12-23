// One evening in the room: joins the floor manager, a speaker, a voice and a
// brain, and keeps the notes the verdict is built from. No page code here.
//
//   speaker  tick(now, session): makes session.say(...) calls, or none if a person drives it
//   voice    say(line, now), tick(now) -> true when the line has been said, stop()
//   brain    onWords(now, session), onQuestion(line, session), judge(note, session) -> promise

import { Floor, countWords } from "./floor.js";

export const SEATS = [
  { seat: "NaySayer", letter: "N", short: "NaySayer", asks: "Why did it fail?", mood: 1 },
  { seat: "FirstPrinciplesThinker", letter: "F", short: "First principles", asks: "What must be true?", mood: 1 },
  { seat: "IrrationalOptimist", letter: "O", short: "Optimist", asks: "What if it goes ten times better?", mood: 3 },
  { seat: "Pragmatist", letter: "P", short: "Pragmatist", asks: "What is the smallest real test?", mood: 2 },
  { seat: "Reckless", letter: "R", short: "Reckless", asks: "What ships in 48 hours?", mood: 2 },
  { seat: "SecondOrderThinker", letter: "S", short: "Second order", asks: "And then what?", mood: 1 },
];
export const MOODS = ["Cold", "Doubtful", "Listening", "Warming", "Won over"];
export const SEAT = Object.fromEntries(SEATS.map((s) => [s.seat, s]));

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export class Session {
  constructor({ speaker = null, voice, brain, rules = {}, onEvent = () => {} }) {
    this.speaker = speaker;
    this.voice = voice;
    this.brain = brain;
    this.onEvent = onEvent;
    this.moods = Object.fromEntries(SEATS.map((s) => [s.seat, s.mood]));
    this.conceded = new Set();
    this.pitch = [];        // the speaker's words outside answers, one string per stretch
    this.notes = [];        // every question that got the floor, with its answer
    this.moves = [];        // every change of mood and what caused it
    this.dropped = [];      // lines that never got the floor
    this.judging = 0;
    this.floor = new Floor({ rules, emit: (e) => this.#onFloor(e) });
    this.serial = 0;
  }

  start(now) {
    this.now = now;
    this.startedAt = now;
    this.floor.start(now);
  }

  tick(now) {
    this.now = now;
    if (this.floor.phase === "critic" && this.voice.tick(now)) this.floor.spoken(now, this.floor.current.id);
    if (this.floor.live) this.speaker?.tick(now, this);
    this.floor.tick(now);
  }

  // Words the speaker has finished saying or typing.
  say(now, text) {
    const clean = String(text).replace(/\s+/g, " ").trim();
    if (!clean || !this.floor.live) return;
    this.floor.heard(now, countWords(clean));
    if (this.floor.phase === "answer") {
      const note = this.notes.at(-1);
      note.answer = note.answer ? `${note.answer} ${clean}` : clean;
    } else {
      if (this.newStretch || !this.pitch.length) this.pitch.push(clean);
      else this.pitch[this.pitch.length - 1] += ` ${clean}`;
      this.newStretch = false;
    }
    this.onEvent({ type: "words", text: clean, at: now });
    if (this.floor.phase === "speaker") this.brain.onWords(now, this);
  }

  // Words said just before a critic came in, but written down just after. They
  // belong to the pitch and are not a reason to stop the critic.
  late(text) {
    const clean = String(text).replace(/\s+/g, " ").trim();
    if (!clean) return;
    this.floor.words += countWords(clean);
    if (this.pitch.length) this.pitch[this.pitch.length - 1] += ` ${clean}`;
    else this.pitch.push(clean);
    this.onEvent({ type: "words", text: clean, at: this.now });
  }

  // A critic's line, from a script or from a model. The floor decides its fate.
  offer(now, line) {
    this.serial += 1;
    const full = { id: `${line.kind}-${this.serial}`, ...line };
    return this.floor.offer(now, full) ? full : null;
  }

  // The exchanges that ran their course. A question let go by a hold is not one.
  exchanges() {
    return this.notes.filter((n) => n.done).map((n) => ({
      seat: n.seat, question: n.question, counter: n.counter, answer: n.answer,
      reply: n.reply, move: n.move, conceded: !!n.conceded,
    }));
  }

  pitchText() { return this.pitch.join("\n\n"); }

  // ---- inside

  #onFloor(e) {
    if (e.type === "speak") {
      const { seat, kind, text } = e.line;
      if (kind === "question") {
        this.notes.push({ seat, question: text, line: e.line, answer: "", counter: null, move: null, reply: "" });
        this.newStretch = true;
      }
      if (kind === "counter") this.notes.at(-1).counter = { seat, text };
      if (kind === "reply") e.line.note.reply = text;
      this.speaker?.quiet?.(true);
      this.voice.say(e.line, e.at);
    }
    // "finished" too: a slow voice may still be talking when the floor moves on without it.
    if (["finished", "cut", "end"].includes(e.type)) this.voice.stop();
    if (e.type === "finished" || e.type === "cut") this.speaker?.quiet?.(false);
    if (e.type === "hand" && e.line.kind === "question") this.brain.onQuestion(e.line, this);
    if (e.type === "drop") this.dropped.push({ seat: e.line.seat, text: e.line.text, why: e.why });
    this.onEvent(e);
    if (e.type === "answered") {
      this.notes.at(-1).done = true;
      this.#weigh(this.notes.at(-1));
    }
  }

  async #weigh(note) {
    if (!note.answer) {
      // Silence is an answer too. That much needs no model.
      return this.#move(note, { move: -1, concede: false, line: "" });
    }
    this.judging += 1;
    this.onEvent({ type: "weighing", seat: note.seat, on: true });
    let result = null;
    try { result = await this.brain.judge(note, this); } catch { result = null; }
    this.judging -= 1;
    this.onEvent({ type: "weighing", seat: note.seat, on: false });
    if (result) this.#move(note, result);
  }

  // One answer moves one critic by one step. A critic who concedes ends at
  // least at Warming and asks nothing more.
  #move(note, { move, concede, line }) {
    const { seat } = note;
    const from = this.moods[seat];
    const step = concede ? 1 : clamp(Math.trunc(Number(move) || 0), -1, 1);
    const to = concede ? clamp(Math.max(from + step, 3), 0, 4) : clamp(from + step, 0, 4);
    this.moods[seat] = to;
    note.move = to - from;
    note.conceded = !!concede;
    this.moves.push({ seat, from, to, question: note.question, answer: note.answer, conceded: !!concede });
    if (concede) {
      this.conceded.add(seat);
      this.floor.standDown(this.now, seat);
    }
    this.onEvent({ type: "mood", seat, from, to, concede: !!concede });
    if (line) this.offer(this.now, { seat, kind: "reply", text: line, note, to: note.line.id });
  }
}

// What changed their mind, one entry per critic who ended somewhere new.
export function mindChanges(session) {
  return SEATS.map(({ seat, mood }) => {
    const mine = session.moves.filter((m) => m.seat === seat);
    const end = session.moods[seat];
    if (!mine.length || end === mood) return null;
    const cause = mine.filter((m) => Math.sign(m.to - m.from) === Math.sign(end - mood)).at(-1);
    return { seat, from: mood, to: end, question: cause.question, answer: cause.answer, conceded: session.conceded.has(seat) };
  }).filter(Boolean);
}
