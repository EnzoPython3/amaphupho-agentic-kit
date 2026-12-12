// SPDX-License-Identifier: Apache-2.0
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "./site-actions.js";

function registry() {
  const actions = [];
  return {
    actions,
    register(definition) {
      actions.push(definition);
    },
  };
}

test("the sample journal lists examples and does not save", () => {
  const sourcePath = path.join(path.dirname(new URL(import.meta.url).pathname), "site-actions.js");
  const source = fs.readFileSync(sourcePath, "utf8");
  assert.match(source, /SPDX-License-Identifier: Apache-2\.0/);
  assert.equal(source.includes("supabase"), false);
  assert.doesNotMatch(source, /from ['"]/);

  const registered = registry();
  registerActions(registered);
  const byName = Object.fromEntries(registered.actions.map((action) => [action.name, action]));
  assert.deepEqual(Object.keys(byName).sort(), ["dream_patterns", "list_journal_entries", "save_journal_note"]);

  const before = byName.list_journal_entries.execute({});
  assert.equal(before.ok, true);
  assert.equal(before.saved, false);
  assert.equal(before.entries.length, 2);

  const saved = byName.save_journal_note.execute({ dreamText: "Please keep this sentence.", title: "Keep" });
  assert.equal(saved.ok, false);
  assert.equal(saved.saved, false);
  assert.equal(JSON.stringify(saved).includes("Please keep"), false);

  const after = byName.list_journal_entries.execute({});
  assert.equal(after.entries.length, before.entries.length);

  const patterns = byName.dream_patterns.execute();
  assert.equal(patterns.ok, true);
  assert.equal(JSON.stringify(patterns).includes("not saved"), false);
  assert.equal(JSON.stringify(patterns).includes("stand-in"), false);
  assert.deepEqual(
    patterns.patterns.map((row) => row.name),
    ["example", "sample"],
  );
});
