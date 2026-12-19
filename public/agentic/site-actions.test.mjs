// SPDX-License-Identifier: Apache-2.0
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dreamPatterns,
  extractSymbols,
  listJournal,
  registerActions,
  resetJournalForTests,
  saveJournalNote,
} from "./site-actions.js";

function registry() {
  const actions = [];
  return {
    actions,
    register(definition) {
      actions.push(definition);
    },
  };
}

test("the private journal lists starter notes, saves, and counts patterns", () => {
  const sourcePath = path.join(path.dirname(new URL(import.meta.url).pathname), "site-actions.js");
  const source = fs.readFileSync(sourcePath, "utf8");
  assert.match(source, /SPDX-License-Identifier: Apache-2\.0/);
  assert.equal(source.includes("supabase"), false);
  assert.doesNotMatch(source, /from ['"]/);

  resetJournalForTests();
  const registered = registry();
  registerActions(registered);
  const byName = Object.fromEntries(registered.actions.map((action) => [action.name, action]));
  assert.deepEqual(Object.keys(byName).sort(), ["dream_patterns", "list_journal_entries", "save_journal_note"]);

  const before = byName.list_journal_entries.execute({});
  assert.equal(before.ok, true);
  assert.equal(before.saved, true);
  assert.equal(before.entries.length, 3);

  const saved = byName.save_journal_note.execute({
    dreamText: "I dreamed of a river beside the house.",
    title: "River house",
  });
  assert.equal(saved.ok, true);
  assert.equal(saved.saved, true);
  assert.deepEqual(saved.entry.symbols, ["river", "house"]);

  const after = listJournal({});
  assert.equal(after.entries.length, before.entries.length + 1);
  assert.equal(after.entries[0].title, "River house");

  const patterns = dreamPatterns();
  assert.equal(patterns.ok, true);
  const names = patterns.patterns.map((row) => row.name);
  assert.equal(names.includes("river"), true);
  assert.equal(names.includes("house"), true);
  assert.deepEqual(extractSymbols("snakes and water"), ["snakes", "water"]);
});
