// SPDX-License-Identifier: Apache-2.0
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEEPER_READING_URL,
  SYMBOL_IDS,
  SYMBOL_WORDS,
  deeperReadingReceipt,
  dreamPatterns,
  extractSymbols,
  listJournal,
  registerActions,
  resetJournalForTests,
  saveJournalNote,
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
  assert.doesNotMatch(source, /from ['"]/);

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

test("the deeper reading action sends nothing and opens nothing", () => {
  const action = registered().ask_amaphupho_for_deeper_reading;
  assert.deepEqual(action.inputSchema.required, ["visitorWords"]);
  assert.deepEqual(Object.keys(action.inputSchema.properties), ["visitorWords"]);
  assert.equal(action.inputSchema.additionalProperties, false);

  const receipt = action.execute({ visitorWords: "I would like a deeper reading of my river dream." });
  assert.deepEqual(receipt, deeperReadingReceipt());
  assert.equal(receipt.sentAnything, false);
  assert.equal(receipt.url, DEEPER_READING_URL);
  assert.equal(DEEPER_READING_URL, "https://www.amaphupho.co.za/");
  // The visitor's words never reach the receipt, so they cannot travel on from it.
  assert.equal(JSON.stringify(receipt).includes("river dream"), false);

  // Nothing in this file can reach the network or open a window.
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
  assert.doesNotMatch(source, /window\.open|location\.(href|assign|replace)|\.postMessage\s*\(/);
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
