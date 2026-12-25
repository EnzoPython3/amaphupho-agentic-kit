// SPDX-License-Identifier: Apache-2.0
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { approveDream, hasApprovedDream } from "../public/agentic/amaphupho-account.js";
import {
  SYMBOL_IDS,
  SYMBOL_WORDS,
  deeperReading,
  dreamPatterns,
  extractSymbols,
  hasSavedReading,
  journalNotes,
  listJournal,
  readingUnderWay,
  registerActions,
  resetJournalForTests,
  sameWords,
  saveJournalNote,
  saveReadingNote,
  setReadingsSource,
  wordsSentFor,
} from "../public/agentic/site-actions.js";

const here = path.dirname(new URL(import.meta.url).pathname);
const source = fs.readFileSync(path.join(here, "../public/agentic/site-actions.js"), "utf8");

function registry() {
  const actions = [];
  return {
    actions,
    register(definition) {
      actions.push(definition);
    },
  };
}

function registered() {
  const made = registry();
  registerActions(made);
  return Object.fromEntries(made.actions.map((action) => [action.name, action]));
}

test("the private journal lists starter notes, saves, and counts patterns", () => {
  assert.match(source, /SPDX-License-Identifier: Apache-2\.0/);
  assert.equal(source.includes("supabase"), false);
  // One import only: the link to the visitor's amaphupho account, for the deeper reading.
  assert.deepEqual(source.match(/from ['"][^'"]+['"]/g), ['from "./amaphupho-account.js"']);

  resetJournalForTests();
  const byName = registered();
  assert.deepEqual(Object.keys(byName).sort(), [
    "ask_amaphupho_for_deeper_reading",
    "dream_patterns",
    "list_journal_entries",
    "save_journal_note",
  ]);

  const before = byName.list_journal_entries.execute({});
  assert.equal(before.ok, true);
  assert.equal(before.saved, true);
  assert.equal(before.entries.length, 3);
  assert.equal(before.entries.every((entry) => entry.example === true), true);

  const saved = byName.save_journal_note.execute({
    dreamText: "I dreamed of a river beside the house.",
    title: "River house",
  });
  assert.equal(saved.ok, true);
  assert.equal(saved.saved, true);
  assert.equal(saved.sentByThisAction, false);
  assert.deepEqual(saved.entry.symbols, ["river", "house"]);

  const after = listJournal({});
  assert.equal(after.entries.length, before.entries.length + 1);
  assert.equal(after.entries[0].title, "River house");
  assert.equal(after.entries[0].example, undefined);

  const patterns = dreamPatterns();
  assert.equal(patterns.ok, true);
  const names = patterns.patterns.map((row) => row.name);
  assert.equal(names.includes("river"), true);
  assert.equal(names.includes("house"), true);
  assert.deepEqual(extractSymbols("snakes and water"), ["snakes", "water"]);
});

test("saving asks nothing, and only the deeper reading asks first", () => {
  const byName = registered();
  const effects = Object.fromEntries(Object.values(byName).map((action) => [action.name, action.effect]));
  assert.deepEqual(effects, {
    ask_amaphupho_for_deeper_reading: "irreversible",
    dream_patterns: "read",
    list_journal_entries: "read",
    save_journal_note: "write",
  });
  // No browser box in this file: the page's own dialog asks, once, for the one action.
  assert.doesNotMatch(source, /\bconfirm\s*\(/);
  assert.doesNotMatch(source, /\balert\s*\(|\bprompt\s*\(/);
});

test("a save says where the note is kept, and refuses plainly", () => {
  resetJournalForTests();
  const saved = saveJournalNote({ dreamText: "Cattle at the river." });
  assert.equal(saved.ok, true);
  // Node has no browser storage here, so the receipt must not claim the browser kept it.
  assert.equal(saved.where, "this tab only, until you close it");
  assert.equal(saveJournalNote({ dreamText: "   " }).ok, false);
  assert.equal(saveJournalNote({ dreamText: "x".repeat(501) }).ok, false);
  assert.equal(typeof saveJournalNote({}).reason, "string");
});

test("a browser that refuses to store gives ok false, not a crash", () => {
  resetJournalForTests();
  const before = listJournal({}).entries.length;
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    },
  });
  try {
    const refused = saveJournalNote({ dreamText: "A river." });
    assert.equal(refused.ok, false);
    assert.equal(refused.saved, false);
    assert.match(refused.reason, /would not let the note be saved/);
    // Reading still works, from the examples.
    assert.equal(listJournal({}).entries.length, 3);
  } finally {
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete globalThis.localStorage;
  }
  assert.equal(listJournal({}).entries.length, before);
});

