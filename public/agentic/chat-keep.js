// SPDX-License-Identifier: Apache-2.0
// Keeps the recent chat for one short trip away from the page.
//
// When the visitor leaves to sign in on another site and comes back, the page loads afresh and
// the chat is gone. This file keeps the recent chat in the tab's own storage for that trip and
// hands it back once. It is pure logic: it never touches the page, and the storage object is
// always passed in. The page code that calls it draws the chat again.

/** The one storage key this file uses. */
export const KEPT_CHAT_KEY = "amaphupho.chat.kept.v1";
/** A kept chat older than this many minutes is dropped, not handed back. */
export const KEEP_MINUTES = 30;
/** The most turns kept. */
export const KEEP_TURNS = 24;
/** The most characters kept in all (texts and words added up). */
export const KEEP_CHARS = 120000;
/** The longest "told" text, and the longest words kept with one reading. */
export const KEEP_TOLD = 2000;

const VISITOR_TAIL = "\n\nCRUSE interaction:";
const REPLY_TAIL = "\n\nCRUSE presentation turn:";
const RECEIPTS = "Browser action receipts";
const KINDS = ["short", "deeper"];
const FUTURE_SLACK_MS = 60 * 1000;

function isObject(value) {
  return Boolean(value) && typeof value === "object";
}

function isKind(value) {
  return KINDS.includes(value);
}

function words(turn) {
  return typeof turn.words === "string" ? turn.words : "";
}

/**
 * Names the chat page a kept chat belongs to.
 * :param pathname: the page's path.
 * :return: "/agentic/" only when the path is exactly that, otherwise "/".
 */
export function keptPath(pathname) {
  return pathname === "/agentic/" ? "/agentic/" : "/";
}

/**
 * Turns the chat's memory into plain turns the visitor could have seen.
 * :param history: array of { role, content }, oldest first.
 * :return: array of { role, text }; odd entries, receipts and empty texts are left out, and the
 *   tails the visitor never typed are cut off. The input is not changed.
 */
export function cleanTurns(history) {
  const turns = [];
  if (!Array.isArray(history)) return turns;
  for (const entry of history) {
    if (!isObject(entry) || typeof entry.content !== "string") continue;
    let text;
    if (entry.role === "user") {
      if (entry.content.startsWith(RECEIPTS)) continue;
      const cut = entry.content.indexOf(VISITOR_TAIL);
      text = cut === -1 ? entry.content : entry.content.slice(0, cut);
    } else if (entry.role === "assistant") {
      const cut = entry.content.lastIndexOf(REPLY_TAIL);
      text = cut === -1 ? entry.content : entry.content.slice(0, cut);
    } else {
      continue;
    }
    text = text.trim();
    if (text) turns.push({ role: entry.role, text });
  }
  return turns;
}

function sameText(same, replyText, bubbleText) {
  try {
    return same(replyText, bubbleText) === true;
  } catch {
    return false;
  }
}

/**
 * Ties each reply to the bubble that first showed it, so its kind and words come back too.
 * Walks the replies from the newest back; each takes the newest bubble not yet passed for which
 * same() is true, and the bubbles after it are then out of reach for older replies.
 * :param turns: array of { role, text } from cleanTurns.
 * :param bubbles: reply bubbles, oldest first, each { text, kind?, words? }.
 * :param same: function (replyText, bubbleText) returning true when they are the same reply.
 * :return: a new array; a reply may gain kind and words. The inputs are not changed.
 */
export function pairTurns(turns, bubbles, same) {
  if (!Array.isArray(turns)) return [];
  const list = Array.isArray(bubbles) ? bubbles : [];
  const out = turns.map((turn) => (isObject(turn) ? { ...turn } : turn));
  let reach = list.length;
  for (let at = out.length - 1; at >= 0; at -= 1) {
    const turn = out[at];
    if (!isObject(turn) || turn.role !== "assistant") continue;
    for (let i = reach - 1; i >= 0; i -= 1) {
      const bubble = list[i];
      if (!isObject(bubble) || !sameText(same, turn.text, bubble.text)) continue;
      reach = i;
      const w = bubble.words;
      if (isKind(bubble.kind) && typeof w === "string" && w && w.length <= KEEP_TOLD) {
        turn.kind = bubble.kind;
        turn.words = w;
      }
      break;
    }
  }
  return out;
}

/**
 * Cuts the turns down to what is kept: drops from the oldest end until there are at most
 * KEEP_TURNS turns and KEEP_CHARS characters, and then until the first turn is the visitor's.
 * :param turns: array of turns.
 * :return: a new array.
 */
export function fitTurns(turns) {
  const list = Array.isArray(turns)
    ? turns.filter((turn) => isObject(turn) && typeof turn.text === "string")
    : [];
  let size = list.reduce((sum, turn) => sum + turn.text.length + words(turn).length, 0);
  let start = 0;
  while (start < list.length && (list.length - start > KEEP_TURNS || size > KEEP_CHARS)) {
    size -= list[start].text.length + words(list[start]).length;
    start += 1;
  }
  while (start < list.length && list[start].role !== "user") {
    size -= list[start].text.length + words(list[start]).length;
    start += 1;
  }
  return list.slice(start);
}

