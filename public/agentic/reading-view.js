// SPDX-License-Identifier: Apache-2.0
// How a deeper reading is shown: citation marks and plain web addresses become links, and the
// list of sources becomes a real list.
//
// A deeper reading is markdown written by another service. Its body has marks such as [1] or
// [1][2], and it ends with a list of sources. The chat's own markdown drawer cannot draw raised
// marks, does not link plain web addresses, and draws the sources as loose lines. So this file
// splits a reading into parts, lets the chat's drawer draw the body, and then builds the rest.
//
// This file never touches the page: drawReading builds nodes and hands them back. It only ever
// makes text, never page markup, and it keeps every word of the reading.

const DEFAULT_PREFIX = "reading-source-";

// The words that may name a list of sources.
const NAME = "(?:sources (?:cited|used|consulted)|source list|reference list|list of (?:sources|references)|works cited|further reading|bibliography|sources?|references?|citations?)";
// A small picture, as some headings have one.
const PICTURE = "\\p{Extended_Pictographic}[\\p{Extended_Pictographic}\\u{1F3FB}-\\u{1F3FF}\\uFE0F\\u200D]*";
// A label is one of those names, or two of them joined by "and" or "&". It may have a number or
// a picture in front, and a picture behind it.
const LABEL = `(?:\\d{1,2}[.)][ \\t]+)?(?:${PICTURE}[ \\t]*)?${NAME}(?:\\s+(?:and|&)\\s+${NAME})?(?:[ \\t]*${PICTURE})?`;
// A whole line that is a label, or starts with one: a bullet, leading '#' signs, bold or italic
// marks, the label, then marks and one colon, then whatever is left of the line.
const LABEL_LINE = new RegExp(`^(?:[ \\t]*[-*\\u2022][ \\t]+)?(?:[ \\t]*#{1,6})?[ \\t*_]*(${LABEL})([\\s*_:]*)(.*)$`, "iu");
// The same, but starting part-way along a body line, after a full stop.
const LABEL_TAIL = new RegExp(`^[*_]*(${LABEL})([\\s*_:]*)(.*)$`, "iu");
// One of those names as whole words anywhere in a title: "Selected sources", "Sources (3)". But
// "Sources of anxiety" and "References to water in your dream" are about something else.
const HOLDS_NAME = new RegExp(`(?:^|[^\\p{L}\\p{N}])${NAME}(?![\\p{L}\\p{N}]|\\s+(?:of|to)\\b)`, "iu");

// One entry of a list: an optional bullet, then the number as "[1]", "[1]:" or "[1]." or as "1."
// or "1)" (each bold or not), then its words.
const BRACKET_ENTRY = /^[ \t]*(?:[-*\u2022][ \t]+)?(\*\*|__)?(\[(\d{1,3})\][:.]?)\1[ \t]*(.*)$/;
const NUMBER_ENTRY = /^[ \t]*(?:[-*\u2022][ \t]+)?(\*\*|__)?((\d{1,3})[.)])\1(?:[ \t]+(.*))?$/;

