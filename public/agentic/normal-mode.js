// SPDX-License-Identifier: Apache-2.0
// Normal mode: the replies this page gives when no AI key is set.
//
// Without a key, the starter kit's runtime answers with a demo that calls every tool once
// and hands the visitor's whole message to each. This file takes its place for this site's
// agents. It reads the visitor's last message, picks at most one tool, gives the dream
// symbol dictionary symbol names only, and writes a plain reply. No AI model is used.
//
// With a key the AI model writes the replies. One thing still happens here: a request to
// the dictionary is cut down to the symbol names in it before anything leaves the page.
//
// The runtime files are not changed. installNormalMode wraps one method of its model client.

import { DEEPER_READING_URL, SYMBOL_IDS, SYMBOL_WORDS, extractSymbols } from "./site-actions.js";
import { checkSymbolNames } from "./symbol-names-gate/symbol-names-gate.js";

export const KEEPER = "journal_keeper";
export const DICTIONARY = "dream_symbol_lexicon";
export const HANDOFF = "website_ask_amaphupho_for_deeper_reading";
export const LIST = "website_list_journal_entries";
export const SAVE = "website_save_journal_note";
export const PATTERNS = "website_dream_patterns";
export const LOOKUP = "website_lookup_symbols";

/** The address the runtime gives its model client when no key is set. */
export const NO_KEY_ROUTER = "browser://mock";
const MODEL = "neuro-san-mock-browser";
export const MAX_NAMES = 8;

// What the assistant asks the journal keeper for. The keeper reads these, not the chat.
const ASK_LIST = "List the notes in the journal.";
const ASK_PATTERNS = "Count the symbols that come back in the journal.";
const ASK_SAVE = "Save this note, using these exact words: ";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const DEEPER = /\bdeeper\b[^.?!]*\b(?:reading|meaning|interpretation|look|insight)\b|^\s*(?:please\s+)?(?:let'?s\s+)?(?:go|dig) deeper[\s.!?]*$|\b(?:full|fuller|complete|proper)\s+(?:reading|interpretation)\b|\b(?:continue|carry on|go|take me|open)\b[^.?!]*\bamaphupho\b/i;
const SAVE_ASK = /^\s*(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:please\s+)?(?:save|keep|store|note|write down)\b|^\s*(?:please\s+)?remember\s+(?:this|that|it)\b|\b(?:save|keep|add|put|store|write)\s+(?:this|that|it|these words|the dream|my dream|a note)\b[^.?!]*\b(?:journal|notes?)\b|\bsave (?:this|that|it)\b/i;
const SAVE_LEAD = /^\s*(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:please\s+)?(?:save|keep|store|remember|note|write down|add|put)\b(?:\s+(?:this|that|it|these words|a note|the note|my dream|the dream|this dream|this note))?(?:\s+(?:down\s+)?(?:in|to|into)\s+(?:my\s+|the\s+)?(?:private\s+)?(?:dream\s+)?(?:journal|notes))?\s*(?:that\b|[:,-])?\s*/i;
const NOTHING_TO_KEEP = /^(?:please|thanks|thank you|for me|now|too)?[\s.!?]*$/i;
const PATTERNS_ASK = /\b(?:which|what)\s+symbols?\b[^.?!]*\b(?:come|comes|keep|keeps|return|returns|repeat|repeats|recur|recurs)\b|\bsymbols?\s+(?:that\s+)?(?:come|comes|keep|keeps)\s+(?:back|coming|returning)\b|\b(?:dream|journal|symbol)\s+patterns?\b|\bpatterns?\s+in\s+my\s+(?:journal|dreams|notes)\b|\bany\s+patterns\b|\bcount\s+(?:the\s+|my\s+)?symbols\b|\bmost\s+often\b/i;
const LIST_ASK = /\bwhat\s+(?:have|did)\s+i\s+(?:written|write|saved|save|noted|note)\b|\b(?:show|list|read|open|see)\b[^.?!]*\b(?:journal|notes|entries)\b|\bwhat(?:'s|\s+is)\s+in\s+my\s+(?:journal|notes)\b|^\s*(?:my\s+)?(?:journal|notes|entries)[\s.!?]*$/i;
const GREETING = /^\s*(?:hi|hello|hey|sawubona|dumela|molo|good\s+(?:morning|afternoon|evening)|help|what can you do|how does this work)\b[^.?!]*[\s.!?]*$/i;
const RECEIPTS = /^Browser action receipts/;

function toolNames(tools) {
  return (tools || []).map((tool) => tool?.function?.name).filter(Boolean);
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
  return null;
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part === "string" ? part : part?.text || "")).join(" ");
  return "";
}