test("stored notes this page cannot read do not break the journal", () => {
  resetJournalForTests();
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const held = { value: null, writes: 0 };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => held.value,
      setItem: (name, value) => {
        held.value = value;
        held.writes += 1;
      },
      removeItem: () => {
        held.value = null;
      },
    },
  });
  try {
    // A note that is not a note is dropped; a note with odd parts is still shown.
    held.value = JSON.stringify([null, 7, "words", { id: "a", title: "Mine", date: "2026-12-01", excerpt: "A river.", symbols: 5 }, { id: "b", symbols: ["water", 3] }]);
    const listed = listJournal({}).entries;
    assert.deepEqual(listed.map((note) => note.id), ["a", "b"]);
    assert.deepEqual(listed[0].symbols, []);
    assert.deepEqual(listed[1].symbols, ["water"]);
    assert.equal(listed[1].title, "Dream note");
    assert.deepEqual(dreamPatterns().patterns.map((row) => row.name), ["water"]);
    assert.equal(saveJournalNote({ dreamText: "Snakes by the door." }).ok, true);
    assert.equal(listJournal({}).entries.length, 3);

    // Something that is not a list at all is left alone, and the examples are shown.
    for (const odd of ["{not json", JSON.stringify({ a: 1 }), "42"]) {
      held.value = odd;
      held.writes = 0;
      assert.equal(listJournal({}).entries.length, 3);
      assert.equal(listJournal({}).entries.every((note) => note.example), true);
      assert.equal(dreamPatterns().ok, true);
      assert.equal(held.writes, 0, "reading never writes over what is stored");
      assert.equal(held.value, odd);
    }
  } finally {
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete globalThis.localStorage;
  }
});

test("the deeper reading action sends only words the visitor agreed to", async () => {
  const action = registered().ask_amaphupho_for_deeper_reading;
  assert.equal(action.effect, "irreversible");
  assert.equal(action.inputSchema.required, undefined);
  assert.deepEqual(Object.keys(action.inputSchema.properties), ["dream"]);
  assert.equal(action.inputSchema.properties.dream.maxLength, 2000);
  assert.equal(action.inputSchema.additionalProperties, false);

  // Called without the visitor's yes it sends nothing, whatever it is given.
  const cold = await action.execute({ dream: "I was in a river with my grandmother." }, {});
  assert.deepEqual(cold, { ok: false, status: "not_agreed", sentAnything: false, note: "The visitor has not agreed to send a dream. Nothing was sent." });
  assert.equal(JSON.stringify(cold).includes("river"), false);
  // An empty address switches it off.
  assert.equal((await deeperReading({}, { base: "" })).status, "not_open_yet");

  // Switched on, with a signed-in tab.
  const sent = [];
  const store = new Map([["amaphupho.account.pass.v1", JSON.stringify({ token: "pass-for-tests-0123456789", expiresAt: 10 ** 15, credits: 3 })]]);
  const over = {
    base: "https://www.amaphupho.co.za",
    origin: "https://agentic.amaphupho.co.za",
    storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) },
    fetch: async (url, options) => {
      sent.push({ url, body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({ reading: "A made-up reading for the test.", credits_left: 2 }) };
    },
  };
  // Without the visitor's yes, the dream the assistant passed in is not sent.
  const unasked = await deeperReading({}, over);
  assert.equal(unasked.status, "not_agreed");
  assert.equal(unasked.sentAnything, false);
  assert.deepEqual(sent, []);

  // With a yes, the agreed words are sent once, and only those words.
  approveDream("  I was in a river with my grandmother.  ");
  const shown = await deeperReading({}, over);
  assert.equal(shown.ok, true);
  assert.equal(shown.status, "shown");
  assert.equal(shown.sentAnything, true);
  assert.equal(shown.reading, "A made-up reading for the test.");
  assert.equal(shown.creditsLeft, 2);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://www.amaphupho.co.za/.netlify/functions/agenticReading");
  assert.deepEqual(Object.keys(sent[0].body), ["dream", "request_id"]);
  assert.equal(sent[0].body.dream, "I was in a river with my grandmother.");
  // One yes sends one dream.
  assert.equal(hasApprovedDream(), false);
  assert.equal((await deeperReading({}, over)).status, "not_agreed");
  assert.equal(sent.length, 1);

  // This file itself cannot reach the network or open a window; amaphupho-account.js does the sending.
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
  assert.doesNotMatch(source, /window\.open|location\.(href|assign|replace)|\.postMessage\s*\(/);
});

