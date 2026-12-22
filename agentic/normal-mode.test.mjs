// SPDX-License-Identifier: Apache-2.0
// Normal mode, run the way the runtime runs an agent: ask for a step, run the tool it
// picks, hand the result back, until it answers. No runtime and no browser are needed.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEEPER_BUTTON,
  DEEPER_NOTE,
  DICTIONARY,
  HANDOFF,
  KEEPER,
  LIST,
  LOOKUP,
  PATTERNS,
  SAVE,
  installNormalMode,
  mayAskDictionary,
  namesIn,
  planReply,
  roleOf,
  tidyDictionaryCall,
} from "../public/agentic/normal-mode.js";
import {
  SYMBOL_IDS,
  deeperReadingReceipt,
  dreamPatterns,
  listJournal,
  resetJournalForTests,
  saveJournalNote,
} from "../public/agentic/site-actions.js";
import { LEXICON } from "../agentic-peers/dream-symbol-lexicon/lexicon-data.js";
import { lookupSymbols } from "../agentic-peers/dream-symbol-lexicon/lexicon.js";

const here = path.dirname(new URL(import.meta.url).pathname);
const BUG_SENTENCE = "dream about a river shaped like a snake";

const tool = (name) => ({ type: "function", function: { name, description: "", parameters: { type: "object", properties: {} } } });
const FRONT = [tool(KEEPER), tool(HANDOFF), tool(DICTIONARY), tool("render_cruse")];
const KEEPER_TOOLS = [tool(LIST), tool(SAVE), tool(PATTERNS), tool("render_cruse")];
const READER = [tool(LOOKUP), tool("render_cruse")];

/** A page action's result, wrapped the way the runtime wraps it. */
const receipt = (action, result) => JSON.stringify({ action, requestId: "test:0", status: "succeeded", result });
/** An agent's answer, wrapped the way the runtime wraps it. */
const envelope = (text) => JSON.stringify({ cruse: 1, text, presentation: null, source: {} });

/**
 * Run one agent to its answer, as the runtime's loop does.
 *
 * :param tools: The tools the agent is offered.
 * :param said: The message it is given.
 * :param runTool: (name, args) => the tool result's content, a string.
 * :param history: Earlier messages, for the front agent.
 * :return: { answer, calls }: the final text and every tool call made, in order.
 */
function runAgent(tools, said, runTool, history = []) {
  const messages = [{ role: "system", content: "rules" }, ...history, { role: "user", content: said }];
  const calls = [];
  for (let step = 0; step < 8; step += 1) {
    const reply = planReply({ messages, tools });
    assert.ok(reply, "an agent of this site always gets a plan");
    assert.equal(Array.isArray(reply.toolCalls), true);
    if (reply.toolCalls.length === 0) {
      assert.equal(reply.finishReason, "stop");
      return { answer: reply.content, calls };
    }
    assert.equal(reply.finishReason, "tool_calls");
    messages.push({ role: "assistant", content: null, tool_calls: reply.toolCalls });
    for (const made of reply.toolCalls) {
      assert.equal(made.type, "function");
      assert.equal(typeof made.function.arguments, "string");
      const args = JSON.parse(made.function.arguments);
      calls.push({ id: made.id, name: made.function.name, args });
      messages.push({ role: "tool", tool_call_id: made.id, name: made.function.name, content: runTool(made.function.name, args) });
    }
  }
  throw new Error("the agent never answered");
}

function runReader(request) {
  return runAgent(READER, request, (name, args) => {
    assert.equal(name, LOOKUP);
    return receipt("lookup_symbols", lookupSymbols(args.symbols));
  });
}

function runKeeper(request) {
  return runAgent(KEEPER_TOOLS, request, (name, args) => {
    if (name === LIST) return receipt("list_journal_entries", listJournal(args));
    if (name === SAVE) return receipt("save_journal_note", saveJournalNote(args));
    if (name === PATTERNS) return receipt("dream_patterns", dreamPatterns());
    throw new Error(`the keeper called ${name}`);
  });
}

/** The whole page: the front agent, with the keeper and the dictionary behind it. */
function runPage(said, { history = [], consent = "allow", confirm = true } = {}) {
  const seen = { dictionary: [], keeper: [], handoff: [], inner: [] };
  const run = runAgent(FRONT, said, (name, args) => {
    if (name === DICTIONARY) {
      seen.dictionary.push(args.request);
      if (consent === "decline") return "The user declined to contact agentic-dictionary.amaphupho.co.za. Proceed without it and note that to the user.";
      const reader = runReader(args.request);
      seen.inner.push(...reader.calls);
      return envelope(reader.answer);
    }
    if (name === KEEPER) {
      seen.keeper.push(args.request);
      const keeper = runKeeper(args.request);
      seen.inner.push(...keeper.calls);
      return envelope(keeper.answer);
    }
    if (name === HANDOFF) {
      seen.handoff.push(args);
      return confirm
        ? receipt("ask_amaphupho_for_deeper_reading", deeperReadingReceipt())
        : JSON.stringify({ action: "ask_amaphupho_for_deeper_reading", status: "cancelled", message: "Customer declined; nothing was submitted." });
    }
    throw new Error(`the assistant called ${name}`);
  }, history);
  return { ...run, seen };
}

