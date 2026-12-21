// SPDX-License-Identifier: Apache-2.0
// The journal on the page: the list, the symbol count and the save form.
// Everything is drawn with textContent, so a note can never run as page code.
import { dreamPatterns, listJournal, saveJournalNote } from "./agentic/site-actions.js";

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

function render() {
  const list = document.querySelector("#note-list");
  const patterns = document.querySelector("#pattern-list");
  if (!list || !patterns) return;

  const notes = listJournal({}).entries;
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
    item.append(title, when, element("p", note.excerpt));
    if (note.symbols?.length) {
      const chips = element("div", undefined, "chips");
      for (const symbol of note.symbols) chips.append(element("span", symbol, "chip"));
      item.append(chips);
    }
    list.append(item);
  }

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
    count.textContent = `${parts.length ? `${parts.join(" and ")}, kept` : "Notes are kept"} in this browser only. Open to read or add one.`;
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

/** A link to the journal opens it, since it waits folded on the page. */
function openForLinks() {
  const details = document.querySelector("#journal-details");
  if (!details) return;
  const open = () => {
    if (window.location.hash === "#journal") {
      details.open = true;
      details.scrollIntoView({ block: "start" });
    }
  };
  window.addEventListener("hashchange", open);
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href$="#journal"]') : null;
    if (!link) return;
    details.open = true;
    // The address may already end in #journal, and then the page does not move by itself.
    requestAnimationFrame(() => details.scrollIntoView({ block: "start" }));
  });
  open();
}

if (typeof document !== "undefined") {
  try {
    render();
  } catch (error) {
    // Stored notes this page cannot read must not stop the form from working.
    console.error("The journal could not be drawn", error);
  }
  bindForm();
  openForLinks();
  window.addEventListener("amaphupho:journal", render);
}