function removeKey(storage) {
  try {
    storage.removeItem(KEPT_CHAT_KEY);
  } catch {
    // A remove that fails is ignored.
  }
}

/**
 * Keeps the recent chat in the tab's storage, replacing any older record.
 * :param storage: the tab's storage (getItem, setItem, removeItem).
 * :param options: { history, told, pathname, bubbles, same, now }; now is milliseconds.
 * :return: true when a record was written; false when there was nothing to keep or on any error.
 */
export function keepChat(storage, options = {}) {
  try {
    const { history, told, pathname, bubbles, same, now } = options || {};
    storage.removeItem(KEPT_CHAT_KEY);
    const turns = fitTurns(pairTurns(cleanTurns(history), bubbles || [], same));
    if (!turns.length) return false;
    const record = {
      at: Number.isFinite(now) ? now : Date.now(),
      path: keptPath(pathname),
      told: String(told || "").slice(0, KEEP_TOLD),
      turns: turns.map((turn) => {
        const kept = { role: turn.role, text: turn.text };
        if (isKind(turn.kind) && words(turn)) {
          kept.kind = turn.kind;
          kept.words = turn.words;
        }
        return kept;
      }),
    };
    storage.setItem(KEPT_CHAT_KEY, JSON.stringify(record));
    return true;
  } catch {
    removeKey(storage);
    return false;
  }
}

/** True when the parsed record has exactly the shape keepChat writes. */
function rightShape(record) {
  if (!isObject(record) || Array.isArray(record)) return false;
  if (!Number.isFinite(record.at)) return false;
  if (record.path !== "/" && record.path !== "/agentic/") return false;
  if (typeof record.told !== "string" || record.told.length > KEEP_TOLD) return false;
  const turns = record.turns;
  if (!Array.isArray(turns) || turns.length < 1 || turns.length > KEEP_TURNS) return false;
  let size = 0;
  for (const turn of turns) {
    if (!isObject(turn) || (turn.role !== "user" && turn.role !== "assistant")) return false;
    if (typeof turn.text !== "string" || !turn.text) return false;
    size += turn.text.length;
    if ("kind" in turn) {
      if (turn.role !== "assistant" || !isKind(turn.kind)) return false;
      if (typeof turn.words !== "string" || !turn.words || turn.words.length > KEEP_TOLD) return false;
      size += turn.words.length;
    } else if ("words" in turn) {
      return false;
    }
  }
  return turns[0].role === "user" && size <= KEEP_CHARS;
}

function fitsSafely(fits, turn) {
  try {
    return fits(turn) === true;
  } catch {
    return false;
  }
}

/**
 * Hands the kept chat back once, when it is still wanted, and removes it.
 * :param storage: the tab's storage.
 * :param options: { pathname, now, fresh, canDraw, fits }. fresh is true when the chat holds
 *   nothing yet; canDraw is true when the page can draw it; fits(turn) says whether a reply's
 *   kind and words can be drawn again.
 * :return: { told, turns }, or null. A record kept on the other chat page is left in place.
 */
export function takeKeptChat(storage, options = {}) {
  try {
    const { pathname, now, fresh, canDraw, fits } = options || {};
    const raw = storage.getItem(KEPT_CHAT_KEY);
    if (raw === null || raw === undefined) return null;
    let record = null;
    try {
      record = JSON.parse(raw);
    } catch {
      record = null;
    }
    if (!rightShape(record)) {
      removeKey(storage);
      return null;
    }
    const time = Number.isFinite(now) ? now : Date.now();
    if (time - record.at > KEEP_MINUTES * 60 * 1000 || record.at - time > FUTURE_SLACK_MS) {
      removeKey(storage);
      return null;
    }
    if (record.path !== keptPath(pathname)) return null;
    if (canDraw !== true || fresh !== true) {
      removeKey(storage);
      return null;
    }
    removeKey(storage);
    const turns = record.turns.map((turn) => {
      const out = { role: turn.role, text: turn.text };
      if (turn.kind && fitsSafely(fits, { ...turn })) {
        out.kind = turn.kind;
        out.words = turn.words;
      }
      return out;
    });
    return { told: record.told, turns };
  } catch {
    return null;
  }
}

/**
 * Removes the kept chat. Never throws.
 * :param storage: the tab's storage.
 */
export function dropKeptChat(storage) {
  removeKey(storage);
}

/**
 * Turns kept turns back into the chat's memory.
 * :param turns: array of { role, text, ... }.
 * :return: array of { role, content }, nothing else.
 */
export function historyFrom(turns) {
  if (!Array.isArray(turns)) return [];
  return turns
    .filter((turn) => isObject(turn) && typeof turn.text === "string")
    .map((turn) => ({ role: turn.role, content: turn.text }));
}

/**
 * The reply text as the chat would show it.
 * :param text: a reply, possibly with cruse-ui fenced blocks.
 * :return: the text without those blocks (an unclosed one runs to the end), trimmed; "" when
 *   what is left still looks like an agent-to-agent envelope.
 */
export function visibleReply(text) {
  if (typeof text !== "string") return "";
  const shown = text.replace(/```cruse-ui(?![\w-])[\s\S]*?(?:```|$)/g, "").trim();
  if (shown.includes("{") && /"Mode"\s*:/.test(shown)) return "";
  return shown;
}