function assertPlain(answer) {
  assert.equal(typeof answer, "string");
  assert.notEqual(answer.trim(), "");
  for (const bad of ["{", "}", "(mock", "Error from tool", "lexicon", "Lexicon", "Amaphupho", "limited mode", "undefined", "null", "[object"]) {
    assert.equal(answer.includes(bad), false, `the reply holds ${bad}: ${answer}`);
  }
  assert.doesNotMatch(answer, /[\u2013\u2014]/);
}

test("each agent is told apart by its tools", () => {
  assert.equal(roleOf(FRONT), "front");
  assert.equal(roleOf(KEEPER_TOOLS), "keeper");
  assert.equal(roleOf(READER), "reader");
  assert.equal(roleOf([tool("something_else")]), null);
  assert.equal(planReply({ messages: [{ role: "user", content: "hello" }], tools: [tool("something_else")] }), null);
});

test("the sentence from the bug report gives the dictionary two names and nothing else", () => {
  resetJournalForTests();
  const page = runPage(BUG_SENTENCE);
  assert.deepEqual(page.seen.dictionary, ["river, snakes"]);
  assert.deepEqual(page.calls.map((made) => made.name), [DICTIONARY]);
  assert.deepEqual(page.seen.inner.map((made) => [made.name, made.args]), [[LOOKUP, { symbols: "river, snakes" }]]);
  assertPlain(page.answer);
  assert.match(page.answer, /\*\*river\*\*/);
  assert.match(page.answer, /\*\*snakes\*\*/);
  assert.match(page.answer, /Only the names river, snakes were given to the dictionary/);
  assert.match(page.answer, /stayed in this browser/);
  assert.match(page.answer, /dream symbol dictionary/);
  assert.match(page.answer, /\]\(http/);
  // The whole sentence never leaves the front agent.
  for (const made of [...page.calls, ...page.seen.inner]) {
    assert.equal(JSON.stringify(made.args).includes("shaped"), false);
  }
});

test("no step ever calls render_cruse, saves, or opens another site for a plain dream", () => {
  resetJournalForTests();
  const before = listJournal({}).entries.length;
  const page = runPage("Last night I walked with my grandmother to the river and we saw cattle in the water.");
  const names = [...page.calls, ...page.seen.inner].map((made) => made.name);
  assert.equal(names.includes("render_cruse"), false);
  assert.equal(names.includes(SAVE), false);
  assert.equal(names.includes(HANDOFF), false);
  assert.deepEqual(page.seen.dictionary, ["river, cattle, water"]);
  assert.equal(listJournal({}).entries.length, before);
  assertPlain(page.answer);
});

test("names alone get a reading, without the line about a sentence", () => {
  const page = runPage("snakes, water");
  assert.deepEqual(page.seen.dictionary, ["snakes, water"]);
  assertPlain(page.answer);
  assert.equal(page.answer.includes("stayed in this browser"), false);
  assert.equal(page.answer.includes("save it"), false);
});

test("a dream with no known symbol gets a kind reply and contacts nobody", () => {
  const page = runPage("I was flying over a city made of glass and could not land.");
  assert.deepEqual(page.calls, []);
  assertPlain(page.answer);
  for (const name of SYMBOL_IDS) assert.equal(page.answer.includes(name), true, name);
  assert.match(page.answer, /nothing was sent anywhere/);
  assertPlain(runPage("hello").answer);
  assert.deepEqual(runPage("hello").calls, []);
});

test("saying no on the card is told plainly, and nothing is looked up", () => {
  const page = runPage(BUG_SENTENCE, { consent: "decline" });
  assert.deepEqual(page.seen.inner, []);
  assertPlain(page.answer);
  assert.match(page.answer, /You said no, so nothing was sent/);
  assert.match(page.answer, /river, snakes/);
});

test("a dictionary that does not answer gets one plain sentence", () => {
  for (const content of ["", "Skipped amaphupho dream symbol dictionary: limit reached. Continue with available results and do not retry it.", "Error from tool 'dream_symbol_lexicon': Failed to fetch"]) {
    const run = runAgent(FRONT, "snakes", () => content);
    assertPlain(run.answer);
    assert.match(run.answer, /no reading yet/);
  }
});

