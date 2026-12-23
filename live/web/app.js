// The page: draws the room, wires the buttons and shows the verdict.

import { Session, SEATS, SEAT, MOODS, mindChanges } from "./session.js";
import { ScriptBrain, LiveBrain } from "./brains.js";
import { ScriptedSpeaker, TimedVoice } from "./speakers.js";
import { Voices, Microphone, canListen } from "./voices.js";
import { figure } from "./figures.js";
import { aloud } from "./claims.js";

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
};
const minutes = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const isoDay = (days = 0) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const longDay = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); };

const voices = new Voices();
let show = null;       // { session, mode: "demo" | "speak" | "type", script, mic, timer, title }
let status = { adapter: "", found: false };

// ---------------------------------------------------------------- the room

const people = {};
for (const s of SEATS) {
  const box = el("figure", { class: "critic", "data-seat": s.seat, "data-mood": String(s.mood) });
  const art = el("div", { class: "art" });
  art.innerHTML = figure(s.seat);       // our own drawing, no outside text
  const mood = el("span", { class: "mood", text: MOODS[s.mood] });
  const name = el("figcaption", {}, el("b", { text: s.short }), mood);
  box.append(el("div", { class: "beam" }), art, name);
  $("room").append(box);
  people[s.seat] = { box, mood };
}

function setMood(seat, mood, note) {
  const p = people[seat];
  p.box.dataset.mood = String(mood);
  p.mood.textContent = note || MOODS[mood];
}

function resetRoom() {
  for (const s of SEATS) {
    people[s.seat].box.className = "critic";
    setMood(s.seat, s.mood);
  }
  look(null);
}

// Everyone looks at whoever is speaking: at you, or along the row at a critic.
function look(seat) {
  const at = seat ? people[seat].box.getBoundingClientRect() : null;
  for (const s of SEATS) {
    const mine = people[s.seat].box.getBoundingClientRect();
    const dx = at && s.seat !== seat ? Math.sign(Math.round((at.left - mine.left) / 20)) : 0;
    const dy = at && s.seat !== seat ? Math.sign(Math.round((at.top - mine.top) / 40)) : 0.4;
    people[s.seat].box.style.setProperty("--look-x", dx);
    people[s.seat].box.style.setProperty("--look-y", dy);
  }
}

// ---------------------------------------------------------------- what is being said

let captionWords = [];
function caption(text) {
  if (text !== null) captionWords.push(...text.split(" "));
  else captionWords = [];
  const keep = captionWords.slice(window.innerWidth > 760 ? -20 : window.innerHeight > 720 ? -13 : -9);
  const box = $("caption");
  box.replaceChildren(...keep.map((w, i) => el("span", { class: i > keep.length - 5 ? "now" : "", text: `${w} ` })));
}

function hush(text) { $("hush").textContent = text; }

function showLine(line, to) {
  $("said").hidden = false;
  $("said").className = `said ${line.kind}`;
  $("said").dataset.seat = line.seat;
  $("who").textContent = to ? `${SEAT[line.seat].short}, to ${SEAT[to].short}` : SEAT[line.seat].short;
  $("words").textContent = aloud(line);
  const box = people[line.seat].box.getBoundingClientRect();
  // offsetWidth, because the entrance animation scales the box
  const said = $("said");
  const left = $("line").getBoundingClientRect().left + said.offsetLeft - $("line").offsetLeft;
  const tip = box.left + box.width / 2 - left;
  said.style.setProperty("--tip", `${Math.min(said.offsetWidth - 22, Math.max(22, tip))}px`);
}
function clearLine() { $("said").hidden = true; }

