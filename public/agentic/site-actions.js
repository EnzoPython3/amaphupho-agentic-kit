// SPDX-License-Identifier: Apache-2.0
// Private dream journal for this page. Notes stay in the browser.
// The journal actions send nothing to another site. One action, the deeper reading, sends the
// dream the visitor has just agreed to send to their own amaphupho account. See
// amaphupho-account.js.
//
// A note of the visitor's own may also hold the readings shown for its words: the short one
// from the dream symbol dictionary and the deeper one from amaphupho. They are kept for the
// journal on the page only. The actions never return them, so with a key a saved reading
// never reaches the AI provider.

import { MAX_DREAM, askDeeperReading, deeperReadingOpen, takeApprovedDream } from "./amaphupho-account.js";

const STORAGE_KEY = "amaphupho.journal.v1";
/** A typed note is short. A dream saved with its reading may be as long as a dream can be. */
export const LONGEST_NOTE = 500;
// The longest deeper reading the sign-in file lets through, so one is never cut here.
const LONGEST_DEEPER = 20000;
const LONGEST_SHORT = 8000;
const SYMBOL_ALIASES = {
  snake: "snakes",
  snakes: "snakes",
  water: "water",
  ancestor: "ancestors",
  ancestors: "ancestors",
  cattle: "cattle",
  cow: "cattle",
  cows: "cattle",
  house: "house",
  houses: "house",
  river: "river",
  rivers: "river",
};

/** The six symbol names the dream symbol dictionary knows. */
export const SYMBOL_IDS = [...new Set(Object.values(SYMBOL_ALIASES))];
/** Every word this page reads as one of those names, such as snake for snakes. */
export const SYMBOL_WORDS = Object.keys(SYMBOL_ALIASES);

const STARTER = [
  {
    id: "starter-river-house",
    example: true,
    title: "River beside the house",
    date: "2026-03-02",
    excerpt: "I stood at a quiet house and watched a river move past the yard.",
    symbols: ["river", "house"],
  },
  {
    id: "starter-cattle-water",
    example: true,
    title: "Cattle at the water",
    date: "2026-06-11",
    excerpt: "Cattle waited near still water, and the morning felt careful.",
    symbols: ["cattle", "water"],
  },
  {
    id: "starter-ancestors-snakes",
    example: true,
    title: "Ancestors and snakes",
    date: "2026-09-18",
    excerpt: "Ancestors sat nearby while snakes moved slowly through the grass.",
    symbols: ["ancestors", "snakes"],
  },
];

const memory = { notes: null };
// The page tells this file which readings are on screen, so a typed "save it" can keep them.
let readingsOnScreen = null;

function storage() {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    // Node tests and some private modes have no storage.
  }
  return null;
}

/** Words a note may hold beside its excerpt: plain text only, never longer than its limit. */
function keptText(value, longest) {
  return typeof value === "string" && value.trim() ? value.slice(0, longest) : "";
}

/**
 * What only a visitor's own note may hold: the whole dream when it is longer than the excerpt,
 * and the readings shown for it. An example note never holds them.
 */
function readingFields(note) {
  if (note.example) return {};
  const words = keptText(note.words, MAX_DREAM);
  const short = keptText(note.short, LONGEST_SHORT);
  const deeper = keptText(note.deeper, LONGEST_DEEPER);
  return { ...(words ? { words } : {}), ...(short ? { short } : {}), ...(deeper ? { deeper } : {}) };
}

function cloneNotes(notes) {
  return notes.map((note) => ({
    id: note.id,
    ...(note.example ? { example: true } : {}),
    title: note.title,
    date: note.date,
    excerpt: note.excerpt,
    symbols: [...(note.symbols || [])],
    ...readingFields(note),
  }));
}

export function extractSymbols(text) {
  const found = [];
  const words = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  for (const word of words) {
    const id = SYMBOL_ALIASES[word];
    if (id && !found.includes(id)) found.push(id);
  }
  return found;
}

/** Stored notes, made safe to read: a note that is not a note is dropped. */
function tidyNotes(list) {
  return list.filter((note) => note && typeof note === "object" && !Array.isArray(note)).map((note) => ({
    id: String(note.id ?? ""),
    ...(note.example ? { example: true } : {}),
    title: String(note.title ?? "Dream note"),
    date: String(note.date ?? ""),
    excerpt: String(note.excerpt ?? ""),
    symbols: Array.isArray(note.symbols) ? note.symbols.filter((name) => typeof name === "string") : [],
    ...readingFields(note),
  }));
}

function seed(store) {
  const seeded = cloneNotes(STARTER);
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(seeded));
  } catch {
    // A full or blocked store: the examples are still shown, from memory.
  }
  return seeded;
}