test("the journal work goes to the journal keeper, never to the assistant's own tools", () => {
  resetJournalForTests();
  const listed = runPage("What have I written in my journal?");
  assert.deepEqual(listed.calls.map((made) => made.name), [KEEPER]);
  assert.deepEqual(listed.seen.inner.map((made) => made.name), [LIST]);
  assert.deepEqual(listed.seen.dictionary, []);
  assertPlain(listed.answer);
  assert.match(listed.answer, /3 notes/);
  assert.match(listed.answer, /example note/);
  assert.match(listed.answer, /2 March 2026/);

  const counted = runPage("Which symbols come back in my journal?");
  assert.deepEqual(counted.calls.map((made) => made.name), [KEEPER]);
  assert.deepEqual(counted.seen.inner.map((made) => made.name), [PATTERNS]);
  assertPlain(counted.answer);
  assert.match(counted.answer, /example notes/);
});

test("a note is saved only when the visitor asks, with their own words", () => {
  resetJournalForTests();
  const before = listJournal({}).entries.length;
  const saved = runPage("Save a note that I dreamed of a river beside the house.");
  assert.deepEqual(saved.calls.map((made) => made.name), [KEEPER]);
  assert.deepEqual(saved.seen.inner.map((made) => made.name), [SAVE]);
  assert.equal(saved.seen.inner[0].args.dreamText, "I dreamed of a river beside the house.");
  assert.deepEqual(saved.seen.dictionary, []);
  assert.deepEqual(saved.seen.handoff, []);
  assertPlain(saved.answer);
  assert.match(saved.answer, /Nothing was sent anywhere/);
  assert.match(saved.answer, /river, house/);
  const after = listJournal({}).entries;
  assert.equal(after.length, before + 1);
  assert.equal(after[0].excerpt, "I dreamed of a river beside the house.");
  assert.equal(after[0].example, undefined);

  const colon = runPage("save this: cattle stood in the yard");
  assert.equal(colon.seen.inner[0].args.dreamText, "cattle stood in the yard");
});

test("save it keeps the dream told just before, and asks when there is none", () => {
  resetJournalForTests();
  const history = [
    { role: "user", content: BUG_SENTENCE },
    { role: "assistant", content: "Here is what the dream symbol dictionary says." },
  ];
  const saved = runPage("save it", { history });
  assert.equal(saved.seen.inner[0].args.dreamText, BUG_SENTENCE);
  assertPlain(saved.answer);

  const nothing = runPage("save it");
  assert.deepEqual(nothing.calls, []);
  assertPlain(nothing.answer);
  assert.match(nothing.answer, /Tell me the words/);

  // An earlier request is not a dream to keep.
  const onlyRequests = runPage("save it", { history: [{ role: "user", content: "What have I written in my journal?" }] });
  assert.deepEqual(onlyRequests.calls, []);
});

test("the deeper reading is offered only when asked for, and saying no is fine", () => {
  for (const said of ["I would like a deeper reading.", "Can I get a full interpretation?", "Please continue on amaphupho.co.za", "a deeper meaning of my river dream please"]) {
    const page = runPage(said);
    assert.deepEqual(page.calls.map((made) => made.name), [HANDOFF], said);
    assert.deepEqual(Object.keys(page.calls[0].args), ["visitorWords"]);
    assert.equal(page.calls[0].args.visitorWords, said);
    assert.deepEqual(page.seen.dictionary, []);
    assertPlain(page.answer);
    assert.match(page.answer, /Nothing from this page was sent/);
  }
  const no = runPage("I would like a deeper reading.", { confirm: false });
  assertPlain(no.answer);
  assert.match(no.answer, /Nothing was opened and nothing was sent/);
  assert.match(no.answer, /The button is here whenever you like\.\n\n\[Get a deeper reading\]\(https:\/\/www\.amaphupho\.co\.za\/\)$/);
  const yes = runPage("I would like a deeper reading.");
  assert.match(yes.answer, /You sign up or sign in on amaphupho\.co\.za and tell your dream there\./);

  for (const said of [BUG_SENTENCE, "I was going deeper into the water with the cattle", "snakes, water", "What have I written in my journal?", "save this: a river", "hello"]) {
    const page = runPage(said);
    assert.equal(page.calls.some((made) => made.name === HANDOFF), false, said);
  }
  const long = runPage(`I would like a deeper reading. ${"word ".repeat(80)}`);
  assert.equal(long.calls[0].args.visitorWords.length <= 200, true);
});

