// SPDX-License-Identifier: Apache-2.0
// The short tips the chat shows, one at a time, while amaphupho writes a deeper reading.
// Each is a question to think about, a tip, or a fact. The same tips are here for every visitor:
// nothing the visitor typed is looked at, and nothing is sent. This file imports nothing.

/** How long one tip stays, in milliseconds: time to read the longest one without a rush. */
export const TIP_TIME_MS = 6000;

// The three kinds take turns, so any three tips in a row hold one of each. Each is short enough
// for one line on a wide screen. Where the facts come from: the words for dream and dreams are
// on amaphupho.co.za, the words for a snake are the dream symbol dictionary's own (a test keeps
// them the same), and that dreams fade is on sleepfoundation.org/dreams/dream-journal.
export const TIPS = [
  { kind: "To think about", text: "How did you feel when you woke up from this dream?" },
  { kind: "Tip", text: "Dreams often fade soon after waking, so write yours down straight away." },
  { kind: "Good to know", text: "In isiZulu, iphupho means a dream and amaphupho means dreams." },
  { kind: "To think about", text: "Which moment of the dream stays with you most?" },
  { kind: "Tip", text: "When the reading comes, press Save to my journal under it to keep it." },
  { kind: "Good to know", text: "A snake is inyoka in isiZulu and isiXhosa, and noha in Sesotho." },
  { kind: "To think about", text: "Does anything in the dream remind you of your life right now?" },
  { kind: "Tip", text: "If a reading has small raised numbers, press one to jump to its source." },
  { kind: "Good to know", text: "Only your dream was sent to amaphupho, not your journal or this chat." },
];

/**
 * Put the tips under a line of the chat. One shows at a time, from a chance starting point, and
 * they take turns until the line leaves the page.
 *
 * :param row: The line of the chat they belong to.
 * :param chance: For tests: what picks the first tip, a number from 0 up to 1.
 * :return: true when they were added, false when the line has them already.
 */
export function addTips(row, chance = Math.random) {
  if (row.querySelector(".waiting-tips")) return false;
  const doc = row.ownerDocument;
  const box = doc.createElement("div");
  box.className = "waiting-tips";
  // A screen reader says the line itself once. A new tip every few seconds would talk over the visitor.
  box.setAttribute("aria-hidden", "true");
  const tips = TIPS.map(({ kind, text }) => {
    const tip = doc.createElement("p");
    tip.className = "waiting-tip";
    const name = doc.createElement("strong");
    name.textContent = kind;
    tip.append(name, text);
    return tip;
  });
  box.append(...tips);
  let at = Math.floor(chance() * tips.length);
  tips[at].classList.add("is-on");
  row.append(box);
  row.classList.add("with-tips");
  const timer = setInterval(() => {
    if (!box.isConnected) {
      clearInterval(timer);
      return;
    }
    tips[at].classList.remove("is-on");
    at = (at + 1) % tips.length;
    tips[at].classList.add("is-on");
  }, TIP_TIME_MS);
  return true;
}

/** Take the tips away again. Their timer stops by itself. */
export function dropTips(row) {
  row.querySelector(".waiting-tips")?.remove();
  row.classList.remove("with-tips");
}
