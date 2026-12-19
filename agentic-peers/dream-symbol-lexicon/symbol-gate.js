// SPDX-License-Identifier: Apache-2.0
// Allow-list for a lexicon call. The ids come from the dictionary data file.
import { LEXICON, SYMBOL_IDS } from "./lexicon-data.js";

const ALIASES = new Map();
for (const id of SYMBOL_IDS) {
  ALIASES.set(id, id);
  for (const alias of LEXICON[id].aliases || []) {
    ALIASES.set(alias, id);
  }
}

const NAME = "[a-z]+";
const LIST = new RegExp(`^${NAME}(?:\\s*,\\s*${NAME})*$`);

/**
 * Accept a comma-separated list of symbol names, and nothing else.
 *
 * :param text: The text a caller wants to send to the lexicon.
 * :return: {ok: true, symbols} or {ok: false, reason}. The reason never quotes the text.
 */
export function parseSymbolRequest(text) {
  const raw = String(text ?? "").trim().toLowerCase();
  if (!raw) {
    return { ok: false, reason: "Name one or more symbols, separated by commas." };
  }
  if (raw.length > 80 || !LIST.test(raw)) {
    return { ok: false, reason: "Send only symbol names, separated by commas, not a dream." };
  }
  const symbols = [...new Set(raw.split(",").map((part) => ALIASES.get(part.trim())).filter(Boolean))];
  const unknown = raw.split(",").map((part) => part.trim()).some((part) => !ALIASES.has(part));
  if (unknown) {
    return { ok: false, reason: "That name is not in this dictionary." };
  }
  if (symbols.length > 8) {
    return { ok: false, reason: "Send at most 8 symbol names." };
  }
  return { ok: true, symbols };
}

export { SYMBOL_IDS };