test("a reading ends with one button for a deeper reading, and nothing offers it before a dream", () => {
  assert.equal(DEEPER_BUTTON, "[Get a deeper reading](https://www.amaphupho.co.za/)");
  assert.equal(DEEPER_NOTE, "For a deeper reading, carry on at amaphupho.co.za, where you sign up or sign in. Nothing from this page is sent with it.");
  const link = /\]\(https:\/\/www\.amaphupho\.co\.za\/\)/g;
  for (const said of [BUG_SENTENCE, "snakes, water", "Last night I walked with my grandmother to the river and we saw cattle in the water."]) {
    const page = runPage(said);
    // The note, then the button on a line of its own, as the last thing in the reply.
    assert.equal(page.answer.endsWith(`\n\n${DEEPER_NOTE}\n\n${DEEPER_BUTTON}`), true, said);
    assert.equal((page.answer.match(link) || []).length, 1, said);
    assertPlain(page.answer);
  }
  // No reading yet: no button. The page draws every link to that address as a button, so none may sit inside a sentence.
  for (const said of ["hello", "", "I dreamed about my grandmother's car", "What have I written in my journal?", "Which symbols come back in my journal?", "save this: a river beside the house"]) {
    assert.doesNotMatch(runPage(said).answer, /amaphupho\.co\.za|deeper reading/i, said);
  }
  const declined = runPage("snakes, water", { consent: "decline" });
  assert.doesNotMatch(declined.answer, link);
  for (const answer of [runPage("I would like a deeper reading.").answer, runPage("I would like a deeper reading.", { confirm: false }).answer]) {
    for (const found of answer.matchAll(/\[[^\]]*\]\(https:\/\/www\.amaphupho\.co\.za\/\)/g)) {
      assert.equal(found[0], DEEPER_BUTTON);
      assert.equal(answer.endsWith(`\n\n${DEEPER_BUTTON}`), true);
    }
  }
});

test("an agent answers in at most two steps and never repeats a tool", () => {
  resetJournalForTests();
  for (const said of [BUG_SENTENCE, "snakes", "What have I written?", "Which symbols come back?", "save this: a house", "I would like a deeper reading.", "hello", ""]) {
    const page = runPage(said);
    assert.equal(page.calls.length <= 1, true, said);
    assert.equal(new Set(page.calls.map((made) => made.id)).size, page.calls.length);
  }
});

test("the keeper and the reader hold up on their own", () => {
  resetJournalForTests();
  const reader = runReader("river, snakes");
  assertPlain(reader.answer);
  assert.match(reader.answer, /isiZulu: inyoka/);
  assert.match(reader.answer, /amaphupho dream symbol dictionary/);
  const lost = runReader("please tell me about my whole dream");
  assert.deepEqual(lost.calls, []);
  assertPlain(lost.answer);

  const failed = runAgent(KEEPER_TOOLS, "List the notes in the journal.", () => "Error from tool 'website_list_journal_entries': boom");
  assertPlain(failed.answer);
  const refused = runAgent(KEEPER_TOOLS, "Save this note, using these exact words: a river", () => receipt("save_journal_note", { ok: false, saved: false, reason: "This browser would not let the note be saved." }));
  assertPlain(refused.answer);
  assert.match(refused.answer, /Nothing was saved/);
});

test("every symbol this page knows is in the dictionary", () => {
  for (const name of SYMBOL_IDS) assert.ok(LEXICON[name], name);
  assert.deepEqual([...SYMBOL_IDS].sort(), Object.keys(LEXICON).sort());
  assert.deepEqual(namesIn(BUG_SENTENCE), ["river", "snakes"]);
  assert.deepEqual(namesIn("nothing here"), []);
});

test("with a key, a request to the dictionary is cut down to names, or refused", () => {
  const reply = (text) => ({ content: "", toolCalls: [{ id: "c1", type: "function", function: { name: DICTIONARY, arguments: JSON.stringify({ request: text }) } }] });
  const tidied = tidyDictionaryCall(reply("The visitor dreamed about a river shaped like a snake. What does it mean?"));
  assert.equal(tidied.toolCalls[0].function.arguments, JSON.stringify({ request: "river, snakes" }));
  const untouched = tidyDictionaryCall(reply("A dream about a lion in the city."));
  assert.equal(JSON.parse(untouched.toolCalls[0].function.arguments).request, "A dream about a lion in the city.");
  const other = { content: "", toolCalls: [{ id: "c2", type: "function", function: { name: KEEPER, arguments: JSON.stringify({ request: "a river" }) } }] };
  assert.equal(JSON.parse(tidyDictionaryCall(other).toolCalls[0].function.arguments).request, "a river");

  assert.equal(mayAskDictionary("river, snakes").ok, true);
  assert.equal(mayAskDictionary("A dream about a lion in the city.").ok, false);
  assert.equal(mayAskDictionary(BUG_SENTENCE).ok, false);
  assert.equal(mayAskDictionary("lion").ok, false);
});

