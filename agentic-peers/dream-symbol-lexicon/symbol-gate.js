// SPDX-License-Identifier: Apache-2.0
// Allow-list for a lexicon call. The ids come from the example data file.
import { EXAMPLE_LEXICON } from "./example-lexicon.js";

export const SYMBOL_IDS = Object.keys(EXAMPLE_LEXICON);

const ALLOWED = new Set(SYMBOL_IDS);
const NAME = "[a-z]+(?:-[a-z]+)*";
const LIST = new RegExp(`^${NAME}(?:\\s*,\\s*${NAME})*$`);

/**
 * Accept a comma-separated list of example symbol ids, and nothing else.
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
  const symbols = [...new Set(raw.split(",").map((part) => part.trim()))];
  if (symbols.length > 8) {
    return { ok: false, reason: "Send at most 8 symbol names." };
  }
  if (symbols.some((symbol) => !ALLOWED.has(symbol))) {
    return { ok: false, reason: "That name is not in the example dictionary." };
  }
  return { ok: true, symbols };
}
