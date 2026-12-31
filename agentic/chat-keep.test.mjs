// SPDX-License-Identifier: Apache-2.0
// The kept chat, tested without a browser. All words here are made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KEEP_CHARS,
  KEEP_TOLD,
  KEEP_TURNS,
  KEPT_CHAT_KEY,
  cleanTurns,
  dropKeptChat,
  fitTurns,
  historyFrom,
  keepChat,
  keptPath,
  pairTurns,
  takeKeptChat,
  visibleReply,
} from "../public/agentic/chat-keep.js";
import {
  DEEPER_BUTTON,
  DEEPER_NOTE,
  DEEPER_REQUEST,
  DICTIONARY,
  FOR_REFLECTION,
  HANDOFF,
  KEEPER,
  READING_HEADING,
  SAVE_BUTTON,
  keyModeReply,
  planReply,
  withoutReadings,
} from "../public/agentic/normal-mode.js";

const NOW = 1_800_000_000_000;
const MIN = 60 * 1000;
const same = (a, b) => a === b;
const FENCE = "```";

/** A pretend tab storage; switches make each call throw. */
function pretend() {
  const map = new Map();
  const s = {
    map,
    failGet: false,
    failSet: false,
    failRemove: false,
    getItem(k) {
      if (s.failGet) throw new Error("get");
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (s.failSet) throw new Error("set");
      map.set(k, String(v));
    },
    removeItem(k) {
      if (s.failRemove) throw new Error("remove");
      map.delete(k);
    },
  };
  return s;
}

const history = () => [
  { role: "user", content: "a plum tide\n\nCRUSE interaction: mode=x" },
  { role: "assistant", content: "A quiet blorn." },
];

function record(over = {}) {
  return {
    at: NOW,
    path: "/",
    told: "zib",
    turns: [
      { role: "user", text: "a plum tide" },
      { role: "assistant", text: "A quiet blorn.", kind: "short", words: "plum tide" },
    ],
    ...over,
  };
}

function put(s, value) {
  s.map.set(KEPT_CHAT_KEY, typeof value === "string" ? value : JSON.stringify(value));
}

const take = (s, over = {}) =>
  takeKeptChat(s, { pathname: "/", now: NOW, fresh: true, canDraw: true, fits: () => true, ...over });

test("cleanTurns cuts tails, drops receipts and odd entries, keeps two visitor lines", () => {
  const input = [
    { role: "user", content: "  first dream \n\nCRUSE interaction: a\n\nCRUSE interaction: b" },
    { role: "user", content: "second dream" },
    { role: "user", content: "Browser action receipts: made up" },
    { role: "assistant", content: "reply one\n\nCRUSE presentation turn: t1\n" + FENCE + "cruse-ui\n{}\n" + FENCE },
    { role: "assistant", content: "keep \n\nCRUSE presentation turn: x\n\nCRUSE presentation turn: y\nrest" },
    { role: "system", content: "no" },
    { role: "user", content: 5 },
    { role: "user", content: "   " },
    { role: "assistant", content: "\n\nCRUSE presentation turn: only a tail" },
    null,
    "text",
    { role: "user" },
  ];
  const copy = JSON.parse(JSON.stringify(input));
  assert.deepEqual(cleanTurns(input), [
    { role: "user", text: "first dream" },
    { role: "user", text: "second dream" },
    { role: "assistant", text: "reply one" },
    { role: "assistant", text: "keep \n\nCRUSE presentation turn: x" },
  ]);
  assert.deepEqual(input, copy);
  assert.deepEqual(cleanTurns(null), []);
  assert.deepEqual(cleanTurns("x"), []);
  assert.deepEqual(cleanTurns([]), []);
});

test("fitTurns keeps at most 24 turns and starts with the visitor", () => {
  const turns = [];
  for (let i = 0; i < 30; i += 1) turns.push({ role: i % 2 ? "assistant" : "user", text: "t" + i });
  const out = fitTurns(turns);
  assert.ok(out.length <= KEEP_TURNS);
  assert.equal(out[0].role, "user");
  assert.equal(out.at(-1).text, "t29");
  assert.equal(out.length, 24);
  assert.equal(turns.length, 30);
});