test("the page can ask whether a dream is on its way, until its answer or the news that there is none", async () => {
  const store = new Map([["amaphupho.account.pass.v1", JSON.stringify({ token: "pass-for-tests-0123456789", expiresAt: 10 ** 15, credits: 9 })]]);
  const waiting = [];
  const over = {
    base: "https://www.amaphupho.co.za",
    origin: "https://agentic.amaphupho.co.za",
    storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) },
    fetch: () => new Promise((answer, fail) => waiting.push({ answer, fail })),
  };
  assert.equal(readingUnderWay(), false);
  // Nothing agreed to: nothing is on its way.
  await deeperReading({}, over);
  assert.equal(waiting.length, 0);
  assert.equal(readingUnderWay(), false);

  const endings = {
    "a reading": (one) => one.answer({ ok: true, status: 200, json: async () => ({ reading: "A made-up reading for the test.", credits_left: 8 }) }),
    "an error": (one) => one.answer({ ok: false, status: 500, json: async () => ({}) }),
    "no answer": (one) => one.fail(new TypeError("no network")),
  };
  for (const [name, end] of Object.entries(endings)) {
    approveDream("I was in a river with my grandmother.");
    const under = deeperReading({}, over);
    // The yes is used up at once, so from here only this tells the page to keep waiting.
    assert.equal(hasApprovedDream(), false, name);
    assert.equal(readingUnderWay(), true, name);
    end(waiting.pop());
    await under;
    assert.equal(readingUnderWay(), false, name);
  }
});

test("the page can ask which words a deeper reading was written for, and the action's answer never says", async () => {
  resetJournalForTests();
  const store = new Map([["amaphupho.account.pass.v1", JSON.stringify({ token: "pass-for-tests-0123456789", expiresAt: 10 ** 15, credits: 9 })]]);
  let fails = false;
  const over = {
    base: "https://www.amaphupho.co.za",
    origin: "https://agentic.amaphupho.co.za",
    storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) },
    fetch: async (url, options) => {
      const { dream } = JSON.parse(options.body);
      if (fails) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ reading: `  Made-up reading, ${dream.length} characters.\n`, credits_left: 2 }) };
    },
  };
  const ask = async (dream) => {
    approveDream(dream);
    return deeperReading({}, over);
  };
  const river = await ask("  MARKRIVER I stood in a river.  ");
  const house = await ask("MARKHOUSE The house had no doors at all.");
  // Two readings, asked for one after the other: each keeps its own words.
  assert.equal(wordsSentFor(river.reading), "MARKRIVER I stood in a river.");
  assert.equal(wordsSentFor(`\n${house.reading} `), "MARKHOUSE The house had no doors at all.");
  assert.doesNotMatch(JSON.stringify([river, house]), /MARK/);
  // Text this page did not ask for, and odd input, have no words.
  for (const odd of ["Another reading.", "", "  ", null, undefined, 7, {}]) assert.equal(wordsSentFor(odd), "");
  // A sending that did not bring a reading back leaves nothing behind.
  fails = true;
  assert.equal((await ask("MARKLOST Snakes on the path.")).status, "failed");
  fails = false;
  assert.equal(wordsSentFor("MARKLOST Snakes on the path."), "");
  // Only the newest few are remembered.
  for (let n = 1; n <= 8; n += 1) await ask(`Cattle ${"x".repeat(50 + n)}`);
  assert.equal(wordsSentFor(river.reading), "");
  resetJournalForTests();
  assert.equal(wordsSentFor(house.reading), "");
});