test("the wrapper answers only without a key, and passes a key's calls through", async () => {
  const events = [];
  class FakeClient {
    constructor(baseUrl) {
      this.baseUrl = baseUrl;
      this.trace = {
        start: (kind, fields) => { events.push(["start", kind, fields]); return 7; },
        update: (span, fields) => events.push(["update", span, fields]),
        end: (span, fields) => events.push(["end", span, fields]),
      };
    }
    async chat(request) {
      return { content: "from the model", toolCalls: [{ id: "m1", type: "function", function: { name: DICTIONARY, arguments: JSON.stringify({ request: `${request.messages.at(-1).content}` }) } }], finishReason: "tool_calls", usage: null, model: "real" };
    }
  }
  installNormalMode(FakeClient);
  installNormalMode(FakeClient);
  assert.equal(FakeClient.prototype.chat.normalMode, true);

  const streamed = [];
  const normal = await new FakeClient("browser://mock").chat({ model: "m", messages: [{ role: "user", content: "hello" }], tools: FRONT, origin: "o", parentSpan: 1, onContentDelta: (text) => streamed.push(text) });
  assert.deepEqual(normal.toolCalls, []);
  assert.equal(normal.usage, null);
  assert.deepEqual(streamed, [normal.content]);
  assert.equal(events[0][1], "model_call");
  assert.equal(events[0][2].mock, true);
  assert.equal(events.at(-1)[0], "end");
  assert.equal(events.at(-1)[2].mock, true);
  assert.equal(events.at(-1)[2].routeKind, "browser-mock");
  assert.equal(events.at(-1)[2].verifiedReal, false);

  // An agent this file does not know keeps the runtime's own keyless reply.
  const unknown = await new FakeClient("browser://mock").chat({ messages: [{ role: "user", content: "x" }], tools: [tool("other")] });
  assert.equal(unknown.content, "from the model");

  const before = events.length;
  const keyed = await new FakeClient("https://api.otari.ai/api/v1").chat({ messages: [{ role: "user", content: BUG_SENTENCE }], tools: FRONT });
  assert.equal(keyed.content, "from the model");
  assert.equal(keyed.toolCalls[0].function.arguments, JSON.stringify({ request: "river, snakes" }));
  assert.equal(events.length, before, "Normal mode adds no trace event when a key is set");

  const stopped = new AbortController();
  stopped.abort();
  await assert.rejects(new FakeClient("browser://mock").chat({ messages: [{ role: "user", content: "snakes" }], tools: FRONT, signal: stopped.signal }));
});

/** What the assistant does first with a message: its first step, in a few words. */
function firstStep(said, history = [], tools = FRONT) {
  const messages = [{ role: "system", content: "rules" }, ...history.map((content) => ({ role: "user", content })), { role: "user", content: said }];
  const reply = planReply({ messages, tools });
  if (!reply.toolCalls.length) return "says";
  const made = reply.toolCalls[0].function;
  const args = JSON.parse(made.arguments);
  if (made.name === HANDOFF) return "deeper reading";
  if (made.name === DICTIONARY) return `dictionary: ${args.request}`;
  if (args.request.startsWith("Save this note, using these exact words: ")) return `save: ${args.request.slice(41)}`;
  return args.request.startsWith("List") ? "list" : "patterns";
}

test("a dream that only mentions deeper, save, notes or amaphupho is read as a dream", () => {
  const dreams = [
    ["The water got deeper and deeper; it had a strange meaning", "water"],
    ["I kept going deeper into the river, searching for meaning", "river"],
    ["The river grew deeper and I took a look at the snakes.", "river, snakes"],
    ["I want to swim but the river has a deeper meaning", "river"],
    ["I want to go deeper into the river", "river"],
    ["I dreamed that a woman gave me a full reading of my palm by the river", "river"],
    ["I dreamed I went to the shop to open amaphupho for my mother, then snakes came", "snakes"],
    ["I dreamed my ancestors told me to go to amaphupho", "ancestors"],
    ["The river rose and I tried to save it from the water", "river, water"],
    ["I tried to save it, the river was taking my house", "river, house"],
    ["Save me, I shouted, as the river rose", "river"],
    ["Keep reading about snakes", "snakes"],
    ["Keep it secret, the snake told me", "snakes"],
    ["Remember the river, grandmother said", "river"],
    ["Store was closed when I got to the river", "river"],
    ["I dreamed I read my notes by the river", "river"],
    ["I see snakes in my notes", "snakes"],
    ["Look at the snake in my journal", "snakes"],
    ["The snake comes most often at night", "snakes"],
    ["Hello, I dreamed of a river", "river"],
    ["The deeper meaning of the river scared me", "river"],
    ["I dreamed of a snake. The deeper meaning was clear to me.", "snakes"],
    ["The full meaning of my dream was a snake.", "snakes"],
    ["I dreamed of a river. The full meaning escapes me.", "river"],
    ["I walked by the river and I want a deeper meaning in my life", "river"],
    ["I saw a snake and I wanted a deeper meaning", "snakes"],
    ["I could not save it and the water rose", "water"],
    // A question about a symbol's meaning is for the dictionary, not the hand-off.
    ["What is the deeper meaning of water?", "water"],
    ["Is there a deeper meaning to snakes?", "snakes"],
    ["What is the full meaning of a river in a dream?", "river"],
    ["Can I have the full meaning of snakes?", "snakes"],
    ["I want the full meaning of snakes.", "snakes"],
    ["Snakes in the house. Is there a deeper meaning?", "snakes, house"],
    ["I dreamed of a snake, give me a deeper meaning", "snakes"],
    ["There is a pattern in my dreams, snakes come back.", "snakes"],
    ["What does a river most often mean in dreams?", "river"],
    ["I saw my gran at the river and she said, save it.", "river"],
    // Someone speaking inside the dream is part of the dream.
    ["Save this child, a woman screamed in my dream, near the river.", "river"],
    ["Write it down, my gran told me in the dream, the water means change.", "water"],
    ["Read my notes, said my teacher in my dream, at the river.", "river"],
    ["Give me a deeper reading of my life, said my ancestor in the dream.", "ancestors"],
    ["My gran said, give me a deeper reading. Then the river rose.", "river"],
    ["Could you save it? the voice asked me in my dream about the cattle.", "cattle"],
  ];
  for (const [said, names] of dreams) {
    assert.equal(firstStep(said), `dictionary: ${names}`, said);
  }
});