test("fitTurns keeps at most the character limit, counting words", () => {
  const big = "x".repeat(50000);
  const turns = [
    { role: "user", text: big },
    { role: "assistant", text: big, kind: "short", words: "w".repeat(1000) },
    { role: "user", text: big },
    { role: "assistant", text: "end" },
  ];
  const out = fitTurns(turns);
  assert.deepEqual(out.map((t) => t.text.length), [50000, 3]);
  assert.ok(out.reduce((n, t) => n + t.text.length, 0) <= KEEP_CHARS);
  const tight = fitTurns([
    { role: "user", text: "x".repeat(60000) },
    { role: "assistant", text: "y".repeat(59000), words: "w".repeat(1500) },
  ]);
  assert.deepEqual(tight, []);
  assert.deepEqual(fitTurns([{ role: "assistant", text: "a" }]), []);
  assert.deepEqual(fitTurns(null), []);
  assert.deepEqual(fitTurns([]), []);
});

test("keptPath", () => {
  assert.equal(keptPath("/"), "/");
  assert.equal(keptPath("/agentic/"), "/agentic/");
  assert.equal(keptPath("/agentic/index.html"), "/");
  assert.equal(keptPath("/agentic"), "/");
  assert.equal(keptPath(""), "/");
  for (const odd of [undefined, null, 5, {}, ["/agentic/"], "/AGENTIC/"]) assert.equal(keptPath(odd), "/");
});

test("pairTurns: same-text short readings keep their own words", () => {
  const turns = [
    { role: "user", text: "dream one" },
    { role: "assistant", text: "Same words." },
    { role: "user", text: "dream two" },
    { role: "assistant", text: "Same words." },
  ];
  const bubbles = [
    { text: "Same words.", kind: "short", words: "dream one" },
    { text: "Same words.", kind: "short", words: "dream two" },
  ];
  const copy = JSON.parse(JSON.stringify(turns));
  const out = pairTurns(turns, bubbles, same);
  assert.equal(out[1].words, "dream one");
  assert.equal(out[3].words, "dream two");
  assert.deepEqual(turns, copy);
  assert.equal(bubbles.length, 2);
});

test("pairTurns: the newer same-text reply with no record gets none", () => {
  const turns = [
    { role: "user", text: "a" },
    { role: "assistant", text: "Same." },
    { role: "user", text: "b" },
    { role: "assistant", text: "Same." },
  ];
  const bubbles = [
    { text: "Same.", kind: "short", words: "a" },
    { text: "Same." },
  ];
  const out = pairTurns(turns, bubbles, same);
  assert.equal(out[1].words, "a");
  assert.equal(out[1].kind, "short");
  assert.equal("kind" in out[3], false);
  assert.equal("words" in out[3], false);
});

test("pairTurns: only a reply gets words, and only words short enough to be put back", () => {
  const turns = [{ role: "user", text: "Same." }, { role: "assistant", text: "Same." }];
  const pair = (words) => pairTurns(turns, [{ text: "Same.", kind: "short", words: "older" }, { text: "Same.", kind: "short", words }], same);
  assert.deepEqual(pair("newer"), [{ role: "user", text: "Same." }, { role: "assistant", text: "Same.", kind: "short", words: "newer" }]);
  assert.equal(pair("w".repeat(KEEP_TOLD))[1].kind, "short");
  // Longer words would make the whole kept chat the wrong shape: the reply goes without.
  assert.deepEqual(pair("w".repeat(KEEP_TOLD + 1)), turns);
});

test("pairTurns: no bubble, order kept, same() that throws", () => {
  const turns = [
    { role: "user", text: "a" },
    { role: "assistant", text: "R1" },
    { role: "assistant", text: "R2" },
    { role: "assistant", text: "R3" },
  ];
  // R3 has no bubble: the search position does not move, so R2 and R1 still pair.
  const bubbles = [
    { text: "R1", kind: "deeper", words: "w1" },
    { text: "R2", kind: "short", words: "w2" },
  ];
  const out = pairTurns(turns, bubbles, same);
  assert.deepEqual(out.map((t) => t.words), [undefined, "w1", "w2", undefined]);
  // Bubbles out of order: R2 takes the older bubble, so R1 then finds nothing.
  const crossed = pairTurns(turns.slice(1, 3), [{ text: "R2", kind: "short", words: "x" }, { text: "R1", kind: "short", words: "y" }], same);
  assert.equal(crossed[1].words, "x");
  assert.equal("words" in crossed[0], false);
  const throwing = pairTurns(turns, bubbles, () => {
    throw new Error("no");
  });
  assert.deepEqual(throwing, turns);
  assert.deepEqual(pairTurns(turns, null, same), turns);
  assert.deepEqual(pairTurns(turns, bubbles, undefined), turns);
  assert.deepEqual(pairTurns(null, bubbles, same), []);
  assert.deepEqual(pairTurns(turns, [null, 5, { text: "R1" }], same).map((t) => t.kind), [undefined, undefined, undefined, undefined]);
});

