// SPDX-License-Identifier: Apache-2.0
// Tests for the drop-in name check. Node's built-in test runner. No app imports.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSymbolNames } from "../public/agentic/symbol-names-gate/symbol-names-gate.js";

const sourcePath = path.join(path.dirname(new URL(import.meta.url).pathname), "../public/agentic/symbol-names-gate/symbol-names-gate.js");

test("the drop-in gate allows names the caller lists and blocks a sentence", () => {
  const source = fs.readFileSync(sourcePath, "utf8");
  assert.match(source, /SPDX-License-Identifier: Apache-2\.0/);
  assert.equal(source.toLowerCase().includes("amaphupho"), false);
  assert.equal(source.includes("supabase"), false);
  assert.doesNotMatch(source, /from ['"]/);

  const missing = checkSymbolNames("one, two");
  assert.equal(missing.ok, false);

  const allowed = checkSymbolNames("one, two", { allowed: ["one", "two"] });
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.deepEqual(allowed.symbols, ["one", "two"]);
  }

  const blocked = checkSymbolNames("I walked past the shop.", { allowed: ["one", "two"] });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.reason.toLowerCase().includes("walked"), false);
  }
});

test("the gate refuses an empty list, too many names, and a name it was not given", () => {
  const empty = checkSymbolNames("   ", { allowed: ["one"] });
  assert.equal(empty.ok, false);

  const extra = checkSymbolNames("one, two, three", { allowed: ["one", "two", "three"], max: 2 });
  assert.equal(extra.ok, false);
  if (!extra.ok) {
    assert.match(extra.reason, /at most 2/);
  }

  const unknown = checkSymbolNames("one, four", { allowed: ["one", "two"] });
  assert.equal(unknown.ok, false);
  if (!unknown.ok) {
    assert.equal(unknown.reason.toLowerCase().includes("four"), false);
  }
});