test("a message that opens with save is saved, with the visitor's words whole", () => {
  const saves = [
    ["Save this: I went deeper into the river and found no meaning", "I went deeper into the river and found no meaning"],
    ["Save this: the water was deeper than the meaning I wanted", "the water was deeper than the meaning I wanted"],
    ["Save this dream: it was a river", "it was a river"],
    ["Save this note: the river was red", "the river was red"],
    ["Save this note to my journal: a river", "a river"],
    ["Save my dream about the river", "my dream about the river"],
    ["Save the dream about the river and the snake", "the dream about the river and the snake"],
    ["Can you save this to my journal: snakes in the water", "snakes in the water"],
    ["Write this down: a snake by the door", "a snake by the door"],
    ["Note: the river was red", "the river was red"],
    ["Remember this: I saw my grandmother", "I saw my grandmother"],
    ["Add this to my journal: water everywhere", "water everywhere"],
    ["Save this. I dreamed of a river", "I dreamed of a river"],
    ["I dreamed of a river and snakes. Save it.", "I dreamed of a river and snakes."],
    ["I dreamed of a river and snakes, please save it", "I dreamed of a river and snakes"],
    ["I dreamed of a river, can you save it?", "I dreamed of a river"],
    ["Save this dream. I was in a river.", "I was in a river."],
    ["Keep this dream. River and snake", "River and snake"],
    ["Save this dream\nI was in a river", "I was in a river"],
    ["I dreamed of a river\nsave it", "I dreamed of a river"],
    ["I dreamed of a river, save it", "I dreamed of a river"],
    ["I dreamed of a river - save it", "I dreamed of a river"],
    ["I dreamed of a river. Save it \u{1F64F}", "I dreamed of a river."],
    ["I dreamed of a river. Save it. Thanks!", "I dreamed of a river."],
    ["Hi! Save this: river", "river"],
    ["Sawubona, save this: river", "river"],
    ["I dreamed of a snake. Add it to my journal", "I dreamed of a snake."],
    ["I dreamed of a snake; keep this in my notes", "I dreamed of a snake"],
    ["The full meaning escapes me. I dreamed of a river. Save it.", "The full meaning escapes me. I dreamed of a river."],
    ["Save this: show me my journal", "show me my journal"],
    ["Save this: I told him save it and go deeper", "I told him save it and go deeper"],
    ["Save this as a note: I dreamed of a river beside my gran's house.", "I dreamed of a river beside my gran's house."],
    ["Save this, please: I dreamed of a river", "I dreamed of a river"],
    ["Save a note saying I dreamed of a river", "I dreamed of a river"],
    ["Add to my journal that I dreamed of a river", "I dreamed of a river"],
    ["Make a note: I dreamed of a river beside my gran's house.", "I dreamed of a river beside my gran's house."],
    ["Jot this down: river and snakes", "river and snakes"],
    ["Ja save this: river", "river"],
    ["Pls save this: river", "river"],
    ["I think you should save this: river", "river"],
    ["Save the following: river and snakes", "river and snakes"],
    ["I dreamed of a river. Save it for later.", "I dreamed of a river."],
    ["I dreamed of a river and snakes so please save it", "I dreamed of a river and snakes"],
    ["I dreamed of a river. Ja, please save it.", "I dreamed of a river."],
    ["Save this and tell me what it means: I dreamed of a river", "I dreamed of a river"],
    ["Save this dream I was in a river.", "I was in a river."],
    ["Save my dream I was in a river", "I was in a river"],
    ["Save this: - river\n- snakes", "- river\n- snakes"],
    ["Save this: my gran said, come to the river", "my gran said, come to the river"],
  ];
  for (const [said, words] of saves) {
    assert.equal(firstStep(said), `save: ${words}`, said);
  }
  // A bare "save it" keeps the dream told before, even one that began with a greeting.
  assert.equal(firstStep("Save it please", ["Hello, I dreamed about my grandmother's car"]), "save: Hello, I dreamed about my grandmother's car");
  assert.equal(firstStep("keep it", ["snakes, water", "what have I written?"]), "save: snakes, water");
  assert.equal(firstStep("Save this dream please", ["a river dream"]), "save: a river dream");
  // "thanks", "ok" or a question in between is not the dream: the dream is still what is kept.
  for (const between of ["thanks", "ok", "Yes", "what does that mean?", "wow \u{1F64F}"]) {
    for (const ask of ["save it", "Pls save it", "Make a note of it.", "Ja save it"]) {
      assert.equal(firstStep(ask, ["I dreamed of a river and snakes.", between]), "save: I dreamed of a river and snakes.", `${between} / ${ask}`);
    }
  }
  assert.equal(firstStep("save it", ["thanks"]), "says");
  // A second request after "save it" is not the note, and "this one" is not a note either.
  for (const said of ["save it, then show my journal", "Save this and show me my journal", "save it and go deeper", "Save this one", "Save that one"]) {
    assert.equal(firstStep(said, ["I dreamed of a river"]), "save: I dreamed of a river", said);
  }
});

