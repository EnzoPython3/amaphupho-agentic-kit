// SPDX-License-Identifier: Apache-2.0
import { dreamPatterns, listJournal, saveJournalNote } from "./agentic/site-actions.js";

function render() {
  const list = document.querySelector("#note-list");
  const patterns = document.querySelector("#pattern-list");
  if (!list || !patterns) return;

  const notes = listJournal({}).entries;
  list.replaceChildren();
  if (!notes.length) {
    const empty = document.createElement("li");
    empty.className = "muted";
    empty.textContent = "No notes yet. Save a dream fragment to begin.";
    list.append(empty);
  }
  for (const note of notes) {
    const item = document.createElement("li");
    item.className = "note";
    const title = document.createElement("h3");
    title.textContent = note.title;
    const when = document.createElement("time");
    when.dateTime = note.date;
    when.textContent = note.date;
    const excerpt = document.createElement("p");
    excerpt.textContent = note.excerpt;
    item.append(title, when, excerpt);
    if (note.symbols?.length) {
      const chips = document.createElement("div");
      chips.className = "chips";
      for (const symbol of note.symbols) {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = symbol;
        chips.append(chip);
      }
      item.append(chips);
    }
    list.append(item);
  }

  const rows = dreamPatterns().patterns;
  patterns.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("li");
    empty.textContent = "No counted symbols yet.";
    patterns.append(empty);
  }
  for (const row of rows) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = row.name;
    const count = document.createElement("strong");
    count.textContent = String(row.count);
    item.append(name, count);
    patterns.append(item);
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
  render();
  bindForm();
  window.addEventListener("amaphupho:journal", render);
}