test("one shared list of the six symbol names", () => {
  assert.deepEqual(SYMBOL_IDS, ["snakes", "water", "ancestors", "cattle", "house", "river"]);
  for (const word of SYMBOL_WORDS) {
    const found = extractSymbols(word);
    assert.equal(found.length, 1, word);
    assert.equal(SYMBOL_IDS.includes(found[0]), true, word);
  }
  assert.deepEqual(extractSymbols("dream about a river shaped like a snake"), ["river", "snakes"]);
});

// Made-up readings, in the shape the page shows them. The marker words must never reach an action's answer.
const DREAM = "I stood in a river beside my mother's house.";
const SHORT = "Here is what the dream symbol dictionary says about **river** and **house**.\n\n- **river**: SHORTMARK a made-up line about moving water.\n\nThese short notes are for reflection, not prediction.";
const DEEPER = "# A made-up title\n\n## Overview\n\nDEEPMARK a made-up overview [1].\n\n## Sources\n\n[1] A. Writer (2014). A made-up title. https://one.example/a";
const own = () => journalNotes().filter((note) => !note.example);

test("one note per dream: the words, the short reading, then the deeper reading in the same note", () => {
  resetJournalForTests();
  const first = saveReadingNote({ words: DREAM, title: "River house", short: SHORT });
  assert.equal(first.ok, true);
  assert.equal(first.withReadings, true);
  assert.equal(first.updated, undefined);
  assert.equal(first.cut, undefined);
  assert.equal(first.sentByThisAction, false);
  assert.deepEqual(first.entry.symbols, ["river", "house"]);
  assert.deepEqual(Object.keys(first.entry), ["id", "title", "date", "excerpt", "symbols"]);
  assert.equal(own().length, 1);
  assert.equal(own()[0].short, SHORT);
  assert.equal(own()[0].deeper, undefined);
  // A short dream is its own excerpt, so the whole words are not stored twice.
  assert.equal(own()[0].words, undefined);

  // The deeper reading for the same words lands in the same note: same id, date, title and place.
  const second = saveReadingNote({ words: `  ${DREAM.toUpperCase()}  `, title: "Another title", short: SHORT, deeper: DEEPER });
  assert.equal(second.ok, true);
  assert.equal(second.updated, true);
  assert.equal(second.entry.id, first.entry.id);
  assert.equal(second.entry.title, "River house");
  assert.equal(second.entry.date, first.entry.date);
  assert.equal(own().length, 1);
  assert.equal(journalNotes()[0].id, first.entry.id);
  assert.equal(own()[0].short, SHORT);
  assert.equal(own()[0].deeper, DEEPER);

  // Saving the same thing again changes nothing.
  const before = JSON.stringify(journalNotes());
  const again = saveReadingNote({ words: DREAM, short: SHORT, deeper: DEEPER });
  assert.equal(again.updated, true);
  assert.equal(JSON.stringify(journalNotes()), before);
  assert.equal(journalNotes().length, 4);
});

