// SPDX-License-Identifier: Apache-2.0
// Normal mode: the replies this page gives when no AI key is set.
//
// Without a key, the starter kit's runtime answers with a demo that calls every tool once
// and hands the visitor's whole message to each. This file takes its place for this site's
// agents. It reads the visitor's last message, picks at most one tool, gives the dream
// symbol dictionary symbol names only, and writes a plain reply. No AI model is used.
//
// With a key the AI model writes the replies. Two things still happen here: a request to the
// dictionary or the art collection is cut down to the symbol names in it before anything leaves the page, and a
// deeper reading from amaphupho is shown word for word by this file, not by the AI model.
//
// The runtime files are not changed. installNormalMode wraps one method of its model client.

import { MAX_DREAM, deeperReadingOpen } from "./amaphupho-account.js";
import { LONGEST_NOTE, SYMBOL_IDS, SYMBOL_WORDS, extractSymbols } from "./site-actions.js";
import { checkSymbolNames } from "./symbol-names-gate/symbol-names-gate.js";

export const KEEPER = "journal_keeper";
export const DICTIONARY = "dream_symbol_lexicon";
/** The partner that holds art: another team's website, asked with symbol names only. */
export const COLLECTION = "aic_collection";
export const HANDOFF = "website_ask_amaphupho_for_deeper_reading";
export const LIST = "website_list_journal_entries";
export const SAVE = "website_save_journal_note";
export const PATTERNS = "website_dream_patterns";
export const LOOKUP = "website_lookup_symbols";
export const SEARCH_ART = "website_search_collection";

/** The address the runtime gives its model client when no key is set. */
export const NO_KEY_ROUTER = "browser://mock";
const MODEL = "neuro-san-mock-browser";
export const MAX_NAMES = 8;

// What the assistant asks the journal keeper for. The keeper reads these, not the chat.
const ASK_LIST = "List the notes in the journal.";
const ASK_PATTERNS = "Count the symbols that come back in the journal.";
const ASK_SAVE = "Save this note, using these exact words: ";

// Under a reading, the chat shows one button for a deeper reading, when that is switched on.
// It is a link the page draws as a button. The page catches the press and opens its own box;
// no new tab opens and nothing is sent by the press.
export const DEEPER_NOTE = "For a deeper reading, sign in with your amaphupho account. You come straight back here, and this page asks before your dream is sent.";
export const DEEPER_BUTTON = "[Get a deeper reading](https://agentic.amaphupho.co.za/#deeper-reading)";
// Under a reading there is also a button that keeps the visitor's words and the reading in the
// private journal on this page. It is a link the page turns into a real button. Nothing is
// sent by the press.
export const SAVE_BUTTON = "[Save to my journal](https://agentic.amaphupho.co.za/#save-to-journal)";
// Under a reading there is a button for artworks too. Its address ends in the symbol names. The
// page catches the press and puts the line below in the chat; a card asks before anything is sent.
const ART_ADDRESS = "https://agentic.amaphupho.co.za/#see-in-art-";
const ART_LINE = /^Show me art with: ([a-z, ]{1,200})\.$/;
// The symbols this collection has a fitting artwork for. It has none for "house".
const IN_ART = ["snakes", "water", "ancestors", "cattle", "river"];
const ART_SITE = "[Chicago Open Collection](https://open-docent-aic.open-docent.workers.dev/)";
const ART_PAGE = /^https:\/\/www\.artic\.edu\/artworks\/\d{1,12}$/;
/** How every reply with artworks closes. */
export const NOT_MEANINGS = "These are artworks, not meanings. They do not say what your dream means.";
/** How every short reading closes. */
export const FOR_REFLECTION = "These short notes are for reflection, not prediction.";
/** The words the page types into the chat after the visitor presses "Send my dream". */
export const DEEPER_REQUEST = "Please get me a deeper reading of my dream from amaphupho.";
export const READING_HEADING = "**Deeper reading from amaphupho**";
export const NOT_OPEN = "A deeper reading with your amaphupho account is not open on this page yet. Nothing was sent.";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// How the visitor's wishes are told apart from a dream. Each wish must open a sentence the way
// a request does ("save this:", "can I have a deeper reading?", "show me my journal"). A dream
// that only holds the words "save it", "deeper" or "my notes" is read as a dream.
const SOFT = String.raw`(?:(?:please|pls|plz|ok|okay|yes|ja|yebo|sure|now|then|and|so|also|well|hmm+|um+|hi|hello|hey|sawubona|dumela|molo|thanks|thank\s+you|i\s+think|i\s+guess|maybe)[\s,.!]+)*`;
// How a request may end: polite words, then anything that is not a letter or a number.
const END = String.raw`(?:[\s,.!?]*(?:please|pls|plz|thanks|thank\s+you|now|ok|okay)\b)*[^\p{L}\p{N}]*$`;
const ASKING = String.raw`(?:(?:can|could|will|would)\s+you\s+|(?:can|could|may)\s+(?:i|we)\s+|i\s+would\s+(?:like|love)\s+(?:you\s+)?to\s+|i'?d\s+(?:like|love)\s+(?:you\s+)?to\s+|i\s+(?:want|need)\s+(?:you\s+)?to\s+|you\s+should\s+|let'?s\s+|let\s+me\s+)?(?:(?:please|pls|plz)\s+)?(?:just\s+)?`;
const START = String.raw`^\s*` + SOFT + ASKING;

// A deeper reading. "A deeper reading" always means the hand-off to amaphupho.co.za. "A deeper
// meaning" may be a question about a symbol ("what is the deeper meaning of water?"), which
// the dictionary answers, so it counts only when no symbol is named or it is "of my dream".
const DEEP_KIND = String.raw`(?:deeper|fuller|full|complete|proper)\s+(?:dream\s+)?`;
const DEEP_READING = DEEP_KIND + String.raw`(?:reading|interpretation)`;
const DEEP_MEANING = DEEP_KIND + String.raw`(?:meaning|look|insight)`;
const DEEP_ARTICLE = String.raw`(?:(?:a|an|the|my|one|some|that)\s+)?(?:much\s+)?`;
const OF_DREAM = String.raw`(?:of|on|for|into|about|at)\s+(?:this|that|it|(?:my|the|this|that)\s+(?:[a-z]+\s+){0,2}dream)`;
const DEEP_OF = `(?:\\s+${OF_DREAM})?` + String.raw`(?:\s+(?:on|at|from)\s+(?:www\.)?amaphupho(?:\.co\.za)?)?`;
// "Do you do a deeper reading?" and "What is a deeper reading?" ask about it; they do not ask for it.
const DEEPER_OPENER = String.raw`(?:(?:can|could|may|will|would)\s+(?:you|i|we)|i\s+would\s+(?:like|love)|i'?d\s+(?:like|love)|i\s+(?:want|need)|i(?:'m|\s+am)\s+ready|give|show|get|let'?s|let\s+me|do(?!\s+you\b)|open|start|try|ask|request|how\s+about|what\s+about|(?:where|how)\s+(?:can|do)\s+i)`;
const WONDER_OPENER = `(?:${DEEPER_OPENER}|is\\s+there|what(?:'s|\\s+is))`;
// Only small joining words may sit between the opener and "a deeper reading".
const DEEPER_JOIN = String.raw`(?:to|you|me|us|we|i|a|an|the|my|one|some|that|this|it|have|get|see|read|hear|give|show|do|try|go|for|ask|request|open|start|continue|carry|on|with|of|please|just|now|much|even|amaphupho)`;
const DEEPER_ASKER = String.raw`(?:(?:can|could|may)\s+(?:you|i|we)|i\s+would\s+(?:like|love)|i'?d\s+(?:like|love)|i\s+(?:want|need)|give\s+me|show\s+me|let'?s|let\s+me)`;

