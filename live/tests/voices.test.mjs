// The microphone and the voices, against stand-ins for the browser's own.
import test from "node:test";
import assert from "node:assert/strict";

const opened = [];
class FakeRecognition {
  constructor() { opened.push(this); }
  start() { this.running = true; }
  abort() { this.running = false; this.onend?.(); }
  hear(text, isFinal) { this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] }); }
}
class FakeUtterance { constructor(text) { this.text = text; } }
const synth = {
  spoken: [], voices: [], speaking: false,
  getVoices() { return this.voices; }, addEventListener(_, f) { this.changed = f; },
  speak(u) { this.spoken.push(u); }, cancel() { this.cancelled = true; },
};
globalThis.window = { webkitSpeechRecognition: FakeRecognition, speechSynthesis: synth };
globalThis.document = { documentElement: { lang: "en" } };
globalThis.SpeechSynthesisUtterance = FakeUtterance;
const { Microphone, Voices, canListen } = await import("../web/voices.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ear = () => {
  const got = { words: [], failed: [] };
  got.mic = new Microphone({ onWords: (w) => got.words.push(w), onSound() {}, onHearing() {}, onFail: (r) => got.failed.push(r) });
  return got;
};

test("the microphone closes for a critic, keeps the half-heard words and ignores what comes late", async () => {
  assert.ok(canListen);
  const { mic, words } = ear();
  mic.listen(true); await wait(150);
  const first = opened.at(-1);
  first.hear("we rent umbrellas", true);
  first.hear("at every bus", false);
  mic.listen(false);
  assert.equal(first.running, false);
  assert.deepEqual(words, ["we rent umbrellas", "at every bus"]);
  first.hear("Who pays for this?", true);     // the critic's own voice
  assert.equal(words.length, 2);
  mic.listen(true); await wait(150);
  assert.notEqual(opened.at(-1), first);
  mic.listen(false);
});

test("a rival who follows at once doesn't open the microphone in between", async () => {
  const { mic } = ear();
  const before = opened.length;
  mic.listen(true); mic.listen(false); await wait(150);
  assert.equal(opened.length, before);
});

test("listening starts again when the browser stops by itself, and a refusal is passed on", async () => {
  const { mic, failed } = ear();
  mic.listen(true); await wait(150);
  const first = opened.at(-1);
  first.onend(); await wait(200);
  const second = opened.at(-1);
  assert.notEqual(second, first);
  second.onerror({ error: "no-speech" });
  assert.deepEqual(failed, []);
  second.onerror({ error: "not-allowed" });
  assert.deepEqual(failed, ["not-allowed"]);
});

test("only voices on this device are used, and one that never starts doesn't stall the room", async () => {
  const voices = new Voices();
  synth.voices = [{ name: "far", lang: "en-US", localService: false }];
  synth.changed();
  assert.equal(voices.available, false);
  assert.equal(voices.say("Hello.", "NaySayer"), null);
  synth.voices.push({ name: "near", lang: "en-GB", localService: true });
  synth.changed();
  const sound = voices.say("Hello.", "NaySayer");
  assert.equal(synth.spoken.at(-1).voice.name, "near");
  assert.equal(sound.done, false);
  await wait(1600);
  assert.equal(sound.done, true);
});
