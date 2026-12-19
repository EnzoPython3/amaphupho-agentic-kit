// SPDX-License-Identifier: Apache-2.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupSymbols } from "./lexicon.js";
import { parseSymbolRequest } from "./symbol-gate.js";
import { LEXICON } from "./lexicon-data.js";

test("the dictionary holds the six verified symbols and source-backed names", () => {
  assert.deepEqual(Object.keys(LEXICON), ["snakes", "water", "ancestors", "cattle", "house", "river"]);
  assert.equal(LEXICON.snakes.names.isiZulu, "inyoka");
  assert.equal(LEXICON.snakes.names.isiXhosa, "inyoka");
  assert.equal(LEXICON.snakes.names.Sesotho, "noha");
  assert.equal(LEXICON.water.names.isiZulu, "amanzi");
  assert.equal(LEXICON.water.names.isiXhosa, undefined);
  assert.equal(LEXICON.ancestors.names.isiZulu, "amadlozi");
  assert.equal(LEXICON.cattle.names.Sesotho, "kgomo");
  assert.equal(LEXICON.house.names.isiZulu, "indlu");
  assert.equal(LEXICON.river.names.isiZulu, "umfula");
  assert.equal("fire" in LEXICON, false);
});

test("lookup accepts names and aliases, and refuses a dream sentence", () => {
  const parsed = parseSymbolRequest("snake, water");
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.symbols, ["snakes", "water"]);

  const found = lookupSymbols("snakes, river");
  assert.equal(found.ok, true);
  assert.equal(found.readings[0].names.isiZulu, "inyoka");

  const refused = lookupSymbols("I dreamed of a snake in the river.");
  assert.equal(refused.ok, false);
  assert.equal(String(refused.reason).toLowerCase().includes("dreamed"), false);
});
