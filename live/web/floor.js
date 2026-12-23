// The floor manager: decides who may speak, and when. Ordinary code, no model.
//
// It knows nothing about the page, the microphone or the critics' words beyond
// their length. Time is passed in as `now` (milliseconds), so a test can run a
// ten-minute room in a few milliseconds.
//
// Phases:
//   speaker  the person pitching has the floor
//   critic   one critic is speaking
//   answer   the person is answering the last question, against a timer
//   ended    nobody speaks again

export const RULES = Object.freeze({
  pauseMs: 900,          // silence that counts as a natural pause
  openingMs: 6000,       // nobody interrupts before this
  openingWords: 20,      // or before this many words
  gapMs: 6500,           // speaker's guaranteed time between two questions
  gapWords: 8,           // and guaranteed words
  staleWords: 45,        // a question that names no claim is dropped this many words later
  staleMs: 25000,        // or when it has waited this long
  lateWords: 25,         // a claim made this long ago has to be brought up again by name
  replyStaleMs: 30000,   // a reply to an answer keeps a little longer
  maxLineWords: 18,      // longer lines are refused, not trimmed
  criticCapMs: 9000,     // a critic whose voice never reports back is stopped here
  answerMs: 25000,       // the rebuttal timer
  answerPauseMs: 1800,   // silence that ends an answer
  answerMinWords: 5,     // but only after a real answer
  perCritic: 3,          // lines one critic may open or join, replies aside
  maxQuestions: 8,       // questions in one room
  queueMax: 10,          // six questions, and room for the replies
  silenceMs: 60000,      // a room this quiet is over
  showMs: 8 * 60000,     // every room is over by now, whatever happens
});

const KINDS = new Set(["question", "counter", "reply"]);

export function countWords(text) {
  const found = String(text).trim().match(/\S+/g);
  return found ? found.length : 0;
}

export class Floor {
  // `gone` says why a claim no longer stands, or null. `unsure` says that the
  // speaker has come back to it since, so another point goes first. The floor itself doesn't read words.
  constructor({ emit = () => {}, rules = {}, gone = () => null, unsure = () => false } = {}) {
    this.rules = { ...RULES, ...rules };
    this.emit = emit;
    this.gone = gone;
    this.unsure = unsure;
    this.phase = "idle";
    this.words = 0;            // everything the speaker has said, answers included
    this.lastSound = 0;        // last time the speaker made a sound or typed a key
    this.held = false;
    this.queue = [];
    this.current = null;       // the line being spoken: { ...line, startedAt }
    this.question = null;      // the question waiting for an answer
    this.lastAsker = null;     // seat that asked the last question
    this.lastQuestion = null;  // id of that question
    this.lines = {};           // seat -> questions and counters spoken
    this.questions = 0;
    this.stoodDown = new Set();
  }

  start(now) {
    if (this.phase !== "idle") return;
    this.startedAt = now;
    this.lastSound = now;
    this.floorSince = now;     // when the speaker last got the floor
    this.floorWords = 0;       // words since then
    this.#go("speaker", now);
  }

  // ---- what the speaker does

  // The speaker said `count` words. Talking over a critic stops the critic.
  heard(now, count) {
    if (!this.live || count <= 0) return;
    if (this.phase === "critic") this.#cut(now, "talked over");
    this.words += count;
    this.lastSound = now;
    if (this.phase === "speaker") this.floorWords += count;
    if (this.phase === "answer") this.answerWords += count;
  }

  // A sound or a key press that is not words yet. It only postpones the pause.
  activity(now) {
    if (this.live) this.lastSound = now;
  }

  // Hold the floor: while held, no critic starts, and one who is speaking stops.
  hold(now, on) {
    if (!this.live || this.held === !!on) return;
    this.held = !!on;
    if (this.held && this.phase === "critic") this.#cut(now, "held");
    if (this.phase === "answer") {
      if (this.held) this.answerLeft = Math.max(0, this.answerBy - now);
      else this.answerBy = now + Math.max(5000, this.answerLeft);
    }
    this.lastSound = now;
    this.emit({ type: "hold", on: this.held, at: now });
  }

  // The speaker says the answer is finished.
  answered(now) {
    if (this.phase === "answer") this.#endAnswer(now, "done");
  }

