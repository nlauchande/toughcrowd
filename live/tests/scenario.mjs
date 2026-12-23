// One evening at the page, driven like a person would. Started by page.test.mjs.
import { openPage } from "./page.mjs";

const [name, base] = process.argv.slice(2);
const speed = { demo: 20, live: 2, broken: 4, nothing: 1, leave: 2, patience: 6, crawl: 4 }[name];
const page = await openPage(base, { speed });
const { ids, body, wait, text } = page;
const out = { maxSpeaking: 0, asked: 0 };
const critics = () => ids.room.all().filter((e) => e.classList.contains("critic"));

await wait("status", () => text("brain-note"));

let last = "";
const watch = setInterval(() => {
  out.maxSpeaking = Math.max(out.maxSpeaking, critics().filter((c) => c.classList.contains("speaking")).length);
  const line = ids.said.hidden ? "" : text("words");
  if (line && line !== last && ids.said.classList.contains("question")) out.asked += 1;
  last = line || last;
}, 10);

const sentences = [
  "We want to rent umbrellas at bus stops for one coin an hour across the whole city.",
  "People get wet on the walk from the stop to the office every winter, and they hate it.",
  "Each stop gets a rack of twenty umbrellas and a lock that opens from a phone.",
  "The racks pay for themselves because the bus company wants fewer wet seats on board.",
];
async function pitch(upTo) {
  for (const s of sentences.slice(0, upTo)) {
    ids.typed.value = s;
    ids.typing.onsubmit({ preventDefault() {} });
    await new Promise((r) => setTimeout(r, 2600));
    if (body.dataset.phase === "critic") await wait("the critic to finish", () => body.dataset.phase !== "critic");
    if (body.dataset.phase === "answer") {
      ids.typed.value = "Fair point, so we start with one rack at one stop and count.";
      ids.typing.onsubmit({ preventDefault() {} });
      ids.done.click();
    }
  }
}
async function saved() {
  await wait("the verdict", () => body.dataset.screen === "verdict");
  out.verdict = ids.verdict.textContent;
  await ids.verdict.all().find((b) => b.tag === "button" && b.textContent === "Save the record").click();
  out.record = await page.blobs.at(-1).text();
}

if (name === "demo") {
  await ids.watch.click();
  out.badge = text("badge");
  await saved();
}
if (name === "live" || name === "broken") {
  ids.own.click();
  ids.type.click();
  out.badge = text("badge");
  await pitch(4);
  if (name === "live") await wait("a question", () => out.asked > 0 && body.dataset.phase !== "critic", 20000);
  out.trouble = text("trouble");
  ids.finish.click();
  await wait("the check", () => body.dataset.screen === "check");
  if (!ids.heard.value.includes("umbrellas at bus stops")) throw new Error("the pitch was lost");
  ids["ask-scores"].click();
  if (name === "live") await saved();
  else {
    await wait("the failure", () => !ids["again-row"].hidden);
    Object.assign(out, { waiting: text("waiting-title"), again: !ids["again-row"].hidden, verdict: ids.verdict.textContent });
  }
}
if (name === "crawl") {
  ids.own.click(); ids.type.click();
  await pitch(4);
  await wait("a question", () => out.asked > 0, 20000);
  out.trouble = text("trouble");
}
if (name === "nothing") {
  ids.own.click();
  Object.assign(out, { typeDisabled: ids.type.disabled, note: text("brain-note") });
}
if (name === "leave") {
  // Leave while a critic is still weighing an answer, and start again at once.
  ids.own.click(); ids.type.click();
  await pitch(1);
  while (body.dataset.phase !== "critic") { ids.typed.value = sentences[1]; ids.typing.onsubmit({ preventDefault() {} }); await new Promise((r) => setTimeout(r, 2000)); }
  await wait("the question to end", () => body.dataset.phase === "answer");
  ids.typed.value = "Fair point, so we start with one rack at one stop.";
  ids.typing.onsubmit({ preventDefault() {} });
  ids.done.click();
  out.weighing = critics().filter((c) => c.classList.contains("weighing")).length;
  ids.finish.click();
  await wait("the check", () => body.dataset.screen === "check");
  ids.leave.click(); ids.own.click(); ids.type.click();
  const before = critics().map((c) => c.dataset.mood).join();
  await new Promise((r) => setTimeout(r, 6000));
  out.moved = critics().map((c) => c.dataset.mood).join() !== before;
}
if (name === "patience") {
  ids.own.click(); ids.type.click();
  await pitch(2);
  ids.finish.click();
  await wait("the check", () => body.dataset.screen === "check");
  ids["ask-scores"].click();
  out.first = text("waiting-title");
  await new Promise((r) => setTimeout(r, 20000));
  out.later = text("waiting-title");
  await wait("the end of it", () => !ids["again-row"].hidden);
  out.last = text("waiting-title");
}
clearInterval(watch);
out.missing = page.missing;
console.log(JSON.stringify(out));
process.exit(0);
