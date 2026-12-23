// Runs the real page code (web/app.js) without a browser: a stand-in document
// just big enough for this page. It checks behaviour, not looks. For looks, open
// the page, or run shots.mjs where Playwright has a browser.
import { readFileSync } from "node:fs";

const hr = process.hrtime.bigint();
const realNow = () => Number(process.hrtime.bigint() - hr) / 1e6;

class Style { setProperty(k, v) { this[k] = v; } }

class El {
  constructor(tag) {
    Object.assign(this, { tag, id: "", kids: [], attrs: {}, dataset: {}, style: new Style(), hidden: false, disabled: false, value: "", own: "" });
    const names = new Set();
    this.names = names;
    this.classList = {
      add: (...c) => c.forEach((x) => names.add(x)), remove: (...c) => c.forEach((x) => names.delete(x)),
      contains: (c) => names.has(c), toggle: (c, on) => { (on ?? !names.has(c)) ? names.add(c) : names.delete(c); },
    };
  }
  get className() { return [...this.names].join(" "); }
  set className(v) { this.names.clear(); v.split(/\s+/).filter(Boolean).forEach((c) => this.names.add(c)); }
  setAttribute(k, v) {
    this.attrs[k] = v;
    if (k === "id") this.id = v;
    if (k === "class") this.className = v;
    if (k === "hidden") this.hidden = true;
    if (k === "disabled") this.disabled = true;
    if (k.startsWith("data-")) this.dataset[k.slice(5)] = v;
  }
  append(...kids) { this.kids.push(...kids.filter((k) => k !== "")); }
  replaceChildren(...kids) { this.own = ""; this.kids = []; this.append(...kids); }
  set textContent(v) { this.kids = []; this.own = String(v); }
  get textContent() { return this.own + this.kids.map((k) => (k instanceof El ? k.textContent : k)).join(""); }
  set innerHTML(v) { this.html = v; }
  querySelector(tag) { return this.all().find((e) => e.tag === tag) || null; }
  all() { return this.kids.filter((k) => k instanceof El).flatMap((k) => [k, ...k.all()]); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  addEventListener() {}
  focus() {} scrollIntoView() {} remove() {}
  click() { if (this.disabled) return; const r = this.onclick?.({}); this.clicked = r; if (this.attrs.download) El.downloads.push(this); return r; }
}
El.downloads = [];

export async function openPage(base, { speed = 1 } = {}) {
  const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
  const ids = {};
  const body = new El("body");
  // Only elements with an id matter to app.js. Nested text and children are kept
  // where the page reads them back (the first paragraph of the check sheet).
  for (const m of html.matchAll(/<(\w+)([^>]*\sid="([\w-]+)"[^>]*)>/g)) {
    const e = new El(m[1]);
    for (const a of m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) e.setAttribute(a[1], a[2] ?? "");
    ids[m[3]] = e;
    body.append(e);
  }
  ids.check.append(new El("p"));
  const missing = [];
  const document = {
    body, documentElement: Object.assign(new El("html"), { lang: "en" }),
    getElementById: (id) => { if (!ids[id]) missing.push(id); return ids[id]; },
    createElement: (tag) => new El(tag),
    addEventListener() {},
  };
  const from = realNow();
  const realSetTimeout = setTimeout, realSetInterval = setInterval;
  const blobs = [];
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("window", { scrollTo() {}, speechSynthesis: null });
  set("document", document);
  set("navigator", {});
  set("matchMedia", () => ({ matches: false, addEventListener() {} }));
  performance.now = () => from + (realNow() - from) * speed;
  set("setTimeout", (f, ms = 0, ...a) => realSetTimeout(f, ms / speed, ...a));
  set("setInterval", (f, ms) => realSetInterval(f, Math.max(1, ms / speed)));
  const realFetch = globalThis.fetch;
  set("fetch", (path, init = {}) => realFetch(new URL(path, base), {
    ...init, headers: { ...init.headers, Origin: base },
  }));
  URL.createObjectURL = (b) => { blobs.push(b); return "blob:"; };
  URL.revokeObjectURL = () => {};
  await import("../web/app.js");
  const wait = async (what, test, limit = 60000) => {
    const start = Date.now();
    while (Date.now() - start < limit) { const got = test(); if (got) return got; await new Promise((r) => realSetTimeout(r, 5)); }
    throw new Error(`waited too long for ${what}; screen ${body.dataset.screen}, phase ${body.dataset.phase}`);
  };
  return { ids, body, wait, missing, blobs, text: (id) => ids[id].textContent };
}