/** A visitor message without the form data the runtime may add after it. */
function spoken(content) {
  return textOf(content).split("\n\nCRUSE interaction:")[0].trim();
}

/** Split the messages into what the visitor last said and what has happened since. */
function thisTurn(messages) {
  const list = Array.isArray(messages) ? messages : [];
  let at = -1;
  list.forEach((message, index) => {
    if (message?.role === "user") at = index;
  });
  const after = list.slice(at + 1);
  return {
    said: at >= 0 ? spoken(list[at].content) : "",
    results: after.filter((message) => message?.role === "tool"),
    calls: after.filter((message) => message?.role === "assistant").flatMap((message) => message.tool_calls || []),
    earlier: list.slice(0, Math.max(at, 0)).filter((message) => message?.role === "user").map((message) => spoken(message.content)),
  };
}

let callCount = 0;

function call(name, args) {
  callCount += 1;
  return {
    content: "",
    toolCalls: [{ id: `call_${name}_${callCount}`, type: "function", function: { name, arguments: JSON.stringify(args) } }],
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
  const doc = parse(content);
  if (doc && typeof doc === "object" && typeof doc.text === "string") return doc.text.trim();
  return doc === null ? String(content || "").trim() : "";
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
  return flat.length > max ? `${flat.slice(0, max - 3).trimEnd()}...` : flat;
}

function joinWords(words) {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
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

/** True when the visitor typed only symbol names, not a sentence. */
function onlyNames(text) {
  const words = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  return words.every((word) => word === "and" || SYMBOL_WORDS.includes(word));
}

function wantsDeeper(text) {
  return DEEPER.test(text);
}

function wantsSave(text) {
  return SAVE_ASK.test(text);
}

function isRequest(text) {
  return wantsDeeper(text) || wantsSave(text) || PATTERNS_ASK.test(text) || LIST_ASK.test(text) || GREETING.test(text);
}

/**
 * The words the visitor asked to keep: what follows "save this:", or, for a bare "save it",
 * the last thing they told the assistant.
 */
function wordsToKeep(said, earlier) {
  const rest = said.replace(SAVE_LEAD, "").trim();
  if (!NOTHING_TO_KEEP.test(rest)) return rest;
  for (const before of [...earlier].reverse()) {
    if (before && !RECEIPTS.test(before) && !isRequest(before)) return before;
  }
  return "";
}

function help(greeting) {
  const names = joinWords(SYMBOL_IDS.map((name) => `**${name}**`));
  const can = "You can also ask what is in your journal, ask me to save a note, or ask for a deeper reading on amaphupho.co.za.";
  if (greeting) {
    return `Hello. I am the amaphupho dream assistant. Tell me a dream, or a few symbols, and I will ask the dream symbol dictionary about the ones it knows: ${names}.\n\n${can}`;
  }
  return `I can give a short reading for these symbols: ${names}.\n\nI did not find one of them in what you wrote, so nothing was sent anywhere. Tell me a dream or a few symbols that include one of them.\n\n${can}`;
}

function dictionaryAnswer(turn, result) {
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
  const text = /^\(mock/.test(given) ? "" : given;
  if (!text) {
    return none === "skipped"
      ? "The dream symbol dictionary was not asked this time, so there is no reading yet. Please try again in a moment."
      : "The dream symbol dictionary could not be reached just now, so there is no reading yet. Please try again in a moment.";
  }
  const stayed = onlyNames(turn.said) ? "" : " The rest of what you wrote stayed in this browser.";
  const next = onlyNames(turn.said)
    ? "Ask for **a deeper reading** to carry on at amaphupho.co.za."
    : "Say **save it** to keep your words in your private journal here, or ask for **a deeper reading** to carry on at amaphupho.co.za.";
  return [
    `Here is what the dream symbol dictionary says about ${joinWords(names.map((name) => `**${name}**`))}.`,
    text,
    `Only the ${names.length === 1 ? "name" : "names"} ${listed} ${names.length === 1 ? "was" : "were"} given to the dictionary, after you agreed.${stayed}`,
    `These are short notes to reflect on, not predictions. ${next}`,
  ].join("\n\n");
}

function keeperRelay(result) {
  const none = unanswered(result.content);
  const text = none ? "" : answerText(result.content);
  return text || "The journal could not be read just now. Nothing was sent anywhere. Please try again.";
}

function handoffAnswer(result) {
  if (unanswered(result.content)) {
    return `The deeper reading could not be opened just now. Nothing was sent. You can also open [amaphupho.co.za](${DEEPER_READING_URL}) yourself.`;
  }
  const { status } = receiptOf(result.content);
  if (status === "succeeded") {
    return "amaphupho.co.za is opening in a new tab. Nothing from this page was sent with it: not your dream, not your journal, not this chat. You sign in on amaphupho.co.za and tell your dream there.";
  }
  if (status === "cancelled") {
    return "No problem. Nothing was opened and nothing was sent. You can ask for a deeper reading whenever you like.";
  }
  return `The deeper reading could not be opened just now. Nothing was sent. You can also open [amaphupho.co.za](${DEEPER_READING_URL}) yourself.`;
}

function planFront(turn, tools) {
  const offered = toolNames(tools);
  const result = turn.results.at(-1);
  if (result) {
    if (result.name === DICTIONARY) return say(dictionaryAnswer(turn, result));
    if (result.name === HANDOFF) return say(handoffAnswer(result));
    return say(keeperRelay(result));
  }
  const said = turn.said;
  if (wantsDeeper(said) && offered.includes(HANDOFF)) {
    return call(HANDOFF, { visitorWords: clip(said, 200) });
  }
  if (wantsSave(said)) {
    const words = wordsToKeep(said, turn.earlier);
    if (!words) return say("Tell me the words you would like to keep. For example: **save this: I dreamed of a river beside the house.**");
    return call(KEEPER, { request: `${ASK_SAVE}${words}` });
  }
  if (PATTERNS_ASK.test(said)) return call(KEEPER, { request: ASK_PATTERNS });
  if (LIST_ASK.test(said)) return call(KEEPER, { request: ASK_LIST });
  const names = namesIn(said);
  if (names.length && offered.includes(DICTIONARY)) return call(DICTIONARY, { request: names.join(", ") });
  return say(help(GREETING.test(said) || !said));
}

function listAnswer(data) {
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  if (!entries.length) return "Your journal is empty. Nothing has been saved in this browser yet.";
  const examples = entries.filter((entry) => entry.example).length;
  const lines = entries.map((entry) => {
    const symbols = entry.symbols?.length ? ` Symbols: ${entry.symbols.join(", ")}.` : "";
    const words = clip(entry.excerpt, 160);
    const sentence = /[.!?]$/.test(words) ? words : `${words}.`;
    // A note saved from the chat is titled with its own first words: do not say them twice.
    const title = clip(entry.title, 80);
    const own = words.toLowerCase().startsWith(title.replace(/\.{3}$/, "").toLowerCase());
    const head = own ? `**${day(entry.date)}**` : `**${title}**${entry.example ? " (example note)" : ""}, ${day(entry.date)}`;
    return `- ${head}: ${sentence}${symbols}`;
  });
  const note = examples === entries.length
    ? `${examples === 1 ? "This is an example note" : "These are example notes"} that came with the page. Your own notes will show here once you save one.`
    : examples
      ? `${plural(examples, "of these is an example note", "of these are example notes")} that came with the page.`
      : "";
  return [`Your private journal has ${plural(entries.length, "note", "notes")}. They are kept in this browser only.`, lines.join("\n"), note].filter(Boolean).join("\n\n");
}

function patternsAnswer(data) {
  const rows = (Array.isArray(data?.patterns) ? data.patterns : []).filter((row) => row?.name).sort((a, b) => b.count - a.count);
  if (!rows.length) return "No symbols have been counted in your journal yet. Save a note that names one and it will show here.";
  const lines = rows.map((row) => `- **${row.name}**: ${plural(row.count, "note", "notes")}`);
  const examples = Number(data?.exampleNotes) || 0;
  const note = examples ? `This count includes the ${plural(examples, "example note", "example notes")} that came with the page.` : "";
  return ["Symbols in your journal, most often first:", lines.join("\n"), note].filter(Boolean).join("\n\n");
}

function saveAnswer(data) {
  if (!data?.ok) return `${data?.reason || "The note could not be saved."} Nothing was saved.`;
  const symbols = data.entry?.symbols?.length ? ` Symbols noticed: ${data.entry.symbols.join(", ")}.` : "";
  const where = data.where === "this browser only"
    ? "Saved in your private journal, in this browser only."
    : "Kept in your private journal for this tab only, until you close it, because this browser has no storage for this page.";
  return `${where}${symbols} Nothing was sent anywhere.`;
}

/** A short title from the note's own first words. */
function titleFor(words) {
  const flat = String(words || "").replace(/\s+/g, " ").trim();
  if (flat.length <= 40) return flat.replace(/[.!?]+$/, "");
  return `${flat.slice(0, 40).replace(/\s+\S*$/, "")}...`;
}

function planKeeper(turn) {
  const result = turn.results.at(-1);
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
    return call(SAVE, { dreamText: words, title: titleFor(words) });
  }
  if (PATTERNS_ASK.test(asked) || asked === ASK_PATTERNS) return call(PATTERNS, {});
  return call(LIST, {});
}

function readingsAnswer(data) {
  const readings = Array.isArray(data?.readings) ? data.readings : [];
  if (!data?.ok || !readings.length) return "The dream symbol dictionary has no reading for that name.";
  const lines = readings.map((row) => {
    const names = row.names ? ` (${Object.entries(row.names).map(([language, word]) => `${language}: ${word}`).join("; ")})` : "";
    const page = /https:\/\/www\.amaphupho\.co\.za\/dream-meaning\/[a-z-]+/.exec(String(row.curatedReading || ""));
    const more = page ? ` [More on this symbol](${page[0]})` : "";
    return `- **${row.symbol}**${names}: ${row.reading}${more}`;
  });
  const source = data.attributionUrl ? `Source: [${data.attribution || "amaphupho dream symbol dictionary"}](${data.attributionUrl})` : `Source: ${data.attribution || "amaphupho dream symbol dictionary"}`;
  return `${lines.join("\n")}\n\n${source}`;
}

function planReader(turn) {
  const result = turn.results.at(-1);
  if (result) {
    if (unanswered(result.content)) return say("The dream symbol dictionary could not look that up just now.");
    const { status, result: data } = receiptOf(result.content);
    return say(status === "succeeded" ? readingsAnswer(data) : "The dream symbol dictionary could not look that up just now.");
  }
  const names = namesIn(turn.said);
  if (!names.length) return say("No symbol name from the dream symbol dictionary was given, so nothing was looked up.");
  return call(LOOKUP, { symbols: names.join(", ") });
}

/**
 * Decide one step for one of this site's agents, without an AI model.
 *
 * :param request: { messages, tools } as the runtime gives them to its model client.
 * :return: A reply in the runtime's shape, { content, toolCalls, finishReason, usage, model },
 *     or null when the tools are not those of an agent this file knows.
 */
export function planReply({ messages, tools } = {}) {
  const role = roleOf(tools);
  if (!role) return null;
  const turn = thisTurn(messages);
  if (role === "front") return planFront(turn, tools);
  if (role === "keeper") return planKeeper(turn);
  return planReader(turn);
}

/**
 * Cut a model's request to the dictionary down to the symbol names in it. A request with no
 * known name is left as it is; the page then refuses it before anything is sent.
 *
 * :param reply: A model reply in the runtime's shape. Changed in place.
 * :return: The same reply.
 */
export function tidyDictionaryCall(reply) {
  for (const made of reply?.toolCalls || []) {
    if (made?.function?.name !== DICTIONARY) continue;
    const args = parse(made.function.arguments || "");
    const text = args && typeof args === "object" ? Object.values(args).filter((value) => typeof value === "string").join(" ") : String(made.function.arguments || "");
    const names = namesIn(text);
    if (names.length) made.function.arguments = JSON.stringify({ request: names.join(", ") });
  }
  return reply;
}

/**
 * Say whether a request may go to the dictionary: a short list of its symbol names only.
 *
 * :param text: The request text the page is about to show on the card.
 * :return: {ok: true, symbols} or {ok: false, reason}.
 */
export function mayAskDictionary(text) {
  return checkSymbolNames(text, { allowed: SYMBOL_IDS, max: MAX_NAMES });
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
      // A key is set: the AI model answers. Only the dictionary request is tidied.
      return tidyDictionaryCall(await original.call(this, request));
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
    return reply;
  }
  chat.normalMode = true;
  LlmClient.prototype.chat = chat;
}