function readNotes() {
  const store = storage();
  if (store) {
    let raw = null;
    try {
      raw = store.getItem(STORAGE_KEY);
    } catch {
      raw = null;
    }
    if (!raw) return seed(store);
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return tidyNotes(parsed);
    } catch {
      // Not a list of notes: fall through.
    }
    // Something else is stored under this name. Show the examples. Reading never writes
    // over it; it is replaced only when the visitor saves a note.
    return cloneNotes(STARTER);
  }
  if (!memory.notes) memory.notes = cloneNotes(STARTER);
  return memory.notes;
}

/**
 * Keep the notes. Says where they went, so a receipt can tell the truth.
 *
 * :param notes: The whole list of notes.
 * :return: "browser" when the browser's storage took them, "tab" when this browser has no
 *     storage for the site and they last until the tab closes, "refused" when the browser
 *     would not store them.
 */
function writeNotes(notes) {
  const copy = cloneNotes(notes);
  const store = storage();
  let where = "tab";
  if (store) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(copy));
      where = "browser";
    } catch {
      return "refused";
    }
  }
  memory.notes = copy;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("amaphupho:journal"));
  }
  return where;
}

export function listJournal(args = {}) {
  const query = String(args.query || "").trim().toLowerCase();
  const entries = readNotes().filter((note) => {
    if (!query) return true;
    return `${note.title} ${note.excerpt}`.toLowerCase().includes(query);
  }).map((note) => ({
    id: note.id,
    ...(note.example ? { example: true } : {}),
    title: note.title,
    date: note.date,
    excerpt: note.excerpt,
    symbols: note.symbols,
  }));
  return {
    ok: true,
    saved: true,
    private: true,
    entries,
  };
}

/** The whole notes with their readings, for the journal on the page. Never for an action. */
export function journalNotes() {
  return cloneNotes(readNotes());
}

/** Words made plain for comparing them. */
function plainWords(words) {
  return String(words ?? "").trim().slice(0, MAX_DREAM).toLowerCase().replace(/\s+/g, " ").replace(/[\s.,;:!?]+$/, "");
}

/**
 * Say whether two pieces of text are the same dream words. Letter case, the white space
 * between words, closing punctuation and anything past the longest dream do not count.
 *
 * :param a: Words, such as a line from the chat.
 * :param b: Other words, such as a note's own.
 * :return: true when both hold the same words. Empty words are never the same.
 */
export function sameWords(a, b) {
  const one = plainWords(a);
  return one !== "" && one === plainWords(b);
}

/** A reading as it is stored: trimmed, and ending in a space and three dots when it was cut. */
function storedReading(text, longest) {
  const whole = typeof text === "string" ? text.trim() : "";
  if (whole.length <= longest) return whole;
  // Cut by whole characters, so an emoji is never cut in half.
  return `${whole.slice(0, longest - 4).replace(/[\uD800-\uDBFF]$/, "").trimEnd()} ...`;
}

/** The words of a note: the whole dream when it holds one, or its excerpt. */
function wordsOf(note) {
  return note.words || note.excerpt;
}

/** A note id no other note has, also when two notes are saved in the same moment. */
function newId(notes) {
  const base = `note-${Date.now()}`;
  let id = base;
  for (let count = 2; notes.some((note) => note.id === id); count += 1) id = `${base}-${count}`;
  return id;
}

function receipt(note, where, extra = {}) {
  return {
    ok: true,
    saved: true,
    private: true,
    where: where === "browser" ? "this browser only" : "this tab only, until you close it",
    sentByThisAction: false,
    entry: {
      id: note.id,
      title: note.title,
      date: note.date,
      excerpt: note.excerpt,
      symbols: note.symbols,
    },
    ...extra,
  };
}

const NOT_STORED = { ok: false, saved: false, reason: "This browser would not let the note be saved." };

/**
 * Keep one dream with the readings shown for it, in this browser. One note per dream: when a
 * note of the visitor's own already holds the same words, the readings it lacks are added to
 * it. A reading that is stored is never replaced: the same words with a different reading
 * become a note of their own. Nothing is sent anywhere.
 *
 * :param args: { words, title, short, deeper }. words is required and kept up to the longest
 *     dream. short and deeper are the readings on screen, each optional.
 * :return: A receipt as for saveJournalNote, with updated: true when a note was added to,
 *     withReadings: true when a reading is kept and cut: true when the words were cut. Or
 *     {ok: false, reason}.
 */