test("a reading that is stored is never replaced: a different one becomes a note of its own", () => {
  resetJournalForTests();
  const first = saveReadingNote({ words: DREAM, short: SHORT });
  const other = saveReadingNote({ words: DREAM, short: `${SHORT} A different ending.` });
  assert.equal(other.ok, true);
  assert.equal(other.updated, undefined);
  assert.notEqual(other.entry.id, first.entry.id);
  assert.equal(own().length, 2);
  assert.equal(own()[0].short, `${SHORT} A different ending.`);
  assert.equal(own()[1].short, SHORT, "the first note is untouched");
  // The deeper reading goes to the newest note that can take it, and is never replaced either.
  saveReadingNote({ words: DREAM, deeper: DEEPER });
  assert.equal(own().length, 2);
  assert.equal(own()[0].deeper, DEEPER);
  assert.equal(own()[1].deeper, undefined);
  saveReadingNote({ words: DREAM, deeper: `${DEEPER} More.` });
  assert.equal(own().length, 2);
  assert.equal(own()[1].deeper, `${DEEPER} More.`, "the older note had no deeper reading yet");
  saveReadingNote({ words: DREAM, deeper: "A third made-up reading." });
  assert.equal(own().length, 3);
  assert.equal(own()[1].deeper, DEEPER);
  assert.equal(own()[2].deeper, `${DEEPER} More.`);
});

test("words that an example note has too become a note of the visitor's own", () => {
  resetJournalForTests();
  const examples = JSON.stringify(journalNotes());
  const example = journalNotes()[0];
  assert.equal(example.example, true);
  const saved = saveReadingNote({ words: example.excerpt, short: SHORT });
  assert.equal(saved.updated, undefined);
  assert.notEqual(saved.entry.id, example.id);
  assert.equal(own().length, 1);
  assert.equal(own()[0].short, SHORT);
  assert.equal(JSON.stringify(journalNotes().slice(1)), examples, "the examples are untouched");
  assert.equal(hasSavedReading(example.excerpt, "short", SHORT), true);
});

test("the page gets copies of the notes: changing them changes nothing that is kept", () => {
  resetJournalForTests();
  saveReadingNote({ words: DREAM, short: SHORT });
  const before = JSON.stringify(journalNotes());
  const got = journalNotes();
  got[0].short = "Changed.";
  got[0].symbols.push("changed");
  got.pop();
  assert.equal(JSON.stringify(journalNotes()), before);
});

test("a dream and then a question about it are two notes, each with its own reading", () => {
  resetJournalForTests();
  saveReadingNote({ words: DREAM, short: SHORT });
  saveReadingNote({ words: "What does water mean?", short: "A made-up line about water." });
  assert.equal(own().length, 2);
  assert.equal(own()[0].excerpt, "What does water mean?");
  assert.equal(own()[0].short, "A made-up line about water.");
  assert.equal(own()[1].excerpt, DREAM);
  assert.equal(own()[1].short, SHORT);
});

test("the same words: letter case, white space and closing punctuation do not count", () => {
  assert.equal(sameWords("A river.", "a river"), true);
  assert.equal(sameWords("A  river\nby the\thouse!?", "a river by the house"), true);
  assert.equal(sameWords("  A river  ", "A river"), true);
  assert.equal(sameWords("A river", "A river and a house"), false);
  assert.equal(sameWords("A river. A house", "A river A house"), false, "punctuation inside the words counts");
  assert.equal(sameWords("", ""), false);
  assert.equal(sameWords("?!", "?!"), false);
  assert.equal(sameWords(null, undefined), false);
  assert.equal(sameWords(7, "7"), true);
  // Only the first 2,000 characters count, which is as long as a dream can be.
  const long = `${"river ".repeat(400)}`;
  assert.equal(long.length > 2000, true);
  assert.equal(sameWords(`${long}one ending`, `${long}another ending`), true);
  assert.equal(sameWords(`house ${long}`, `river ${long}`), false);
});