test("keepChat and takeKeptChat round trip, kind and words included", () => {
  const s = pretend();
  const bubbles = [{ text: "A quiet blorn.", kind: "short", words: "a plum tide" }];
  assert.equal(keepChat(s, { history: history(), told: "zib", pathname: "/agentic/", bubbles, same, now: NOW }), true);
  const got = take(s, { pathname: "/agentic/", now: NOW + MIN });
  assert.deepEqual(got, {
    told: "zib",
    turns: [
      { role: "user", text: "a plum tide" },
      { role: "assistant", text: "A quiet blorn.", kind: "short", words: "a plum tide" },
    ],
  });
  assert.equal(s.map.has(KEPT_CHAT_KEY), false);
  assert.equal(take(s, { pathname: "/agentic/" }), null);
});

test("a second keep after a take still carries the words", () => {
  const s = pretend();
  const bubbles = [{ text: "A quiet blorn.", kind: "deeper", words: "plum" }];
  keepChat(s, { history: history(), pathname: "/", bubbles, same, now: NOW });
  const first = take(s);
  const again = historyFrom(first.turns);
  const bubbles2 = [{ text: first.turns[1].text, kind: first.turns[1].kind, words: first.turns[1].words }];
  assert.equal(keepChat(s, { history: again, told: first.told, pathname: "/", bubbles: bubbles2, same, now: NOW + MIN }), true);
  assert.deepEqual(take(s, { now: NOW + 2 * MIN }).turns[1], { role: "assistant", text: "A quiet blorn.", kind: "deeper", words: "plum" });
});

test("keepChat: nothing to keep writes nothing and clears the old record", () => {
  const s = pretend();
  put(s, record());
  assert.equal(keepChat(s, { history: [], pathname: "/", now: NOW }), false);
  assert.equal(s.map.size, 0);
  assert.equal(keepChat(s, { history: [{ role: "assistant", content: "only me" }], now: NOW }), false);
  assert.equal(keepChat(s, undefined), false);
  assert.equal(keepChat(s, { history: history(), told: 12345, pathname: 7, now: "x" }), true);
  const stored = JSON.parse(s.map.get(KEPT_CHAT_KEY));
  assert.equal(stored.told, "12345");
  assert.equal(stored.path, "/");
  assert.ok(Number.isFinite(stored.at));
  keepChat(s, { history: history(), told: "t".repeat(5000), now: NOW });
  assert.equal(JSON.parse(s.map.get(KEPT_CHAT_KEY)).told.length, KEEP_TOLD);
});

test("takeKeptChat: gone after one take, nothing stored", () => {
  const s = pretend();
  assert.equal(take(s), null);
  put(s, record());
  assert.ok(take(s));
  assert.equal(take(s), null);
});

test("takeKeptChat: age", () => {
  const s = pretend();
  put(s, record());
  assert.equal(take(s, { now: NOW + 31 * MIN }), null);
  assert.equal(s.map.has(KEPT_CHAT_KEY), false);
  put(s, record());
  assert.ok(take(s, { now: NOW + 30 * MIN }));
  put(s, record({ at: NOW + 2 * MIN }));
  assert.equal(take(s), null);
  assert.equal(s.map.has(KEPT_CHAT_KEY), false);
  put(s, record({ at: NOW + MIN }));
  assert.ok(take(s));
});

