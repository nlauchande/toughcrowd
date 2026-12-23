// What a critic's point is about, and whether that still stands. Ordinary code,
// no model. A point names words the speaker said. As long as the speaker hasn't
// taken them back, or answered a question about them since, the point is worth
// making, however long the critic took.

const clean = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").replace(/(?<=.{3})s$/u, "");
export const wordsOf = (text) => String(text).trim().match(/\S+/g) || [];

const SMALL = new Set(("a an and any are as at be but by can do every for from had has have he her his i if in is it its just me my of on "
  + "one or our she so some than that the their them then there they this to too two up us was we were what when which who will with would you your").split(" ").map(clean));
const keywords = (text) => new Set(wordsOf(text).map(clean).filter((w) => w && !SMALL.has(w)));

// Where the speaker last said these words: { from, to } as word numbers, or null.
export function locate(words, quote) {
  const want = wordsOf(quote).map(clean).filter(Boolean);
  if (want.length < 2) return null;
  const said = words.map((w, at) => [clean(w), at]).filter(([w]) => w);
  for (let i = said.length - want.length; i >= 0; i -= 1) {
    if (want.every((w, k) => said[i + k][0] === w)) return { from: said[i][1], to: said[i + want.length - 1][1] + 1 };
  }
  return null;
}

// Words that change a plan, near a word of the claim. This is a rule of thumb: it
// misses a change that is put in other words. The critics are asked as well.
const CHANGE = new Set(("anymore cancel cancelled ditch ditched drop dropped dropping forget gone instead longer remove removed replace "
  + "replaced scrap scrapped scratch skip skipping stop stopped wait without").split(" ").map(clean));
const NO = new Set(["no", "not", "never", "wont", "dont", "isnt", "arent"].map(clean));

export function takenBack(words, { about = "", topic = "" }, since) {
  const keys = keywords(`${about} ${topic}`);
  const later = words.slice(since);
  const end = (i) => /[.?!]["')\]]*$/.test(later[i] || "");
  for (let i = 0; i < later.length; i += 1) {
    if (!keys.has(clean(later[i]))) continue;
    // The sentence round this word, or eight words each way when speech has no full stops.
    let from = i, to = i;
    while (from > 0 && i - from < 8 && !end(from - 1)) from -= 1;
    while (to < later.length - 1 && to - i < 8 && !end(to)) to += 1;
    const near = later.slice(from, to + 1).map(clean);
    if (near.some((w) => CHANGE.has(w))) return true;
    const at = i - from;
    if (near.slice(Math.max(0, at - 4), at).some((w) => NO.has(w))) return true;
  }
  return false;
}

// Has the speaker come back to this claim since, in any words that share one with it?
export function touched(words, { about = "", topic = "" }, since) {
  const keys = keywords(`${about} ${topic}`);
  return words.slice(since).some((w) => keys.has(clean(w)));
}

export function sameClaim(a, b) {
  if (a.claim && b.claim && a.claim.from < b.claim.to && b.claim.from < a.claim.to) return true;
  const x = keywords(a.topic || ""), y = keywords(b.topic || "");
  return x.size > 0 && x.size === y.size && [...x].every((w) => y.has(w));
}

// What the critic says aloud. A point about something said a while ago starts by saying so.
export const aloud = (line) => (line.lead ? `${line.lead} ${line.text}` : line.text);