// A title: a heading, or a line that is wholly bold.
const TITLE = /^[ \t]*(?:#{1,6}[ \t]+\S.*|(\*\*|__)[^\s*_][^*_]*\1:?[ \t]*)$/;
// A line that ends in a colon points at what comes next.
const POINTS_ON = /:[\s*_]*$/;
// A line drawn across the page, or under a title.
const RULE = /^[ \t]*(?:-{3,}|={3,}|\*{3,}|_{3,})[ \t]*$/;
// How a line starts when it goes on with the words above it. A whole sentence in brackets does not.
const GOES_ON = /^(?:[\p{Ll}\d&,;]|\((?!\p{Lu}[^()]*[.!?]\)[ \t]*$))/u;
// What nearly every source holds: an address, or a year.
const ADDRESS_OR_YEAR = /https?:\/\/|\b(?:1[5-9]|20)\d\d\b/i;
// The longest line that is read as a title over a list with no plain label.
const LONGEST_TITLE = 100;

/** True when the last word of a piece of text is a web address. No address is longer than 2,000 characters. */
function endsInAddress(text) {
  return /(?:^|\s)[(<]?https?:\/\/\S+$/i.test(text.slice(-2000).trimEnd());
}

/** True when a piece of text ends in a full stop, a closing bracket or a web address. */
function endsComplete(text) {
  const t = text.trimEnd();
  return t !== "" && ".)]".includes(t.charAt(t.length - 1)) || endsInAddress(t);
}

/**
 * Read one line as the start of a numbered entry.
 * :param line: one line of the reading.
 * :param labelled: true when a sources label came first (then "1." and "1)" also count).
 * :param expect: the number a "1." or "1)" entry must have to count. Further down one or two
 *   numbers may be left out, when the line holds an address or a year.
 * :return: { mark, n, text } or null.
 */
function entryOf(line, labelled, expect) {
  const b = BRACKET_ENTRY.exec(line);
  if (b) return { mark: b[2], n: Number(b[3]), text: b[4].trim() };
  if (!labelled) return null;
  const m = NUMBER_ENTRY.exec(line);
  if (!m) return null;
  const n = Number(m[3]);
  const leftOut = expect > 1 && n > expect && n < expect + 3 && ADDRESS_OR_YEAR.test(line);
  return n === expect || leftOut ? { mark: m[2], n, text: (m[4] || "").trim() } : null;
}

// What follows a number when it starts an entry: words, or an address. "Cf. [2]." and "[2][3]" start none.
const STARTS_ENTRY = /^[:.]?(?!\s*\[\d{1,3}\])(?:\s+[^\s.,;:!?)\]]|https?:\/\/)/i;

/**
 * Split an entry that holds the next entry too: "[1] One. [2] Two." becomes two entries.
 * :param entry: the entry as read from one line.
 * :param before: the number the next line starts with. From there on a number in this line only
 *   points at another source.
 * :return: a list of entries, one or more.
 */
function splitEntry(entry, before) {
  const out = [];
  let cur = entry;
  while (cur.n + 1 < before) {
    const tag = "[" + (cur.n + 1) + "]";
    let at = -1;
    let from = 0;
    for (;;) {
      const p = cur.text.indexOf(tag, from);
      if (p < 0) break;
      const head = cur.text.slice(0, p).trimEnd();
      if (head && (endsComplete(head) || /[;,]$/.test(head)) && STARTS_ENTRY.test(cur.text.slice(p + tag.length))) {
        at = p;
        break;
      }
      from = p + 1;
    }
    if (at < 0) break;
    let rest = cur.text.slice(at + tag.length);
    let mark = tag;
    if (rest[0] === ":" || rest[0] === ".") {
      mark += rest[0];
      rest = rest.slice(1);
    }
    out.push({ mark: cur.mark, n: cur.n, text: cur.text.slice(0, at).trim() });
    cur = { mark, n: cur.n + 1, text: rest.trim() };
  }
  out.push(cur);
  return out;
}

// A line that is only an address, with or without a word or two that lead to it.
const ADDRESS_LINE = /^(?:(?:available (?:at|from|online)|retrieved from|accessed (?:at|from)|online|url|link|web|doi)\s*:?\s*)?https?:\/\/\S+$/i;
// How many lines may stand between two entries and still belong to the first one.
const LINES_BETWEEN = 3;

/** The next line that is not blank, as its place in the reading. -1 when there is none before code starts. */
function lineAfter(lines, fence, from) {
  for (let i = from; i < lines.length && !fence[i]; i += 1) if (lines[i].trim() !== "") return i;
  return -1;
}

/** The number of the entry on the next line that is not blank, or Infinity when it starts none. */
function nextNumber(lines, fence, from) {
  const at = lineAfter(lines, fence, from);
  return (at < 0 ? null : entryOf(lines[at], false))?.n ?? Infinity;
}

/**
 * True when entry n starts a few lines further on, with no heading and no code in the way. Under
 * a label blank lines may stand between the two; without a label they may not.
 */
function entryAhead(lines, fence, from, labelled, n) {
  let between = 0;
  for (let i = from; i < lines.length && between <= LINES_BETWEEN; i += 1) {
    if (fence[i] || lines[i].charAt(0) === "#") return false;
    if (lines[i].trim() === "") {
      if (!labelled) return false;
      continue;
    }
    if (entryOf(lines[i], labelled, n)?.n === n) return true;
    between += 1;
  }
  return false;
}

