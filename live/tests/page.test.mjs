// The real page code and the real server, end to end, without a browser.
// Each scenario runs in its own process, because the page keeps one global room.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

async function scenario(name, adapter, ...flags) {
  const py = process.env.PYTHON || "python3";
  const command = adapter === "missing" ? "no-such-command-here" : `${py} '${here("fake_adapter.py")}' ${adapter}`;
  const server = spawn(py, ["-u", here("../server.py"), "--port", "0", "--adapter", command, ...flags]);
  try {
    const base = await new Promise((resolve, reject) => {
      server.stdout.on("data", (d) => { const m = /http:\/\/127\.0\.0\.1:\d+/.exec(d); if (m) resolve(m[0]); });
      server.on("exit", () => reject(new Error("the server stopped")));
    });
    const run = spawn(process.execPath, [here("scenario.mjs"), name, base]);
    let out = "", err = "";
    run.stdout.on("data", (d) => { out += d; });
    run.stderr.on("data", (d) => { err += d; });
    const code = await new Promise((r) => run.on("exit", r));
    assert.equal(code, 0, err || out);
    return JSON.parse(out.trim().split("\n").at(-1));
  } finally { server.kill(); }
}

test("demo: one press plays the room, reaches the verdict and saves a labelled record", { timeout: 60000 }, async () => {
  const r = await scenario("demo", "missing");
  assert.equal(r.badge, "demo, written lines");
  assert.match(r.verdict, /Demo, written lines/);
  assert.match(r.verdict, /Will people pay five dollars, and will the fixers come back\?/);
  assert.match(r.verdict, /N2 F3 O4 P5 R4 S2 → Pursue/);
  assert.match(r.verdict, /NaySayer went from doubtful to warming and stood down/);
  assert.match(r.verdict, /Second order went from doubtful to cold/);
  assert.match(r.record, /# demo: a person wrote every line/);
  assert.match(r.record, /No model ran/);
  assert.ok(r.maxSpeaking <= 1);
  assert.deepEqual(r.missing, []);
});

test("live, typed: critics cut in, one is answered, all six score, the record names the command", { timeout: 60000 }, async () => {
  const r = await scenario("live", "ok");
  assert.match(r.badge, /fake_adapter\.py/);
  assert.ok(r.asked >= 1);
  assert.match(r.verdict, /N3 F3 O3 P3 R3 S3 → Change/);
  assert.doesNotMatch(r.verdict, /Demo/);
  assert.match(r.record, /ran through `python3[\d.]* fake_adapter\.py`/);
  assert.match(r.record, /pitch_source: verbatim/);
  assert.ok(r.maxSpeaking <= 1);
  assert.deepEqual(r.missing, []);
});

test("live with a slow critic: it still gets in", { timeout: 60000 }, async () => {
  const r = await scenario("live", "slow");
  assert.ok(r.asked >= 1);
});

test("live with a very slow critic: it gets in, and the page says how slow it is", { timeout: 60000 }, async () => {
  const r = await scenario("crawl", "slow 3");      // twelve seconds on the page's clock
  assert.ok(r.asked >= 1);
  assert.match(r.trouble, /take about 1[05] seconds.*come back to something you said earlier/);
  assert.ok(r.maxSpeaking <= 1);
});

test("a critic who answers after you left doesn't touch the next pitch", { timeout: 60000 }, async () => {
  const r = await scenario("leave", "slow");
  assert.equal(r.weighing, 1);
  assert.equal(r.moved, false, "the lamps belong to the new pitch");
});

test("a critic who takes long over a score is explained while you wait", { timeout: 60000 }, async () => {
  const r = await scenario("patience", "hang", "--quick", "0.4", "--prepare", "0.4", "--slow", "5");
  assert.doesNotMatch(r.first, /slow/);
  assert.match(r.later, /slow.*ends by itself/);
  assert.match(r.last, /no verdict yet/);
});

for (const [mode, flags] of [["garbage", []], ["hang", ["--quick", "0.4", "--prepare", "0.4", "--slow", "0.6"]], ["fail", []]]) {
  test(`live with a critic that gives ${mode}: the pitch goes on, the page says so, and no verdict is made up`, { timeout: 60000 }, async () => {
    const r = await scenario("broken", mode, ...flags);
    assert.equal(r.asked, 0);
    assert.match(r.trouble, /slow to answer|stopped answering/);
    assert.match(r.waiting, /no verdict yet/);
    assert.equal(r.verdict, "");
    assert.ok(r.again, "the page offers to ask again");
  });
}

test("no command on this machine: the demo is offered and live is switched off", { timeout: 60000 }, async () => {
  const r = await scenario("nothing", "missing");
  assert.equal(r.typeDisabled, true);
  assert.match(r.note, /isn't on this machine/);
});
