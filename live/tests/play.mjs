// Runs the demo on a pretend clock. Used by demo.test.mjs, and by hand:
//   node live/tests/play.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Session } from "../web/session.js";
import { ScriptBrain } from "../web/brains.js";
import { ScriptedSpeaker, TimedVoice } from "../web/speakers.js";

export const script = JSON.parse(readFileSync(new URL("../web/demo.json", import.meta.url)));

export async function play({ at = () => {}, step = 50, limit = 600000 } = {}) {
  const events = [];
  const brain = new ScriptBrain(script);
  const session = new Session({
    brain, voice: new TimedVoice(), speaker: new ScriptedSpeaker(script, brain),
    onEvent: (e) => events.push({ ...e, t: session?.now }),
  });
  session.start(0);
  let now = 0;
  while (session.floor.phase !== "ended" && now < limit) {
    now += step;
    at(now, session);
    session.tick(now);
    await null; await null; await null;   // let judgements settle
  }
  return { session, events, ms: now };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { events, ms, session } = await play();
  const clock = (t) => `${Math.floor(t / 60000)}:${String(Math.floor(t / 1000) % 60).padStart(2, "0")}`;
  let said = "";
  const flush = (t) => { if (said) console.log(clock(t), "YOU ", said); said = ""; };
  for (const e of events) {
    if (e.type === "words") { said += ` ${e.text}`; continue; }
    if (e.type === "speak") { flush(e.at); console.log(clock(e.at), e.line.kind.toUpperCase(), e.line.seat, "|", e.line.text); }
    if (e.type === "drop") console.log(clock(e.at), "DROPPED", e.line.seat, "|", e.why);
    if (e.type === "mood") console.log(clock(session.now), "MOOD", e.seat, e.from, "->", e.to, e.concede ? "concedes" : "");
    if (e.type === "answered") { flush(e.at); console.log(clock(e.at), "ANSWER ENDS", e.how); }
    if (e.type === "hold") { flush(e.at); console.log(clock(e.at), e.on ? "HOLD" : "LET GO"); }
    if (e.type === "end") { flush(e.at); console.log(clock(e.at), "END", e.reason); }
  }
  console.log("length", clock(ms), "pitch words", session.pitchText().split(/\s+/).length);
}
