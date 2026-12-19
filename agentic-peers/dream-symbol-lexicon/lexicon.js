// SPDX-License-Identifier: Apache-2.0
// Looks up grounded dictionary entries. The entries are in lexicon-data.js.
import { parseSymbolRequest } from "./symbol-gate.js";
import { LEXICON } from "./lexicon-data.js";

export const ATTRIBUTION = "amaphupho dream symbol dictionary";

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
 * Look up symbol ids in the dictionary. The raw text is never copied into the result.
 *
 * :param raw: A comma-separated list of symbol names.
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
    readings: parsed.symbols.map((id) => {
      const row = LEXICON[id];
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
  for (const id of Object.keys(LEXICON)) {
    const row = LEXICON[id];
    const item = document.createElement("li");
    item.className = "symbol-card";
    const name = document.createElement("h2");
    name.textContent = id;
    const labels = document.createElement("p");
    labels.className = "muted";
    labels.textContent = row.names
      ? Object.entries(row.names).map(([label, word]) => `${label}: ${word}`).join(" · ")
      : "";
    const reading = document.createElement("p");
    reading.textContent = row.reading;
    const related = document.createElement("p");
    related.className = "muted";
    related.textContent = row.related.length ? `Related: ${row.related.join(", ")}` : "";
    item.append(name, labels, reading, related);
    list.append(item);
  }
}

if (typeof document !== "undefined") {
  renderList();
}