/**
 * True when a line between two entries is the title of the group that comes next, or a rule
 * between two groups. The next entry must stand right under it, with a higher number.
 */
function opensGroup(lines, fence, at, labelled, entries, blank) {
  const line = lines[at];
  const last = entries[entries.length - 1];
  const next = lineAfter(lines, fence, at + 1);
  if (next < 0) return false;
  if (RULE.test(line)) {
    if (TITLE.test(lines[next])) return opensGroup(lines, fence, next, labelled, entries, true);
  } else if (!POINTS_ON.test(line)) {
    // A bold line right under an entry is most likely that entry's own title, unless the list
    // began with the title of a group.
    const heading = line.trimStart().charAt(0) === "#";
    if (!TITLE.test(line) || !heading && !blank && !entries[0].above) return false;
  }
  return entryOf(lines[next], labelled, last.n + 1)?.n > last.n;
}

/** True when a line may stand between a label and its first entry: a rule, one line of words, one title. */
function mayLead(above, line) {
  if (RULE.test(line)) return true;
  const title = TITLE.test(line);
  return !above.some((other) => other !== "" && TITLE.test(other) === title);
}

/**
 * Read a run of entries, with the titles of the groups they stand in. A line that starts no
 * entry stands above the next one when it is the title of a group. It belongs to the entry
 * above it when it is indented, when it is only an address, when it goes on with that entry's
 * words, when every earlier entry has such a line too, or when the next entry follows it.
 * Otherwise the list ends there.
 * :param lines: all the lines of the reading.
 * :param fence: for each line, true when it is in or on a code fence.
 * :param from: the line to start at.
 * :param first: text to use in place of the line at "from", or null.
 * :param labelled: true when a sources label came first.
 * :param lead: true when a few words may stand before the first entry.
 * :return: { entries, end } where end is the first line that is not part of the list. An entry is
 *   { mark, n, text }, and { above } when a title or other words stand over it.
 */
function readList(lines, fence, from, first, labelled, lead) {
  const entries = [];
  let above = [];
  let end = from;
  let blank = false;
  // How many lines of words were added to the last entry, and the fewest any entry before it has.
  let added = 0;
  let usual = Infinity;
  for (let i = from; i < lines.length; i += 1) {
    const raw = first !== null && i === from ? first : lines[i];
    if (fence[i]) break;
    if (raw.trim() === "") {
      blank = true;
      if (above.length) above.push("");
      continue;
    }
    const last = entries[entries.length - 1];
    const entry = entryOf(raw, labelled, last ? last.n + 1 : 1);
    if (entry) {
      const next = nextNumber(lines, fence, i + 1);
      const made = splitEntry(entry, next > entry.n ? next : Infinity);
      if (above.length) made[0].above = trimBlankLines(above.join("\n"));
      if (last) usual = Math.min(usual, added);
      if (made.length > 1) usual = 0;
      entries.push(...made);
      above = [];
      added = 0;
      blank = false;
      end = i + 1;
      continue;
    }
    if (!last) {
      if (!lead || !mayLead(above, raw)) break;
      if (!RULE.test(raw)) above.push(raw);
      continue;
    }
    if (above.length || opensGroup(lines, fence, i, labelled, entries, blank)) {
      above.push(raw);
      continue;
    }
    if (raw.charAt(0) === "#" || RULE.test(raw)) break;
    const words = !/^\s/.test(raw) && !ADDRESS_LINE.test(raw);
    const near = !blank && (!words || last.text === ""
      || !endsComplete(last.text) && GOES_ON.test(raw) || entries.length > 1 && added < usual);
    if (!near && (blank && !labelled || !entryAhead(lines, fence, i + 1, labelled, last.n + 1))) break;
    last.text = (last.text + " " + raw.trim()).trim();
    if (words) added += 1;
    blank = false;
    end = i + 1;
  }
  return { entries, end };
}

