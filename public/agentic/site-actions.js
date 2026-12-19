// SPDX-License-Identifier: Apache-2.0
// Private dream journal for this page. Notes stay in the browser.
// Nothing is sent to another site. There is no app import.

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

const STARTER = [
  {
    id: "starter-river-house",
    title: "River beside the house",
    date: "2026-03-02",
    excerpt: "I stood at a quiet house and watched a river move past the yard.",
    symbols: ["river", "house"],
  },
  {
    id: "starter-cattle-water",
    title: "Cattle at the water",
    date: "2026-06-11",
    excerpt: "Cattle waited near still water, and the morning felt careful.",
    symbols: ["cattle", "water"],
  },
  {
    id: "starter-ancestors-snakes",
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
    title: note.title,
    date: note.date,
    excerpt: note.excerpt,
    symbols: [...note.symbols],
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

function readNotes() {
  const store = storage();
  if (store) {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = cloneNotes(STARTER);
      store.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through and reseed.
    }
    const seeded = cloneNotes(STARTER);
    store.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
  if (!memory.notes) memory.notes = cloneNotes(STARTER);
  return memory.notes;
}

function writeNotes(notes) {
  const copy = cloneNotes(notes);
  const store = storage();
  if (store) store.setItem(STORAGE_KEY, JSON.stringify(copy));
  memory.notes = copy;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("amaphupho:journal"));
  }
  return copy;
}

export function listJournal(args = {}) {
  const query = String(args.query || "").trim().toLowerCase();
  const entries = readNotes().filter((note) => {
    if (!query) return true;
    return `${note.title} ${note.excerpt}`.toLowerCase().includes(query);
  }).map((note) => ({
    id: note.id,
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

export function saveJournalNote(args = {}, options = {}) {
  const dreamText = String(args.dreamText || "").trim();
  const title = String(args.title || "").trim() || "Dream note";
  if (!dreamText) {
    return { ok: false, saved: false, reason: "Write a few words from the dream first." };
  }
  if (dreamText.length > 500) {
    return { ok: false, saved: false, reason: "Keep the note to 500 characters." };
  }
  if (options.confirm !== false && typeof window !== "undefined" && typeof window.confirm === "function") {
    const agreed = window.confirm("Save this dream note in this browser only? It will not be sent to another site.");
    if (!agreed) {
      return { ok: false, saved: false, reason: "The note was not saved." };
    }
  }
  const notes = readNotes();
  const note = {
    id: `note-${Date.now()}`,
    title: title.slice(0, 80),
    date: new Date().toISOString().slice(0, 10),
    excerpt: dreamText,
    symbols: extractSymbols(`${title} ${dreamText}`),
  };
  notes.unshift(note);
  writeNotes(notes);
  return {
    ok: true,
    saved: true,
    private: true,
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
  return {
    ok: true,
    saved: true,
    private: true,
    patterns: [...counts.values()],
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
      description: "Save a private dream note in this browser after the visitor confirms. The note stays on this page. It is not sent to the dictionary.",
      effect: "irreversible",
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
      execute: (args) => saveJournalNote(args || {}, { confirm: false }),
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
}

export const registerActions = SiteActions.registerActions;
