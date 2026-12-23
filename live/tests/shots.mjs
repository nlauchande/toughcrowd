// Pictures of the page, for looking at. Needs Playwright, and a server that is
// already running:  node live/tests/shots.mjs http://127.0.0.1:8765 /tmp/shots
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(process.env.PLAYWRIGHT_FROM || "/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const [base = "http://127.0.0.1:8765", out = "/tmp/shots", only = ""] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const sizes = { phone: { width: 390, height: 844 }, desk: { width: 1280, height: 800 } };
for (const [size, viewport] of Object.entries(sizes)) {
  for (const colorScheme of ["dark", "light"]) {
    const name = `${size}-${colorScheme}`;
    if (only && !name.includes(only)) continue;
    const page = await browser.newPage({ viewport, colorScheme, deviceScaleFactor: 2 });
    const wrong = [];
    page.on("console", (m) => { if (m.type() === "error") wrong.push(m.text()); });
    page.on("pageerror", (e) => wrong.push(String(e)));
    await page.clock.install();
    await page.goto(base);
    const shot = (what, extra = {}) => page.screenshot({ path: `${out}/${name}-${what}.png`, ...extra });
    await page.clock.runFor(1500);
    await shot("1-opening");
    await page.click("#watch");
    await page.waitForSelector("#stage:not([hidden])");
    const until = async (test, max = 200) => {
      for (let i = 0; i < max * 4; i += 1) { if (await page.evaluate(test)) return; await page.clock.runFor(250); }
      throw new Error(`never happened: ${test}`);
    };
    await until(() => document.body.classList.contains("held") && document.querySelector(".hand-up"));
    await page.clock.runFor(1500);
    await shot("2-held");
    await until(() => document.querySelector('.said.question:not(.asked)') && !document.getElementById("said").hidden);
    await page.clock.runFor(800);
    await shot("3-interruption");
    await until(() => document.querySelector(".said.counter"));
    await page.clock.runFor(800);
    await shot("4-counter");
    await until(() => document.body.dataset.phase === "answer");
    await page.clock.runFor(6000);
    await shot("5-answer");
    await until(() => document.body.dataset.screen === "verdict");
    await page.clock.runFor(1000);
    await shot("6-verdict");
    await shot("7-verdict-all", { fullPage: true });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, "sideways scroll", wide, "errors", wrong.length ? wrong : "none");
    await page.close();
  }
}
await browser.close();