// The end of a sentence inside a line, with the quotes, bold marks and citation marks that close it.
const SENTENCE_END = /[.!?]["'\u2019\u201d)*_]*(?:\[[\d, ]{1,20}\])*[ \t]+/g;

/**
 * Find a sources label on one line.
 * :return: null, or { label, rest, prefix, clear, toEnd }. "rest" is the start of the list when it
 *   stands on the same line, and "prefix" is what stands before the label. "clear" is true when
 *   the label is alone on its line or has a colon. "toEnd" is true when the label stands after
 *   the end of a sentence.
 */
function labelAt(line) {
  const m = LABEL_LINE.exec(line);
  if (m) {
    const rest = m[3].trim();
    const clear = rest === "" || m[2].includes(":");
    if (rest === "" || entryOf(rest, clear, 1)) return { label: m[1], rest, prefix: "", clear, toEnd: false };
  }
  let found = null;
  for (const hit of line.matchAll(SENTENCE_END)) {
    const from = hit.index + hit[0].length;
    const t = LABEL_TAIL.exec(line.slice(from));
    if (!t) continue;
    const rest = t[3].trim();
    const clear = t[2].includes(":");
    if (rest === "" || entryOf(rest, clear, 1)) found = { label: t[1], rest, prefix: line.slice(0, from).trimEnd(), clear, toEnd: true };
  }
  return found;
}

function trimBlankLines(text) {
  return text.replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "");
}