function draw(e) {
  const { session } = show;
  if (e.type === "words") caption(e.text);
  if (e.type === "hand" && e.line.kind === "question") people[e.line.seat].box.classList.add("hand-up");
  if (e.type === "drop") people[e.line.seat].box.classList.remove("hand-up");
  if (e.type === "speak") {
    const { line } = e;
    for (const s of SEATS) people[s.seat].box.classList.toggle("speaking", s.seat === line.seat);
    people[line.seat].box.classList.remove("hand-up");
    document.body.classList.add("cut-in");
    look(line.seat);
    showLine(line, line.kind === "counter" ? session.floor.question?.seat : null);
    hush("");
  }
  if (e.type === "finished" || e.type === "cut") {
    people[e.line.seat].box.classList.remove("speaking");
    look(null);
    if (e.type === "cut") clearLine();
  }
  if (e.type === "phase") {
    document.body.dataset.phase = e.phase;
    if (e.phase !== "critic") document.body.classList.remove("cut-in");
    $("done").disabled = e.phase !== "answer";
    $("fuse").hidden = e.phase !== "answer";
    if (e.phase === "speaker" && session.floor.questions) {
      setTimeout(() => { if (session.floor.phase === "speaker") clearLine(); }, session.floor.lastSound && $("said").classList.contains("reply") ? 900 : 0);
    }
  }
  if (e.type === "answer") {
    const { question } = e;
    showLine(question);
    $("said").classList.add("asked");
    caption(null);
    hush("");
  }
  if (e.type === "answered") { caption(null); }
  if (e.type === "weighing") people[e.seat].box.classList.toggle("weighing", e.on);
  if (e.type === "mood") {
    const { box } = people[e.seat];
    setMood(e.seat, e.to, e.concede ? "Satisfied" : null);
    box.classList.remove("up", "down");
    void box.offsetWidth;                // restart the little move
    if (e.to !== e.from) box.classList.add(e.to > e.from ? "up" : "down");
    if (e.concede) box.classList.add("satisfied");
  }
  if (e.type === "hold") {
    document.body.classList.toggle("held", e.on);
    $("hold").setAttribute("aria-pressed", String(e.on));
    $("hold").textContent = e.on ? "Let them in" : "Hold the floor";
    hush(e.on ? "You have the floor. Nobody cuts in." : "");
  }
  if (e.type === "end") onEnd(e.reason);
}