test("sizes: a long dream keeps its whole words, a long reading is cut and says so", () => {
  resetJournalForTests();
  const words = `${"I walked by the river and saw cattle. ".repeat(40)}`.trim();
  assert.equal(words.length > 500 && words.length <= 2000, true);
  const saved = saveReadingNote({ words, short: "x".repeat(9000) });
  assert.equal(saved.ok, true);
  assert.equal(saved.cut, undefined);
  const note = own()[0];
  assert.equal(note.words, words);
  assert.equal(note.excerpt.length <= 500, true);
  assert.match(note.excerpt, /\.\.\.$/);
  assert.equal(words.startsWith(note.excerpt.slice(0, -3)), true);
  assert.equal(saved.entry.excerpt, note.excerpt);
  assert.equal(note.short.length, 8000);
  assert.match(note.short, /x \.\.\.$/);
  // The cut reading counts as the same reading the next time.
  assert.equal(saveReadingNote({ words, short: "x".repeat(9000) }).updated, true);
  assert.equal(own().length, 1);
  assert.equal(hasSavedReading(words, "short", "x".repeat(9000)), true);

  // Words past the longest dream are cut, and the receipt says so.
  const tooLong = `${"A house by the water. ".repeat(100)}`;
  assert.equal(tooLong.trim().length > 2000, true);
  const cut = saveReadingNote({ words: tooLong, short: SHORT });
  assert.equal(cut.ok, true);
  assert.equal(cut.cut, true);
  assert.equal(own()[0].words.length <= 2000, true);
  assert.equal(tooLong.startsWith(own()[0].words), true);
  // The same long words find the same note again.
  assert.equal(saveReadingNote({ words: tooLong, deeper: DEEPER }).updated, true);
  assert.equal(own()[0].deeper, DEEPER);

  // The edges: 500 characters are an excerpt, one more is a long dream; 2,000 are kept whole.
  const lengths = (size) => {
    const given = "riverbank ".repeat(300).slice(0, size - 1) + "x";
    const done = saveReadingNote({ words: given, deeper: `${DEEPER} ${size}` });
    assert.equal(done.withReadings, true, "a deeper reading alone is a reading kept");
    const kept = own()[0];
    assert.equal(kept.words === undefined ? kept.excerpt : kept.words, given.slice(0, 2000).trim());
    if (kept.words !== undefined) {
      assert.match(kept.excerpt, / riverbank\.\.\.$/, "cut at a whole word");
      assert.equal(given.startsWith(kept.excerpt.slice(0, -3)), true);
    }
    return [kept.excerpt.length <= 500, kept.words !== undefined, done.cut === true];
  };
  assert.deepEqual(lengths(500), [true, false, false]);
  assert.deepEqual(lengths(501), [true, true, false]);
  assert.deepEqual(lengths(2000), [true, true, false]);
  assert.deepEqual(lengths(2001), [true, true, true]);
  assert.deepEqual(lengths(2500), [true, true, true]);
  // One very long word is cut where it stands. A symbol in the part that is not kept is not noticed.
  saveReadingNote({ words: "x".repeat(501), short: SHORT });
  assert.equal(own()[0].excerpt, `${"x".repeat(497)}...`);
  assert.deepEqual(saveReadingNote({ words: `A river ${"x ".repeat(1000)}and snakes`, short: SHORT }).entry.symbols, ["river"]);

  // A deeper reading as long as amaphupho may send is kept whole.
  const whole = "y".repeat(20000);
  saveReadingNote({ words: "A snake at the door.", deeper: whole });
  assert.equal(own()[0].deeper, whole);

  // No words: refused like any other save. Readings that are not text are left out.
  assert.equal(saveReadingNote({ words: "   ", short: SHORT }).ok, false);
  assert.equal(saveReadingNote({}).ok, false);
  assert.equal(saveReadingNote().ok, false);
  const plain = saveReadingNote({ words: "Cattle in the yard.", short: 7, deeper: { a: 1 } });
  assert.equal(plain.ok, true);
  assert.equal(plain.withReadings, undefined);
  assert.equal(own()[0].short, undefined);
  assert.equal(own()[0].deeper, undefined);
});