export function saveReadingNote(args = {}) {
  const given = String(args?.words ?? "").trim();
  const words = given.slice(0, MAX_DREAM).trim();
  if (!words) {
    return { ok: false, saved: false, reason: "Write a few words from the dream first." };
  }
  const short = storedReading(args.short, LONGEST_SHORT);
  const deeper = storedReading(args.deeper, LONGEST_DEEPER);
  const extra = {
    ...(short || deeper ? { withReadings: true } : {}),
    ...(given.length > MAX_DREAM ? { cut: true } : {}),
  };
  const notes = readNotes();
  const at = notes.findIndex((note) => !note.example && sameWords(wordsOf(note), words)
    && (!short || !note.short || note.short === short)
    && (!deeper || !note.deeper || note.deeper === deeper));
  if (at >= 0) {
    const note = {
      ...notes[at],
      ...(short && !notes[at].short ? { short } : {}),
      ...(deeper && !notes[at].deeper ? { deeper } : {}),
    };
    const where = writeNotes(notes.map((old, index) => (index === at ? note : old)));
    if (where === "refused") return { ...NOT_STORED };
    return receipt(note, where, { updated: true, ...extra });
  }
  const title = (String(args.title || "").trim() || "Dream note").slice(0, 80);
  const long = words.length > LONGEST_NOTE;
  const note = {
    id: newId(notes),
    title,
    date: new Date().toISOString().slice(0, 10),
    // A long dream shows its first words in lists; the whole dream is kept beside them.
    excerpt: long ? `${words.slice(0, LONGEST_NOTE - 3).replace(/[\uD800-\uDBFF]$/, "").replace(/\s+\S*$/, "")}...` : words,
    symbols: extractSymbols(`${title} ${words}`),
    ...(long ? { words } : {}),
    ...(short ? { short } : {}),
    ...(deeper ? { deeper } : {}),
  };
  const where = writeNotes([note, ...notes]);
  if (where === "refused") return { ...NOT_STORED };
  return receipt(note, where, extra);
}

/**
 * Say whether a reading is already kept under these words, so its button can say so.
 *
 * :param words: The dream words the reading belongs to.
 * :param kind: "short" or "deeper".
 * :param text: The reading as it is shown.
 * :return: true when one of the visitor's own notes holds these words and this very reading.
 */
export function hasSavedReading(words, kind, text) {
  const field = kind === "deeper" ? "deeper" : "short";
  const reading = storedReading(text, field === "deeper" ? LONGEST_DEEPER : LONGEST_SHORT);
  if (!reading) return false;
  return readNotes().some((note) => !note.example && note[field] === reading && sameWords(wordsOf(note), words));
}

/**
 * The page hands over a way to ask which readings are on screen for given words.
 *
 * :param look: A function of the words that returns { short, deeper }, or nothing to clear it.
 */
export function setReadingsSource(look) {
  readingsOnScreen = typeof look === "function" ? look : null;
}

/**
 * Save one note in this browser. Nothing is sent anywhere.
 *
 * :param args: { dreamText, title }. dreamText is required, at most 500 characters.
 * :param options: { readings }: a function of the words that returns the readings on screen
 *     for them, as { short, deeper }. Only the chat's save action gives one; then a reading
 *     shown for these very words is kept with the note.
 * :return: A receipt that says where the note is kept, or {ok: false, reason}.
 */
export function saveJournalNote(args = {}, options = {}) {
  const dreamText = String(args.dreamText || "").trim();
  const title = String(args.title || "").trim() || "Dream note";
  if (!dreamText) {
    return { ok: false, saved: false, reason: "Write a few words from the dream first." };
  }
  if (dreamText.length > LONGEST_NOTE) {
    return { ok: false, saved: false, reason: "Keep the note to 500 characters." };
  }
  let shown = null;
  if (typeof options?.readings === "function") {
    try {
      shown = options.readings(dreamText);
    } catch {
      shown = null;
    }
  }
  const short = typeof shown?.short === "string" ? shown.short.trim() : "";
  const deeper = typeof shown?.deeper === "string" ? shown.deeper.trim() : "";
  if (short || deeper) return saveReadingNote({ words: dreamText, title, short, deeper });
  const notes = readNotes();
  const note = {
    id: newId(notes),
    title: title.slice(0, 80),
    date: new Date().toISOString().slice(0, 10),
    excerpt: dreamText,
    symbols: extractSymbols(`${title} ${dreamText}`),
  };
  const where = writeNotes([note, ...notes]);
  if (where === "refused") return { ...NOT_STORED };
  return receipt(note, where);
}

export function dreamPatterns() {
  const counts = new Map();
  for (const note of readNotes()) {
    const month = String(note.date || "").slice(0, 7);
    for (const name of note.symbols || []) {
      const row = counts.get(name) || { name, count: 0, months: [] };
      row.count += 1;
      if (month && !row.months.includes(month)) row.months.push(month);
      counts.set(name, row);
    }
  }
  const notes = readNotes();
  return {
    ok: true,
    saved: true,
    private: true,
    notes: notes.length,
    exampleNotes: notes.filter((note) => note.example).length,
    patterns: [...counts.values()],
  };
}

// Which words each deeper reading was written for. In memory only, and never in a receipt.
const readingsReceived = [];
const MOST_RECEIVED = 8;
// Dreams that were sent and have no answer yet.
let underWay = 0;