function deeperPatterns(words, opener) {
  return [
    // "Can I have a deeper reading of my dream?": a request opener, then the words.
    new RegExp(String.raw`^\s*` + SOFT + `${opener}\\b(?:\\s+${DEEPER_JOIN})*\\s+` + DEEP_ARTICLE + words + String.raw`\b`, "iu"),
    // "a deeper reading please": the words and nothing else. "The deeper meaning scared me" is a dream.
    new RegExp(String.raw`^\s*` + SOFT + DEEP_ARTICLE + words + DEEP_OF + END, "iu"),
    // "I dreamed of a river, and I'd like a deeper reading": the request closes the sentence.
    new RegExp(String.raw`(?:[,;:]\s*|\s+(?:and|so|but|now)\s+|\s+-\s+)` + SOFT + `${DEEPER_ASKER}\\b(?:\\s+${DEEPER_JOIN})*\\s+` + DEEP_ARTICLE + words + DEEP_OF + END, "iu"),
  ];
}
const DEEPER_READING = [
  ...deeperPatterns(DEEP_READING, DEEPER_OPENER),
  new RegExp(START + String.raw`(?:go|dig|look|read)\s+(?:a\s+(?:bit|little)\s+)?deeper(?:\s+(?:into|on|at|with|in)\s+(?:this|that|it|(?:my|the|this|that)\s+dream))?` + END, "iu"),
  new RegExp(START + String.raw`(?:continue|carry\s+on|go\s+on|go|take\s+me|open|visit|send\s+me|bring\s+me)\b(?:\s+(?:to|on|at|with|over|the|site|website|page|this|it))*\s+(?:www\.)?amaphupho(?:\.co\.za)?(?:\s+(?:website|site))?` + END, "iu"),
];
const DEEPER_MEANING = deeperPatterns(DEEP_MEANING, WONDER_OPENER);
const MEANING_OF_DREAM = new RegExp(`(?:meaning|look|insight)\\s+${OF_DREAM}\\b`, "i");

const SAVE_DEST = String.raw`(?:\s+(?:in|to|into)\s+(?:my\s+|the\s+)?(?:private\s+)?(?:dream\s+)?(?:journal|notes|diary))`;
const SAVE_NOUN = String.raw`(?:(?:this|that|the|my|a)\s+(?:last\s+)?(?:dream|note|entry)|(?:these|those|my)\s+words|the\s+following|what\s+i\s+(?:just\s+)?(?:said|wrote|typed|told\s+you))`;
const SAVE_PRONOUN = String.raw`(?:(?:this|that)(?:\s+one)?|it)`;
const SAVE_AS = String.raw`(?:\s+as\s+(?:a|my)\s+(?:new\s+)?(?:note|dream|entry))`;
const SAVE_LEAD = new RegExp(
  START
  + String.raw`(?:(?<strong>save|store|record|write\s+down|note\s+down|jot\s+down|(?:make|take|create|add)\s+a\s+note(?:\s+of)?)|(?<weak>keep|remember|note|write|add|put|jot|log|journal))\b`
  + `(?:\\s+(?<noun>${SAVE_NOUN})\\b|\\s+(?<pronoun>${SAVE_PRONOUN})\\b)?`
  + String.raw`(?<down>\s+down\b)?`
  + `(?<as>${SAVE_AS}\\b)?`
  + `(?<dest>${SAVE_DEST}\\b)?`
  + String.raw`(?:[\s,]+(?:for\s+me|please|pls|plz)\b)*`
  + String.raw`\s*(?<mark>:|,|-(?=\s))?\s*`,
  "i",
);
const SAVE_TAIL = new RegExp(
  String.raw`(?:[.!?;]\s+|\n\s*|,\s+|\s+-\s+|\s+(?:and\s+|so\s+)?(?=(?:please|pls|plz)\b|(?:can|could|will|would)\s+you\b)|\s+so\s+(?=save\s+(?:it|this|that)\b))`
  + SOFT + ASKING
  + `(?:(?:save|store|keep|remember|record|write\\s+down|note\\s+down)\\s+(?:${SAVE_PRONOUN}|${SAVE_NOUN})(?:\\s+down)?${SAVE_DEST}?`
  + `|(?:add|put|write)\\s+(?:${SAVE_PRONOUN}|${SAVE_NOUN})(?:\\s+down|${SAVE_DEST})`
  + `|(?:make|take)\\s+a\\s+note\\s+of\\s+(?:${SAVE_PRONOUN}|${SAVE_NOUN})`
  + `|jot\\s+${SAVE_PRONOUN}\\s+down|note\\s+${SAVE_PRONOUN}(?:\\s+down)?|save${SAVE_DEST})`
  + String.raw`(?:\s+(?:for\s+me|too|as\s+well|for\s+later))*` + END,
  "iu",
);
const NOTHING_TO_KEEP = /^(?:[^\p{L}\p{N}]*(?:please|pls|plz|thanks|thank you|for me|now|too|as well|again|also|then|ok|okay)\b)*[^\p{L}\p{N}]*$/iu;
// A short reply such as "thanks" or "ok" is not a dream to keep.
const ONLY_A_NOD = /^(?:[^\p{L}\p{N}]*(?:yes|no|ja|yebo|ok|okay|sure|cool|great|nice|wow|thanks|thank you|please|lovely|good|right|alright|fine|perfect|amen|eish|hayi|i see)\b)*[^\p{L}\p{N}]*$/iu;
// Words that carry a note on from "save my dream ...": then "my dream" is part of the note.
const CARRIES_ON = /^(?:about|of|from|where|when|in\s+which|with|that|which|i\s+had|we\s+had|last\s+night|yesterday|today|this\s+morning)\b/i;
const DREAM_SPEECH = /\b(?:said|says|say|told\s+me|asked|shouted|whispered|screamed)$/i;
// Someone speaking inside a dream: "Read my notes, said my teacher", "My gran said, save it".
const SPOKEN = /,\s*(?:(?:said|asked|shouted|screamed|whispered|cried)\b|(?:[\p{L}']+\s+){1,3}(?:said|told\s+me|asked|shouted|screamed|whispered|cried)\b)|\?\s+(?:[\p{L}']+\s+){1,3}(?:asked|said)\b|\b(?:said|told\s+me|asked|shouted|screamed|whispered|cried)\s*[,:]/iu;

// A question about the symbols that come back in the journal.
const PATTERN_JOIN = String.raw`(?:me|us|the|my|any|all|for|of|up|in|a|dream|journal|symbol)`;
const PATTERNS_ASK = [
  new RegExp(String.raw`^\s*` + SOFT + String.raw`(?:which|what)\s+(?:dream\s+)?symbols?\b[^.?!]{0,80}?\b(?:come|comes|keep|keeps|return|returns|repeat|repeats|recur|recurs|show|shows|appear|appears|most\s+often)\b`, "i"),
  new RegExp(String.raw`^\s*` + SOFT + String.raw`(?:(?:are|is)\s+there|(?:do|can)\s+you\s+(?:see|find)|do\s+i\s+have|any)\s+(?:any\s+|a\s+)?(?:(?:dream|journal|symbol)\s+)?patterns?\b`, "i"),
  new RegExp(START + String.raw`(?:show|find|count|list|check)\b` + `(?:\\s+${PATTERN_JOIN})*` + String.raw`\s+(?:patterns?|symbols)\b`, "i"),
  new RegExp(String.raw`^\s*` + SOFT + String.raw`(?:(?:my|the)\s+)?(?:(?:dream|journal|symbol)\s+)?patterns?(?:\s+in\s+my\s+(?:journal|dreams|notes))?` + END, "iu"),
];

// Only small joining words may sit between "show" and "my journal".
const LIST_JOIN = String.raw`(?:me|us|all|of|the|my|what|what's|is|in|from|private|dream|saved|last|latest|recent|old|own|whole|every|please|back|out|up|through|at|to|again)`;
const LIST_ASK = [
  new RegExp(String.raw`^\s*` + SOFT + String.raw`what\s+(?:have|did)\s+i\s+(?:written|write|saved|save|noted|note|kept|keep)\b`, "i"),
  new RegExp(START + String.raw`(?:show|list|read|open|see|view|display|tell|give|check|look|go|bring|pull)\b` + `(?:\\s+${LIST_JOIN})*` + String.raw`\s+(?:journal|notes|entries|diary)\b`, "i"),
  new RegExp(String.raw`^\s*` + SOFT + String.raw`what(?:'s|\s+is|\s+are)\s+(?:there\s+)?in\s+my\s+(?:private\s+)?(?:dream\s+)?(?:journal|notes|diary)\b`, "i"),
  new RegExp(String.raw`^\s*` + SOFT + String.raw`(?:do\s+i\s+have|have\s+i\s+got|are\s+there|is\s+there)\s+(?:any|a)\s+(?:saved\s+)?(?:notes?|entries)\b`, "i"),
  /^\s*how\s+many\s+(?:notes|entries)\b/i,
  /^\s*(?:my\s+)?(?:journal|notes|entries)[\s.!?]*$/i,
];
const GREETING = /^\s*(?:hi|hello|hey|sawubona|dumela|molo|good\s+(?:morning|afternoon|evening))(?:\s+there)?[\s.!?,]*$|^\s*(?:help|what can you do|how does this work)\b[^.?!]{0,40}[\s.!?]*$/i;
const RECEIPTS = /^Browser action receipts/;

function toolNames(tools) {
  return (Array.isArray(tools) ? tools : []).map((tool) => tool?.function?.name).filter(Boolean);
}

function last(list) {
  return list[list.length - 1];
}

/** A value when it is words, or "". A list's words, or an empty list. */
function str(value) {
  return typeof value === "string" ? value : "";
}

function strings(list) {
  return Array.isArray(list) ? list.filter((item) => typeof item === "string" && item) : [];
}

/**
 * Say which of this site's agents is asking, from the tools it was offered.
 *
 * :param tools: The tools offered with the model call.
 * :return: "front", "keeper", "reader", or null for an agent this file does not know.
 */
export function roleOf(tools) {
  const names = toolNames(tools);
  if (names.includes(KEEPER)) return "front";
  if (names.includes(SAVE)) return "keeper";
  if (names.includes(LOOKUP)) return "reader";
  if (names.includes(SEARCH_ART)) return "curator";
  return null;
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part === "string" ? part : str(part?.text))).join(" ");
  return "";
}

