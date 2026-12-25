// SPDX-License-Identifier: Apache-2.0
// The journal on the page: the list, the symbol count and the save form. A note may hold the
// readings that were kept with it; each has a part of its own that opens on a press.
// Everything is drawn from plain text, so a note can never run as page code.
import { drawReading } from "./agentic/reading-view.js";
import { dreamPatterns, journalNotes, saveJournalNote } from "./agentic/site-actions.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** 2026-03-02 becomes 2 March 2026. */
function day(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match || !MONTHS[Number(match[2]) - 1]) return String(iso || "");
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

function element(tag, text, className) {
  const made = document.createElement(tag);
  if (text !== undefined) made.textContent = text;
  if (className) made.className = className;
  return made;
}

const READINGS = [["short", "Short reading"], ["deeper", "Deeper reading from amaphupho"]];

// The chat's own markdown drawer, so a kept reading looks as it did in the chat. undefined while
// it loads, null when it did not load; then a reading shows as plain paragraphs.
let drawMarkdown;
let drawerLoaded = null;

function loadDrawer() {
  drawerLoaded = import("./agentic/runtime/cruse-render.js").then(
    ({ renderMarkdown }) => {
      drawMarkdown = typeof renderMarkdown === "function" ? renderMarkdown : null;
    },
    () => {
      drawMarkdown = null;
    },
  );
}

let drawings = 0;

/** Draw a kept reading into its part of a note. */
async function drawKept(box, kind, text) {
  if (drawMarkdown === undefined) await drawerLoaded;
  try {
    box.classList.add("ns-rich");
    if (kind === "short" && drawMarkdown) {
      drawMarkdown(box, text);
      return;
    }
    drawings += 1;
    box.replaceChildren(...drawReading(text, { render: drawMarkdown, prefix: `note-reading-${drawings}-source-` }));
  } catch (error) {
    console.error("A kept reading could not be laid out", error);
    box.textContent = text;
  }
}

// The parts that are open, so they stay open when the list is drawn again after a save.
const openParts = new Set();

/** One kept reading, folded. It is drawn when it is opened for the first time. */
function readingPart(note, kind, name) {
  const part = element("details", undefined, "note-reading");
  const box = element("div", undefined, "note-reading-text");
  part.append(element("summary", name), box);
  const key = `${note.id} ${kind}`;
  let drawn = false;
  const draw = () => {
    if (drawn) return;
    drawn = true;
    drawKept(box, kind, note[kind]);
  };
  part.addEventListener("toggle", () => {
    if (!part.open) {
      openParts.delete(key);
      return;
    }
    openParts.add(key);
    draw();
  });
  if (openParts.has(key)) {
    part.open = true;
    draw();
  }
  return part;
}

// The note that was on top when the list was last drawn.
let topNote;

function render() {
  const list = document.querySelector("#note-list");
  const patterns = document.querySelector("#pattern-list");
  if (!list || !patterns) return;

  const notes = journalNotes();
  list.replaceChildren();
  if (!notes.length) {
    list.append(element("li", "No notes yet. Save a dream fragment to begin.", "muted"));
  }
  for (const note of notes) {
    const item = element("li", undefined, "note");
    const title = element("h3", note.title);
    if (note.example) title.append(element("span", "Example note", "example-tag"));
    const when = element("time", day(note.date));
    when.dateTime = note.date;
    item.append(title, when, element("p", note.words || note.excerpt));
    if (note.symbols?.length) {
      const chips = element("div", undefined, "chips");
      for (const symbol of note.symbols) chips.append(element("span", symbol, "chip"));
      item.append(chips);
    }
    for (const [kind, name] of READINGS) if (note[kind]) item.append(readingPart(note, kind, name));
    list.append(item);
  }
  // A new note goes on top, so the list scrolls back to its start to show it.
  if (notes[0]?.id !== topNote) list.parentElement.scrollTop = 0;
  topNote = notes[0]?.id;

  const rows = dreamPatterns().patterns;
  patterns.replaceChildren();
  if (!rows.length) patterns.append(element("li", "No counted symbols yet."));
  for (const row of rows) {
    const item = element("li");
    item.append(element("span", row.name), element("strong", String(row.count)));
    patterns.append(item);
  }

  const count = document.querySelector("#journal-count");
  if (count) {
    const own = notes.filter((note) => !note.example).length;
    const examples = notes.length - own;
    const parts = [];
    if (own) parts.push(`${own} ${own === 1 ? "note" : "notes"} of your own`);
    if (examples) parts.push(`${examples} example ${examples === 1 ? "note" : "notes"}`);
    count.textContent = `${parts.length ? `${parts.join(" and ")}, kept` : "Notes are kept"} in this browser only.`;
  }
}

function bindForm() {
  const form = document.querySelector("#journal-form");
  const status = document.querySelector("#journal-status");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const result = saveJournalNote({
      title: String(data.get("title") || ""),
      dreamText: String(data.get("dreamText") || ""),
    });
    if (status) {
      status.textContent = result.ok
        ? result.where === "this browser only"
          ? "Saved in this browser only."
          : "Kept in this tab only, until you close it."
        : result.reason;
    }
    if (result.ok) form.reset();
    render();
  });
}

if (typeof document !== "undefined") {
  loadDrawer();
  try {
    render();
  } catch (error) {
    // Stored notes this page cannot read must not stop the form from working.
    console.error("The journal could not be drawn", error);
  }
  bindForm();
  window.addEventListener("amaphupho:journal", render);
}
