// SPDX-License-Identifier: Apache-2.0
// Looks up example entries. The entries are in example-lexicon.js.
// This file does not contain a glossary.
import { parseSymbolRequest } from "./symbol-gate.js";
import { EXAMPLE_LEXICON } from "./example-lexicon.js";

export const ATTRIBUTION = "IsiZulu and isiXhosa dream symbol dictionary";

/**
 * The page this reply should be credited to. In the browser that is this origin.
 *
 * :return: An absolute URL, or the local origin when there is no page.
 */
export function attributionUrl() {
  if (typeof location !== "undefined" && location.origin && location.origin !== "null") {
    return `${location.origin}/`;
  }
  return "http://127.0.0.1:8081/";
}

/**
 * Look up symbol ids in the example file. The raw text is never copied into the result.
 *
 * :param raw: A comma-separated list of symbol ids.
 * :return: A reading with attribution, or {ok: false, reason}.
 */
export function lookupSymbols(raw) {
  const parsed = parseSymbolRequest(raw);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason };
  }
  return {
    ok: true,
    attribution: ATTRIBUTION,
    attributionUrl: attributionUrl(),
    inDictionary: true,
    example: true,
    readings: parsed.symbols.map((id) => {
      const row = EXAMPLE_LEXICON[id];
      return {
        symbol: id,
        ...(row.names ? { names: row.names } : {}),
        reading: row.reading,
        related: row.related,
        curatedReading: row.curatedReading,
      };
    }),
  };
}

function renderList() {
  const list = document.querySelector("#lexicon-list");
  if (!list) return;
  list.replaceChildren();
  for (const id of Object.keys(EXAMPLE_LEXICON)) {
    const row = EXAMPLE_LEXICON[id];
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = id;
    const related = row.related.length ? ` Related ids in this example: ${row.related.join(", ")}.` : "";
    const labels = row.names
      ? `${Object.entries(row.names).map(([label, word]) => `${label} ${word}.`).join(" ")} `
      : "";
    const checked = row.curatedReading ? ` ${row.curatedReading}` : " A longer checked reading is not written yet.";
    item.append(name, ` : ${labels}${row.reading}${related}${checked}`);
    list.append(item);
  }
}

if (typeof document !== "undefined") {
  renderList();
}