  finish(now, reason = "finished") {
    if (!this.live) return;
    if (this.phase === "critic") {
      const cut = this.current;
      this.current = null;
      this.emit({ type: "cut", line: cut, why: "over", at: now });
    }
    if (this.phase === "answer") this.#endAnswer(now, "over");
    for (const line of this.queue.splice(0)) this.#drop(line, "over", now);
    this.#go("ended", now);
    this.emit({ type: "end", reason, at: now });
  }

  // ---- what the critics do

  // Offer a line. Nothing offered is owed a turn. Returns true if it is waiting.
  //   { id, seat, kind, text, heardAt, urgency, to, claim }
  // heardAt is how many of the speaker's words the critic had heard. claim is
  // where the speaker said what a question is about: { from, to } in words. A
  // question with a claim lasts as long as the claim does.
  offer(now, line) {
    const refuse = (why) => { this.#drop(line, why, now); return false; };
    if (!this.live) return refuse("over");
    if (!KINDS.has(line.kind) || !line.seat || !line.id) return refuse("not a line");
    const words = countWords(line.text);
    if (words === 0 || words > this.rules.maxLineWords) return refuse("too long");
    if (this.queue.some((l) => l.id === line.id) || this.current?.id === line.id) return refuse("twice");
    let older = null;          // this critic's waiting question, if the new one is about something newer
    if (line.kind !== "reply") {
      if (this.stoodDown.has(line.seat)) return refuse("stood down");
      const mine = this.queue.find((l) => l.seat === line.seat && l.kind === line.kind);
      if (mine && !(line.claim?.to > (mine.claim?.to ?? Infinity))) return refuse("already waiting");
      older = mine;
    }
    if (line.kind === "counter") {
      const target = this.#find(line.to);
      if (!target || target.kind !== "question" || target.seat === line.seat) return refuse("nothing to counter");
    }
    const waiting = { urgency: 1, heardAt: this.words, ...line, offeredAt: now };
    const why = this.#stale(waiting, now);
    if (why) return refuse(why);
    if (older) this.withdraw(now, older.id, "newer");
    if (this.queue.length >= this.rules.queueMax) return refuse("full");
    this.queue.push(waiting);
    this.emit({ type: "hand", line: waiting, at: now });
    return true;
  }

  // The critic's voice has finished.
  spoken(now, id) {
    if (this.phase !== "critic" || this.current?.id !== id) return;
    const line = this.current;
    this.current = null;
    this.emit({ type: "finished", line, at: now });
    this.#afterLine(line, now);
  }

  // A waiting line is let go.
  withdraw(now, id, why = "settled") {
    const line = this.queue.find((l) => l.id === id);
    if (!line) return;
    this.queue = this.queue.filter((l) => l !== line);
    this.#drop(line, why, now);
  }

  // Is this question about something said a while ago?
  late(line) { return !!line.claim && this.words - line.claim.to > this.rules.lateWords; }

  // This critic is satisfied and asks nothing more.
  standDown(now, seat) {
    this.stoodDown.add(seat);
    this.queue = this.queue.filter((l) => {
      if (l.seat !== seat || l.kind === "reply") return true;
      this.#drop(l, "stood down", now);
      return false;
    });
  }

  // ---- the clock

  tick(now) {
    if (!this.live) return;
    const r = this.rules;
    if (now - this.startedAt >= r.showMs) return this.finish(now, "time");
    this.queue = this.queue.filter((l) => {
      const why = this.#stale(l, now);
      if (why) this.#drop(l, why, now);
      return !why;
    });
    if (this.phase === "critic") {
      if (now - this.current.startedAt >= r.criticCapMs) this.spoken(now, this.current.id);
      return;
    }
    if (this.phase === "answer") {
      if (this.held) return;
      const quiet = now - this.lastSound;
      if (now >= this.answerBy) this.#endAnswer(now, "time");
      else if (this.answerWords >= r.answerMinWords && quiet >= r.answerPauseMs) this.#endAnswer(now, "pause");
      return;
    }
    if (this.held) return;
    const quiet = now - this.lastSound;
    if (quiet >= r.silenceMs) return this.finish(now, "silence");
    if (quiet < r.pauseMs) return;
    const next = this.#next(now);
    if (next) this.#speak(next, now);
  }

  // Milliseconds left on the rebuttal timer, or null.
  answerRemaining(now) {
    if (this.phase !== "answer") return null;
    return this.held ? this.answerLeft : Math.max(0, this.answerBy - now);
  }

  get live() { return this.phase !== "idle" && this.phase !== "ended"; }

  // ---- inside

  #go(phase, now) {
    this.phase = phase;
    this.emit({ type: "phase", phase, at: now });
  }