/** True when a run of entries can only be a list of sources: one holds an address, or two hold a year. */
function sureList(entries) {
  if (entries.some((entry) => /https?:\/\//i.test(entry.text))) return true;
  return entries.filter((entry) => /\b(?:1[5-9]|20)\d\d\b/.test(entry.text)).length > 1;
}

/**
 * True when the entries after a label with no colon are a list and no sentence: the numbers rise
 * and the first entry starts like one. "References [1] and [2] agree." is a sentence.
 */
function startsList(entries) {
  return /^["'\u2018\u201c(*_[]*(?:\p{Lu}|https?:)/u.test(entries[0].text)
    && entries.every((entry, index) => index === 0 || entry.n > entries[index - 1].n);
}

/** The first line that has a mark for each number: a Map from the number to that line's place. */
function firstMarks(lines) {
  const first = new Map();
  lines.forEach((line, at) => {
    for (const mark of line.matchAll(MARK)) {
      for (const n of mark[1].split(",")) if (!first.has(Number(n))) first.set(Number(n), at);
    }
  });
  return first;
}

/** True when a line above this place has a mark, such as [2], for one of the entries. */
function markedAbove(marks, at, entries) {
  return entries.some((entry) => marks.get(entry.n) < at);
}

/**
 * True when the words between a label and a list belong to that list. "Sources", a line of
 * names and then "Things to try" with its own numbers is not a list of sources.
 */
function leadsToIt(entries, marks, at) {
  const { above, mark } = entries[0];
  if (!above) return true;
  if (above.split("\n").some((line) => POINTS_ON.test(line) && !TITLE.test(line))) return true;
  return mark.startsWith("[") && markedAbove(marks, at, entries);
}

function allBlank(lines, from) {
  for (let i = from; i < lines.length; i += 1) if (lines[i].trim() !== "") return false;
  return true;
}

/**
 * Split a reading into the body, the sources label, the list of sources and what follows.
 * :param text: the reading, as markdown.
 * :return: { before, label, sources, after } where sources is a list of { mark, n, text }, with
 *   { above } on an entry that has a title or other words over it.
 */
export function readingParts(text) {
  const src = typeof text === "string" ? text.replace(/\r\n?/g, "\n") : "";
  const lines = src.split("\n");
  const fence = [];
  let inFence = false;
  for (const line of lines) {
    if (/^[ \t]*```/.test(line)) {
      fence.push(true);
      inFence = !inFence;
    } else {
      fence.push(inFence);
    }
  }

  const marks = firstMarks(lines);
  let best = null;
  for (let i = 0; i < lines.length; i += 1) {
    // A title inside the list that was found is no label of its own.
    if (fence[i] || best && i < best.list.end) continue;
    const cand = labelAt(lines[i]);
    if (!cand) continue;
    const list = cand.rest !== ""
      ? readList(lines, fence, i, cand.rest, true, false)
      : readList(lines, fence, i + 1, null, true, !cand.toEnd);
    if (!list.entries.length) continue;
    const sure = sureList(list.entries);
    if (!cand.clear && !(sure && startsList(list.entries))) continue;
    if (!sure && (cand.toEnd && !allBlank(lines, list.end) || !leadsToIt(list.entries, marks, i))) continue;
    // The last label wins. "Further reading" after a list of sources is no list of sources.
    if (best && /^\P{L}*further reading\P{L}*$/iu.test(cand.label)) continue;
    best = { at: i, cand, list };
  }
  if (best) {
    const head = lines.slice(0, best.at);
    if (best.cand.prefix) head.push(best.cand.prefix);
    return {
      before: trimBlankLines(head.join("\n")),
      label: best.cand.label,
      sources: best.list.entries,
      after: trimBlankLines(lines.slice(best.list.end).join("\n")),
    };
  }

  const found = unlabelledList(lines, fence, marks) || listInLine(lines, fence);
  if (!found) return { before: src, label: "", sources: [], after: "" };
  const { at, title, list, prefix } = found;
  if (title >= 0) {
    const above = trimBlankLines(lines.slice(title + 1, at).filter((line) => !RULE.test(line)).join("\n"));
    if (above) list.entries[0].above = above;
  }
  return {
    before: trimBlankLines(lines.slice(0, title >= 0 ? title : at).concat(prefix || []).join("\n")),
    label: title >= 0 ? titleWords(lines[title]) : "",
    sources: list.entries,
    after: trimBlankLines(lines.slice(list.end).join("\n")),
  };
}

/** The words of a title, without its bullet, '#' signs, bold marks and closing colon. */
function titleWords(line) {
  return line.replace(/^[ \t]*(?:[-*\u2022][ \t]+)?(?:#{1,6}[ \t]*)?/, "").replace(/\*\*|__/g, "").replace(/^[\s*_]+|[\s*_:]+$/g, "");
}

/**
 * The title over a list that has no plain label, when it names sources in words of its own, such
 * as "## Selected sources" or "Sources for this reading:". One line may stand between the two,
 * but not a line of the reading itself, which has marks.
 * :return: the title's place in the lines, or -1.
 */
function titleOver(lines, fence, at, entries) {
  let between = 0;
  for (let i = at - 1; i >= 0 && !fence[i] && between < 2; i -= 1) {
    const line = lines[i];
    if (line.trim() === "" || RULE.test(line)) continue;
    if (markedAbove(firstMarks([line]), 1, entries)) return -1;
    const title = line.length <= LONGEST_TITLE && (TITLE.test(line) || POINTS_ON.test(line));
    if (title && HOLDS_NAME.test(line) && !/\]\(|https?:/i.test(line)) return i;
    between += 1;
  }
  return -1;
}

/**
 * Find a list of sources that has no plain label: the last run of [n] entries that starts at
 * [1]. Something must show that it is one: an address, two years, a mark for it in the words
 * above, or a title that names sources. When words follow the list, such as a closing line, only
 * the first two of these count. One entry alone needs an address, or such a title. A list with
 * "1." numbers counts only when the words above have a mark for it, and every entry holds an
 * address or a year, or there is such a title.
 * :param lines: all the lines of the reading.
 * :param fence: for each line, true when it is in or on a code fence.
 * :param marks: the first line with a mark for each number, from firstMarks.
 * :return: { at, title, list } or null. title is the place of the title that names it, or -1.
 */
function unlabelledList(lines, fence, marks) {
  let found = null;
  for (let i = 0; i < lines.length; i += 1) {
    if (fence[i] || entryOf(lines[i], false)?.n !== 1) continue;
    const list = readList(lines, fence, i, null, false, false);
    const title = titleOver(lines, fence, i, list.entries);
    const enough = list.entries.length > 1 || title >= 0 || /https:\/\//i.test(list.entries[0].text);
    const sure = sureList(list.entries) || allBlank(lines, list.end) && (title >= 0 || markedAbove(marks, i, list.entries));
    if (enough && sure) found = { at: i, title, list };
    i = Math.max(i, list.end - 1);
  }
  if (found) return found;
  for (let i = 0; i < lines.length; i += 1) {
    if (fence[i] || Number(NUMBER_ENTRY.exec(lines[i])?.[3]) !== 1) continue;
    const list = readList(lines, fence, i, null, true, false);
    const title = titleOver(lines, fence, i, list.entries);
    const sure = sureList(list.entries);
    const plain = sure && list.entries.every((entry) => ADDRESS_OR_YEAR.test(entry.text))
      || title >= 0 && (sure || allBlank(lines, list.end));
    if (plain && markedAbove(marks, i, list.entries)) found = { at: i, title, list };
    i = Math.max(i, list.end - 1);
  }
  return found;
}

/**
 * Find a list of sources that stands on the same line as other words: "... a calm lake. [1] One,
 * https://... [2] Two, https://...". Every entry must end with its address. One entry alone
 * counts only on the last line of the reading.
 * :param lines: all the lines of the reading.
 * :param fence: for each line, true when it is in or on a code fence.
 * :return: { at, title, list, prefix } or null. prefix is what stands before the list on its line.
 */
function listInLine(lines, fence) {
  for (let at = lines.length - 1; at >= 0; at -= 1) {
    const line = lines[at];
    if (fence[at] || !endsInAddress(line)) continue;
    for (let from = line.indexOf("[1]"); from >= 0; from = line.indexOf("[1]", from + 1)) {
      if (!endsComplete(line.slice(0, from)) || !STARTS_ENTRY.test(line.slice(from + 3))) continue;
      const entries = splitEntry(entryOf(line.slice(from), false), Infinity);
      if (!entries.every((entry) => endsInAddress(entry.text))) continue;
      if (entries.length > 1 || allBlank(lines, at + 1)) return { at, title: -1, list: { entries, end: at + 1 }, prefix: line.slice(0, from).trimEnd() };
    }
  }
  return null;
}

function pushText(out, text) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && !last.cites && last.url === undefined) last.text += text;
  else out.push({ text });
}

const MARK = /\[(\d{1,3}(?:,[ ]?\d{1,3})*)\]/g;

/**
 * Find citation marks in running text.
 * :param text: plain text.
 * :param known: a Set (or array) of the numbers that have a source.
 * :return: segments in order; { text } is plain, { text, cites } is one mark with a known number.
 */
export function citeSegments(text, known) {
  const src = typeof text === "string" ? text : "";
  const have = new Set();
  if (known && typeof known[Symbol.iterator] === "function") {
    for (const k of known) have.add(Number(k));
  }
  const out = [];
  let last = 0;
  MARK.lastIndex = 0;
  let m;
  while ((m = MARK.exec(src)) !== null) {
    const parts = m[1].split(",");
    const nums = parts.map((part) => part.trim());
    if (!nums.some((n) => have.has(Number(n)))) continue;
    pushText(out, src.slice(last, m.index));
    const cites = [{ text: "[" }];
    nums.forEach((n, i) => {
      if (i > 0) {
        cites.push({ text: "," });
        if (parts[i].startsWith(" ")) cites.push({ text: " " });
      }
      cites.push(have.has(Number(n)) ? { text: n, n: Number(n) } : { text: n });
    });
    cites.push({ text: "]" });
    out.push({ text: m[0], cites });
    last = m.index + m[0].length;
  }
  pushText(out, src.slice(last));
  return out;
}

/**
 * Find plain https:// addresses in running text.
 * :param text: plain text.
 * :return: segments in order; { text } is plain, { text, url } is an address as written.
 */
export function urlSegments(text) {
  const src = typeof text === "string" ? text : "";
  const out = [];
  const find = /https:\/\/[^\s"'`<>]+/gi;
  let last = 0;
  let m;
  while ((m = find.exec(src)) !== null) {
    let addr = m[0];
    let round = 0;
    let square = 0;
    let closeRound = 0;
    let closeSquare = 0;
    for (const ch of addr) {
      if (ch === "(") round += 1;
      else if (ch === ")") closeRound += 1;
      else if (ch === "[") square += 1;
      else if (ch === "]") closeSquare += 1;
    }
    for (;;) {
      const end = addr.charAt(addr.length - 1);
      if (end && ".,;:!?".includes(end)) {
        addr = addr.slice(0, -1);
      } else if (end === ")" && closeRound > round) {
        closeRound -= 1;
        addr = addr.slice(0, -1);
      } else if (end === "]" && closeSquare > square) {
        closeSquare -= 1;
        addr = addr.slice(0, -1);
      } else {
        break;
      }
    }
    let url = "";
    try {
      const parsed = new URL(addr);
      // https://known.example@other.example goes to other.example, so it stays plain text.
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password) url = parsed.href;
    } catch {
      url = "";
    }
    if (!url) continue;
    pushText(out, src.slice(last, m.index));
    out.push({ text: addr, url });
    last = m.index + addr.length;
    find.lastIndex = last;
  }
  pushText(out, src.slice(last));
  return out;
}

function lettersOf(text) {
  return Array.from(text.match(/\p{L}/gu) || []);
}

// The chat's own rules for one line: code, bold and italic words keep all that stands between
// their marks, and a link shows its label only.
const CHAT_MARKS = /`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[([^\]\n]+)\]\([^\s)]+\)/g;
const CHAT_LINE_START = /^\s*(?:[-*]|\d+[.)]|#{1,6})\s+/;
// Far more than 200 letters need, so a very long reading is not worked through for this.
const LETTERS_FROM = 8000;

/** The words of a piece of markdown as the chat shows them. */
function wordsShown(markdown) {
  let inCode = false;
  const out = [];
  for (const line of markdown.slice(0, LETTERS_FROM).split("\n")) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    else out.push(inCode ? line : line.replace(CHAT_LINE_START, "").replace(CHAT_MARKS, (whole, label) => label ?? whole));
  }
  return out.join("\n");
}

/**
 * Check that what the chat drew is the reply it was given: the same first letters.
 * :param markdown: the reply as markdown.
 * :param shown: the text the chat drew from it.
 * :return: true when the first 200 letters of the markdown start the letters of shown.
 */
export function sameLetters(markdown, shown) {
  if (typeof markdown !== "string" || typeof shown !== "string") return false;
  const want = lettersOf(wordsShown(markdown)).slice(0, 200);
  if (!want.length) return false;
  const got = lettersOf(shown);
  if (got.length < want.length) return false;
  for (let i = 0; i < want.length; i += 1) if (want[i] !== got[i]) return false;
  return true;
}

function plainRenderer(doc) {
  return (container, markdown) => {
    const blocks = String(markdown).replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/);
    for (const block of blocks) {
      if (block.trim() === "") continue;
      const p = doc.createElement("p");
      p.textContent = block.trim();
      container.append(p);
    }
  };
}

function tagOf(node) {
  return String(node.tagName || "").toLowerCase();
}

const SKIP_TAGS = new Set(["a", "code", "pre", "button"]);

function skipped(node) {
  if (SKIP_TAGS.has(tagOf(node))) return true;
  return String(node.className || "").split(/\s+/).includes("reading-mark");
}

/** Collect the text nodes under a node, leaving out links, code, buttons and source marks. */
function collectText(node, out) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) out.push(child);
    else if (child.nodeType === 1 && !skipped(child)) collectText(child, out);
  }
}

/** What a press on a mark does: the source gets the focus and comes into view. The page stays put. */
function goToSource(doc, id) {
  return (event) => {
    if (event && typeof event.preventDefault === "function") event.preventDefault();
    const target = doc.getElementById(id);
    if (!target) return;
    try {
      target.focus({ preventScroll: true });
    } catch {
      // A node that cannot take focus: the page still scrolls to it below.
    }
    try {
      target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    } catch {
      // A node that cannot scroll: nothing more to do.
    }
  };
}

/** One citation mark as a small raised piece of text, with a link for each number that has a source. */
function raisedMark(doc, cites, firstId) {
  const sup = doc.createElement("sup");
  sup.className = "reading-cite";
  let plain = "";
  const flush = () => {
    if (plain) sup.append(doc.createTextNode(plain));
    plain = "";
  };
  for (const item of cites) {
    if (item.n === undefined) {
      // A space that does not break: a mark such as [1, 3] stays in one piece at the end of a line.
      plain += item.text === " " ? "\u00a0" : item.text;
      continue;
    }
    flush();
    const id = firstId.get(item.n);
    const link = doc.createElement("a");
    link.setAttribute("href", "#" + id);
    link.setAttribute("aria-label", "Source " + item.n);
    link.textContent = item.text;
    link.addEventListener("click", goToSource(doc, id));
    sup.append(link);
  }
  flush();
  return sup;
}

/**
 * Turn the marks that have a source, and the plain web addresses, into links.
 * :param doc: the document to make nodes with.
 * :param boxes: the nodes to work through. Changed in place.
 * :param firstId: a Map from a source's number to the id of its line.
 */
function addLinks(doc, boxes, firstId) {
  const texts = [];
  for (const box of boxes) collectText(box, texts);
  for (const node of texts) {
    const parent = node.parentNode;
    if (!parent) continue;
    const made = [];
    let changed = false;
    let beside = false;
    for (const part of citeSegments(String(node.nodeValue ?? node.textContent ?? ""), firstId.keys())) {
      if (part.cites) {
        changed = true;
        const mark = raisedMark(doc, part.cites, firstId);
        // Right beside another mark: on a touch screen the page keeps the two apart.
        if (beside) mark.className += " reading-cite-next";
        beside = true;
        made.push(mark);
        continue;
      }
      if (part.text.trim() !== "") beside = false;
      for (const piece of urlSegments(part.text)) {
        if (piece.url === undefined) {
          made.push(doc.createTextNode(piece.text));
          continue;
        }
        changed = true;
        const link = doc.createElement("a");
        link.setAttribute("href", piece.url);
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
        link.textContent = piece.text;
        made.push(link);
      }
    }
    if (!changed) continue;
    for (const piece of made) parent.insertBefore(piece, node);
    parent.removeChild(node);
  }
}

/**
 * Build the nodes that show a reading, away from the page.
 * :param text: the reading, as markdown.
 * :param options.render: the chat's drawer, render(container, markdown). Errors pass through.
 * :param options.prefix: start of the ids given to the sources (default "reading-source-").
 * :param options.doc: the document to make nodes with (default the page's own).
 * :return: an array of nodes, in the order they are shown.
 */
export function drawReading(text, options) {
  const opts = options && typeof options === "object" ? options : {};
  const doc = opts.doc || globalThis.document;
  if (!doc) return [];
  const prefix = typeof opts.prefix === "string" ? opts.prefix : DEFAULT_PREFIX;
  const render = typeof opts.render === "function" ? opts.render : plainRenderer(doc);
  const source = typeof text === "string" ? text : "";
  const parts = readingParts(source);

  if (!parts.sources.length) {
    // No list of sources: the reading as the chat draws it, with its web addresses as links.
    const whole = doc.createElement("div");
    render(whole, source);
    addLinks(doc, [whole], new Map());
    return Array.from(whole.childNodes);
  }

  const first = doc.createElement("div");
  render(first, parts.before);
  const title = doc.createElement("h3");
  title.className = "reading-sources-title";
  title.textContent = parts.label || "Sources";
  let second = null;
  if (parts.after !== "") {
    second = doc.createElement("div");
    render(second, parts.after);
  }

  // The sources: one list, or a list for each group with the words that stand over it.
  const blocks = [];
  const firstId = new Map();
  let list = null;
  parts.sources.forEach((source, index) => {
    if (source.above) {
      const group = doc.createElement("div");
      render(group, source.above);
      group.className = "reading-group";
      blocks.push(group);
      list = null;
    }
    if (!list) {
      list = doc.createElement("ol");
      list.className = "reading-sources";
      // The page hides the list's own numbers, and some screen readers then no longer call it a list.
      list.setAttribute("role", "list");
      blocks.push(list);
    }
    const id = prefix + (index + 1);
    if (!firstId.has(source.n)) firstId.set(source.n, id);
    const item = doc.createElement("li");
    item.id = id;
    item.setAttribute("id", id);
    item.setAttribute("tabindex", "-1");
    const mark = doc.createElement("span");
    mark.className = "reading-mark";
    mark.textContent = source.mark;
    item.append(mark);
    item.append(doc.createTextNode(" "));
    if (source.text !== "") {
      const box = doc.createElement("div");
      render(box, source.text);
      const drawn = Array.from(box.childNodes);
      if (drawn.length === 1 && tagOf(drawn[0]) === "p") {
        for (const child of Array.from(drawn[0].childNodes)) item.append(child);
      } else {
        item.append(doc.createTextNode(source.text));
      }
    }
    list.append(item);
  });

  addLinks(doc, [first, ...blocks, ...(second ? [second] : [])], firstId);

  return [...Array.from(first.childNodes), title, ...blocks, ...(second ? Array.from(second.childNodes) : [])];
}