test("takeKeptChat: every wrong shape is removed", () => {
  const long = (n) => "x".repeat(n);
  const turns = (n) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: "t" }));
  const cases = {
    "not json": "{nope",
    "json null": "null",
    "json number": "7",
    "an array": "[]",
    "at missing": record({ at: undefined }),
    "at a string": record({ at: "1" }),
    "at not finite": '{"at":1e999,"path":"/","told":"","turns":[{"role":"user","text":"a"}]}',
    "path other": record({ path: "/agentic/index.html" }),
    "path missing": record({ path: undefined }),
    "told a number": record({ told: 3 }),
    "told too long": record({ told: long(KEEP_TOLD + 1) }),
    "turns not array": record({ turns: "x" }),
    "turns empty": record({ turns: [] }),
    "turns 25": record({ turns: turns(25) }),
    "item null": record({ turns: [null] }),
    "item a string": record({ turns: ["a"] }),
    "role other": record({ turns: [{ role: "system", text: "a" }] }),
    "text empty": record({ turns: [{ role: "user", text: "" }] }),
    "text number": record({ turns: [{ role: "user", text: 4 }] }),
    "kind other": record({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b", kind: "long", words: "w" }] }),
    "kind on visitor": record({ turns: [{ role: "user", text: "a", kind: "short", words: "w" }] }),
    "kind null": record({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b", kind: null, words: "w" }] }),
    "words missing": record({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b", kind: "short" }] }),
    "words empty": record({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b", kind: "short", words: "" }] }),
    "words too long": record({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b", kind: "short", words: long(KEEP_TOLD + 1) }] }),
    "words without kind": record({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b", words: "w" }] }),
    "first is reply": record({ turns: [{ role: "assistant", text: "a" }, { role: "user", text: "b" }] }),
    "too many characters": record({ turns: [{ role: "user", text: long(60000) }, { role: "assistant", text: long(59000), kind: "short", words: long(1500) }] }),
  };
  for (const [name, value] of Object.entries(cases)) {
    const s = pretend();
    put(s, value);
    assert.equal(take(s), null, name);
    assert.equal(s.map.has(KEPT_CHAT_KEY), false, name + " removed");
  }
  const s = pretend();
  s.map.set(KEPT_CHAT_KEY, "");
  assert.equal(take(s), null);
  assert.equal(s.map.has(KEPT_CHAT_KEY), false);
});

test("takeKeptChat: the other page's record stays where it is", () => {
  const s = pretend();
  put(s, record({ path: "/agentic/" }));
  assert.equal(take(s, { pathname: "/" }), null);
  assert.ok(s.map.has(KEPT_CHAT_KEY));
  assert.equal(take(s, { pathname: "/agentic/index.html" }), null);
  assert.ok(s.map.has(KEPT_CHAT_KEY));
  assert.ok(take(s, { pathname: "/agentic/" }));
  assert.equal(s.map.has(KEPT_CHAT_KEY), false);
});

test("takeKeptChat: canDraw and fresh must be true", () => {
  for (const over of [{ canDraw: false }, { canDraw: "yes" }, { canDraw: undefined }, { fresh: false }, { fresh: 1 }, { fresh: undefined }]) {
    const s = pretend();
    put(s, record());
    assert.equal(take(s, over), null);
    assert.equal(s.map.has(KEPT_CHAT_KEY), false);
  }
});

test("takeKeptChat: fits() that says no or throws drops kind and words only", () => {
  for (const fits of [() => false, () => { throw new Error("no"); }, undefined]) {
    const s = pretend();
    put(s, record());
    const got = take(s, { fits });
    assert.deepEqual(got.turns, [
      { role: "user", text: "a plum tide" },
      { role: "assistant", text: "A quiet blorn." },
    ]);
  }
  const asked = [];
  const s = pretend();
  put(s, record());
  take(s, { fits: (turn) => { asked.push(turn.role); return true; } });
  assert.deepEqual(asked, ["assistant"]);
});

test("takeKeptChat: unknown fields do not pass through", () => {
  const s = pretend();
  put(s, {
    ...record(),
    extra: "no",
    turns: [
      { role: "user", text: "a", extra: 1, __proto__: { x: 1 } },
      { role: "assistant", text: "b", kind: "deeper", words: "w", secret: "no" },
    ],
  });
  const got = take(s);
  assert.deepEqual(Object.keys(got).sort(), ["told", "turns"]);
  assert.deepEqual(got.turns.map((t) => Object.keys(t).sort()), [["role", "text"], ["kind", "role", "text", "words"]]);
});

test("a storage that throws never makes an export throw", () => {
  for (const fail of ["failGet", "failSet", "failRemove"]) {
    const s = pretend();
    s[fail] = true;
    put(s, record());
    assert.doesNotThrow(() => take(s));
    assert.doesNotThrow(() => dropKeptChat(s));
    assert.doesNotThrow(() => keepChat(s, { history: history(), now: NOW }));
    if (fail !== "failGet") assert.equal(keepChat(s, { history: history(), now: NOW }), false);
  }
  const bad = pretend();
  bad.failGet = true;
  assert.equal(take(bad), null);
  const wrong = pretend();
  wrong.failRemove = true;
  put(wrong, "{nope");
  assert.equal(take(wrong), null);
  for (const nothing of [null, undefined, {}, 5]) {
    assert.equal(keepChat(nothing, { history: history(), now: NOW }), false);
    assert.equal(take(nothing), null);
    assert.doesNotThrow(() => dropKeptChat(nothing));
  }
  assert.equal(take(pretend(), undefined), null);
});

test("dropKeptChat removes the record", () => {
  const s = pretend();
  put(s, record());
  dropKeptChat(s);
  assert.equal(s.map.size, 0);
});

test("historyFrom", () => {
  assert.deepEqual(
    historyFrom([
      { role: "user", text: "a", kind: "short", words: "w" },
      { role: "assistant", text: "b", extra: 1 },
      null,
      { role: "user" },
    ]),
    [
      { role: "user", content: "a" },
      { role: "assistant", content: "b" },
    ],
  );
  assert.deepEqual(historyFrom(null), []);
  assert.deepEqual(historyFrom([]), []);
});

test("visibleReply", () => {
  const block = FENCE + "cruse-ui\n{\"a\":1}\n" + FENCE;
  assert.equal(visibleReply("A quiet blorn.\n\n" + block + "\n"), "A quiet blorn.");
  assert.equal(visibleReply("Before " + block + " middle " + block + " after"), "Before  middle  after");
  assert.equal(visibleReply("Text\n" + FENCE + "cruse-ui\n{\"never\": closed"), "Text");
  assert.equal(visibleReply("  plain  "), "plain");
  assert.equal(visibleReply("Code:\n" + FENCE + "js\nlet a = 1;\n" + FENCE), "Code:\n" + FENCE + "js\nlet a = 1;\n" + FENCE);
  // Another kind of block whose name only starts the same way is part of the reply.
  assert.equal(visibleReply(FENCE + "cruse-uifoo\nx\n" + FENCE), FENCE + "cruse-uifoo\nx\n" + FENCE);
  assert.equal(visibleReply('{"Mode": "reply", "x": 1}'), "");
  assert.equal(visibleReply('Hello {"Mode" : "x"}'), "");
  assert.equal(visibleReply("Mode: calm { no key }"), "Mode: calm { no key }");
  assert.equal(visibleReply(block), "");
  for (const odd of [null, undefined, 5, {}, ""]) assert.equal(visibleReply(odd), "");
});

// The chat's memory after a dream, its short reading and one deeper reading, as the chat keeps it.
const TOLD = "I dreamed of a river beside the house";
const SHORT = `**River**: a made-up line.\n\n${FOR_REFLECTION}\n\n${SAVE_BUTTON}\n\n${DEEPER_NOTE}\n\n${DEEPER_BUTTON}`;
const DEEP = `${READING_HEADING}\n\nA zorble plume[1].\n\nSources\n[1] Made-up book.\n\nCredits left on your amaphupho account: 2.`;
const FRONT = [KEEPER, HANDOFF, DICTIONARY].map((name) => ({ type: "function", function: { name, description: "", parameters: {} } }));

function roundTrip(entries) {
  const s = pretend();
  assert.equal(keepChat(s, { history: entries, told: TOLD, pathname: "/", bubbles: [], same, now: NOW }), true);
  return historyFrom(take(s).turns);
}

test("a chat that was put back: the next steps know the dream", () => {
  const back = roundTrip([
    { role: "user", content: `${TOLD}\n\nCRUSE interaction: mode=x` },
    { role: "assistant", content: `${SHORT}\n\nCRUSE presentation turn: t1` },
  ]);
  const ask = (said) => ({ messages: [{ role: "system", content: "rules" }, ...back, { role: "user", content: said }], tools: FRONT });
  // Send my dream: without a key and with one, the page's own sentence finds the dream.
  for (const reply of [planReply(ask(DEEPER_REQUEST), { deeper: true }), keyModeReply(ask(DEEPER_REQUEST), { deeper: true })]) {
    assert.equal(reply.toolCalls[0].function.name, HANDOFF);
    assert.deepEqual(JSON.parse(reply.toolCalls[0].function.arguments), { dream: TOLD });
  }
  // A bare "save it" finds it too.
  const save = planReply(ask("save it"), { deeper: true });
  assert.equal(save.toolCalls[0].function.name, KEEPER);
  assert.equal(JSON.parse(save.toolCalls[0].function.arguments).request.endsWith(TOLD), true);
});

test("a chat that was put back: a deeper reading in it still never goes to an AI provider", () => {
  const back = roundTrip([
    { role: "user", content: TOLD },
    { role: "assistant", content: SHORT },
    { role: "user", content: DEEPER_REQUEST },
    { role: "assistant", content: `${DEEP}\n\nCRUSE presentation turn: t2` },
  ]);
  assert.equal(JSON.stringify(back).includes("zorble"), true, "it is in the chat's memory on the page");
  const sent = withoutReadings({ model: "m", tools: FRONT, messages: [...back, { role: "user", content: "thank you" }] });
  assert.equal(JSON.stringify(sent).includes("zorble"), false);
  assert.equal(sent.messages.length, back.length + 1);
});