  #find(id) {
    return this.current?.id === id ? this.current : this.queue.find((l) => l.id === id);
  }

  #drop(line, why, now) {
    this.emit({ type: "drop", line, why, at: now });
  }

  // Why a waiting line no longer fits, or null.
  #stale(line, now) {
    const r = this.rules;
    if (line.kind === "counter") return this.#find(line.to) ? null : "stale";
    // A reply to the answer before last would sound like a reply to the last one.
    if (line.kind === "reply" && line.to && line.to !== this.lastQuestion) return "stale";
    if (line.kind === "reply") return now - line.offeredAt >= r.replyStaleMs ? "stale" : null;
    if (line.claim) return this.gone(line);
    if (this.words - line.heardAt > r.staleWords) return "stale";
    if (now - line.offeredAt >= r.staleMs) return "stale";
    return null;
  }

  // The line that may be spoken at this pause, or null.
  #next(now) {
    const r = this.rules;
    const reply = this.queue.find((l) => l.kind === "reply");
    if (reply) return reply;
    if (now - this.startedAt < r.openingMs || this.words < r.openingWords) return null;
    if (this.questions >= r.maxQuestions) return null;
    if (this.questions > 0 && (now - this.floorSince < r.gapMs || this.floorWords < r.gapWords)) return null;
    const count = (seat) => this.lines[seat] || 0;
    const doubt = (l) => this.late(l) && this.unsure(l);
    return this.queue
      .filter((l) => l.kind === "question" && l.seat !== this.lastAsker && count(l.seat) < r.perCritic)
      .sort((a, b) => doubt(a) - doubt(b) || count(a.seat) - count(b.seat) || this.late(a) - this.late(b) || b.urgency - a.urgency || a.offeredAt - b.offeredAt)[0] || null;
  }

  #speak(line, now) {
    this.queue = this.queue.filter((l) => l !== line);
    this.current = { ...line, startedAt: now };
    if (line.kind !== "reply") this.lines[line.seat] = (this.lines[line.seat] || 0) + 1;
    if (line.kind === "question") {
      this.questions += 1;
      this.lastAsker = line.seat;
      this.lastQuestion = line.id;
    }
    if (this.phase !== "critic") this.#go("critic", now);
    this.emit({ type: "speak", line: this.current, at: now });
  }

  #afterLine(line, now) {
    if (line.kind === "question") {
      this.question = line;
      const r = this.rules;
      const counter = this.queue.find((l) => l.kind === "counter" && l.to === line.id && (this.lines[l.seat] || 0) < r.perCritic);
      this.#dropCounters(line.id, counter, now);
      if (counter) return this.#speak(counter, now);
      return this.#beginAnswer(now);
    }
    if (line.kind === "counter") return this.#beginAnswer(now);
    // A reply uses up no floor time, so the speaker's guaranteed gap waits for it.
    this.floorSince += now - line.startedAt;
    this.lastSound = now;
    this.#go("speaker", now);
  }

  #dropCounters(id, keep, now) {
    this.queue = this.queue.filter((l) => {
      if (l.kind !== "counter" || l.to !== id || l === keep) return true;
      this.#drop(l, "stale", now);
      return false;
    });
  }

  #beginAnswer(now) {
    this.answerWords = 0;
    this.answerBy = now + this.rules.answerMs;
    this.answerLeft = this.rules.answerMs;
    this.lastSound = now;
    this.#go("answer", now);
    this.emit({ type: "answer", question: this.question, ms: this.rules.answerMs, at: now });
  }

  #endAnswer(now, how) {
    const question = this.question;
    this.question = null;
    this.emit({ type: "answered", question, how, words: this.answerWords, at: now });
    this.#giveBack(now);
  }

  #giveBack(now) {
    this.floorSince = now;
    this.floorWords = 0;
    this.lastSound = now;
    this.#go("speaker", now);
  }

  // Stop the critic who is speaking. A question that was talked over still
  // stands, because the speaker has started to answer it. One stopped by a
  // hold is let go.
  #cut(now, why) {
    const line = this.current;
    this.current = null;
    this.emit({ type: "cut", line, why, at: now });
    this.#dropCounters(line.kind === "counter" ? line.to : line.id, null, now);
    if (why === "talked over" && line.kind === "question") this.question = line;
    if (why === "talked over" && line.kind !== "reply" && this.question) return this.#beginAnswer(now);
    this.question = null;
    this.#giveBack(now);
  }
}
