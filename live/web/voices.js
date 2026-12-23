// The browser's own voices, and the browser's own speech recognition.

const TONE = {
  speaker: { pitch: 1, rate: 1.02 },
  NaySayer: { pitch: 0.7, rate: 0.98 },
  FirstPrinciplesThinker: { pitch: 0.95, rate: 0.95 },
  IrrationalOptimist: { pitch: 1.35, rate: 1.08 },
  Pragmatist: { pitch: 1.1, rate: 1.05 },
  Reckless: { pitch: 1.2, rate: 1.22 },
  SecondOrderThinker: { pitch: 0.82, rate: 0.88 },
};

export class Voices {
  constructor() {
    this.synth = window.speechSynthesis || null;
    this.on = true;
    this.pool = [];
    const load = () => {
      // Only voices that live on this device. The others send the text away to be read.
      const all = this.synth?.getVoices() || [];
      const lang = "en";
      this.pool = all.filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang));
      this.cast = {};
      Object.keys(TONE).forEach((who, i) => { this.cast[who] = this.pool[i % (this.pool.length || 1)]; });
    };
    load();
    this.synth?.addEventListener?.("voiceschanged", load);
  }

  get available() { return !!this.synth && this.pool.length > 0; }

  say(text, who) {
    if (!this.on || !this.available) return null;
    const sound = { done: false };
    const line = new SpeechSynthesisUtterance(text);
    Object.assign(line, TONE[who]);
    line.voice = this.cast[who];
    line.lang = line.voice.lang;
    line.onend = line.onerror = () => { sound.done = true; };
    let started = false;
    line.onstart = () => { started = true; };
    // Some browsers accept a line and never speak it.
    setTimeout(() => { if (!started) sound.done = true; }, 1500);
    this.line = line;        // kept, or some browsers lose it before it ends
    this.synth.speak(line);
    return sound;
  }

  stop() { if (this.synth?.speaking || this.synth?.pending) this.synth.cancel(); }
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!Recognition;

// Turns speech into calls: onWords(text) for finished words, onSound() for any
// sound, onHearing(text) for words still being worked out, onFail(reason).
export class Microphone {
  constructor(calls) { this.calls = calls; this.wanted = false; }

  // The microphone is off while a critic speaks, or it would hear the critic.
  listen(on) {
    if (on === this.wanted) return;
    this.wanted = on;
    // A moment's grace, because a rival may come in straight after a question.
    if (on) return void setTimeout(() => { if (this.wanted && !this.session) this.#open(); }, 120);
    const last = this.half || "";
    this.half = "";
    this.session = null;
    try { this.recognition?.abort(); } catch { /* already closed */ }
    if (last) this.calls.onWords(last);
  }

  // Settle the words still being worked out, and go on listening.
  flush() {
    if (!this.wanted) return;
    this.listen(false);
    this.listen(true);
  }

  #open() {
    const session = {};
    this.session = session;
    this.half = "";
    const r = new Recognition();
    this.recognition = r;
    r.continuous = true;
    r.interimResults = true;
    r.lang = document.documentElement.lang || "en";
    const mine = () => this.session === session;
    r.onresult = (event) => {
      if (!mine()) return;
      let half = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const said = event.results[i][0].transcript;
        if (event.results[i].isFinal) { this.half = ""; this.calls.onWords(said); } else half += said;
        if (!mine()) return;
      }
      this.half = half.trim();
      this.calls.onSound();
      this.calls.onHearing(this.half);
    };
    r.onerror = (event) => {
      if (!mine() || event.error === "no-speech" || event.error === "aborted") return;
      this.session = null;
      this.wanted = false;
      this.calls.onFail(event.error);
    };
    r.onend = () => { if (mine() && this.wanted) setTimeout(() => mine() && this.#open(), 150); };
    try { r.start(); } catch { this.calls.onFail("start"); }
  }
}
