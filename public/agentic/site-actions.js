// SPDX-License-Identifier: Apache-2.0
// Private dream journal for this page. Notes stay in the browser.
// Nothing here sends anything to another site. There is no app import.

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
/** Where a deeper reading happens. This page only opens it; it sends nothing there. */
export const DEEPER_READING_URL = "https://www.amaphupho.co.za/";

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
 * What the deeper-reading action reports. The page asks first, and the visitor's own press
 * on the link opens amaphupho.co.za. This function opens nothing and sends nothing.
 *
 * :return: A receipt with the address, for the assistant to show.
 */
export function deeperReadingReceipt() {
  return {
    ok: true,
    saved: false,
    sentAnything: false,
    url: DEEPER_READING_URL,
    note: "The visitor chose to open amaphupho.co.za in a new tab. Nothing from this page was sent: not the dream, not the journal, not this chat. They sign up or sign in on amaphupho.co.za and tell their dream there.",
  };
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
      description: "Use ONLY when the visitor has clearly asked, in their own words, for a deeper reading, a full interpretation, or to continue on amaphupho.co.za. Never use it when the visitor is telling a dream, naming symbols, saving a note, listing the journal or asking for patterns. The browser asks the visitor first. If they agree, amaphupho.co.za opens in a new tab. It sends nothing: not the dream, not the journal, not this chat. The deeper reading happens on amaphupho.co.za, where the visitor signs up or signs in, not here.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["visitorWords"],
        properties: {
          visitorWords: {
            type: "string",
            minLength: 3,
            maxLength: 200,
            description: "The visitor's own words asking for a deeper reading, copied from their message. The browser shows them back to the visitor. They are not sent anywhere.",
          },
        },
      },
      execute: () => deeperReadingReceipt(),
    };
  }
}

export const registerActions = SiteActions.registerActions;
