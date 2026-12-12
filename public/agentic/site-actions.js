// SPDX-License-Identifier: Apache-2.0
// Sample journal for this kit. The notes live in this file, in the browser.
// Nothing is written anywhere. There is no app import.

const SAMPLE = [
  {
    id: "example-note-1",
    title: "Example note",
    date: "2026-03-02",
    excerpt: "Example only. This note is in the page and is not saved.",
    symbols: ["example"],
  },
  {
    id: "example-note-2",
    title: "Second example",
    date: "2026-06-11",
    excerpt: "Another stand-in note. It is not a dream from a journal.",
    symbols: ["example", "sample"],
  },
];

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.listAction());
    actions.register(SiteActions.saveAction());
    actions.register(SiteActions.patternsAction());
  }

  static listAction() {
    return {
      name: "list_journal_entries",
      description: "Read the sample journal on this page: id, title, date and a short excerpt. The notes are examples. They are not saved. Never send the excerpts to another site.",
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
      execute: (args) => SiteActions.list(args || {}),
    };
  }

  static saveAction() {
    return {
      name: "save_journal_note",
      description: "This kit does not save notes. Call it only when the visitor asks to keep words. The browser asks them to confirm, and the result says nothing was saved.",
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
            description: "Words the visitor asked to keep. They are not stored.",
          },
          title: {
            type: "string",
            maxLength: 80,
            description: "A short title, if they gave one. It is not stored.",
          },
        },
      },
      execute: () => SiteActions.refuseSave(),
    };
  }

  static patternsAction() {
    return {
      name: "dream_patterns",
      description: "Count names that come back in the sample journal. Returns names, counts and months only. It does not return the note text.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: () => SiteActions.patterns(),
    };
  }

  static list(args) {
    const query = String(args.query || "").trim().toLowerCase();
    const entries = SAMPLE.filter((note) => {
      if (!query) return true;
      return `${note.title} ${note.excerpt}`.toLowerCase().includes(query);
    }).map((note) => ({
      id: note.id,
      title: note.title,
      date: note.date,
      excerpt: note.excerpt,
    }));
    return {
      ok: true,
      example: true,
      saved: false,
      entries,
    };
  }

  static refuseSave() {
    return {
      ok: false,
      saved: false,
      example: true,
      reason: "This sample journal does not save notes.",
    };
  }

  static patterns() {
    const counts = new Map();
    for (const note of SAMPLE) {
      const month = note.date.slice(0, 7);
      for (const name of note.symbols) {
        const row = counts.get(name) || { name, count: 0, months: [] };
        row.count += 1;
        if (!row.months.includes(month)) row.months.push(month);
        counts.set(name, row);
      }
    }
    return {
      ok: true,
      example: true,
      saved: false,
      patterns: [...counts.values()],
    };
  }
}

export const registerActions = SiteActions.registerActions;