test("a deeper reading, the journal and the count are opened only by a request", () => {
  const deeper = [
    "I would like a deeper reading.",
    "a deeper reading",
    "deeper reading please",
    "Can I have a deeper reading?",
    "Give me a deeper reading",
    "I want a full interpretation",
    "Can you go deeper?",
    "Let's dig deeper",
    "Take me to amaphupho.co.za",
    "carry on at amaphupho.co.za",
    "Yes, a deeper reading please",
    "Ask amaphupho for a deeper reading",
    "I dreamed of a river. Can I have a deeper reading?",
    "I dreamed of a river. I would like a deeper reading. Thanks!",
    "I dreamed a river and I'd like a deeper reading please",
    "I dreamed of a snake, give me a deeper reading",
    "What is the deeper meaning?",
    "a deeper meaning of my river dream please",
    "Hmm, I want a deeper reading",
    "I think I want a deeper reading",
    "a deeper reading of my dream please",
  ];
  for (const said of deeper) assert.equal(firstStep(said), "deeper reading", said);
  for (const said of ["what have I written?", "Show me my journal", "List my notes", "Can I see my notes?", "What's in my journal?", "my journal", "Do I have any notes?"]) {
    assert.equal(firstStep(said), "list", said);
  }
  for (const said of ["which symbols keep coming back?", "What symbols come up most often?", "any patterns in my journal?", "Snakes in the house. Which symbol keeps coming back?", "count the symbols", "show me my dream patterns"]) {
    assert.equal(firstStep(said), "patterns", said);
  }
  // Asking what a deeper reading is does not open one.
  for (const said of ["hello", "Good morning", "what can you do?", "I dreamed about my grandmother's car", "What is a deeper reading?", "Do you do a deeper reading?"]) {
    assert.equal(firstStep(said), "says", said);
  }
});

