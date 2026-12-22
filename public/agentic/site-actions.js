// SPDX-License-Identifier: Apache-2.0
// Private dream journal for this page. Notes stay in the browser.
// The journal actions send nothing to another site. One action, the deeper reading, sends the
// dream the visitor has just agreed to send to their own amaphupho account. See
// amaphupho-account.js.

import { MAX_DREAM, askDeeperReading, deeperReadingOpen, takeApprovedDream } from "./amaphupho-account.js";

const STORAGE_KEY = "amaphupho.journal.v1";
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

function storage() {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    // Node tests and some private modes have no storage.
  }
  return null;
}

function cloneNotes(notes) {
  return notes.map((note) => ({
    id: note.id,
    ...(note.example ? { example: true } : {}),
    title: note.title,
    date: note.date,
    excerpt: note.excerpt,
    symbols: [...(note.symbols || [])],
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

/**
 * Save one note in this browser. Nothing is sent anywhere.
 *
 * :param args: { dreamText, title }. dreamText is required, at most 500 characters.
 * :return: A receipt that says where the note is kept, or {ok: false, reason}.
 */
export function saveJournalNote(args = {}) {
  const dreamText = String(args.dreamText || "").trim();
  const title = String(args.title || "").trim() || "Dream note";
  if (!dreamText) {
    return { ok: false, saved: false, reason: "Write a few words from the dream first." };
  }
  if (dreamText.length > 500) {
    return { ok: false, saved: false, reason: "Keep the note to 500 characters." };
  }
  const notes = readNotes();
  const note = {
    id: `note-${Date.now()}`,
    title: title.slice(0, 80),
    date: new Date().toISOString().slice(0, 10),
    excerpt: dreamText,
    symbols: extractSymbols(`${title} ${dreamText}`),
  };
  const where = writeNotes([note, ...notes]);
  if (where === "refused") {
    return { ok: false, saved: false, reason: "This browser would not let the note be saved." };
  }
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
  };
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
  const answer = await askDeeperReading(dream, { ...over, signal: context?.signal });
  const result = { ok: answer.status === "shown", status: answer.status, sentAnything: Boolean(answer.sent) };
  if (answer.status === "shown") {
    result.reading = answer.reading;
    result.note = "amaphupho wrote this reading for the visitor's account. Show it word for word.";
  }
  if (Number.isInteger(answer.creditsLeft)) result.creditsLeft = answer.creditsLeft;
  return result;
}

export function resetJournalForTests() {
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
            maxLength: 500,
            description: "Words the visitor asked to keep in this browser.",
          },
          title: {
            type: "string",
            maxLength: 80,
            description: "A short title, if they gave one.",
          },
        },
      },
      execute: (args) => saveJournalNote(args || {}),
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
