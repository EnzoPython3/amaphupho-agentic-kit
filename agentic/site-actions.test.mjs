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

test("one shared list of the six symbol names", () => {
  assert.deepEqual(SYMBOL_IDS, ["snakes", "water", "ancestors", "cattle", "house", "river"]);
  for (const word of SYMBOL_WORDS) {
    const found = extractSymbols(word);
    assert.equal(found.length, 1, word);
    assert.equal(SYMBOL_IDS.includes(found[0]), true, word);
  }
  assert.deepEqual(extractSymbols("dream about a river shaped like a snake"), ["river", "snakes"]);
});