test("odd answers still give a true, plain reply", () => {
  // The dictionary is not on offer: the reply does not claim that no symbol was found.
  const messages = [{ role: "system", content: "rules" }, { role: "user", content: "I dreamed of a river" }];
  const without = planReply({ messages, tools: [tool(KEEPER), tool(HANDOFF)] });
  assert.deepEqual(without.toolCalls, []);
  assertPlain(without.content);
  assert.match(without.content, /river/);
  assert.match(without.content, /nothing was sent/);
  assert.doesNotMatch(without.content, /did not find/);

  // An answer that is not words (the text "null", a number, a list) never reaches the visitor.
  for (const odd of ["null", "42", "[1,2]", JSON.stringify({ cruse: 1 })]) {
    const page = runAgent(FRONT, "what have I written?", () => odd);
    assertPlain(page.answer);
    assert.match(page.answer, /could not be read/);
  }

  // Broken data, the demo text or the bare word "null" from the journal keeper is not shown.
  for (const odd of ['{"cruse":1,"text":"Snakes mean change.', envelope("(mock summary) I called every tool."), envelope("null"), envelope("undefined")]) {
    const page = runAgent(FRONT, "what have I written?", () => odd);
    assertPlain(page.answer);
    assert.match(page.answer, /could not be read/);
  }
  const broken = runAgent(FRONT, "snakes", () => '{"cruse":1,"text":"Snakes mean change.');
  assertPlain(broken.answer);
  assert.match(broken.answer, /could not be reached/);

  // Results with parts missing or of the wrong kind give plain words, never a crash.
  const wrap = (result) => JSON.stringify({ action: "x", requestId: "test:0", status: "succeeded", result });
  const keeperSays = (ask, result) => runAgent(KEEPER_TOOLS, ask, () => wrap(result)).answer;
  const oddResults = [
    ["List the notes in the journal.", { entries: [null, 7, {}, { symbols: "river" }, { title: "Mine", excerpt: "A river.", symbols: "river", date: 5 }] }],
    ["List the notes in the journal.", { entries: "none" }],
    ["Count the symbols that come back in the journal.", { patterns: [null, { name: "river" }, { name: {}, count: 2 }, { name: "water", count: "x" }, { name: "snakes", count: 2 }] }],
    ["Save this note, using these exact words: a river", { ok: false, reason: { a: 1 } }],
    ["Save this note, using these exact words: a river", { ok: true, where: "this browser only", entry: { symbols: "river" } }],
  ];
  for (const [ask, result] of oddResults) assertPlain(keeperSays(ask, result));
  assert.match(keeperSays("Count the symbols that come back in the journal.", oddResults[2][1]), /\*\*snakes\*\*: 2 notes/);
  for (const result of [{ ok: true, readings: [null] }, { ok: true, readings: [{}] }, { ok: true, readings: [{ symbol: "river", reading: "Change.", names: "str", curatedReading: 5 }], attribution: {}, attributionUrl: 5 }]) {
    assertPlain(runAgent(READER, "river", () => wrap(result)).answer);
  }
  // A dictionary answer that came without a request names no symbols, and says no odd line.
  const stray = planReply({ messages: [{ role: "user", content: "x" }, { role: "tool", name: DICTIONARY, content: envelope("A short reading.") }], tools: FRONT });
  assert.equal(stray.content, "A short reading.");
  // Calls in a shape the runtime never sends do not throw.
  assert.equal(planReply(null), null);
  assert.equal(planReply({ messages: [], tools: 5 }), null);
  assert.ok(planReply({ messages: [{ role: "user", content: [{ text: { a: 1 } }, "save this: river"] }], tools: FRONT }));
  assert.deepEqual(tidyDictionaryCall({ toolCalls: 5 }), { toolCalls: 5 });
  // A long note's title is cut between characters, never through an emoji.
  const emoji = runKeeper(`Save this note, using these exact words: ${"a".repeat(39)}\u{1F600} and more words`);
  assert.doesNotMatch(listJournal({}).entries[0].title, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  assertPlain(emoji.answer);

  // A dictionary site that still runs the old code answers with the runtime's demo text.
  const stale = runAgent(FRONT, "snakes", () => envelope("(mock summary) I called every tool."));
  assertPlain(stale.answer);
  assert.match(stale.answer, /did not give a reading/);
});

test("a very long or odd message is still read quickly", () => {
  const long = `${"I walked by the river and please can you save the deeper meaning of my notes, ".repeat(700)}save it`;
  const odd = ["", "   ", "\n\n", ". please ".repeat(3000), "and please ".repeat(3000), "show me me me ".repeat(3000), "\u{1F64F}".repeat(2000), long, long.toUpperCase(),
    "save it, ".repeat(5000), "which ".repeat(10000), "can you ".repeat(10000), "a deeper reading ".repeat(5000), "river ".repeat(10000), "I want to ".repeat(8000), " ".repeat(50000)];
  const started = performance.now();
  for (const said of odd) {
    const reply = planReply({ messages: [{ role: "user", content: said }], tools: FRONT });
    assert.ok(reply);
  }
  assert.ok(performance.now() - started < 2000, "reading took too long");
  // A request at the very end of a long dream is still heard.
  const dream = `${"I walked by the river and saw snakes in the water. ".repeat(40)}`;
  assert.equal(firstStep(`${dream}Can I have a deeper reading?`), "deeper reading");
  assert.equal(firstStep(`${dream}Save it.`).startsWith("save: I walked by the river"), true);
});

test("this file needs no runtime and holds to the copy rules", () => {
  const source = fs.readFileSync(path.join(here, "../public/agentic/normal-mode.js"), "utf8");
  assert.match(source, /SPDX-License-Identifier: Apache-2\.0/);
  assert.equal(source.includes("runtime/"), false);
  assert.doesNotMatch(source, /[\u2013\u2014]/);
  assert.doesNotMatch(source, /Amaphupho|limited mode/);
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|window\.open/);
});