/** A visitor message without the form data the runtime may add after it. */
function spoken(content) {
  return textOf(content).split("\n\nCRUSE interaction:")[0].trim();
}

/**
 * The visitor's lines that got a reply, oldest first. What was typed while a deeper reading was
 * on its way got none (see thisTurn), so it does not count as a dream that was told.
 */
function linesHeard(messages) {
  const heard = [];
  for (let at = 0; at < messages.length; at += 1) {
    const together = [];
    for (; messages[at]?.role === "user"; at += 1) together.push(spoken(messages[at].content));
    const waited = together.length > 1 && (wantsDeeper(together[0]) || textOf(messages[at]?.content).startsWith(READING_HEADING));
    heard.push(...(waited ? together.slice(0, 1) : together));
  }
  return heard;
}

/**
 * Split the messages into what the visitor last said and what has happened since. A line typed
 * while amaphupho was writing comes after the answer from amaphupho. It is left out here, and
 * typedMeanwhile says so: the visitor waits for that answer, so it is what this turn shows.
 */
function thisTurn(messages) {
  const all = Array.isArray(messages) ? messages : [];
  let end = all.length;
  while (end > 0 && all[end - 1]?.role === "user") end -= 1;
  let from = end;
  while (from > 0 && all[from - 1]?.role === "tool") from -= 1;
  const typedMeanwhile = end < all.length && all.slice(from, end).some((message) => message.name === HANDOFF);
  const list = typedMeanwhile ? all.slice(0, end) : all;
  let at = -1;
  list.forEach((message, index) => {
    if (message?.role === "user") at = index;
  });
  const before = list.slice(0, Math.max(at, 0));
  const after = list.slice(at + 1);
  return {
    typedMeanwhile,
    said: at >= 0 ? spoken(list[at].content) : "",
    results: after.filter((message) => message?.role === "tool"),
    calls: after.filter((message) => message?.role === "assistant").flatMap((message) => message.tool_calls || []),
    earlier: before.filter((message) => message?.role === "user").map((message) => spoken(message.content)),
    heard: linesHeard(before),
  };
}

let callCount = 0;

function toolCall(name, args) {
  callCount += 1;
  return { id: `call_${name}_${callCount}`, type: "function", function: { name, arguments: JSON.stringify(args) } };
}

function call(name, ...each) {
  return {
    content: "",
    toolCalls: each.map((args) => toolCall(name, args)),
    finishReason: "tool_calls",
    usage: null,
    model: MODEL,
  };
}