test("a saved reading never reaches an action's answer, so it never reaches an AI provider", () => {
  resetJournalForTests();
  const byName = registered();
  const receipts = [
    saveReadingNote({ words: DREAM, title: "River house", short: SHORT }),
    saveReadingNote({ words: DREAM, deeper: DEEPER }),
    saveReadingNote({ words: DREAM, short: SHORT, deeper: DEEPER }),
  ];
  setReadingsSource(() => ({ short: SHORT, deeper: DEEPER }));
  receipts.push(byName.save_journal_note.execute({ dreamText: "Snakes near the water.", title: "Snakes" }));
  receipts.push(byName.list_journal_entries.execute({}));
  receipts.push(byName.list_journal_entries.execute({ query: "river" }));
  receipts.push(byName.dream_patterns.execute({}));
  receipts.push(listJournal({}));
  receipts.push(dreamPatterns());
  const said = JSON.stringify(receipts);
  assert.equal(said.includes("SHORTMARK"), false);
  assert.equal(said.includes("DEEPMARK"), false);
  assert.equal(said.includes("one.example"), false);
  for (const entry of listJournal({}).entries) {
    assert.deepEqual(Object.keys(entry).filter((key) => key !== "example"), ["id", "title", "date", "excerpt", "symbols"]);
  }
  // A search finds a note by its title and its first words only, never by a reading in it, so
  // the answer does not tell what a reading says. The same goes for the end of a long dream.
  saveReadingNote({ words: `${"I walked by the river. ".repeat(30)}TAILMARK`, short: SHORT });
  for (const query of ["SHORTMARK", "deepmark", "one.example", "TAILMARK"]) {
    assert.deepEqual(byName.list_journal_entries.execute({ query }).entries, [], query);
    assert.deepEqual(listJournal({ query }).entries, [], query);
  }
  assert.equal(listJournal({ query: "walked by the river" }).entries.length, 1);
  assert.equal(JSON.stringify([listJournal({}), dreamPatterns()]).includes("TAILMARK"), false);
  // The journal on the page is the one place that reads them.
  assert.equal(JSON.stringify(journalNotes()).includes("SHORTMARK"), true);
  assert.equal(JSON.stringify(journalNotes()).includes("DEEPMARK"), true);
  assert.equal(own().length, 3);
  // The example notes never hold a reading.
  assert.equal(journalNotes().filter((note) => note.example).every((note) => !("short" in note) && !("deeper" in note) && !("words" in note)), true);
  resetJournalForTests();
});

test("a typed save keeps the reading on screen for the same words, and only then", () => {
  resetJournalForTests();
  const asked = [];
  const look = (words) => {
    asked.push(words);
    return sameWords(words, DREAM) ? { short: SHORT, deeper: "" } : null;
  };
  // Without a source, a save is the plain note it always was.
  const plain = saveJournalNote({ dreamText: DREAM, title: "River house" });
  assert.equal(plain.ok, true);
  assert.equal(plain.withReadings, undefined);
  assert.equal(own()[0].short, undefined);
  assert.deepEqual(asked, []);
  // With the source, the reading is added to the note that already holds these words.
  const kept = saveJournalNote({ dreamText: `${DREAM} `, title: "River house" }, { readings: look });
  assert.equal(kept.ok, true);
  assert.equal(kept.withReadings, true);
  assert.equal(kept.updated, true);
  assert.equal(kept.entry.id, plain.entry.id);
  assert.equal(own().length, 1);
  assert.equal(own()[0].short, SHORT);
  assert.deepEqual(asked, [DREAM]);
  // Other words: a plain note, as before.
  const other = saveJournalNote({ dreamText: "Cattle at the gate." }, { readings: look });
  assert.equal(other.withReadings, undefined);
  assert.equal(own().length, 2);
  assert.equal(own()[0].short, undefined);
  // A source that throws, or gives something odd, is the same as no source.
  for (const odd of [() => { throw new Error("no"); }, () => "words", () => ({ short: 5, deeper: [] }), () => ({ short: "   " })]) {
    const saved = saveJournalNote({ dreamText: "A house on a hill." }, { readings: odd });
    assert.equal(saved.ok, true);
    assert.equal(saved.withReadings, undefined);
  }
  assert.equal(saveJournalNote({ dreamText: "A house." }, null).ok, true);
  // The typed save keeps its own limits.
  assert.equal(saveJournalNote({ dreamText: "x".repeat(501) }, { readings: () => ({ short: SHORT }) }).ok, false);
  assert.equal(saveJournalNote({ dreamText: "  " }, { readings: () => ({ short: SHORT }) }).ok, false);

  // The chat's save action asks the page's own source, and nothing else.
  resetJournalForTests();
  const action = registered().save_journal_note;
  setReadingsSource(look);
  const viaAction = action.execute({ dreamText: DREAM, title: "River house" }, { signal: null, secret: "not passed on" });
  assert.equal(viaAction.withReadings, true);
  assert.equal(own()[0].short, SHORT);
  setReadingsSource("not a function");
  assert.equal(action.execute({ dreamText: "Water in the house." }).withReadings, undefined);
  setReadingsSource(look);
  resetJournalForTests();
  assert.equal(action.execute({ dreamText: DREAM }).withReadings, undefined, "a reset clears the source");
  assert.match(source, /execute: \(args\) => saveJournalNote\(args \|\| \{\}, \{ readings: readingsOnScreen \}\)/);
});