function go(screen) {
  document.body.dataset.screen = screen;
  const on = (id, yes) => { $(id).hidden = !yes; };
  on("title", screen === "opening" || screen === "setup");
  on("doors", screen === "opening");
  on("setup", screen === "setup");
  on("room", screen !== "check");
  on("line", screen === "live");
  on("stage", screen === "live");
  on("check", screen === "check");
  on("waiting", screen === "waiting");
  on("verdict", screen === "verdict");
  on("clock", screen === "live");
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- starting

function start(mode, { script = null, title = "" } = {}) {
  resetRoom();
  clearLine();
  caption(null);
  trouble(null);
  document.body.classList.remove("held", "cut-in");
  $("hold").textContent = "Hold the floor";
  $("hold").setAttribute("aria-pressed", "false");
  show = { mode, script, title, answers: {}, spoken: mode === "speak" };
  $("badge").hidden = false;
  $("badge").textContent = mode === "demo" ? script.label : `critics: ${status.adapter}`;
  $("typing").hidden = mode !== "type";
  $("finish").textContent = mode === "demo" ? "Skip to the verdict" : "That's my pitch";
  go("live");
  hush(mode === "demo" ? "" : mode === "speak" ? "The room is quiet. Go on." : "The room is quiet. Type your first sentence.");

  const voice = new TimedVoice(voices);
  // A slow critic can still answer after you left. That belongs to the old pitch and not to this one.
  const mine = show;
  const onEvent = (e) => { if (show === mine) draw(e); };
  const onTrouble = (problem) => { if (show === mine) trouble(problem); };
  if (mode === "demo") {
    const brain = new ScriptBrain(script);
    show.session = new Session({ brain, voice, speaker: new ScriptedSpeaker(script, brain, { tts: voices }), onEvent });
  } else {
    const rules = mode === "type"
      ? { answerMs: 75000, answerPauseMs: 2500, staleMs: 60000, staleWords: 60, silenceMs: 180000, showMs: 15 * 60000 }
      : { staleWords: 60, staleMs: 30000, silenceMs: 90000 };
    const speaker = mode === "speak" ? { tick() {}, quiet: (on) => show.mic?.listen(!on) } : null;
    show.session = new Session({ brain: new LiveBrain({ post, onTrouble }), voice, speaker, rules, onEvent });
    if (mode === "speak") openMic();
  }
  show.session.start(performance.now());
  show.timer = setInterval(beat, 60);
  if (mode === "type") $("typed").focus();
}

function openMic() {
  const { session } = show;
  show.mic = new Microphone({
    onWords: (text) => (session.floor.phase === "critic" ? session.late(text) : session.say(performance.now(), text)),
    onSound: () => session.floor.activity(performance.now()),
    onHearing: (text) => { $("caption").dataset.hearing = text; },
    onFail: (reason) => {
      show.mic = null;
      show.mode = "type";
      $("typing").hidden = false;
      hush(reason === "not-allowed" ? "The browser wasn't allowed to use the microphone. Type instead." : "Listening stopped. Type the rest.");
    },
  });
  show.mic.listen(true);
}

function beat() {
  const now = performance.now();
  const { session } = show;
  session.tick(now);
  $("clock").textContent = minutes(now - session.startedAt);
  const left = session.floor.answerRemaining(now);
  if (left !== null) {
    $("burn").style.setProperty("--left", String(left / session.floor.rules.answerMs));
    $("left").textContent = session.floor.held ? "Timer stopped" : `${Math.ceil(left / 1000)} seconds to answer`;
    $("fuse").classList.toggle("short", left < 6000);
  }
}

function stopShow() {
  clearInterval(show?.timer);
  show?.mic?.listen(false);
  if (show) show.mic = null;
  voices.stop();
}

// ---------------------------------------------------------------- ending

function onEnd(reason) {
  setTimeout(() => {
    stopShow();
    if (show.mode === "demo") return demoVerdict();
    const pitch = show.session.pitchText();
    if (pitch.split(/\s+/).length < 8) {
      go("opening");
      return void ($("own-note").textContent = "That was too short to score. Try again with a few sentences.");
    }
    $("heard").value = pitch;
    go("check");
    if (reason === "time") $("check").querySelector("p").textContent = "Time's up. Fix anything that was misheard. The critics score these words.";
  }, 700);
}

function slips(states) {
  $("slips").replaceChildren(...SEATS.map(({ seat, short }) => el("li", { "data-seat": seat, class: states[seat].kind },
    el("b", { text: short }), el("span", { text: states[seat].text }))));
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function demoVerdict() {
  const { script, session } = show;
  go("waiting");
  $("again-row").hidden = true;
  $("waiting-title").textContent = "The panel is writing its scores";
  const states = Object.fromEntries(SEATS.map((s) => [s.seat, { kind: "wait", text: "writing" }]));
  slips(states);
  for (const { seat } of SEATS) { await pause(260); states[seat] = { kind: "in", text: "score in" }; slips(states); }
  await pause(400);
  const reviews = script.reviews.map((r) => (r.predictions
    ? { ...r, predictions: r.predictions.map((p) => ({ by: isoDay(p.in_days), observable: p.observable })) } : r));
  const due = isoDay(script.decision.test.in_days);
  const { action, pass_line } = script.decision.test;
  const decision = { ...script.decision, sentence: script.decision.sentence.replace("{due}", longDay(due)), test: { action, pass_line, due } };
  // Skipped early? The written scores belong to the whole pitch, so the record gets all of it.
  if (session.pitch.join(" ").split(" ").length < script.pitch.map((p) => p.text).join(" ").split(" ").length) show.skipped = true;
  verdict({ reviews, decision, pitch: script.pitch.map((p) => p.text).join(" "), title: script.title });
}

// A model can take minutes. Say so, or the page looks stuck.
async function explained(work) {
  const title = $("waiting-title");
  const said = title.textContent;
  const slow = setTimeout(() => { if (title.textContent === said) title.textContent = `${said}. It's slow tonight. A critic who takes too long is given up on, so this ends by itself.`; }, 15000);
  try { return await work; } finally { clearTimeout(slow); }
}

async function askScores() {
  const { session, answers } = show;
  show.pitch = $("heard").value.trim();
  if (!show.pitch) return;
  if (show.scored !== show.pitch) { show.answers = {}; show.scored = show.pitch; }
  go("waiting");
  $("again-row").hidden = true;
  $("waiting-title").textContent = "The panel is writing its scores";
  const got = show.answers || answers;
  const states = Object.fromEntries(SEATS.map(({ seat }) => [seat, got[seat] ? { kind: "in", text: "score in" } : { kind: "wait", text: "writing" }]));
  slips(states);
  await explained(Promise.all(SEATS.filter(({ seat }) => !got[seat]).map(async ({ seat }) => {
    const r = await post("/api/score", { seat, pitch: show.pitch, exchanges: session.exchanges() });
    if (r.ok) got[seat] = r.data;
    states[seat] = r.ok ? { kind: "in", text: "score in" } : { kind: "lost", text: `no score: ${r.error}` };
    slips(states);
  })));
  const reviews = SEATS.map((s) => got[s.seat]).filter(Boolean);
  if (reviews.length < SEATS.length) {
    // Never fill a missing seat in. The skill has the same rule.
    $("waiting-title").textContent = "Some critics gave no score, so there is no verdict yet";
    $("again-row").hidden = false;
    return;
  }
  $("waiting-title").textContent = "Finding the question that decides it";
  const d = await explained(post("/api/decide", { pitch: show.pitch, reviews }));
  if (!d.ok) {
    $("waiting-title").textContent = `The scores are in, but the verdict failed: ${d.error}`;
    $("again-row").hidden = false;
    return;
  }
  verdict({ reviews, decision: d.data, pitch: show.pitch, title: show.title });
}

function verdict({ reviews, decision, pitch, title }) {
  const { session, mode } = show;
  const demo = mode === "demo";
  const moods = Object.fromEntries(SEATS.map((s) => [s.seat, [s.mood, session.moods[s.seat]]]));
  const by = Object.fromEntries(reviews.map((r) => [r.reviewer, r]));
  const scoreline = `${SEATS.map((s) => `${s.letter}${by[s.seat].score}`).join(" ")} → ${decision.verdict}`;
  const changes = mindChanges(session);

  const pips = (n) => el("span", { class: "pips", role: "img", "aria-label": `${n} out of 5` },
    ...[1, 2, 3, 4, 5].map((i) => el("i", { class: i <= n ? "on" : "" })));

  const cards = SEATS.map((s) => {
    const r = by[s.seat];
    return el("li", { "data-seat": s.seat },
      el("div", { class: "head" }, el("h3", { text: s.seat }), pips(r.score), el("b", { class: "score", text: `${r.score}` })),
      el("p", { class: "against", text: s.letter === "N" ? "Counts against the idea" : "Counts for the idea" }),
      el("p", { text: r.case }),
      el("p", { class: "flips" }, el("b", { text: "Flips if " }), r.flips_if));
  });

  const minds = changes.length ? changes.map((c) => el("li", { "data-seat": c.seat, class: c.to > c.from ? "up" : "down" },
    el("p", {}, el("b", { text: SEAT[c.seat].short }), ` went from ${MOODS[c.from].toLowerCase()} to ${MOODS[c.to].toLowerCase()}${c.conceded ? " and stood down" : ""}.`),
    el("p", { class: "q", text: c.question }),
    el("p", { class: "a", text: c.answer ? `You: ${c.answer}` : "You gave no answer." })))
    : [el("li", { class: "none", text: show.skipped ? "You skipped ahead before anyone moved." : "Nobody moved. No answer changed a mood tonight." })];

  const save = el("button", { type: "button", class: "primary", text: "Save the record" });
  const copy = el("button", { type: "button", text: "Copy the record" });
  const again = el("button", { type: "button", text: "Back to the door" });
  const note = el("p", { class: "note", role: "status" });
  const body = {
    title, pitch, reviews, decision, exchanges: session.exchanges(), moods,
    demo, spoken: show.spoken, confirmed: !demo,
  };
  const fetchRecord = async () => {
    const r = await post("/api/record", body);
    if (!r.ok) note.textContent = `The record failed: ${r.error}`;
    return r.ok ? r.data : null;
  };
  save.onclick = async () => {
    const r = await fetchRecord();
    if (!r) return;
    const url = URL.createObjectURL(new Blob([r.markdown], { type: "text/markdown" }));
    const a = el("a", { href: url, download: r.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    note.textContent = `Saved as ${r.name}. Put it in your ledger folder.`;
  };
  copy.onclick = async () => {
    const r = await fetchRecord();
    if (!r) return;
    try { await navigator.clipboard.writeText(r.markdown); note.textContent = "Copied."; } catch { note.textContent = "The browser wouldn't copy. Use Save instead."; }
  };
  again.onclick = () => { show = null; $("badge").hidden = true; resetRoom(); go("opening"); };

  $("verdict").replaceChildren(
    demo ? el("p", { class: "label", text: `${show.script.label[0].toUpperCase()}${show.script.label.slice(1)}. A person wrote these scores.${show.skipped ? " They judge the whole pitch, not only the part you watched." : ""}` }) : "",
    el("p", { class: "sentence", text: decision.sentence }),
    el("section", { class: "decides" }, el("h2", { text: "The question that decides it" }), el("p", { text: decision.question })),
    el("p", { class: "scoreline", text: scoreline }),
    el("p", { class: "crux" }, el("b", { text: "Crux. " }), decision.crux),
    el("section", { class: "test" }, el("h2", { text: "The cheapest test" }), el("p", { text: decision.test.action }),
      el("p", {}, el("b", { text: "Pass if " }), decision.test.pass_line), el("p", {}, el("b", { text: "Check on " }), longDay(decision.test.due))),
    el("section", {}, el("h2", { text: "What changed their minds" }), el("ul", { class: "minds" }, ...minds)),
    el("section", {}, el("h2", { text: "Six scores" }), el("ul", { class: "cards" }, ...cards)),
    el("div", { class: "actions" }, save, copy, again), note,
    el("p", { class: "note", text: "The lamps show how the room warmed to you. The scores are each critic's own and are not worked out from the lamps." }),
  );
  go("verdict");
}

// ---------------------------------------------------------------- the server

async function post(path, body) {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    return r.ok ? { ok: true, data } : { ok: false, kind: data.kind || "refused", error: data.error || "no reason given" };
  } catch {
    return { ok: false, kind: "offline", error: "the local server isn't answering" };
  }
}

function trouble(problem) {
  $("trouble").hidden = !problem;
  if (!problem) return;
  if (problem.kind === "slow") {
    $("trouble").textContent = `The critics take about ${problem.seconds} seconds to answer tonight. Carry on. They may come back to something you said earlier.`;
    return;
  }
  $("trouble").textContent = problem.stopped
    ? `The critics have stopped answering (${problem.error}). You can finish the pitch, but don't expect questions.`
    : `The critics are slow to answer (${problem.error}). Carry on. They'll come in if they can.`;
}

// ---------------------------------------------------------------- the buttons

$("watch").onclick = async () => {
  const script = await (await fetch("demo.json")).json();
  start("demo", { script });
};
$("own").onclick = () => { go("setup"); $("idea").focus({ preventScroll: true }); $("setup").scrollIntoView({ block: "nearest" }); };
$("speak").onclick = () => start("speak", { title: $("idea").value.trim() });
$("type").onclick = () => start("type", { title: $("idea").value.trim() });
$("hold").onclick = () => show.session.floor.hold(performance.now(), !show.session.floor.held);
$("done").onclick = () => { show.mic?.flush(); show.session.floor.answered(performance.now()); };
$("finish").onclick = () => { show.mic?.listen(false); show.session.floor.finish(performance.now()); };
$("ask-scores").onclick = askScores;
$("again").onclick = askScores;
$("leave").onclick = () => { show = null; $("badge").hidden = true; resetRoom(); go("opening"); };
$("sound").onclick = () => {
  voices.on = !voices.on;
  if (!voices.on) voices.stop();
  $("sound").setAttribute("aria-pressed", String(voices.on));
  $("sound").textContent = voices.on ? "Voices on" : "Voices off";
};

const dark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) === "dark";
const lights = () => { $("lights").textContent = dark() ? "House lights up" : "House lights down"; };
$("lights").onclick = () => { document.documentElement.dataset.theme = dark() ? "light" : "dark"; lights(); };
matchMedia("(prefers-color-scheme: light)").addEventListener("change", lights);
lights();

const sayTyped = () => {
  const text = $("typed").value.trim();
  if (!text) return;
  show.session.say(performance.now(), text);
  $("typed").value = "";
};
$("typing").onsubmit = (e) => { e.preventDefault(); sayTyped(); };
$("typed").oninput = () => show?.session.floor.activity(performance.now());
$("typed").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); sayTyped(); } };
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || document.body.dataset.screen !== "live" || e.target.closest("button, input, textarea") || e.repeat) return;
  e.preventDefault();
  $("hold").click();
});

(async () => {
  try { status = await (await fetch("/api/status")).json(); } catch { /* the notes below say so */ }
  if (!canListen) {
    $("speak").disabled = true;
    $("type").className = "primary";
    $("speech-note").textContent = "This browser can't turn speech into text, so typing is the way in. The room works the same.";
  }
  $("brain-note").textContent = status.found
    ? `Your words also go to the command that runs the critics, ${status.adapter}, and to whatever service it uses.`
    : `The critics need a command to run through, and ${status.adapter || "it"} isn't on this machine. Start the server with --adapter to name one. The demo works without it.`;
  if (!status.found) { $("speak").disabled = true; $("type").disabled = true; $("own-note").textContent = "Needs a model command. See inside."; }
  if (!voices.synth) $("sound").hidden = true;
  setTimeout(() => {
    if (voices.synth && !voices.available) { $("sound").disabled = true; $("sound").textContent = "No voices here"; $("sound").setAttribute("aria-pressed", "false"); }
    else if (voices.available) { $("sound").disabled = false; $("sound").textContent = voices.on ? "Voices on" : "Voices off"; }
  }, 1200);
})();
go("opening");