function say(content) {
  return { content, toolCalls: [], finishReason: "stop", usage: null, model: MODEL };
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** True when a tool gave no answer: the visitor said no, it was skipped, or it failed. */
function unanswered(content) {
  const text = String(content || "").trim();
  if (!text) return "error";
  if (/^The user declined/.test(text)) return "declined";
  if (/^Skipped\b/.test(text)) return "skipped";
  if (/^Error\b/.test(text)) return "error";
  return "";
}

/** The plain words in an agent's answer, which the runtime wraps as {"cruse":1,"text":...}. */
function answerText(content) {
  const raw = String(content ?? "").trim();
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch {
    // Plain words, not wrapped: show them as they are. Broken data is never shown.
    return /^[{[]/.test(raw) ? "" : raw;
  }
  return doc && typeof doc === "object" && typeof doc.text === "string" ? doc.text.trim() : "";
}

/** True for the runtime's demo text, which a site on old code gives in place of an answer. */
function demoText(text) {
  return /^\(mock/i.test(text);
}

/** Words fit to show: not the demo text, and not the bare words "null" or "undefined". */
function fitToShow(text) {
  return demoText(text) || /^(?:null|undefined)$/i.test(text) ? "" : text;
}

/** What a page action returned: the runtime wraps it as {action, status, result}. */
function receiptOf(content) {
  const doc = parse(content);
  if (!doc || typeof doc !== "object") return { status: "error", result: null };
  if ("status" in doc) return { status: doc.status, result: doc.result ?? null };
  return { status: "succeeded", result: doc };
}

function clip(text, max) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  // Cut by whole characters, so an emoji is never cut in half.
  return `${Array.from(flat).slice(0, max - 3).join("").trimEnd()}...`;
}

function joinWords(words) {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${last(words)}`;
}

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/** 2026-03-02 becomes 2 March 2026. Anything else is given back as it is. */
function day(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match || !MONTHS[Number(match[2]) - 1]) return String(iso || "");
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

/**
 * The symbol names in a text, when they pass the names gate.
 *
 * :param text: Any text: a dream, a list, a model's request.
 * :return: The names, such as ["river", "snakes"], or an empty list.
 */
export function namesIn(text) {
  const found = extractSymbols(text).slice(0, MAX_NAMES);
  const checked = checkSymbolNames(found.join(", "), { allowed: SYMBOL_IDS, max: MAX_NAMES });
  return checked.ok ? checked.symbols : [];
}

/** The symbol names in a text that the art collection has a fitting artwork for. */
function artNamesIn(text) {
  return namesIn(text).filter((name) => IN_ART.includes(name));
}

/**
 * The button for artworks under a reading.
 *
 * :param names: The symbol names the reading is about.
 * :return: The button in markdown, or "" when the collection has nothing fitting for them.
 */
export function artButton(names) {
  const listed = names.filter((name) => IN_ART.includes(name));
  if (!listed.length) return "";
  return `[See ${listed.length === 1 ? "this symbol" : "these symbols"} in art](${ART_ADDRESS}${listed.join("-")})`;
}

/**
 * The line the page puts in the chat when the button for artworks is pressed.
 *
 * :param address: The address of the button.
 * :return: Such as "Show me art with: river, snakes.", or "" when it names no symbol.
 */
export function artRequest(address) {
  const names = artNamesIn(String(address ?? "").split("#see-in-art-")[1] || "");
  return names.length ? `Show me art with: ${names.join(", ")}.` : "";
}

/** The symbol names in the page's own line for artworks, or an empty list for any other line. */
function artAsked(text) {
  const match = ART_LINE.exec(text);
  return match && onlyNames(match[1]) ? artNamesIn(match[1]) : [];
}

/** True for the page's own line that asks for artworks. It is not a dream. */
export function isArtRequest(text) {
  return artAsked(String(text ?? "").trim()).length > 0;
}

/** True when the visitor typed only symbol names, not a sentence. */
function onlyNames(text) {
  const words = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  return words.every((word) => word === "and" || SYMBOL_WORDS.includes(word));
}

// A request is short. Longer text is not searched for one, which also keeps reading fast.
const LONGEST_REQUEST = 600;
const LONGEST_SAVE_TAIL = 300;

/** The first and the last sentence of a message: where a request sits when there is one. */
function edges(text) {
  const parts = String(text || "").replace(/([.!?])\s+/g, "$1\n").split(/\n+/).map((part) => part.trim())
    // A closing "Thanks!" is not where the request sits.
    .filter((part) => part && !NOTHING_TO_KEEP.test(part));
  const ends = parts.length > 1 ? [parts[0], last(parts)] : parts;
  return ends.filter((part) => part.length <= LONGEST_REQUEST);
}

function asks(patterns, text) {
  return edges(text).some((part) => !SPOKEN.test(part) && patterns.some((pattern) => pattern.test(part)));
}

function wantsDeeper(text) {
  if (asks(DEEPER_READING, text)) return true;
  if (!asks(DEEPER_MEANING, text)) return false;
  return !namesIn(text).length || edges(text).some((part) => MEANING_OF_DREAM.test(part));
}

function wantsList(text) {
  return asks(LIST_ASK, text);
}

function wantsPatterns(text) {
  return asks(PATTERNS_ASK, text);
}

/**
 * A message that opens with a request to save, such as "save this: ..." or "keep it".
 *
 * :param text: The visitor's message.
 * :return: { words } with the words to keep ("" when the message holds none of its own),
 *     or null when the message does not open with a request to save.
 */
function leadingSave(text, nested = false) {
  const match = SAVE_LEAD.exec(text);
  if (!match) return null;
  const { strong, noun, pronoun, down, as, dest, mark } = match.groups;
  const after = text.slice(match[0].length);
  let rest = after.replace(/^[\s.!?,;:]+/, "").trim();
  // "Save a note that I dreamed of a river", "add to my journal that ...", "save a note
  // saying ...": the note starts after those words.
  if ((noun && !/dream/i.test(noun)) || dest || /note/i.test(strong || "")) rest = rest.replace(/^(?:that\s+says|saying|to\s+say|that)\s+/i, "");
  const empty = NOTHING_TO_KEEP.test(rest);
  const firm = mark === ":" || mark === "-";
  // "Save me!" and "Keep reading about snakes" are not requests to save: the verb needs
  // something that shows a note is meant.
  const meant = strong
    ? Boolean(noun || pronoun || dest || as || firm || empty)
    : Boolean(noun || dest || as || firm || (pronoun && (down || empty)));
  if (!meant) return null;
  if (empty) return { words: "" };
  // "Save it from the snakes, my mother said in the dream": speech in a dream, not a request.
  if (!firm && SPOKEN.test(text.slice(0, LONGEST_REQUEST).split(/[.!]\s/)[0])) return null;
  if (!firm) {
    // "Save this and tell me what it means: I dreamed of a river": the note follows the colon.
    const later = /^(?:and|then|also|plus)\b[^:.!?\n]{0,80}:\s*([\s\S]+)$/i.exec(rest);
    if (later && later[1].trim()) return { words: later[1].trim() };
    // "Save it, then show my journal": the rest is a second request, not a note.
    // (Looked at one request deep only: "save it, save it, save it" must not go round for ever.)
    if (!nested && isRequest(rest.replace(/^(?:(?:and|then|also|plus)\b[\s,]*)+/i, ""), true)) return { words: "" };
  }
  // "Save my dream about the river": the words to keep start at "my dream". In "Save this
  // dream. I was in a river." and "Save my dream I was in a river" they start after it.
  const broke = Boolean(mark) || /\n/.test(match[0]) || /^[.!?;:]/.test(after);
  if (noun && /dream/i.test(noun) && !broke && !dest && CARRIES_ON.test(rest)) return { words: `${noun} ${rest}` };
  return { words: rest };
}

/** A message that ends with a request to save what came before it: "... Save it." */
function trailingSave(text) {
  const from = Math.max(0, text.length - LONGEST_SAVE_TAIL);
  const match = SAVE_TAIL.exec(text.slice(from));
  if (!match) return null;
  const at = from + match.index;
  // The dream keeps its own full stop; a comma or semicolon before "save it" is dropped.
  const cut = /[.!?]/.test(text[at]) ? at + 1 : at;
  const words = text.slice(0, cut).replace(/[\s,;:-]+$/, "").replace(/\s+(?:so|and|but|then)$/i, "").trim();
  // "... and she said, save it": the dream's own speech, not a request.
  if (DREAM_SPEECH.test(words)) return null;
  return { words: isRequest(words) ? "" : words };
}

/** True when the message ends with a request to save (and the words before are not speech in a dream). */
function trailingSaveAsk(text) {
  const from = Math.max(0, text.length - LONGEST_SAVE_TAIL);
  const match = SAVE_TAIL.exec(text.slice(from));
  if (!match) return false;
  return !DREAM_SPEECH.test(text.slice(0, from + match.index).replace(/[\s,;:-]+$/, ""));
}

function isRequest(text, nested = false) {
  return isArtRequest(text) || Boolean(leadingSave(text, nested)) || wantsDeeper(text) || wantsPatterns(text) || wantsList(text)
    || GREETING.test(text.slice(0, LONGEST_REQUEST)) || Boolean(!nested && trailingSaveAsk(text));
}

/** For a bare "save it": the last thing the visitor told the assistant that was not a request. */
function lastTold(heard) {
  for (const before of [...heard].reverse()) {
    if (!before || RECEIPTS.test(before) || isRequest(before)) continue;
    // "thanks", "ok" or a question about the reading is not the dream.
    if (ONLY_A_NOD.test(before) || /\?\s*$/.test(before)) continue;
    const words = before.match(/[\p{L}\p{N}']+/gu) || [];
    if (words.length < 3 && !namesIn(before).length) continue;
    return before;
  }
  return "";
}

// The last dream the visitor told in this chat, for the box that asks before it is sent.
let told = "";

/** The last dream the visitor told in this chat, or "" when there is none yet. */
export function lastDream() {
  return told;
}

function rememberDream(turn) {
  told = lastTold([...turn.heard, turn.said]) || told;
}

/**
 * Set the last dream told, or forget it. The page uses this when the chat is started again
 * and when a chat is put back after the sign-in.
 *
 * :param words: The dream, or "" to forget it.
 */
export function rememberWords(words) {
  told = typeof words === "string" ? words : "";
}

/** The dream a typed request is about: the request's own words when they hold one, or the last dream told. */
function dreamFor(turn) {
  const said = turn.said;
  const own = said !== DEEPER_REQUEST && (namesIn(said).length > 0 || said.length > 160);
  return (own ? said : lastTold(turn.heard)).slice(0, MAX_DREAM);
}

function help(greeting) {
  const names = joinWords(SYMBOL_IDS.map((name) => `**${name}**`));
  const can = "You can also ask what is in your journal, or ask me to save a note.";
  if (greeting) {
    return `Hello. I am the amaphupho dream assistant. Tell me a dream, or a few symbols, and I will ask the dream symbol dictionary about the ones it knows: ${names}.\n\n${can}`;
  }
  return `I can give a short reading for these symbols: ${names}.\n\nI did not find one of them in what you wrote, so nothing was sent anywhere. Tell me a dream or a few symbols that include one of them.\n\n${can}`;
}

function dictionaryAnswer(turn, result, open, art) {
  const sentCall = turn.calls.find((made) => made?.function?.name === DICTIONARY);
  const sent = namesIn(parse(sentCall?.function?.arguments || "")?.request || "");
  const names = sent.length ? sent : namesIn(turn.said);
  const listed = names.join(", ");
  const none = unanswered(result.content);
  if (none === "declined") {
    return `You said no, so nothing was sent to the dream symbol dictionary. I found ${names.length === 1 ? "this symbol name" : "these symbol names"} in what you wrote: ${listed}. Ask again if you change your mind.`;
  }
  // A dictionary site that has not been updated yet answers with the runtime's demo text.
  const given = none ? "" : answerText(result.content);
  const stale = demoText(given);
  const text = fitToShow(given);
  if (!text) {
    if (none === "skipped") return "The dream symbol dictionary was not asked this time, so there is no reading yet. Please try again in a moment.";
    if (stale) return "The dream symbol dictionary did not give a reading this time, so there is none yet. Please try again later.";
    return "The dream symbol dictionary could not be reached just now, so there is no reading yet. Please try again in a moment.";
  }
  // No names on record (an answer that came without a request): give the words alone.
  if (!names.length) return text;
  const stayed = onlyNames(turn.said) ? "" : " The rest of what you wrote stayed in this browser.";
  return [
    `Here is what the dream symbol dictionary says about ${joinWords(names.map((name) => `**${name}**`))}.`,
    text,
    `Only the ${names.length === 1 ? "name" : "names"} ${listed} ${names.length === 1 ? "was" : "were"} given to the dictionary, after you agreed.${stayed}`,
    FOR_REFLECTION,
    SAVE_BUTTON,
    ...(art ? [artButton(names)].filter(Boolean) : []),
    ...(open ? [DEEPER_NOTE, DEEPER_BUTTON] : []),
  ].join("\n\n");
}

/** The reply after the art collection was asked. Its words are shown as they were put together by planCurator. */
function collectionAnswer(turn, result) {
  const asked = turn.calls.find((made) => made?.function?.name === COLLECTION);
  const names = namesIn(str(parse(asked?.function?.arguments || "")?.request));
  const none = unanswered(result.content);
  if (none === "declined") return "You said no, so nothing was sent to the art collection. Press the button under the reading if you change your mind.";
  const text = none ? "" : fitToShow(answerText(result.content));
  if (!text) return "The art collection could not be reached just now, so there are no artworks to show. Your reading is still above. Please try again in a moment.";
  const found = text.startsWith("- ");
  return [
    found ? `Art with ${joinWords(names.map((name) => `**${name}**`))}, from the ${ART_SITE}. That is another team's website, and it is not run by the museum.` : "",
    text,
    `Only the ${names.length === 1 ? "name" : "names"} ${names.join(", ")} ${names.length === 1 ? "was" : "were"} given to the art collection, after you agreed.`,
    found ? NOT_MEANINGS : "",
  ].filter(Boolean).join("\n\n");
}

/**
 * The symbol names a short reading is about: the names that went to the dictionary in this
 * turn. Without a key the page made that request from the typed line, so the line's own names
 * stand in when no request is on record. With a key the AI model chose what to look up, so
 * only the request counts.
 */
function namesAsked(turn, typedToo) {
  const sent = [];
  for (const made of turn.calls) {
    if (made?.function?.name !== DICTIONARY) continue;
    for (const name of namesIn(str(parse(made.function.arguments || "")?.request))) {
      if (!sent.includes(name)) sent.push(name);
    }
  }
  return sent.length || !typedToo ? sent : namesIn(turn.said);
}

/**
 * The visitor's own line a short reading belongs to: the line that named its symbols. That is
 * this turn's line when it names them all, or else the newest earlier line that does. A
 * request ("save it", "show my journal") is never that line. No such line: "", and then the
 * reading gets no Save button, because the page cannot tell whose words to keep with it.
 */
function wordsFor(turn, names) {
  if (!names.length) return "";
  const namesAll = (line) => {
    const found = extractSymbols(line);
    return names.every((name) => found.includes(name));
  };
  for (const line of [turn.said, ...[...turn.earlier].reverse()]) {
    if (!line || RECEIPTS.test(line) || isRequest(line)) continue;
    if (namesAll(line)) return line;
  }
  return "";
}

/**
 * A short reading as it is kept in the journal: the reply without this page's buttons and
 * without the line that offers a deeper reading.
 *
 * :param reply: A reply as it was shown, in markdown.
 * :return: The reading alone.
 */
export function readingOnly(reply) {
  return String(reply ?? "").split("\n\n").filter((part) => ![SAVE_BUTTON, DEEPER_NOTE, DEEPER_BUTTON].includes(part.trim()) && !part.includes(`](${ART_ADDRESS}`)).join("\n\n").trim();
}

const CREDITS_LINE = /\n\nCredits left on your amaphupho account: \d+\.$/;

/**
 * Take a shown deeper reading apart again: the reverse of what handoffAnswer puts together.
 *
 * :param reply: A reply as it was shown, in markdown.
 * :return: { reading, credits } with amaphupho's own words and the credits line ("" when
 *     there was none), or null when the reply is not a deeper reading.
 */
export function splitShownReading(reply) {
  const full = String(reply ?? "");
  if (!full.startsWith(`${READING_HEADING}\n\n`)) return null;
  const body = full.slice(READING_HEADING.length + 2);
  const closing = CREDITS_LINE.exec(body);
  const reading = closing ? body.slice(0, closing.index) : body;
  if (!reading.trim()) return null;
  return { reading, credits: closing ? closing[0].trim() : "" };
}

/** The result a front reply is about: a deeper reading that came back, or else the newest one. */
function toAnswer(results) {
  const paid = results.find((result) => result.name === HANDOFF && str(receiptOf(result.content).result?.reading));
  return paid || last(results);
}

function keeperRelay(result) {
  const none = unanswered(result.content);
  const text = none ? "" : fitToShow(answerText(result.content));
  return text || "The journal could not be read just now. Nothing was sent anywhere. Please try again.";
}

/**
 * The reply after the deeper-reading action. A reading is shown word for word, as amaphupho
 * wrote it. Anything else is said plainly, with what was sent and whether a credit was used.
 */
function handoffAnswer(result, open) {
  if (!open) return NOT_OPEN;
  const again = `\n\n${DEEPER_BUTTON}`;
  const lost = `The deeper reading did not come back just now. Press the button to try again. The same words count as the same request, so a credit is not taken twice.${again}`;
  if (unanswered(result.content)) return lost;
  const { status, result: data } = receiptOf(result.content);
  if (status === "cancelled") return `No problem. Nothing was sent and no credit was used. The button is here whenever you like.${again}`;
  if (status !== "succeeded" || !data || typeof data !== "object") return lost;
  const credits = Number.isInteger(data.creditsLeft) ? `Credits left on your amaphupho account: ${data.creditsLeft}.` : "";
  switch (data.status) {
    case "shown":
      if (!str(data.reading)) return lost;
      return [READING_HEADING, data.reading, credits].filter(Boolean).join("\n\n");
    case "not_open_yet":
      return NOT_OPEN;
    case "not_agreed":
      return `Nothing was sent, because this page did not get your yes. Press the button to try again.${again}`;
    case "no_dream":
      return "There was no dream to send, so nothing was sent. Tell me your dream first, then press the button under the reading.";
    case "needs_sign_in":
      return `You are not signed in to amaphupho on this page, so nothing was sent. Press the button to sign in.${again}`;
    case "expired":
      return `Your amaphupho sign-in on this page has ended, so no reading was written and no credit was used. Press the button to sign in again.${again}`;
    case "no_credits":
      return `Your amaphupho account has no credits left, so no reading was written and nothing was charged. Free credits are topped up on the first day of each month. After that the button works again.${again}`;
    case "too_long":
      return `That dream is longer than amaphupho takes in one go, which is ${MAX_DREAM} characters. No reading was written and no credit was used. Press the button and shorten it.${again}`;
    case "busy":
      return `amaphupho is busy just now, so no reading was written and no credit was used. Please try again in a minute.${again}`;
    default:
      return lost;
  }
}

/** The step after the page's own line for artworks: names only, and the card asks first. */
function planArt(names, offered) {
  if (offered.includes(COLLECTION)) return call(COLLECTION, { request: names.join(", ") });
  return say("The art collection is not available on this page just now, so nothing was sent.");
}

function planFront(turn, tools, open) {
  const offered = toolNames(tools);
  const result = toAnswer(turn.results);
  if (result) {
    if (result.name === DICTIONARY) return say(dictionaryAnswer(turn, result, open, offered.includes(COLLECTION)));
    if (result.name === COLLECTION) return say(collectionAnswer(turn, result));
    if (result.name === HANDOFF) return say(handoffAnswer(result, open));
    return say(keeperRelay(result));
  }
  rememberDream(turn);
  const said = turn.said;
  const art = artAsked(said);
  if (art.length) return planArt(art, offered);
  const save = (asked) => {
    const words = asked.words || lastTold(turn.heard);
    if (!words) return say("Tell me the words you would like to keep. For example: **save this: I dreamed of a river beside the house.**");
    return call(KEEPER, { request: `${ASK_SAVE}${words}` });
  };
  // A message that opens with "save" is a note to keep, whatever words the note holds.
  const lead = leadingSave(said);
  if (lead) return save(lead);
  if (wantsDeeper(said) && offered.includes(HANDOFF)) {
    // Switched off: say so and call nothing. Switched on: the page asks before anything is sent.
    return open ? call(HANDOFF, { dream: dreamFor(turn) }) : say(NOT_OPEN);
  }
  const tail = trailingSave(said);
  if (tail) return save(tail);
  if (wantsPatterns(said)) return call(KEEPER, { request: ASK_PATTERNS });
  if (wantsList(said)) return call(KEEPER, { request: ASK_LIST });
  const names = namesIn(said);
  if (names.length) {
    if (offered.includes(DICTIONARY)) return call(DICTIONARY, { request: names.join(", ") });
    return say(`I found ${names.length === 1 ? "this symbol name" : "these symbol names"} in what you wrote: ${names.join(", ")}. The dream symbol dictionary is not available on this page just now, so nothing was sent. Please try again later.`);
  }
  return say(help(GREETING.test(said.slice(0, LONGEST_REQUEST)) || !said));
}

function listAnswer(data) {
  const entries = (Array.isArray(data?.entries) ? data.entries : []).filter((entry) => entry && typeof entry === "object" && (str(entry.excerpt) || str(entry.title)));
  if (!entries.length) return "Your journal is empty. Nothing has been saved in this browser yet.";
  const examples = entries.filter((entry) => entry.example).length;
  const lines = entries.map((entry) => {
    const names = strings(entry.symbols);
    const symbols = names.length ? ` Symbols: ${names.join(", ")}.` : "";
    const title = clip(str(entry.title), 80) || "Dream note";
    const when = day(str(entry.date));
    const label = `**${title}**${entry.example ? " (example note)" : ""}${when ? `, ${when}` : ""}`;
    const words = clip(str(entry.excerpt), 160);
    if (!words) return `- ${label}.${symbols}`;
    const sentence = /[.!?]$/.test(words) ? words : `${words}.`;
    // A note saved from the chat is titled with its own first words: do not say them twice.
    const own = words.toLowerCase().startsWith(title.replace(/\.{3}$/, "").toLowerCase());
    return `- ${own && when ? `**${when}**` : label}: ${sentence}${symbols}`;
  });
  const note = examples === entries.length
    ? `${examples === 1 ? "This is an example note" : "These are example notes"} that came with the page. Your own notes will show here once you save one.`
    : examples
      ? `${plural(examples, "of these is an example note", "of these are example notes")} that came with the page.`
      : "";
  return [`Your private journal has ${plural(entries.length, "note", "notes")}. They are kept in this browser only.`, lines.join("\n"), note].filter(Boolean).join("\n\n");
}

function patternsAnswer(data) {
  const rows = (Array.isArray(data?.patterns) ? data.patterns : [])
    .filter((row) => row && typeof row === "object" && str(row.name) && Number.isFinite(row.count))
    .sort((a, b) => b.count - a.count);
  if (!rows.length) return "No symbols have been counted in your journal yet. Save a note that names one and it will show here.";
  const lines = rows.map((row) => `- **${row.name}**: ${plural(row.count, "note", "notes")}`);
  const examples = Number(data?.exampleNotes) || 0;
  const note = examples ? `This count includes the ${plural(examples, "example note", "example notes")} that came with the page.` : "";
  return ["Symbols in your journal, most often first:", lines.join("\n"), note].filter(Boolean).join("\n\n");
}

/**
 * What a visitor reads after a save: where the note is, and that nothing was sent. Used for a
 * typed save and for the Save button under a reading.
 *
 * :param data: The journal's receipt.
 * :param more: Words to put in the middle, such as " Symbols noticed: water." Left out when
 *     nothing was saved.
 * :return: One line of plain words.
 */
export function savedLine(data, more = "") {
  if (!data?.ok) return `${str(data?.reason) || "The note could not be saved."} Nothing was saved.`;
  const where = data.where === "this browser only"
    ? "Saved in your private journal, in this browser only."
    : "Kept in your private journal for this tab only, until you close it, because this browser has no storage for this page.";
  return `${where}${more} Nothing was sent anywhere.`;
}

function saveAnswer(data) {
  const names = strings(data?.entry?.symbols);
  const symbols = names.length ? ` Symbols noticed: ${names.join(", ")}.` : "";
  const reading = data?.withReadings === true ? " The reading is kept with it." : "";
  return savedLine(data, `${reading}${symbols}`);
}

/** What a typed save that is too long is told. The button under a reading keeps a whole dream. */
const TOO_LONG_TO_TYPE = `That is longer than a typed save keeps, which is ${LONGEST_NOTE} characters. Nothing was saved. If a reading is shown above, press **Save to my journal** under it: the button keeps up to ${MAX_DREAM.toLocaleString("en-GB")} characters.`;

/**
 * A short title from the note's own first words.
 *
 * :param words: The words of the note.
 * :return: The words when they are short, or their first 40 characters cut at a word.
 */
export function titleFor(words) {
  const flat = String(words || "").replace(/\s+/g, " ").trim();
  if (flat.length <= 40) return flat.replace(/[.!?]+$/, "");
  // Cut by whole characters, so an emoji is never cut in half.
  return `${Array.from(flat).slice(0, 40).join("").replace(/\s+\S*$/, "")}...`;
}

function planKeeper(turn) {
  const result = last(turn.results);
  if (result) {
    if (unanswered(result.content)) return say("The journal could not be read just now. Nothing was sent anywhere. Please try again.");
    const { status, result: data } = receiptOf(result.content);
    if (status !== "succeeded") return say("The journal could not be read just now. Nothing was sent anywhere. Please try again.");
    if (result.name === SAVE) return say(saveAnswer(data));
    if (result.name === PATTERNS) return say(patternsAnswer(data));
    return say(listAnswer(data));
  }
  const asked = turn.said;
  if (asked.startsWith(ASK_SAVE)) {
    const words = asked.slice(ASK_SAVE.length).trim();
    if (!words) return say("There were no words to save. Nothing was saved.");
    // The save action takes a short note only. Say so here, in place of an error from the action.
    if (words.length > LONGEST_NOTE) return say(TOO_LONG_TO_TYPE);
    return call(SAVE, { dreamText: words, title: titleFor(words) });
  }
  if (asked === ASK_PATTERNS || wantsPatterns(asked)) return call(PATTERNS, {});
  return call(LIST, {});
}

function readingsAnswer(data) {
  const readings = (Array.isArray(data?.readings) ? data.readings : []).filter((row) => row && typeof row === "object" && str(row.symbol) && str(row.reading));
  if (!data?.ok || !readings.length) return "The dream symbol dictionary has no reading for that name.";
  const lines = readings.map((row) => {
    const pairs = row.names && typeof row.names === "object" && !Array.isArray(row.names)
      ? Object.entries(row.names).filter(([, word]) => str(word)).map(([language, word]) => `${language}: ${word}`)
      : [];
    const names = pairs.length ? ` (${pairs.join("; ")})` : "";
    const page = /https:\/\/www\.amaphupho\.co\.za\/dream-meaning\/[a-z-]+/.exec(str(row.curatedReading));
    const more = page ? ` [More on this symbol](${page[0]})` : "";
    return `- **${row.symbol}**${names}: ${row.reading}${more}`;
  });
  const name = str(data.attribution) || "amaphupho dream symbol dictionary";
  const link = /^https:\/\//.test(str(data.attributionUrl)) ? data.attributionUrl : "";
  return `${lines.join("\n")}\n\n${link ? `Source: [${name}](${link})` : `Source: ${name}`}`;
}

function planReader(turn) {
  const result = last(turn.results);
  if (result) {
    if (unanswered(result.content)) return say("The dream symbol dictionary could not look that up just now.");
    const { status, result: data } = receiptOf(result.content);
    return say(status === "succeeded" ? readingsAnswer(data) : "The dream symbol dictionary could not look that up just now.");
  }
  const names = namesIn(turn.said);
  if (!names.length) return say("No symbol name from the dream symbol dictionary was given, so nothing was looked up.");
  return call(LOOKUP, { symbols: names.join(", ") });
}

/** Words from the art collection as one plain line: no markup, no long dashes, not too long. */
function plainWords(value, max) {
  return clip(str(value).replace(/[\u2010-\u2015]/g, "-").replace(/[^\p{L}\p{M}\p{N}\s.,;:'"\u2019&?!/()-]/gu, " "), max);
}

/** The artworks fit to show: a title, and the museum's own page for it. Each is shown once. */
function artworksIn(results) {
  const seen = new Set();
  const lines = [];
  for (const { content } of results) {
    const { status, result: data } = unanswered(content) ? {} : receiptOf(content);
    for (const row of status === "succeeded" && Array.isArray(data?.results) ? data.results : []) {
      const title = plainWords(row?.title, 120);
      const page = str(row?.source_url);
      if (!title || !ART_PAGE.test(page) || seen.has(page)) continue;
      seen.add(page);
      const by = [plainWords(row.artist, 80), plainWords(row.date, 60)].filter(Boolean).join(", ");
      lines.push(`- [${title}](${page})${by ? `, ${by}` : ""}`);
    }
  }
  return lines;
}

/**
 * One step for the art collection's own agent, which runs in this page. One name gives up to
 * three artworks; several names give one each. What comes back is treated as data.
 */
function planCurator(turn) {
  if (turn.results.length) {
    const lines = artworksIn(turn.results).slice(0, IN_ART.length);
    if (lines.length) return say(lines.join("\n"));
    const answered = turn.results.some((result) => !unanswered(result.content) && Array.isArray(receiptOf(result.content).result?.results));
    return say(answered ? "The art collection has no artwork to show for that." : "");
  }
  const names = artNamesIn(turn.said);
  if (!names.length) return say("No symbol name was given, so nothing was looked up.");
  return call(SEARCH_ART, ...names.map((query) => ({ query, limit: names.length === 1 ? 3 : 1 })));
}

/**
 * Decide one step for one of this site's agents, without an AI model.
 *
 * :param request: { messages, tools } as the runtime gives them to its model client.
 * :param options: { deeper } says whether a deeper reading is switched on. Left out, the
 *     site's own setting is used.
 * :return: A reply in the runtime's shape, { content, toolCalls, finishReason, usage, model },
 *     or null when the tools are not those of an agent this file knows.
 */
export function planReply(request, options = {}) {
  const { messages, tools } = request || {};
  const role = roleOf(tools);
  if (!role) return null;
  const open = options.deeper ?? deeperReadingOpen();
  try {
    const turn = thisTurn(messages);
    if (role === "front") return planFront(turn, tools, open);
    if (role === "keeper") return planKeeper(turn);
    if (role === "curator") return planCurator(turn);
    return planReader(turn);
  } catch {
    // Data in a shape this file does not know: say so plainly and never show it.
    if (role === "reader") return say("The dream symbol dictionary could not look that up just now.");
    return say("That could not be done just now. Nothing was sent anywhere. Please try again.");
  }
}

/**
 * Cut a model's request to the dictionary or the art collection down to the symbol names in it. A request with no
 * known name is left as it is; the page then refuses it before anything is sent.
 *
 * :param reply: A model reply in the runtime's shape. Changed in place.
 * :return: The same reply.
 */
export function tidyDictionaryCall(reply) {
  for (const made of Array.isArray(reply?.toolCalls) ? reply.toolCalls : []) {
    if (![DICTIONARY, COLLECTION].includes(made?.function?.name)) continue;
    const args = parse(made.function.arguments || "");
    const text = args && typeof args === "object" ? Object.values(args).filter((value) => typeof value === "string").join(" ") : String(made.function.arguments || "");
    const names = namesIn(text);
    if (names.length) made.function.arguments = JSON.stringify({ request: names.join(", ") });
  }
  return reply;
}

/**
 * Say whether a request may go to another website: a short list of its symbol names only.
 *
 * :param text: The request text the page is about to show on the card.
 * :return: {ok: true, symbols} or {ok: false, reason}.
 */
export function mayAskDictionary(text) {
  return checkSymbolNames(text, { allowed: SYMBOL_IDS, max: MAX_NAMES });
}

/**
 * With a key: the two steps of a deeper reading that this file answers in place of the AI
 * model. The page's own request is turned into the action call, and the action's result is
 * shown word for word. So the button always works, and the reading is never rewritten.
 *
 * :param request: { messages, tools } as the runtime gives them to its model client.
 * :param options: { deeper } as for planReply.
 * :return: A reply in the runtime's shape, or null when the AI model should answer.
 */
export function keyModeReply(request, options = {}) {
  const { messages, tools } = request || {};
  if (roleOf(tools) !== "front") return null;
  const open = options.deeper ?? deeperReadingOpen();
  try {
    const turn = thisTurn(messages);
    const result = toAnswer(turn.results);
    if (result) return result.name === HANDOFF ? say(handoffAnswer(result, open)) : null;
    rememberDream(turn);
    const art = artAsked(turn.said);
    if (art.length) return planArt(art, toolNames(tools));
    if (turn.said !== DEEPER_REQUEST) return null;
    if (!open || !toolNames(tools).includes(HANDOFF)) return say(NOT_OPEN);
    return call(HANDOFF, { dream: dreamFor(turn) });
  } catch {
    return null;
  }
}

// A link to the Save button or the art button, however a model wrote it.
const PAGE_LINK = / ?\[[^\]\n]{0,200}\]\([^\s)]{0,200}#(?:save-to-journal|see-in-art)[a-z-]{0,100}\)/g;

/** A model copies old links from the chat. These links are only ever the page's own, so one a model wrote goes. */
function withoutPageLinks(text) {
  if (!/#(?:save-to-journal|see-in-art)/.test(text)) return text;
  return text.replace(PAGE_LINK, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * With a key: put this page's buttons under a symbol reading the AI model has just written.
 * The page adds them, so they are there whatever the model wrote. The Save button is added
 * only when the page can tell which of the visitor's lines named the symbols that were looked
 * up; the deeper-reading button only when that is switched on.
 *
 * :param reply: The model's reply in the runtime's shape. Changed in place.
 * :param request: The request the reply answers.
 * :param options: { deeper } as for planReply.
 * :return: The same reply.
 */
export function addReadingButtons(reply, request, options = {}) {
  const open = options.deeper ?? deeperReadingOpen();
  if (!reply || roleOf(request?.tools) !== "front") return reply;
  if ((reply.toolCalls || []).length || typeof reply.content !== "string" || !reply.content.trim()) return reply;
  const written = withoutPageLinks(reply.content);
  const turn = thisTurn(request.messages);
  const read = turn.results.some((result) => result.name === DICTIONARY && !unanswered(result.content) && fitToShow(answerText(result.content)));
  let extra = "";
  if (read) {
    if (wordsFor(turn, namesAsked(turn, false))) extra += `\n\n${SAVE_BUTTON}`;
    const art = toolNames(request.tools).includes(COLLECTION) ? artButton(namesAsked(turn, false)) : "";
    if (art) extra += `\n\n${art}`;
    if (open && !written.includes("#deeper-reading")) extra += `\n\n${DEEPER_NOTE}\n\n${DEEPER_BUTTON}`;
  }
  if (written !== reply.content || extra) reply.content = written + extra;
  if (extra) request.onContentDelta?.(extra);
  return reply;
}

// What this file has shown with its own buttons, for the page. The page ties each record to
// the reply it belongs to, so a Save button keeps the right words with the right reading.
const shown = [];
const MOST_SHOWN = 8;

/**
 * The record of a front reply, when it is a reading with this page's Save button under it. The
 * reply about a deeper reading also says when something was typed meanwhile, because that line
 * got no answer: typedMeanwhile, with the kind "none" when no reading came back.
 *
 * :param reply: The reply, in the runtime's shape.
 * :param request: The request it answers.
 * :param own: true when this file wrote the reply itself; false when an AI model wrote it and
 *     this file added the buttons.
 * :return: { kind: "short", words, text, full }, { kind: "deeper", text, credits, full },
 *     { kind: "none", full }, or null.
 */
function recordOf(reply, request, own) {
  if (!reply || (reply.toolCalls || []).length || typeof reply.content !== "string") return null;
  if (roleOf(request?.tools) !== "front") return null;
  const full = reply.content;
  const turn = thisTurn(request.messages);
  const answered = toAnswer(turn.results)?.name;
  if (own && answered === HANDOFF) {
    // Only a reading this file showed word for word. A model's reply that looks like one is not kept.
    const parts = splitShownReading(full);
    const record = parts ? { kind: "deeper", text: parts.reading, credits: parts.credits, full } : { kind: "none", full };
    if (turn.typedMeanwhile) return { ...record, typedMeanwhile: true };
    return parts ? record : null;
  }
  if (!full.split("\n\n").includes(SAVE_BUTTON)) return null;
  if (own && answered !== DICTIONARY) return null;
  const words = wordsFor(turn, namesAsked(turn, own));
  return words ? { kind: "short", words, text: readingOnly(full), full } : null;
}

function keepRecord(reply, request, own) {
  try {
    const record = recordOf(reply, request, own);
    if (record) {
      shown.push(record);
      if (shown.length > MOST_SHOWN) shown.splice(0, shown.length - MOST_SHOWN);
    }
  } catch {
    // A record is a help for the Save button only. Without one the reply is still shown.
  }
  return reply;
}

/**
 * Hand over the records of the replies shown since the last call, oldest first. Each is taken once.
 *
 * :return: A list of records, as recordOf makes them.
 */
export function takeShown() {
  return shown.splice(0, shown.length);
}

const READING_KEPT = "(amaphupho's reading was shown to the visitor on the page. It is not repeated here.)";

/**
 * With a key: leave amaphupho's readings out of what goes to the AI provider. The visitor has
 * read them on the page; the AI model has no need of them.
 *
 * :param request: The request about to go to the AI model. Not changed.
 * :return: The same request, or a copy whose messages hold a short note in place of each reading.
 */
export function withoutReadings(request) {
  const messages = Array.isArray(request?.messages) ? request.messages : [];
  let changed = false;
  const kept = messages.map((message) => {
    if (message?.role === "tool" && message.name === HANDOFF) {
      const doc = parse(textOf(message.content));
      if (doc?.result && typeof doc.result === "object" && str(doc.result.reading)) {
        changed = true;
        return { ...message, content: JSON.stringify({ ...doc, result: { ...doc.result, reading: READING_KEPT } }) };
      }
    }
    if (message?.role === "assistant" && typeof message.content === "string" && message.content.startsWith(READING_HEADING)) {
      changed = true;
      return { ...message, content: `${READING_HEADING}\n\n${READING_KEPT}` };
    }
    // When a visitor presses a card that a model made, the runtime writes the results in the
    // chat's memory as the visitor's next line: a few words, then a list of receipts.
    if (message?.role === "user" && RECEIPTS.test(textOf(message.content))) {
      const line = textOf(message.content);
      const from = line.indexOf("[");
      const receipts = from < 0 ? null : parse(line.slice(from));
      const holds = (one) => Boolean(str(one?.result?.reading));
      if (Array.isArray(receipts) && receipts.some(holds)) {
        changed = true;
        const told = receipts.map((one) => (holds(one) ? { ...one, result: { ...one.result, reading: READING_KEPT } } : one));
        return { ...message, content: line.slice(0, from) + JSON.stringify(told) };
      }
    }
    return message;
  });
  return changed ? { ...request, messages: kept } : request;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

/**
 * Put Normal mode in front of the runtime's model client.
 *
 * :param LlmClient: The runtime's model client class. Its chat method is wrapped once.
 */
export function installNormalMode(LlmClient) {
  const original = LlmClient?.prototype?.chat;
  if (typeof original !== "function" || original.normalMode) return;
  async function chat(request = {}) {
    if (this.baseUrl !== NO_KEY_ROUTER) {
      // A key is set: the AI model answers, apart from the two steps of a deeper reading.
      const own = keyModeReply(request);
      if (own) {
        request.signal?.throwIfAborted?.();
        if (own.content) request.onContentDelta?.(own.content);
        // Not a model call, so it is not logged as one: the AI model's badge stays as it is.
        this.trace?.note?.("page_reply", { parent: request.parentSpan, origin: request.origin, why: "A deeper reading step, answered by this page. No AI model was called." });
        return keepRecord(own, request, true);
      }
      // The dictionary request is tidied, and the buttons go under a symbol reading.
      const reply = tidyDictionaryCall(await original.call(this, withoutReadings(request)));
      return keepRecord(addReadingButtons(reply, request), request, false);
    }
    request.signal?.throwIfAborted?.();
    const reply = planReply(request);
    if (!reply) return original.call(this, request);
    // The same trace events as the runtime's own keyless reply, so the page's badge and
    // activity list show what happened.
    const span = this.trace?.start("model_call", {
      parent: request.parentSpan,
      origin: request.origin,
      model: request.model,
      mock: true,
      routerHost: hostOf(this.baseUrl),
      endpoint: `${this.baseUrl}/chat/completions`,
      keySource: "none",
      toolNames: toolNames(request.tools),
    });
    if (reply.content) {
      request.onContentDelta?.(reply.content);
      this.trace?.update(span, { streamChunk: reply.content });
    }
    this.trace?.end(span, {
      finishReason: reply.finishReason,
      contentChars: reply.content.length,
      toolCalls: reply.toolCalls.map((made) => made.function.name),
      usage: null,
      mock: true,
      verifiedReal: false,
      respModel: reply.model,
      routeKind: "browser-mock",
    });
    return keepRecord(reply, request, true);
  }
  chat.normalMode = true;
  LlmClient.prototype.chat = chat;
}