test("a button can tell that its reading is already kept", () => {
  resetJournalForTests();
  assert.equal(hasSavedReading(DREAM, "short", SHORT), false);
  saveReadingNote({ words: DREAM, short: SHORT });
  assert.equal(hasSavedReading(DREAM, "short", SHORT), true);
  assert.equal(hasSavedReading(`${DREAM.toLowerCase()}  `, "short", `  ${SHORT}  `), true);
  assert.equal(hasSavedReading(DREAM, "deeper", SHORT), false);
  assert.equal(hasSavedReading(DREAM, "short", `${SHORT} more`), false);
  assert.equal(hasSavedReading("Another dream.", "short", SHORT), false);
  assert.equal(hasSavedReading(DREAM, "short", ""), false);
  assert.equal(hasSavedReading(DREAM, "short", null), false);
  saveReadingNote({ words: DREAM, deeper: DEEPER });
  assert.equal(hasSavedReading(DREAM, "deeper", DEEPER), true);
});

test("stored notes with odd reading fields are read safely", () => {
  resetJournalForTests();
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const held = { value: null };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => held.value,
      setItem: (name, value) => {
        held.value = value;
      },
      removeItem: () => {
        held.value = null;
      },
    },
  });
  try {
    held.value = JSON.stringify([
      { id: "a", title: "Mine", date: "2026-12-01", excerpt: "A river.", symbols: ["river"], short: 7, deeper: { a: 1 }, words: ["x"] },
      { id: "b", title: "Kept", date: "2026-12-02", excerpt: "A house.", symbols: ["house"], short: "A made-up short reading.", deeper: "z".repeat(30000), words: "w".repeat(5000) },
      { id: "c", example: true, title: "Example", date: "2026-03-02", excerpt: "An example.", symbols: [], short: "Not for an example.", deeper: "Nor this." },
      { id: "d", title: "Blank", date: "2026-12-03", excerpt: "A door.", symbols: [], short: "   ", deeper: "\n", words: " " },
    ]);
    const notes = journalNotes();
    assert.deepEqual(notes.map((note) => note.id), ["a", "b", "c", "d"]);
    for (const at of [0, 3]) assert.deepEqual(Object.keys(notes[at]), ["id", "title", "date", "excerpt", "symbols"]);
    assert.equal(notes[1].short, "A made-up short reading.");
    assert.equal(notes[1].deeper.length, 20000);
    assert.equal(notes[1].words.length, 2000);
    assert.equal("short" in notes[2] || "deeper" in notes[2], false);
    // A save in the browser's own storage says so, and keeps the readings there.
    const saved = saveReadingNote({ words: "A river.", short: SHORT });
    assert.equal(saved.where, "this browser only");
    assert.equal(saved.updated, true);
    assert.equal(JSON.parse(held.value)[0].short, SHORT);
    assert.equal(JSON.parse(held.value)[1].deeper.length, 20000);
  } finally {
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete globalThis.localStorage;
  }
});

test("a browser that refuses to store a reading gives ok false, not a crash", () => {
  resetJournalForTests();
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    },
  });
  try {
    const refused = saveReadingNote({ words: DREAM, short: SHORT });
    assert.equal(refused.ok, false);
    assert.equal(refused.saved, false);
    assert.match(refused.reason, /would not let the note be saved/);
  } finally {
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete globalThis.localStorage;
  }
});