/** True from the moment a dream is sent until its answer, or the news that there is none. */
export function readingUnderWay() {
  return underWay > 0;
}

/**
 * The words that were sent for a deeper reading, so the page can keep the two together.
 *
 * :param reading: The reading, as amaphupho wrote it.
 * :return: The words the visitor sent for it, or "" when this page did not ask for it.
 */
export function wordsSentFor(reading) {
  const text = typeof reading === "string" ? reading.trim() : "";
  if (!text) return "";
  return readingsReceived.find((one) => one.reading.trim() === text)?.sent || "";
}

/**
 * Run the deeper-reading action. The page has asked first: the only words this sends are the
 * ones the visitor pressed "Send my dream" on. Without that yes, nothing is sent.
 *
 * :param context: What the runtime gives an action: { signal } to stop early.
 * :param over: For tests: other values for the outside world.
 * :return: A promise of { ok, status, sentAnything, reading, creditsLeft, note }.
 */
export async function deeperReading(context = {}, over = {}) {
  if (!deeperReadingOpen(over)) {
    return { ok: false, status: "not_open_yet", sentAnything: false, note: "A deeper reading with an amaphupho account is not open on this page yet. Nothing was sent." };
  }
  const dream = takeApprovedDream();
  if (!dream) {
    return { ok: false, status: "not_agreed", sentAnything: false, note: "The visitor has not agreed to send a dream. Nothing was sent." };
  }
  underWay += 1;
  const answer = await askDeeperReading(dream, { ...over, signal: context?.signal }).finally(() => {
    underWay -= 1;
  });
  const result = { ok: answer.status === "shown", status: answer.status, sentAnything: Boolean(answer.sent) };
  if (answer.status === "shown") {
    readingsReceived.unshift({ reading: answer.reading, sent: dream });
    readingsReceived.splice(MOST_RECEIVED);
    result.reading = answer.reading;
    result.note = "amaphupho wrote this reading for the visitor's account. Show it word for word.";
  }
  if (Number.isInteger(answer.creditsLeft)) result.creditsLeft = answer.creditsLeft;
  return result;
}

export function resetJournalForTests() {
  readingsOnScreen = null;
  readingsReceived.splice(0);
  memory.notes = cloneNotes(STARTER);
  const store = storage();
  if (store) store.removeItem(STORAGE_KEY);
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.listAction());
    actions.register(SiteActions.saveAction());
    actions.register(SiteActions.patternsAction());
    actions.register(SiteActions.deeperReadingAction());
  }

  static listAction() {
    return {
      name: "list_journal_entries",
      description: "Read the private dream journal in this browser: id, title, date, a short excerpt and symbol names. Never send the excerpts to another site.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: {
            type: "string",
            maxLength: 80,
            description: "Optional word to match in the title or excerpt.",
          },
        },
      },
      execute: (args) => listJournal(args || {}),
    };
  }

  static saveAction() {
    return {
      name: "save_journal_note",
      description: "Save a private dream note in this browser only, when the visitor asks to keep or save words. It stays on this page and is never sent anywhere. Do not call it for a dream the visitor is only telling you.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["dreamText"],
        properties: {
          dreamText: {
            type: "string",
            minLength: 1,
            maxLength: LONGEST_NOTE,
            description: "Words the visitor asked to keep in this browser.",
          },
          title: {
            type: "string",
            maxLength: 80,
            description: "A short title, if they gave one.",
          },
        },
      },
      // The runtime's own context is never passed on: only the readings on this page.
      execute: (args) => saveJournalNote(args || {}, { readings: readingsOnScreen }),
    };
  }

  static patternsAction() {
    return {
      name: "dream_patterns",
      description: "Count symbol names that come back in the private journal. Returns names, counts and months only. It does not return the note text.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: () => dreamPatterns(),
    };
  }

  static deeperReadingAction() {
    return {
      name: "ask_amaphupho_for_deeper_reading",
      description: "Use ONLY when the visitor has clearly asked, in their own words, for a deeper reading or a full interpretation of their dream. Never use it when the visitor is telling a dream, naming symbols, saving a note, listing the journal or asking for patterns. The browser asks the visitor first: it shows the dream, which they may change, and says it uses 1 credit of their amaphupho account. Only if they press Send my dream are those words sent to amaphupho.co.za under their own sign-in. The journal and this chat are never sent. The result holds the reading that amaphupho wrote, or a status that says why there is none.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          dream: {
            type: "string",
            maxLength: MAX_DREAM,
            description: "The dream the visitor told in this chat, in their own words. The browser shows it to the visitor, who may change it. Nothing is sent unless they agree.",
          },
        },
      },
      execute: (args, context) => deeperReading(context),
    };
  }
}

export const registerActions = SiteActions.registerActions;
