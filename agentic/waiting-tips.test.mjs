// SPDX-License-Identifier: Apache-2.0
// The tips in the chat while amaphupho writes a deeper reading, tested without a browser. The
// chat's line is a small pretend one, and the clock is a pretend one too.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { LEXICON } from "../agentic-peers/dream-symbol-lexicon/lexicon-data.js";
import { SAVE_BUTTON } from "../public/agentic/normal-mode.js";
import { plainStatus, showTips } from "../public/agentic/site.js";
import { TIPS, TIP_TIME_MS, addTips, dropTips } from "../public/agentic/waiting-tips.js";

function pretendElement(tag, doc) {
  const classes = new Set();
  const el = {
    tag,
    ownerDocument: doc,
    parent: null,
    children: [],
    attributes: {},
    isRow: false,
    get className() { return [...classes].join(" "); },
    set className(names) { classes.clear(); names.split(" ").forEach((name) => classes.add(name)); },
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name), contains: (name) => classes.has(name) },
    get isConnected() { return el.isRow || Boolean(el.parent?.isConnected); },
    setAttribute(name, value) { el.attributes[name] = value; },
    append(...items) {
      for (const item of items) {
        if (typeof item !== "string") item.parent = el;
        el.children.push(item);
      }
    },
    remove() {
      el.parent.children = el.parent.children.filter((child) => child !== el);
      el.parent = null;
    },
    querySelector(selector) { return el.children.find((child) => child.classList?.contains(selector.slice(1))) || null; },
  };
  return el;
}

function pretendRow() {
  const doc = { createElement: (tag) => pretendElement(tag, doc) };
  const row = pretendElement("div", doc);
  row.isRow = true;
  return row;
}

/** Which tips show now, by their place in the list. */
const showing = (row) => row.querySelector(".waiting-tips").children.flatMap((tip, at) => (tip.classList.contains("is-on") ? [at] : []));

test("the tips are short and all different, and the three kinds take turns", () => {
  assert.equal(new Set(TIPS.map((tip) => tip.text)).size, TIPS.length);
  for (const [at, tip] of TIPS.entries()) {
    // One line on a wide screen, and read in one turn without a rush.
    assert.ok(tip.text.length <= 72, `too long: ${tip.text}`);
    assert.match(tip.text, /[.?]$/, tip.text);
    const three = [0, 1, 2].map((step) => TIPS[(at + step) % TIPS.length].kind);
    assert.deepEqual([...three].sort(), ["Good to know", "Tip", "To think about"], `from tip ${at + 1}`);
  }
  // An answer takes 40 seconds at most. No tip comes back within that time.
  assert.ok(TIPS.length * TIP_TIME_MS > 40000);
});

test("a tip says only what the page and the dictionary say", () => {
  const words = TIPS.map((tip) => tip.text).join("\n");
  const { isiZulu, isiXhosa, Sesotho } = LEXICON.snakes.names;
  assert.equal(isiZulu, isiXhosa);
  assert.ok(words.includes(`A snake is ${isiZulu} in isiZulu and isiXhosa, and ${Sesotho} in Sesotho.`));
  // The button a tip names is the button under the reading.
  const label = /^\[(.+?)\]/.exec(SAVE_BUTTON)[1];
  assert.ok(words.includes(`press ${label} under it`));
  // A dream is for reflection. No tip says what one means or what will happen.
  assert.doesNotMatch(words, /predict|\bwill\b|means that|sign of/i);
});

test("one tip shows at a time, each gets its turn, and they start again after the last", () => {
  mock.timers.enable({ apis: ["setInterval"] });
  try {
    const row = pretendRow();
    assert.equal(addTips(row, () => 0.99), true);
    const box = row.querySelector(".waiting-tips");
    assert.equal(box.attributes["aria-hidden"], "true");
    assert.equal(row.classList.contains("with-tips"), true);
    assert.deepEqual(box.children.map((tip) => [tip.children[0].textContent, tip.children[1]]), TIPS.map((tip) => [tip.kind, tip.text]));

    const last = TIPS.length - 1;
    assert.deepEqual(showing(row), [last]);
    mock.timers.tick(TIP_TIME_MS - 1);
    assert.deepEqual(showing(row), [last]);
    mock.timers.tick(1);
    const seen = [];
    for (let turn = 0; turn < TIPS.length; turn += 1) {
      assert.equal(showing(row).length, 1);
      seen.push(...showing(row));
      mock.timers.tick(TIP_TIME_MS);
    }
    assert.deepEqual(seen, TIPS.map((_, at) => at));
    assert.deepEqual(showing(row), [0]);
  } finally {
    mock.timers.reset();
  }
});

test("a line gets its tips once, and their clock stops when the line or the tips are gone", () => {
  mock.timers.enable({ apis: ["setInterval"] });
  try {
    const row = pretendRow();
    assert.equal(addTips(row, () => 0), true);
    assert.equal(addTips(row, () => 0.5), false);
    assert.equal(row.children.length, 1);

    const box = row.querySelector(".waiting-tips");
    row.isRow = false;
    mock.timers.tick(TIP_TIME_MS);
    // Back on the page: a clock that had not stopped would move the tips on now.
    row.isRow = true;
    mock.timers.tick(TIP_TIME_MS * 3);
    assert.deepEqual(showing(row), [0]);

    dropTips(row);
    assert.equal(box.isConnected, false);
    assert.equal(row.querySelector(".waiting-tips"), null);
    assert.equal(row.classList.contains("with-tips"), false);
    // A line that never had tips is left as it is.
    dropTips(row);
    assert.equal(row.children.length, 0);
  } finally {
    mock.timers.reset();
  }
});

test("the chat shows the tips only under the line that says amaphupho is writing", () => {
  mock.timers.enable({ apis: ["setInterval"] });
  try {
    const row = pretendRow();
    const text = pretendElement("span", row.ownerDocument);
    text.className = "ns-turn-status-text";
    row.append(text);
    // The chat is 300 high and the line starts 120 below its top.
    row.getBoundingClientRect = () => ({ top: 170 });
    const list = { scrollTop: 1000, querySelector: () => row, getBoundingClientRect: () => ({ top: 50 }) };
    const root = { querySelector: () => list };
    const show = (words) => {
      text.textContent = words;
      showTips(root);
      return Boolean(row.querySelector(".waiting-tips"));
    };
    const asking = plainStatus(`Running Website Ask ${"a".toUpperCase()}maphupho For Deeper Reading…`, false);
    const writing = plainStatus(asking, true);
    assert.equal(show("Planning your request…"), false);
    assert.equal(show(asking), false);
    assert.equal(list.scrollTop, 1000, "the chat is not moved without a reason");
    assert.equal(show(writing), true);
    assert.equal(list.scrollTop, 1120, "the chat moves on to the line, as far as it can go");
    // Once they are there, a visitor who scrolls up to read is left alone.
    list.scrollTop = 400;
    assert.equal(show(writing), true);
    assert.equal(list.scrollTop, 400);
    assert.equal(show("Putting the answer in the chat…"), false);
    assert.equal(row.classList.contains("with-tips"), false);
  } finally {
    mock.timers.reset();
  }
  // No working line, or no chat yet: nothing to do.
  showTips({ querySelector: () => ({ querySelector: () => null }) });
  showTips({ querySelector: () => null });
});
