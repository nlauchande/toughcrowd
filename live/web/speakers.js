// Who does the talking: the demo's written speaker, and the timing of voices.
// The microphone lives in voices.js, because it needs a browser.

import { countWords } from "./floor.js";
import { aloud } from "./claims.js";

const WORDS_PER_SECOND = 2.7;
export const speakingMs = (text) => 350 + (countWords(text) / WORDS_PER_SECOND) * 1000;

// A voice that takes as long as speech does. `tts` adds sound when there is any:
//   tts.say(text, who) -> { done: boolean } or null, tts.stop()
export class TimedVoice {
  constructor(tts = null) { this.tts = tts; }
  say(line, now) {
    this.until = now + speakingMs(aloud(line));
    this.sound = this.tts?.say(aloud(line), line.seat) || null;
  }
  tick(now) { return now >= this.until && (!this.sound || this.sound.done); }
  stop() { this.tts?.stop(); this.sound = null; }
}

// Speaks a written pitch word by word at real speed, stops when a critic has the
// floor, and gives the written answer when it is asked for one.
export class ScriptedSpeaker {
  constructor(script, brain, { tts = null } = {}) {
    Object.assign(this, { script, brain, tts });
    this.index = -1;
    this.wait = 700;
  }

  tick(now, session) {
    const { floor } = session;
    if (this.last === undefined) this.last = now;
    const phase = floor.phase;
    if (phase !== this.phase) this.#enter(phase, now, session);
    if (phase === "critic") { this.resumeAt = now + 500; return; }
    if (now < (this.resumeAt || 0)) return;
    if (this.saying) return this.#carryOn(now, session);
    if (phase === "answer") return this.#answer(now, session);
    if (this.restUntil && now < this.restUntil) return;
    if (this.holding && !this.script.pitch[this.index + 1]?.hold) {
      this.holding = false;
      floor.hold(now, false);
      // Leave a real pause after the hold, so that the room can come in.
      this.restUntil = now + this.wait;
      return;
    }
    this.index += 1;
    const phrase = this.script.pitch[this.index];
    if (!phrase) return floor.finish(now);
    if (phrase.hold && !floor.held) { this.holding = true; floor.hold(now, true); }
    this.wait = phrase.pause ?? 350;
    this.#begin(now, phrase.text);
    this.brain.cue(now, session, this.index);
  }

  quiet(on) { if (on) this.tts?.stop(); }

  #enter(phase, now, session) {
    this.phase = phase;
    this.saying = null;      // a phrase is never cut: critics only start in a pause
    this.answered = false;
    if (phase === "speaker") this.restUntil = now + 1300;
  }

  #answer(now, session) {
    if (!this.answered) {
      this.answered = true;
      this.#begin(now, session.floor.question.entry.answer);
    }
  }

  #begin(now, text) {
    const words = text.split(" ");
    const each = 1000 / WORDS_PER_SECOND;
    this.saying = { words, next: 0, from: now, each, sound: this.tts?.say(text, "speaker") || null };
    this.#carryOn(now);
  }

  #carryOn(now, session) {
    const s = this.saying;
    if (!session) return;
    while (s.next < s.words.length && now >= s.from + s.next * s.each) {
      session.say(now, s.words[s.next]);
      s.next += 1;
      if (this.saying !== s) return;
    }
    session.floor.activity(now);
    const late = now > s.from + s.words.length * s.each * 2 + 4000;
    if (now >= s.from + s.words.length * s.each && (!s.sound || s.sound.done || late)) {
      this.saying = null;
      if (this.phase === "speaker") this.restUntil = now + this.wait;
    }
  }
}
