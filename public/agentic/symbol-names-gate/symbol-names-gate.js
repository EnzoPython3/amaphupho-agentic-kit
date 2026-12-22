// SPDX-License-Identifier: Apache-2.0
// A small check for a comma-separated list of names.
// Copy this file on its own. It has no app imports and no name list of its own.
// Pass the names you allow.

/**
 * Accept a comma-separated list of allowed names, and nothing else.
 *
 * :param text: The text a caller wants to send.
 * :param options: { allowed: string[], max: number }. allowed is required.
 * :return: {ok: true, symbols} or {ok: false, reason}. The reason never quotes the text.
 */
export function checkSymbolNames(text, options = {}) {
  const allowedList = Array.isArray(options.allowed) ? options.allowed : [];
  if (!allowedList.length) {
    return { ok: false, reason: "Pass the names this check may allow." };
  }
  const allowed = new Set(allowedList.map((name) => String(name).toLowerCase()));
  const max = Number.isInteger(options.max) ? options.max : 8;
  const raw = String(text ?? "").trim().toLowerCase();
  if (!raw) {
    return { ok: false, reason: "Name one or more items, separated by commas." };
  }
  if (raw.length > 80 || !/^[a-z]+(?:\s*,\s*[a-z]+)*$/.test(raw)) {
    return { ok: false, reason: "Send only names, separated by commas, not a sentence." };
  }
  const symbols = [...new Set(raw.split(",").map((part) => part.trim()))];
  if (symbols.length > max) {
    return { ok: false, reason: `Send at most ${max} names.` };
  }
  if (symbols.some((symbol) => !allowed.has(symbol))) {
    return { ok: false, reason: "That name is not in the allowed list." };
  }
  return { ok: true, symbols };
}
