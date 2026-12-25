// SPDX-License-Identifier: Apache-2.0
// How a deeper reading is shown, tested without a browser. The page is a small pretend one and
// the chat's markdown drawer is a pretend one too. All the words here are made up.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  citeSegments,
  drawReading,
  readingParts,
  sameLetters,
  urlSegments,
} from "../public/agentic/reading-view.js";

const here = path.dirname(new URL(import.meta.url).pathname);
const source = fs.readFileSync(path.join(here, "../public/agentic/reading-view.js"), "utf8");

const BODY = "A pond of glass, a quiet boat[1] and a lantern[2].\n\nThe zarble sings twice.";
const E1 = "[1] A. Writer (2014). The Quiet Boat. https://one.example/a.";
const E2 = "[2] B. Writer (2019). Lantern Notes.";

const flat = (s) => s.replace(/\s+/g, "");
function rebuilt(p) {
  const bits = [p.before, p.label];
  for (const s of p.sources) bits.push(s.above ?? "", s.mark, s.text);
  bits.push(p.after);
  return flat(bits.join(" "));
}
// Every non-space character is kept, in order, except label decoration and bullets.
function keepsWords(text) {
  const p = readingParts(text);
  // Only the decoration around the winning label word (the last one) and bullets may go.
  const re = /(^|\.[ \t]+)[#\s*_]*(Sources|References)[*_ \t]*:?[*_]*/gim;
  const norm = text.replace(/\r\n?/g, "\n").replace(/^[ \t]*[-*][ \t]+(?=\[)/gm, "");
  const total = (norm.match(re) || []).length;
  let seen = 0;
  const want = flat(
    norm.replace(re, (all, lead, word) => {
      seen += 1;
      return p.label && seen === total ? lead + word : all;
    }),
  );
  return { want, got: rebuilt(p) };
}

const SAMPLES = {
  heading: `${BODY}\n\n## Sources\n\n${E1}\n${E2}`,
  bold: `${BODY}\n\n**Sources**\n\n${E1}\n${E2}`,
  plain: `${BODY}\n\nReferences\n${E1}\n${E2}`,
  colon: `${BODY}\n\nSources:\n${E1}\n${E2}`,
  sameLine: `${BODY}\n\nSources: ${E1} ${E2}`,
  afterStop: `A short line about a pond. Sources: ${E1} ${E2}`,
  afterStopNext: `A short line about a pond. Sources:\n${E1}\n${E2}`,
  noLabel: `${BODY}\n\n${E1}\n${E2}`,
  twoOnOne: `${BODY}\n\n## Sources\n${E1} ${E2}`,
  closing: `${BODY}\n\n## Sources\n${E1}\n${E2}\n\nThe pond is only a pond.`,
  fence: `${BODY}\n\n\`\`\`\n[1] not a source here.\n[2] nor here.\n\`\`\`\n\nEnd.`,
  crlf: `${BODY}\r\n\r\n## Sources\r\n\r\n${E1}\r\n${E2}\r\n`,
  numbered: `${BODY}\n\n## Sources\n1. A. Writer (2014). The Quiet Boat.\n2. B. Writer (2019). Lantern Notes.`,
  bracketed: `${BODY}\n\n## Sources\n1) First pond book.\n2) Second pond book.`,
  bullets: `${BODY}\n\nSources:\n- ${E1}\n* ${E2}`,
  continued: `${BODY}\n\nSources:\n[1] A. Writer (2014). The Quiet\n    Boat, second part.\n[2] B. Writer, Lantern Notes\nand more notes\n\nThe end.`,
  twoLabels: `Sources: [1] Old one.\n\nA middle line.\n\n## References\n[1] New one. [2] Newer one.`,
};

test("readingParts: label as a heading", () => {
  const p = readingParts(SAMPLES.heading);
  assert.equal(p.before, BODY);
  assert.equal(p.label, "Sources");
  assert.deepEqual(p.sources, [
    { mark: "[1]", n: 1, text: "A. Writer (2014). The Quiet Boat. https://one.example/a." },
    { mark: "[2]", n: 2, text: "B. Writer (2019). Lantern Notes." },
  ]);
  assert.equal(p.after, "");
});

test("readingParts: bold, plain, colon and joined labels", () => {
  assert.equal(readingParts(SAMPLES.bold).label, "Sources");
  assert.equal(readingParts(SAMPLES.plain).label, "References");
  assert.equal(readingParts(SAMPLES.colon).label, "Sources");
  assert.equal(readingParts("x\n\n**Sources:**\n[1] One.").label, "Sources");
  assert.equal(readingParts("x\n\n### Sources and Further Reading:\n[1] One.").label, "Sources and Further Reading");
  assert.equal(readingParts("x\n\nWorks cited & citations\n[1] One.").label, "Works cited & citations");
  assert.equal(readingParts("x\n\n_Bibliography_\n[1] One.").label, "Bibliography");
  assert.equal(readingParts(SAMPLES.heading).sources.length, 2);
});

test("readingParts: the list starts on the label line", () => {
  const p = readingParts(SAMPLES.sameLine);
  assert.equal(p.before, BODY);
  assert.equal(p.label, "Sources");
  assert.equal(p.sources.length, 2);
  assert.equal(p.sources[1].text, "B. Writer (2019). Lantern Notes.");
});

test("readingParts: the label after a full stop on a body line", () => {
  const a = readingParts(SAMPLES.afterStop);
  assert.equal(a.before, "A short line about a pond.");
  assert.equal(a.label, "Sources");
  assert.equal(a.sources.length, 2);
  const b = readingParts(SAMPLES.afterStopNext);
  assert.equal(b.before, "A short line about a pond.");
  assert.equal(b.sources.length, 2);
  // A closing line may follow when the list is sure to be one: an address, or two years.
  const c = readingParts(`${SAMPLES.afterStopNext}\n\nA closing line.`);
  assert.equal(c.sources.length, 2);
  assert.equal(c.after, "A closing line.");
  // Otherwise the list must run to the end of the reading.
  assert.equal(readingParts("A pond. Sources: [1] One. [2] Two.").sources.length, 2);
  assert.equal(readingParts("A pond. Sources: [1] One. [2] Two.\n\nA later paragraph.").sources.length, 0);
  // No colon: not a label.
  assert.equal(readingParts(`A line. Sources [1] One. [2] Two.`).sources.length, 0);
});

test("readingParts: no label", () => {
  const p = readingParts(SAMPLES.noLabel);
  assert.equal(p.label, "");
  assert.equal(p.before, BODY);
  assert.equal(p.sources.length, 2);
  // One entry with no address is not enough; one with an https address is.
  assert.equal(readingParts("Words.\n\n[1] Only one.").sources.length, 0);
  assert.equal(readingParts("Words.\n\n[1] Only one. https://one.example/").sources.length, 1);
  // Must start at [1]; must be at the end when nothing says that it is a list of sources.
  assert.equal(readingParts("Words.\n\n[2] A. [3] B.").sources.length, 0);
  assert.equal(readingParts("Words.\n\n[1] A.\n[2] B.\n\nA later paragraph.").sources.length, 0);
});

test("readingParts: no label, and a closing line under the list", () => {
  for (const closing of ["This is for reflection, not prediction.", "*This is for reflection, not prediction.*", "---\n\n*A note.*", "## A last word\nBe well."]) {
    const p = readingParts(`${SAMPLES.noLabel}\n\n${closing}`);
    assert.equal(p.before, BODY, closing);
    assert.equal(p.sources.length, 2, closing);
    assert.equal(p.sources[1].text, "B. Writer (2019). Lantern Notes.");
    assert.equal(p.after, closing);
  }
  // Two years say it too; one year does not.
  assert.equal(readingParts("Words.\n\n[1] A (1868).\n[2] B (2004).\n\nBye.").sources.length, 2);
  assert.equal(readingParts("Words.\n\n[1] A (1868).\n[2] B.\n\nBye.").sources.length, 0);
  // The last such run is the list; an earlier one stays in the body.
  const two = readingParts("Words.\n\n[1] Early. https://one.example/a\n\nMore words.\n\n[1] Late. https://two.example/b\n[2] Later.\n\nBye.");
  assert.deepEqual(two.sources.map((one) => one.text), ["Late. https://two.example/b", "Later."]);
  assert.ok(two.before.includes("[1] Early. https://one.example/a"));
});

test("readingParts: a numbered list with no label counts only when it is plainly the sources", () => {
  const list = "1. A. Writer (2014). https://one.example/a\n2. B. Writer. https://two.example/b";
  const p = readingParts(`A pond[1] and a boat[2].\n\n${list}\n\nBye.`);
  assert.deepEqual(p.sources.map((one) => [one.mark, one.n]), [["1.", 1], ["2.", 2]]);
  assert.equal(p.before, "A pond[1] and a boat[2].");
  assert.equal(p.after, "Bye.");
  assert.equal(readingParts(`A pond and a boat.\n\n${list}`).sources.length, 0, "no mark in the words above");
  assert.equal(readingParts(`A pond and a boat[7, 2].\n\n${list}`).sources.length, 2, "every number of a mark counts");
  assert.equal(readingParts("A pond[1].\n\n1. Walk to it. https://one.example/a\n2. Sit down.").sources.length, 0, "an entry with no address and no year");
  // A year will do in place of an address.
  const mixed = "1. A. Writer (2014). https://one.example/a\n2. B. Writer (1868). A book.\n3. C. Writer. https://three.example/c";
  assert.equal(readingParts(`A pond[1] and a boat[2].\n\n${mixed}`).sources.length, 3);
  assert.equal(readingParts(`A pond and a boat.\n\n${mixed}`).sources.length, 0, "no mark in the words above");
  assert.equal(readingParts("A pond[1].\n\n1. The summer of 2014.").sources.length, 0, "one year alone shows nothing");
});

test("readingParts: a number that is left out in a list", () => {
  const marks = (text) => readingParts(text).sources.map((one) => one.mark).join(" ");
  assert.equal(marks("Sources\n1. One (2019).\n3. Three. https://three.example/c\n6) Six (1868)."), "1. 3. 6)");
  assert.equal(marks("Sources\n[1] One.\n[3] Three.\n[12] Twelve."), "[1] [3] [12]");
  // Only a line that looks like a source, and only one or two numbers.
  for (const line of ["4. Questions to sit with", "6. Six (1868)."]) {
    const p = readingParts(`Sources\n1. One.\n2. Two.\n${line}`);
    assert.deepEqual([p.sources.length, p.after], [2, line], line);
  }
  assert.equal(marks("Sources\n2. Two (2019).\n3. Three (1868)."), "", "the first number is 1");
});

test("readingParts: more names for the list, and further reading after it", () => {
  for (const name of ["Source", "Sources cited", "Sources used", "Reference", "Reference list", "List of sources", "Citation", "SOURCES CONSULTED"]) {
    const p = readingParts(`Words[1].\n\n**${name}:**\n[1] One.`);
    assert.equal(p.label, name);
    assert.equal(p.sources.length, 1, name);
  }
  assert.equal(readingParts("Words.\n\n## Sources of water\n[1] One.").label, "");
  assert.equal(readingParts("Words.\n\nSourcebook\n[1] One.").label, "");
  // A list of further reading is the list only when there is no list of sources.
  const both = readingParts("Words[1].\n\n## Sources\n[1] One.\n[2] Two.\n\n## Further reading\n1. Three.\n2. Four.");
  assert.equal(both.label, "Sources");
  assert.equal(both.after, "## Further reading\n1. Three.\n2. Four.");
  assert.equal(readingParts("Words[1].\n\nFurther reading\n[1] One.").label, "Further reading");
});

test("readingParts: bold numbers and round bullets", () => {
  const p = readingParts("Words.\n\nSources\n**[1]** One.\n__[2].__ Two.\n\u2022 [3] Three.");
  assert.deepEqual(p.sources, [
    { mark: "[1]", n: 1, text: "One." },
    { mark: "[2].", n: 2, text: "Two." },
    { mark: "[3]", n: 3, text: "Three." },
  ]);
  // Marks that do not close stay words.
  assert.equal(readingParts("Words.\n\nSources\n**[1] One.**").sources.length, 0);
});

test("readingParts: an address or a note on a line of its own belongs to the entry above", () => {
  const p = readingParts("Words.\n\n[1] A. Writer (2014). The Quiet Boat.\nhttps://one.example/a\n[2] B. Writer.\nAvailable at: https://two.example/b\n\nBye.");
  assert.deepEqual(p.sources.map((one) => one.text), [
    "A. Writer (2014). The Quiet Boat. https://one.example/a",
    "B. Writer. Available at: https://two.example/b",
  ]);
  assert.equal(p.after, "Bye.");
  // A note between two entries, also after a blank line when the list has a label.
  const q = readingParts("Sources\n[1] One.\nA note about it.\n[2] Two.\n\nAnother note.\n\n[3] Three.\n\nBye.");
  assert.deepEqual(q.sources.map((one) => one.text), ["One. A note about it.", "Two. Another note.", "Three."]);
  assert.equal(q.after, "Bye.");
  // Not across a blank line when there is no label.
  assert.equal(readingParts("Words.\n\n[1] One. https://one.example/a\n\nA paragraph.\n\n[2] Two.").sources.length, 1);
});

test("readingParts: groups of sources, each with a title of its own", () => {
  const groups = (text) => readingParts(text).sources.map((one) => [one.mark, one.above ?? ""]);
  const p = readingParts("Words[1][3].\n\n## Sources\n\n### Books\n\n[1] One.\n[2] Two.\n\n### On the web\n\n[3] Three.\n\nBye.");
  assert.equal(p.before, "Words[1][3].");
  assert.equal(p.label, "Sources");
  assert.deepEqual(p.sources, [
    { mark: "[1]", n: 1, text: "One.", above: "### Books" },
    { mark: "[2]", n: 2, text: "Two." },
    { mark: "[3]", n: 3, text: "Three.", above: "### On the web" },
  ]);
  assert.equal(p.after, "Bye.");
  // A bold line or a line with a colon is a title too, and so is a rule across the page.
  assert.deepEqual(groups("Words[2].\n\nSources\n**Books**\n[1] One.\n**On the web**\n[2] Two."), [["[1]", "**Books**"], ["[2]", "**On the web**"]]);
  assert.deepEqual(groups("Sources\n\n[1] One.\n\n**On the web**\n\n[2] Two."), [["[1]", ""], ["[2]", "**On the web**"]]);
  assert.deepEqual(groups("Sources\n\n[1] One.\n\nOn the web:\n[2] Two."), [["[1]", ""], ["[2]", "On the web:"]]);
  assert.deepEqual(groups("Sources\n1. One.\n\n---\n\n### On the web\n2. Two."), [["1.", ""], ["2.", "---\n\n### On the web"]]);
  assert.deepEqual(groups("Words.\n\n[1] One (1868).\n\n### On the web\n\n[2] Two (2004)."), [["[1]", ""], ["[2]", "### On the web"]]);
  // A label inside the list is the title of a group.
  assert.deepEqual(groups("## Sources\n[1] One.\n\n## Further reading\n[2] Two."), [["[1]", ""], ["[2]", "## Further reading"]]);
  assert.deepEqual(groups("## Sources\n[1] One.\n\n### References\n[2] Two."), [["[1]", ""], ["[2]", "### References"]]);
  // A bold line right under an entry is that entry's own title, when no group has a title.
  assert.deepEqual(readingParts("Sources\n[1] A. Writer\n**One**\n[2] B. Writer\n**Two**").sources, [
    { mark: "[1]", n: 1, text: "A. Writer **One**" },
    { mark: "[2]", n: 2, text: "B. Writer **Two**" },
  ]);
  // Numbers that start again, or a title with other words under it: no group of this list.
  const again = readingParts("Sources\n[1] One.\n\n### On the web\n[1] Two.");
  assert.deepEqual([again.sources.length, again.after], [1, "### On the web\n[1] Two."]);
  const other = readingParts("Sources\n[1] One.\n\n### A last word\nBe well.\n\n[2] Two.");
  assert.deepEqual([other.sources.length, other.after], [1, "### A last word\nBe well.\n\n[2] Two."]);
});

test("readingParts: a rule, a line of words or a title between the label and the list", () => {
  assert.deepEqual(readingParts("Words.\n\nSources\n-------\n[1] One.\n[2] Two."), {
    before: "Words.", label: "Sources", sources: [{ mark: "[1]", n: 1, text: "One." }, { mark: "[2]", n: 2, text: "Two." }], after: "",
  });
  const above = (text) => readingParts(text).sources[0]?.above;
  const lead = "The works behind this reading:";
  assert.equal(above(`## Sources\n${lead}\n[1] One.`), lead);
  assert.equal(above(`## Sources\n\n${lead}\n\n1. One.`), lead);
  assert.equal(above(`## Sources\n\n${lead}\n\n### Books\n[1] One.`), `${lead}\n\n### Books`);
  // No colon: an address, two years, a mark in the words above, or a label that is a real title
  // says that the list is meant.
  const words = "These works were used.";
  assert.equal(above(`Sources\n${words}\n[1] One. https://one.example/a`), words);
  assert.equal(above(`A pond[1].\n\nSources\n${words}\n[1] One.`), words);
  assert.equal(above(`## Sources\n${words}\n[1] One.`), words);
  assert.equal(above(`Sources\n${words}\n[1] One.`), undefined);
  assert.equal(above("Sources\nare many in dreams.\n1. Rest.\n2. Play."), undefined);
  // Two lines of words are too many.
  assert.equal(above(`## Sources\nOne line.\n${lead}\n1. One.`), undefined);
});

test("readingParts: small things that make no list of sources", () => {
  // A year in brackets is no number of a source.
  assert.equal(readingParts("Sources:\n[2024] A. Writer").sources.length, 0);
  // Five loose lines are too many to belong to the entry above them.
  assert.equal(readingParts("Sources\n[1] One.\na\nb\nc\nd\ne\n[2] Two.").sources.length, 1);
  // The word alone keeps its place in the reading.
  assert.equal(readingParts("Sources\n\nNone this time.").before, "Sources\n\nNone this time.");
});

test("readingParts: a label with a number, a picture or a bullet", () => {
  for (const [line, label] of [["## 6. Sources", "6. Sources"], ["6) Sources:", "6) Sources"], ["## \u{1F4DA} Sources", "\u{1F4DA} Sources"], ["**\u2696\uFE0F References \u{1F4DA}**", "\u2696\uFE0F References \u{1F4DA}"], ["- Sources", "Sources"], ["* **Sources:**", "Sources"]]) {
    const p = readingParts(`Words[1].\n\n${line}\n[1] One.\n[2] Two.`);
    assert.deepEqual([p.before, p.label, p.sources.length], ["Words[1].", label, 2], line);
  }
  // Bold numbers count as well.
  assert.deepEqual(readingParts("Sources\n**1.** One.\n**2)** Two.").sources, [{ mark: "1.", n: 1, text: "One." }, { mark: "2)", n: 2, text: "Two." }]);
  assert.equal(readingParts("Words.\n\n## 6. Sources\n1. One.\n2. Two.").label, "6. Sources");
  // The title of a numbered chapter is no list.
  assert.equal(readingParts("1. Sources\n2. Meaning\n3. Rest").sources.length, 0);
});

test("readingParts: a title that names sources in its own words becomes the label", () => {
  const list = "[1] One (1868).\n[2] Two (2004).";
  for (const [line, label] of [["## Selected sources", "Selected sources"], ["## Sources (2)", "Sources (2)"], ["**Primary sources:**", "Primary sources"], ["## Sources and notes", "Sources and notes"], ["Sources consulted for this reading:", "Sources consulted for this reading"], ["__Cultural references__", "Cultural references"]]) {
    const p = readingParts(`Words[1].\n\n${line}\n\n${list}\n\nBye.`);
    assert.deepEqual([p.before, p.label, p.sources.length, p.after], ["Words[1].", label, 2, "Bye."], line);
  }
  // One line may stand between the title and the list.
  const p = readingParts(`## Selected sources\n\nIn order of use.\n\n${list}`);
  assert.deepEqual([p.label, p.sources[0].above], ["Selected sources", "In order of use."]);
  assert.equal(readingParts(`## Selected sources\n\nIn order of use.\nAll of them books.\n\n${list}`).label, "", "two lines are too many");
  // Such a title says enough for one entry, or for entries with no address and no year.
  assert.equal(readingParts("Words.\n\n## Selected sources\n[1] One.").sources.length, 1);
  assert.equal(readingParts("Words[1].\n\n## Selected sources\n1. One.\n2. Two.").sources.length, 2);
  assert.equal(readingParts("Words.\n\n## Selected sources\n1. One.\n2. Two.").sources.length, 0, "no mark in the words above");
  assert.equal(readingParts("Words[1].\n\n## Selected sources\n1. One.\n2. Two.\n\nBye.").sources.length, 0, "other words follow");
  assert.equal(readingParts("A river[1] and a bridge[2].\n\n## References to water in your dream\n1. The river.\n2. The rain.").sources.length, 0, "about something else");
  // Sources of something else, a sentence of the reading, or a title with a link in it: not the label.
  for (const line of ["## Sources of Anxiety", "## References to water in your dream", "A pond[1] has two sources:", "## [Sources](https://one.example/a)", "The old references say more about water."]) {
    const q = readingParts(`${line}\n\n${list}`);
    assert.deepEqual([q.before, q.label, q.sources.length], [line, "", 2], line);
  }
});

test("readingParts: [n] lines at the end that nothing shows to be sources", () => {
  for (const text of ["## Questions to sit with\n[1] What did it feel like?\n[2] Who was there?", "What do you want? Sources of joy?\n\n[1] Rest.\n[2] Play."]) {
    assert.deepEqual(readingParts(text), { before: text, label: "", sources: [], after: "" });
  }
  // A mark in the words above shows it, when the list is the end of the reading.
  assert.equal(readingParts("A pond[2].\n\n[1] One.\n[2] Two.").sources.length, 2);
  assert.equal(readingParts("A pond[2].\n\n[1] One.\n[2] Two.\n\nBye.").sources.length, 0);
});

test("readingParts: words that stand on the same line as the list", () => {
  const list = "[1] A. Writer (2014). The Boat. https://one.example/a [2] B. Writer (2019). Notes. https://two.example/b";
  const texts = ["A. Writer (2014). The Boat. https://one.example/a", "B. Writer (2019). Notes. https://two.example/b"];
  for (const [text, before, label] of [
    [`Sources ${list}`, "", "Sources"],
    [`**Sources** ${list}`, "", "Sources"],
    [`A pond[1]. Sources ${list}`, "A pond[1].", "Sources"],
    [`A pond.[1][2] Sources: ${list}`, "A pond.[1][2]", "Sources"],
    [`Is it a pond?[1, 2] **References:** ${list}`, "Is it a pond?[1, 2]", "References"],
    [`"A pond." Sources: ${list}`, '"A pond."', "Sources"],
    [`A pond[1] and a boat[2]. ${list}`, "A pond[1] and a boat[2].", ""],
    [`A pond.[1] ${list}\n\nBye.`, "A pond.[1]", ""],
  ]) {
    const p = readingParts(text);
    assert.deepEqual([p.before, p.label, p.sources.map((one) => one.text)], [before, label, texts], text);
  }
  // One entry with its address counts on the last line only.
  assert.deepEqual(readingParts("A pond. [1] The Boat, https://one.example/a.").sources, [{ mark: "[1]", n: 1, text: "The Boat, https://one.example/a." }]);
  // No colon and nothing that shows a list, an entry with no address, a link, other words after it.
  for (const text of ["References [1] and [2] agree.", "A pond. Sources [1] and [2] agree.", "A pond. [1] The Boat. [2] Notes, https://two.example/b", "A pond.[1](https://one.example/a)", "A pond. [1] The Boat, https://one.example/a\n\nA boat. [2] Notes.", "See the pond [1] https://one.example/a"]) {
    assert.deepEqual(readingParts(text), { before: text, label: "", sources: [], after: "" });
  }
  // A sentence that starts with the name of a list and a mark is no label, whatever stands under it.
  const under = "[1] A. Writer. https://one.example/a\n[2] B. Writer. https://two.example/b";
  for (const line of ["References [1] and [2] agree.", "References [1] Freud and [2] Jung agree (1964).", "Sources [1] (2004) and [2] (2005) say so."]) {
    const p = readingParts(`${line}\n\n${under}`);
    assert.deepEqual([p.before, p.label, p.sources.length], [line, "", 2], line);
  }
  assert.equal(readingParts("References [1] and [2] agree, see https://one.example/a").sources.length, 0);
});

test("readingParts: the shapes amaphupho's readings had on 12 December 2026, in made-up words", () => {
  const body = "A House by the Water\n\n## Overview\nSome accounts link a house to a calling [1][2].\n\n## Summary\nA question to sit with.";
  const wanted = ["A. Writer (2014). A first title. https://one.example/a", "B. Writer (2004). A second title. https://two.example/b", "C. Writer (1868). A third title (https://three.example/c)."];
  for (const label of ["Sources", "## Sources", "Sources:"]) {
    const p = readingParts(`${body}\n\n${label}\n[1] ${wanted[0]}\n[2] ${wanted[1]} [3] ${wanted[2]}`);
    assert.deepEqual([p.before, p.label, p.sources.map((one) => one.text), p.after], [body, "Sources", wanted, ""], label);
  }
});

test("readingParts: two entries on one line", () => {
  const p = readingParts(SAMPLES.twoOnOne);
  assert.equal(p.sources.length, 2);
  assert.equal(p.sources[0].text, "A. Writer (2014). The Quiet Boat. https://one.example/a.");
  // Not split when the text before does not end properly.
  const q = readingParts("Sources:\n[1] A title with [2] inside it. Done.");
  assert.equal(q.sources.length, 1);
  assert.equal(q.sources[0].text, "A title with [2] inside it. Done.");
  // A comma or a semicolon between two entries.
  const texts = (text) => readingParts(text).sources.map((one) => one.text);
  assert.deepEqual(texts("Sources: [1] A. Writer 2014; [2] B. Writer 2019, [3] C. Writer 1868"), ["A. Writer 2014;", "B. Writer 2019,", "C. Writer 1868"]);
  // A number that points at another source starts no entry.
  assert.deepEqual(texts("Sources:\n[1] One, cf. [2].\n[2] Two."), ["One, cf. [2].", "Two."]);
  assert.deepEqual(texts("Sources:\n[1] One. [2] says more.\n[2] Two."), ["One. [2] says more.", "Two."]);
});

test("readingParts: a closing sentence lands in after", () => {
  const p = readingParts(SAMPLES.closing);
  assert.equal(p.sources.length, 2);
  assert.equal(p.after, "The pond is only a pond.");
});

test("readingParts: a code fence with [1] lines is not a list", () => {
  const p = readingParts(SAMPLES.fence);
  assert.equal(p.sources.length, 0);
  assert.equal(p.before, SAMPLES.fence);
  const q = readingParts("```\nSources:\n[1] Hidden.\n```\n\nEnd.");
  assert.equal(q.sources.length, 0);
});

test("readingParts: \\r\\n line ends", () => {
  const p = readingParts(SAMPLES.crlf);
  assert.equal(p.sources.length, 2);
  assert.ok(!p.before.includes("\r"));
  assert.equal(p.after, "");
});

test("readingParts: 1. and 1) entries under a label", () => {
  const a = readingParts(SAMPLES.numbered);
  assert.deepEqual(a.sources.map((s) => [s.mark, s.n]), [["1.", 1], ["2.", 2]]);
  const b = readingParts(SAMPLES.bracketed);
  assert.deepEqual(b.sources.map((s) => [s.mark, s.n]), [["1)", 1], ["2)", 2]]);
  // Numbers must start at 1 and rise by 1.
  assert.equal(readingParts("## Sources\n2. A.\n3. B.").sources.length, 0);
  // Without a label, "1." is not an entry.
  assert.equal(readingParts("Words.\n\n1. A.\n2. B.").sources.length, 0);
  // [n]: and [n]. marks stay as written.
  const c = readingParts("Sources\n[1]: One.\n[2]. Two.");
  assert.deepEqual(c.sources.map((s) => s.mark), ["[1]:", "[2]."]);
});

test("readingParts: bullets before entries go", () => {
  const p = readingParts(SAMPLES.bullets);
  assert.deepEqual(p.sources.map((s) => s.mark), ["[1]", "[2]"]);
  assert.ok(p.sources.every((s) => !s.text.startsWith("-")));
});

test("readingParts: a continued entry line", () => {
  const p = readingParts(SAMPLES.continued);
  assert.equal(p.sources[0].text, "A. Writer (2014). The Quiet Boat, second part.");
  assert.equal(p.sources[1].text, "B. Writer, Lantern Notes and more notes");
  assert.equal(p.after, "The end.");
  // A complete entry followed by an unindented non-entry line ends the list.
  const q = readingParts("Sources:\n[1] One.\nA closing line.");
  assert.equal(q.sources.length, 1);
  assert.equal(q.after, "A closing line.");
  // Also when the last entry has no full stop: only words that go on with it belong to it.
  const closing = "This is for reflection, not prediction.";
  assert.deepEqual([readingParts(`Sources\n[1] One\n[2] Two\n${closing}`)].map((s) => [s.sources[1].text, s.after])[0], ["Two", closing]);
  assert.equal(readingParts("Sources\n[1] One,\n2014.\n[2] Two\n(in Zulu)").sources.map((one) => one.text).join("|"), "One, 2014.|Two (in Zulu)");
  // A whole sentence in brackets does not go on with it.
  const aside = readingParts("Sources\n[1] One (2014). Rivers\n[2] Two (2020). Snakes\n(Notice how they differ.)");
  assert.deepEqual([aside.sources[1].text, aside.after], ["Two (2020). Snakes", "(Notice how they differ.)"]);
  assert.equal(readingParts("Sources\n[1] One (2014). Rivers\n(Penguin Press, second printing)").sources[0].text, "One (2014). Rivers (Penguin Press, second printing)");
  assert.equal(readingParts(`Sources: [1] One. [2] Two.\n${closing}`).after, closing);
  // When every entry before it has a line of words under it, the last one has one too.
  const each = readingParts(`Sources\n[1] A. Writer\nThe Boat.\nhttps://one.example/a\n[2] B. Writer\nLantern Notes.\nhttps://two.example/b\n${closing}`);
  assert.deepEqual([each.sources[1].text, each.after], ["B. Writer Lantern Notes. https://two.example/b", closing]);
  // An address is no such line.
  const last = readingParts(`Sources\n[1] One.\nhttps://one.example/a\n[2] Two.\n${closing}`);
  assert.deepEqual([last.sources[1].text, last.after], ["Two.", closing]);
  // A blank line then a non-entry ends it even when the entry was open.
  const r = readingParts("Sources:\n[1] One, open\n\nNext paragraph.");
  assert.equal(r.sources[0].text, "One, open");
  assert.equal(r.after, "Next paragraph.");
});

test("readingParts: the same number twice keeps both", () => {
  const p = readingParts("Sources:\n[1] First.\n[1] Again.\n[2] Second.");
  assert.deepEqual(p.sources.map((s) => s.n), [1, 1, 2]);
});

test("readingParts: Sources of Anxiety is a body heading", () => {
  const text = "Intro words.\n\n## Sources of Anxiety\n\n1. The first worry.\n2. The second worry.";
  const p = readingParts(text);
  assert.equal(p.sources.length, 0);
  assert.equal(p.before, text);
  assert.equal(p.label, "");
  assert.equal(p.after, "");
});

test("readingParts: the last label wins", () => {
  const p = readingParts(SAMPLES.twoLabels);
  assert.equal(p.label, "References");
  assert.deepEqual(p.sources.map((s) => s.text), ["New one.", "Newer one."]);
  assert.ok(p.before.includes("Sources: [1] Old one."));
});

test("readingParts: nothing found, odd inputs", () => {
  assert.deepEqual(readingParts("Just a line.\r\nAnother."), {
    before: "Just a line.\nAnother.",
    label: "",
    sources: [],
    after: "",
  });
  for (const odd of ["", null, undefined, 42, {}, [], "   \n\n  "]) {
    const p = readingParts(odd);
    assert.deepEqual(p.sources, []);
    assert.equal(p.label, "");
    assert.equal(p.after, "");
  }
  assert.equal(readingParts("Sources").sources.length, 0);
  const long = "word. ".repeat(60000) + "\n[1] A.";
  assert.equal(readingParts(long).sources.length, 0);
});

test("readingParts: never loses words", () => {
  for (const [name, text] of Object.entries(SAMPLES)) {
    const { want, got } = keepsWords(text);
    assert.equal(got, want, name);
  }
  // Odd shapes from a fixed pseudo-random sequence: no label, no bullets, so nothing may go.
  const bits = ["zarble ", "[1] ", "[2] ", "[3]", "\n", "\n\n", ". ", "https://a.example/x ", "  ", "wug_", "#", "*", ":"];
  let seed = 12345;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  for (let i = 0; i < 400; i += 1) {
    let text = "";
    const len = 1 + (next() % 14);
    for (let j = 0; j < len; j += 1) text += bits[next() % bits.length];
    const q = readingParts(text);
    assert.equal(rebuilt(q), flat(text), JSON.stringify(text));
  }
  const p = readingParts(SAMPLES.heading);
  assert.ok(!p.before.startsWith("\n") && !p.before.endsWith("\n"));
  const q = readingParts(SAMPLES.closing);
  assert.ok(!q.after.startsWith("\n") && !q.after.endsWith("\n"));
});

test("citeSegments: single, run, list", () => {
  const known = new Set([1, 2, 3]);
  assert.deepEqual(citeSegments("a[1]b", known), [
    { text: "a" },
    { text: "[1]", cites: [{ text: "[" }, { text: "1", n: 1 }, { text: "]" }] },
    { text: "b" },
  ]);
  const run = citeSegments("x[1][2].", known);
  assert.equal(run.length, 4);
  assert.equal(run[1].cites[1].n, 1);
  assert.equal(run[2].cites[1].n, 2);
  const list = citeSegments("x [1, 2] y [1,3]", known);
  assert.deepEqual(list[1].cites, [
    { text: "[" },
    { text: "1", n: 1 },
    { text: "," },
    { text: " " },
    { text: "2", n: 2 },
    { text: "]" },
  ]);
  assert.deepEqual(list[3].cites.map((c) => c.n), [undefined, 1, undefined, 3, undefined]);
});

test("citeSegments: mixed known and unknown", () => {
  const segs = citeSegments("see [1, 9]", [1]);
  assert.equal(segs.length, 2);
  assert.deepEqual(segs[1].cites, [
    { text: "[" },
    { text: "1", n: 1 },
    { text: "," },
    { text: " " },
    { text: "9" },
    { text: "]" },
  ]);
  assert.deepEqual(citeSegments("see [9]", [1]), [{ text: "see [9]" }]);
});

test("citeSegments: shapes that stay text, and joined text", () => {
  const known = new Set([1, 2, 3, 2024]);
  for (const s of ["[1-3]", "[2024]", "[a]", "[]", "[1;2]", "[ 1 ]", "[1,]", "1", "[[", ""]) {
    const segs = citeSegments(s, known);
    assert.ok(segs.every((x) => !x.cites), s);
    assert.equal(segs.map((x) => x.text).join(""), s);
  }
  const mixed = "a [1] b [x] c [2, 7][3] d [2024]";
  assert.equal(citeSegments(mixed, known).map((x) => x.text).join(""), mixed);
  assert.deepEqual(citeSegments(null, known), []);
  assert.deepEqual(citeSegments("a[1]", null), [{ text: "a[1]" }]);
});

test("urlSegments: only https addresses become links", () => {
  for (const s of [
    "see http://one.example/a",
    "javascript:alert(1)",
    "https://",
    "<script>https://one.example</script>",
    "ftp://one.example",
  ]) {
    const segs = urlSegments(s);
    assert.equal(segs.map((x) => x.text).join(""), s);
    if (!s.startsWith("<script")) assert.ok(segs.every((x) => x.url === undefined), s);
  }
  // A script-like tag ends the address at the angle bracket.
  assert.equal(urlSegments("<a>https://one.example/x</a>")[1].text, "https://one.example/x");
});

test("urlSegments: closing punctuation and brackets", () => {
  const a = urlSegments("Read https://one.example/a/b?x=1, then more.");
  assert.deepEqual(a, [
    { text: "Read " },
    { text: "https://one.example/a/b?x=1", url: "https://one.example/a/b?x=1" },
    { text: ", then more." },
  ]);
  assert.equal(urlSegments("(see https://one.example/a).")[1].text, "https://one.example/a");
  assert.equal(urlSegments("https://one.example/w_(thing)")[0].text, "https://one.example/w_(thing)");
  assert.equal(urlSegments("https://one.example/w_(thing).")[0].text, "https://one.example/w_(thing)");
  assert.equal(urlSegments("[https://one.example/a]")[1].text, "https://one.example/a");
  assert.equal(urlSegments("https://one.example/a?!")[0].text, "https://one.example/a");
  assert.equal(urlSegments('say "https://one.example/a" now')[1].text, "https://one.example/a");
  assert.equal(urlSegments("https://One.example")[0].url, "https://one.example/");
  for (const s of ["x https://one.example/a. https://two.example/b)", "", "plain", "https://a.example/\u00e9"]) {
    assert.equal(urlSegments(s).map((x) => x.text).join(""), s);
  }
  assert.deepEqual(urlSegments(7), []);
});

test("urlSegments: an address that only looks like a known site stays plain text", () => {
  for (const s of ["https://www.amaphupho.co.za@other.example/login", "https://name:word@one.example/a", "see https://one.example@two.example."]) {
    assert.deepEqual(urlSegments(s), [{ text: s }], s);
  }
  // Further on in an address an @ is a letter like any other.
  assert.equal(urlSegments("https://one.example/@name")[0].url, "https://one.example/@name");
});

test("citeSegments: one mark with very many numbers does not hold the page up", () => {
  const began = Date.now();
  const segs = citeSegments(`[${Array(60000).fill("1").join(",")}]`, [1]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].cites.length, 2 * 60000 + 1);
  assert.ok(Date.now() - began < 5000, `${Date.now() - began} ms`);
});

test("sameLetters follows the chat's own drawing", () => {
  // The chat makes no link of a label with brackets in it, nor of a link inside bold or italic
  // words or code: all of it is shown as written.
  for (const written of ["[see [1]](https://x.example/ab) hello", "**[bold](https://x.example/ab)** hello", "*[slanted](https://x.example/ab)* hello", "`[code](https://x.example/ab)` hello"]) {
    assert.equal(sameLetters(written, written.replace(/[*`]/g, "")), true, written);
    assert.equal(sameLetters(written, "see bold slanted code hello"), false, written);
  }
  // A target with a space in it makes no link either.
  assert.equal(sameLetters("[1](Writer 2004) hello", "[1](Writer 2004) hello"), true);
  // A target that is no web address: the chat shows the label only.
  assert.equal(sameLetters("[one](two) hello", "one hello"), true);
  // The bullet of a list is no start of italic words.
  assert.equal(sameLetters("* [a pond](https://x.example/ab) and *more*", "a pond and more"), true);
  // The language named on a code fence is not shown; the code is shown as written.
  assert.equal(sameLetters("Look:\n```js\n[a](b)\n```\nend", "Look:[a](b)end"), true);
});

test("readingParts: long runs of spaces or tabs stay fast", () => {
  for (const unit of [" ", "\t", " *"]) {
    for (const text of [unit.repeat(100000) + "x", unit.repeat(100000), unit.repeat(50000) + "\n[1] a"]) {
      const t0 = Date.now();
      readingParts(text);
      assert.ok(Date.now() - t0 < 1000, "slow on " + JSON.stringify(unit));
    }
  }
  // The longest reading there is, made of the pieces the rules look for.
  for (const unit of ["a[2]", "[1] a[2]", "a. [1] ", "[1] https://", "### a\n[1] b\n", "**a**\n\n[1] b\n", "Sources\na\n[1] b\n", "[1] a\n\n", "a. Sources ", ".[1]", "1. a\n", "[1] ", "[1] a. [2] b. ", "[1] a\n", "Sources: [1] a. ", "Sources\n[1] a\n\n", "1. https://one.example/a\n", "[", "[1](", "**", "*a ", "https://", "https://a.example/(((", "\n"]) {
    const text = unit.repeat(Math.ceil(20000 / unit.length)).slice(0, 20000);
    const t0 = Date.now();
    readingParts(text);
    readingParts(`Sources: [1] ${text}`);
    readingParts(`${text} https://one.example/a`);
    urlSegments(text);
    citeSegments(text, [1, 2]);
    sameLetters(text, text);
    assert.ok(Date.now() - t0 < 1500, "slow on " + JSON.stringify(unit));
  }
  // Many marks, and then many labels that each ask whether those marks are for them.
  const many = `${"a[1] ".repeat(8000)}\n${"Sources\nfoo\n[2] a\n".repeat(2400)}`;
  const t0 = Date.now();
  readingParts(many);
  assert.ok(Date.now() - t0 < 1000, "slow on many labels");
});

test("readingParts: no letter and no number is ever lost, whatever the shape", () => {
  const bits = ["zarble ", "[1] ", "[2] ", "[3]", "[2]: ", "1. ", "2. ", "3) ", "- ", "* ", "\u2022 ", "**[1]** ", "**[2]**", "\n", "\n", "\n\n", ". ", "; ", "(2004) ", "https://a.example/x ", "https://a.example/y\n", "Sources", "Sources:\n", "## References\n", "**Sources:** ", "Further reading\n", "  ", "wug", "#", "*", ":", "```\n", "---\n", "### Books\n", "**On the web**\n", "Selected sources:\n", "Sources ", "6. ", "\u{1F4DA} ", "a pond.[1] "];
  const keep = (text) => (text.match(/[\p{L}\p{N}]/gu) || []).join("");
  let seed = 777;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  let withSources = 0;
  for (let i = 0; i < 30000; i += 1) {
    let text = "";
    const len = 1 + (next() % 24);
    for (let j = 0; j < len; j += 1) text += bits[(next() >> 8) % bits.length];
    const p = readingParts(text);
    if (p.sources.length) withSources += 1;
    assert.equal(keep(rebuilt(p)), keep(text), JSON.stringify(text));
  }
  assert.ok(withSources > 2000, `the shapes reach the list rules (${withSources})`);
});

test("drawReading: no doc and no global document gives []", () => {
  assert.equal(globalThis.document, undefined);
  assert.deepEqual(drawReading("x"), []);
  assert.deepEqual(drawReading("x\n\nSources:\n[1] a"), []);
});

test("drawReading: marks inside a source line become sup links", () => {
  const doc = makeDoc();
  const nodes = drawReading("Body.\n\n## Sources\n[1] First wug.\n[2] Second wug, compare [1].", {
    doc,
    render: pretendRender(doc),
    prefix: "m-",
  });
  const li = nodes[2].childNodes[1];
  const sups = find([li], "sup");
  assert.equal(sups.length, 1);
  assert.equal(find(sups, "a")[0].getAttribute("href"), "#m-1");
  assert.equal(li.childNodes[0].textContent, "[2]");
  assert.equal(find([li.childNodes[0]], "sup").length, 0);
});

test("sameLetters", () => {
  const a = "A pond of glass and a quiet boat.";
  const b = "A hill of salt and a loud kettle.";
  assert.equal(sameLetters(a, "A pond of glass and a quiet boat."), true);
  assert.equal(sameLetters(a, b), false);
  assert.equal(sameLetters(b, a), false);
  // A numbered list loses its numbers when drawn.
  assert.equal(sameLetters("1. First pond\n2. Second pond\n\n**Bold** words", "First pondSecond pondBold words"), true);
  // Letters of another alphabet count.
  assert.equal(sameLetters("\u0436\u0443\u043a \u0436\u0443\u043a", "\u0436\u0443\u043a\u0436\u0443\u043a more"), true);
  assert.equal(sameLetters("\u0436\u0443\u043a", "zhuk"), false);
  // A link counts as its label, and its target does not.
  assert.equal(sameLetters("Go to [the pond](https://zzz.example/qqq) now", "Go to the pond now"), true);
  assert.equal(sameLetters("Go to [the pond](https://zzz.example/qqq) now", "Go to the pond zzzqqq"), false);
  // Under 200 letters: all must be there. Over 200: only the first 200.
  assert.equal(sameLetters(a, "A pond of glass"), false);
  const longA = "abcdefghij".repeat(30);
  assert.equal(sameLetters(longA, longA.slice(0, 200)), true);
  assert.equal(sameLetters(longA, longA.slice(0, 199)), false);
  assert.equal(sameLetters(longA + "zzz", longA), true);
  // No letters, odd inputs.
  assert.equal(sameLetters("1. 2. 3. ---", "anything"), false);
  assert.equal(sameLetters("", ""), false);
  assert.equal(sameLetters(null, "x"), false);
  assert.equal(sameLetters("x", undefined), false);
});

// A small pretend page: just enough for the module.
class Node {
  constructor(type) {
    this.nodeType = type;
    this.parentNode = null;
  }
}
class Text extends Node {
  constructor(value) {
    super(3);
    this.nodeValue = value;
  }
  get textContent() {
    return this.nodeValue;
  }
  set textContent(v) {
    this.nodeValue = v;
  }
}
class Element extends Node {
  constructor(tag) {
    super(1);
    this.tagName = tag.toUpperCase();
    this.className = "";
    this.id = "";
    this.childNodes = [];
    this.attrs = {};
    this.listeners = {};
    this.focused = null;
    this.scrolled = null;
  }
  detach(node) {
    if (node.parentNode) node.parentNode.childNodes.splice(node.parentNode.childNodes.indexOf(node), 1);
    node.parentNode = null;
  }
  append(...nodes) {
    for (const n of nodes) {
      this.detach(n);
      n.parentNode = this;
      this.childNodes.push(n);
    }
  }
  insertBefore(node, ref) {
    this.detach(node);
    node.parentNode = this;
    this.childNodes.splice(this.childNodes.indexOf(ref), 0, node);
    return node;
  }
  removeChild(node) {
    this.childNodes.splice(this.childNodes.indexOf(node), 1);
    node.parentNode = null;
    return node;
  }
  replaceChild(node, old) {
    this.insertBefore(node, old);
    this.removeChild(old);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return k in this.attrs ? this.attrs[k] : null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  click() {
    const event = { prevented: false, preventDefault() { this.prevented = true; } };
    for (const fn of this.listeners.click || []) fn(event);
    return event;
  }
  focus(opts) {
    this.focused = opts;
  }
  scrollIntoView(opts) {
    this.scrolled = opts;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (v !== "") this.append(new Text(String(v)));
  }
}
function makeDoc() {
  const doc = {
    body: new Element("body"),
    createElement: (t) => new Element(t),
    createTextNode: (v) => new Text(String(v)),
    getElementById(id) {
      const walk = (n) => {
        for (const c of n.childNodes) {
          if (c.nodeType !== 1) continue;
          if (c.id === id) return c;
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(doc.body);
    },
  };
  return doc;
}

// A pretend chat drawer, as described: headings, lists (markers lost), paragraphs with br, rules,
// code, links and bold.
function pretendRender(doc) {
  function inline(parent, line) {
    const re = /\[((?:[^[\]]|\[[^\]]*\])+)\]\((https?:[^)]+)\)|\*\*([^*]+)\*\*/g;
    let last = 0;
    let m;
    while ((m = re.exec(line)) !== null) {
      if (m.index > last) parent.append(doc.createTextNode(line.slice(last, m.index)));
      if (m[1] !== undefined) {
        const a = doc.createElement("a");
        a.setAttribute("href", m[2]);
        a.textContent = m[1];
        parent.append(a);
      } else {
        const s = doc.createElement("strong");
        s.textContent = m[3];
        parent.append(s);
      }
      last = re.lastIndex;
    }
    if (last < line.length) parent.append(doc.createTextNode(line.slice(last)));
  }
  return (container, markdown) => {
    container.textContent = "";
    const lines = String(markdown).split("\n");
    let p = null;
    let ul = null;
    let code = null;
    for (const line of lines) {
      if (/^```/.test(line)) {
        if (code) {
          code = null;
        } else {
          code = doc.createElement("pre");
          container.append(code);
        }
        p = ul = null;
        continue;
      }
      if (code) {
        code.append(doc.createTextNode(line + "\n"));
        continue;
      }
      if (line.trim() === "") {
        p = ul = null;
        continue;
      }
      let m;
      if ((m = /^(#{1,2}) (.*)$/.exec(line))) {
        const h = doc.createElement("h" + m[1].length);
        inline(h, m[2]);
        container.append(h);
        p = ul = null;
      } else if (/^---+$/.test(line)) {
        container.append(doc.createElement("hr"));
        p = ul = null;
      } else if ((m = /^(?:[-*] |\d+[.)] )(.*)$/.exec(line))) {
        if (!ul) {
          ul = doc.createElement("ul");
          container.append(ul);
        }
        const li = doc.createElement("li");
        inline(li, m[1]);
        ul.append(li);
        p = null;
      } else {
        if (!p) {
          p = doc.createElement("p");
          container.append(p);
        } else {
          p.append(doc.createElement("br"));
        }
        inline(p, line);
        ul = null;
      }
    }
  };
}

function find(nodes, tag, out = []) {
  for (const n of nodes) {
    if (n.nodeType !== 1) continue;
    if (n.tagName === tag.toUpperCase()) out.push(n);
    find(n.childNodes, tag, out);
  }
  return out;
}

const READING = [
  "A pond of glass, a quiet boat[1] and a lantern[2][1]. See https://two.example/zarble.",
  "",
  "A [linked [1]](https://keep.example/x) word and **bold [2]**.",
  "",
  "## Sources",
  "",
  "[1] A. Writer (2014). The Quiet Boat. https://one.example/a.",
  "[2] 1984. A made-up novel about ponds, see https://one.example/pond.",
  "[1] Again, with a [see 2] mark.",
  "",
  "The pond is only a pond.",
].join("\n");

test("drawReading: the sources list", () => {
  const doc = makeDoc();
  const nodes = drawReading(READING, { doc, render: pretendRender(doc), prefix: "r1-" });
  const tags = nodes.map((n) => n.tagName);
  assert.deepEqual(tags, ["P", "P", "H3", "OL", "P"]);
  const [, , h3, ol, closing] = nodes;
  assert.equal(h3.className, "reading-sources-title");
  assert.equal(h3.textContent, "Sources");
  assert.equal(ol.className, "reading-sources");
  assert.equal(closing.textContent, "The pond is only a pond.");
  const items = ol.childNodes;
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((li) => li.id), ["r1-1", "r1-2", "r1-3"]);
  assert.equal(items[0].getAttribute("tabindex"), "-1");
  const li = items[0];
  assert.equal(li.childNodes[0].tagName, "SPAN");
  assert.equal(li.childNodes[0].className, "reading-mark");
  assert.equal(li.childNodes[0].textContent, "[1]");
  assert.equal(li.childNodes[1].nodeValue, " ");
  assert.equal(find([li], "p").length, 0);
  assert.ok(li.textContent.startsWith("[1] A. Writer (2014)."));
  const addr = find([li], "a");
  assert.equal(addr.length, 1);
  assert.equal(addr[0].getAttribute("href"), "https://one.example/a");
  assert.equal(addr[0].textContent, "https://one.example/a");
});

test("drawReading: an entry that starts with 1984. is plain text, address still linked", () => {
  const doc = makeDoc();
  const nodes = drawReading(READING, { doc, render: pretendRender(doc), prefix: "r1-" });
  const li = nodes[3].childNodes[1];
  assert.equal(find([li], "ul").length, 0);
  assert.equal(li.childNodes[2].nodeType, 3);
  assert.ok(li.textContent.startsWith("[2] 1984. A made-up novel"));
  const a = find([li], "a");
  assert.equal(a.length, 1);
  assert.equal(a[0].getAttribute("href"), "https://one.example/pond");
});

test("drawReading: marks are sup links to the first source with that number", () => {
  const doc = makeDoc();
  const nodes = drawReading(READING, { doc, render: pretendRender(doc), prefix: "r1-" });
  const sups = find(nodes, "sup");
  const first = nodes[0];
  const inFirst = find([first], "sup");
  assert.equal(inFirst.length, 3);
  // The third stands right beside the second.
  assert.deepEqual(inFirst.map((s) => s.className), ["reading-cite", "reading-cite", "reading-cite reading-cite-next"]);
  const link = find([inFirst[0]], "a")[0];
  assert.equal(link.getAttribute("href"), "#r1-1");
  assert.equal(link.getAttribute("aria-label"), "Source 1");
  assert.equal(link.textContent, "1");
  assert.equal(inFirst[0].textContent, "[1]");
  assert.equal(find([inFirst[1]], "a")[0].getAttribute("href"), "#r1-2");
  assert.equal(find([inFirst[2]], "a")[0].getAttribute("href"), "#r1-1");
  // Two numbers in one mark: each its own link, and no break between them at the end of a line.
  const two = find(drawReading("A pond[1, 2].\n\nSources\n[1] One.\n[2] Two.", { doc, render: pretendRender(doc) }), "sup")[0];
  assert.equal(two.textContent, "[1,\u00a02]");
  assert.deepEqual(find([two], "a").map((a) => a.getAttribute("href")), ["#reading-source-1", "#reading-source-2"]);
  // READING has no [n] mark inside a source line; "drawReading: marks inside a source line" covers that.
  const third = nodes[3].childNodes[2];
  assert.equal(find([third], "sup").length, 0);
  assert.ok(sups.length >= 3);
  assert.equal(first.textContent, "A pond of glass, a quiet boat[1] and a lantern[2][1]. See https://two.example/zarble.");
});

test("drawReading: address links carry target and rel; link and code text is left alone", () => {
  const doc = makeDoc();
  const render = (container, md) => {
    pretendRender(doc)(container, md);
    if (md.startsWith("Body")) {
      const p = doc.createElement("p");
      const code = doc.createElement("code");
      code.textContent = "x[1] https://code.example/a";
      const btn = doc.createElement("button");
      btn.textContent = "go [1]";
      p.append(code, btn);
      container.append(p);
    }
  };
  const nodes = drawReading(
    "Body [1] https://two.example/zarble, and [a link [1]](https://keep.example/x) tail.\n\n## Sources\n[1] One. https://one.example/o",
    { doc, render },
  );
  const a = find([nodes[0]], "a");
  const addr = a.find((x) => x.getAttribute("href") === "https://two.example/zarble");
  assert.equal(addr.getAttribute("target"), "_blank");
  assert.equal(addr.getAttribute("rel"), "noopener noreferrer");
  assert.equal(addr.textContent, "https://two.example/zarble");
  const keep = a.find((x) => x.getAttribute("href") === "https://keep.example/x");
  assert.equal(keep.textContent, "a link [1]");
  assert.equal(find([keep], "sup").length, 0);
  const code = find(nodes, "code")[0];
  assert.equal(code.textContent, "x[1] https://code.example/a");
  assert.equal(find([code], "a").length, 0);
  assert.equal(find(nodes, "button")[0].textContent, "go [1]");
  const mark = find(nodes, "span")[0];
  assert.equal(mark.textContent, "[1]");
  assert.equal(find([mark], "sup").length, 0);
});

test("drawReading: a group of sources has its title over it, and every mark finds its source", () => {
  const doc = makeDoc();
  const nodes = drawReading("Words[1] [3] and more[2].\n\n## Sources\nThe works behind this reading [2]:\n[1] One.\n\n**On the web**\n\n[2] Two.\n[3] Three.\n\nBye.", { doc, render: pretendRender(doc), prefix: "g-" });
  assert.deepEqual(nodes.map((n) => [n.tagName, n.className]), [["P", ""], ["H3", "reading-sources-title"], ["DIV", "reading-group"], ["OL", "reading-sources"], ["DIV", "reading-group"], ["OL", "reading-sources"], ["P", ""]]);
  assert.deepEqual(find(nodes, "li").map((li) => [li.id, li.textContent]), [["g-1", "[1] One."], ["g-2", "[2] Two."], ["g-3", "[3] Three."]]);
  assert.equal(nodes[4].textContent, "On the web");
  assert.deepEqual(find(nodes, "sup").map((s) => [s.className, find([s], "a")[0].getAttribute("href")]), [
    ["reading-cite", "#g-1"],
    ["reading-cite reading-cite-next", "#g-3"],
    ["reading-cite", "#g-2"],
    ["reading-cite", "#g-2"],
  ]);
  assert.ok(nodes.filter((n) => n.tagName === "OL").every((n) => n.getAttribute("role") === "list"));
});

test("drawReading: the heading says the label, or Sources", () => {
  const doc = makeDoc();
  const render = pretendRender(doc);
  const a = drawReading("Words[1].\n\n## References\n[1] One.", { doc, render });
  assert.equal(a.find((n) => n.tagName === "H3").textContent, "References");
  const b = drawReading("Words[1].\n\n[1] One.\n[2] Two.", { doc, render });
  assert.equal(b.find((n) => n.tagName === "H3").textContent, "Sources");
  // The page hides the list's own numbers. It still says it is a list.
  assert.equal(b.find((n) => n.tagName === "OL").getAttribute("role"), "list");
});

test("drawReading: clicking a mark focuses and scrolls to the source", () => {
  const doc = makeDoc();
  const nodes = drawReading("Words[2].\n\nSources:\n[1] One.\n[2] Two.", { doc, render: pretendRender(doc), prefix: "c-" });
  doc.body.append(...nodes);
  const link = find(doc.body.childNodes, "sup")[0].childNodes.find((n) => n.tagName === "A");
  const event = link.click();
  assert.equal(event.prevented, true);
  const target = doc.getElementById("c-2");
  assert.deepEqual(target.focused, { preventScroll: true });
  assert.deepEqual(target.scrolled, { block: "nearest", inline: "nearest", behavior: "instant" });
  // A target that throws does not break the click.
  target.focus = () => {
    throw new Error("no focus");
  };
  assert.doesNotThrow(() => link.click());
  assert.deepEqual(target.scrolled, { block: "nearest", inline: "nearest", behavior: "instant" });
  // A missing target does nothing.
  doc.body.childNodes.length = 0;
  assert.doesNotThrow(() => link.click());
});

test("drawReading: two drawings with different prefixes share no id", () => {
  const doc = makeDoc();
  const render = pretendRender(doc);
  const text = "Words[1].\n\nSources:\n[1] One.\n[2] Two.";
  const a = drawReading(text, { doc, render, prefix: "one-" });
  const b = drawReading(text, { doc, render, prefix: "two-" });
  const ids = (nodes) => find(nodes, "li").map((li) => li.id);
  const all = [...ids(a), ...ids(b)];
  assert.equal(new Set(all).size, all.length);
  const dflt = drawReading(text, { doc, render });
  assert.deepEqual(ids(dflt), ["reading-source-1", "reading-source-2"]);
});

test("drawReading: a reading with no sources is what render drew, with its addresses as links", () => {
  const doc = makeDoc();
  const render = pretendRender(doc);
  const text = "A line about a pond[1].\n\n## Sources of Anxiety\n\n1. The first worry. https://one.example/w\n2. The second.";
  const nodes = drawReading(text, { doc, render });
  const plain = doc.createElement("div");
  render(plain, text);
  const show = (ns) => ns.map((n) => n.tagName + ":" + n.textContent).join("|");
  assert.equal(show(nodes), show(plain.childNodes));
  assert.equal(find(nodes, "sup").length, 0);
  const links = find(nodes, "a");
  assert.deepEqual(links.map((a) => [a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]), [["https://one.example/w", "_blank", "noopener noreferrer"]]);
});

test("drawReading: a render that throws passes to the caller", () => {
  const doc = makeDoc();
  const render = () => {
    throw new RangeError("drawer broke");
  };
  assert.throws(() => drawReading("Words.\n\nSources:\n[1] One.", { doc, render }), RangeError);
  assert.throws(() => drawReading("Just words.", { doc, render }), RangeError);
});

test("drawReading: with no render, plain paragraphs", () => {
  const doc = makeDoc();
  const nodes = drawReading("First block.\nStill first.\n\nSecond[1] block.\n\nSources:\n[1] One. https://one.example/q", { doc });
  assert.deepEqual(nodes.map((n) => n.tagName), ["P", "P", "H3", "OL"]);
  assert.equal(nodes[0].textContent, "First block.\nStill first.");
  assert.equal(find([nodes[1]], "sup").length, 1);
  const bare = drawReading("One.\n\nTwo.", { doc });
  assert.deepEqual(bare.map((n) => n.textContent), ["One.", "Two."]);
});

test("drawReading: odd inputs never throw", () => {
  const doc = makeDoc();
  for (const odd of ["", null, undefined, 7, {}, "[1]", "Sources:\n[1]", "x".repeat(200000)]) {
    assert.doesNotThrow(() => drawReading(odd, { doc }));
  }
  assert.doesNotThrow(() => drawReading("x", { doc, prefix: 5 }));
  assert.deepEqual(drawReading("Words.\n\nSources:\n[1] One.", { doc, prefix: 5 })[2].childNodes[0].id, "reading-source-1");
  assert.doesNotThrow(() => drawReading("x", null));
});

test("the module keeps to the rules", () => {
  assert.ok(source.startsWith("// SPDX-License-Identifier: Apache-2.0"));
  for (const bad of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.cookie", "localStorage", "eval", "new Function"]) {
    assert.ok(!source.includes(bad), bad);
  }
  assert.ok(!/^\s*(import|export \* from)\b/m.test(source.replace(/^export .*$/gm, "")));
  assert.ok(!/[^\x00-\x7f]/.test(source));
  assert.ok(!/[\u2013\u2014]/.test(source));
  assert.ok(!/lexicon/i.test(source));
  assert.ok(!/Amaphupho/.test(source));
  for (const banned of ["TreeWalker", "NodeFilter", "querySelector", "cloneNode", "DocumentFragment", "replaceWith", "classList"]) {
    assert.ok(!source.includes(banned), banned);
  }
});
