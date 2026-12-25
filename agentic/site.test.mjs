// SPDX-License-Identifier: Apache-2.0
// The model label and the pill, as pure functions. No browser needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  plainBadge,
  pillFor,
  plainActivity,
  plainStatus,
  plainLogLine,
  plainConsentLine,
  plainConnectNote,
  modeLine,
  modelChoices,
  recordOfKept,
  wordsForBox,
  wordsToPutBack,
  wordsToShow,
  SETUP_HEADING,
  MODEL_SITE,
  MODEL_OTHER,
} from "../public/agentic/site.js";
import { DEEPER_BUTTON, DEEPER_NOTE, FOR_REFLECTION, READING_HEADING, SAVE_BUTTON } from "../public/agentic/normal-mode.js";

const DASH = /[\u2013\u2014]/;
const RUNTIME = [
  ["ns-llmbadge mock", "⚠ MOCK LLM \u2014 no real model", "normal"],
  ["ns-llmbadge error", "API key required", "nokey"],
  ["ns-llmbadge pending", "LLM configured \u2014 awaiting verification", "untested"],
  ["ns-llmbadge error", "LLM ERROR \u2014 not verified", "failed"],
  ["ns-llmbadge error", "LLM ROUTING ERROR \u2014 peer used mock", "failed"],
  ["ns-llmbadge real", "● real LLM (some-model)", "working"],
  ["ns-llmbadge real", "LLM active (requested: some-model)", "working"],
  ["ns-llmbadge real", "LLM active \u2014 provider omitted model", "working"],
];

test("every runtime label maps to plain words", () => {
  for (const [cls, text, state] of RUNTIME) {
    const out = plainBadge(cls, text);
    assert.equal(out.state, state, text);
    assert.doesNotMatch(out.text + out.title, DASH);
    assert.doesNotMatch(out.text + out.title, /LLM|peer/);
  }
});

test("the mock label keeps its Normal mode words", () => {
  const out = plainBadge("ns-llmbadge mock", "⚠ MOCK LLM \u2014 no real model");
  assert.equal(out.text, "Normal mode");
  assert.equal(out.title, "Works without a key. Open AI model settings to connect Otari or another provider.");
});

test("its own output gives the same answer", () => {
  for (const [cls, text] of RUNTIME) {
    const once = plainBadge(cls, text);
    const twice = plainBadge(`${cls} normal`, once.text);
    assert.deepEqual(twice, once);
  }
});

test("a failure after a success reads as failed", () => {
  assert.equal(plainBadge("ns-llmbadge real", "LLM active (requested: m)").state, "working");
  assert.equal(plainBadge("ns-llmbadge error", "LLM ERROR \u2014 not verified").state, "failed");
  assert.equal(plainBadge("ns-llmbadge error", "something new").state, "failed");
});

test("the pill words differ for the three key states", () => {
  const pills = ["untested", "working", "failed"].map((s) => pillFor("key", s).pill);
  assert.equal(new Set(pills).size, 3);
  assert.equal(pillFor("key", "failed").problem, true);
  assert.equal(pillFor("key", "failed").note, "Check it in AI model settings.");
  assert.equal(pillFor("key", undefined).pill, "Your key is saved");
  assert.equal(pillFor("normal", "normal"), null);
  for (const s of ["untested", "working", "failed"]) assert.doesNotMatch(JSON.stringify(pillFor("key", s)), DASH);
});

test("the consent line, the log and the pop-up list lose tokens, dashes and markdown", () => {
  const card = plainConsentLine("localhost:8081 \u00b7 est. ~156 tokens (~$0.00 (mock))");
  assert.equal(card, "localhost:8081 (a separate website)");
  assert.equal(plainConsentLine(card), card);
  const log = plainLogLine("MOCK [MOCK \u2014 not a real LLM] via mock");
  assert.doesNotMatch(log, DASH);
  assert.equal(plainLogLine(log), log);
  const replied = plainActivity("\u2190 Replied: - **snakes** (isiZulu: inyoka)");
  assert.equal(replied, "\u2190 Replied: snakes (isiZulu: inyoka)");
  assert.equal(plainActivity(replied), replied);
});

test("the working line of a deeper reading asks first, then says that amaphupho is writing", () => {
  // The runtime makes these lines from the action's name, with a capital letter on every word.
  const action = `Website Ask ${"a".toUpperCase()}maphupho For Deeper Reading`;
  const started = `Running ${action}…`;
  const asking = plainStatus(started, false);
  assert.equal(asking, "Asking you first…");
  assert.equal(plainStatus(started), asking);
  assert.equal(plainStatus(asking, false), asking);
  // The visitor said yes: before the line came up, or while it was there.
  const writing = plainStatus(started, true);
  assert.equal(writing, "amaphupho is writing your deeper reading. It can take up to a minute.");
  assert.equal(plainStatus(asking, true), writing);
  // It never goes back to asking.
  assert.equal(plainStatus(writing, true), writing);
  assert.equal(plainStatus(writing, false), writing);
  // Something was typed meanwhile: amaphupho goes on writing. In any other turn the line stays the runtime's own.
  const typed = "Update received; adjusting the plan…";
  assert.equal(plainStatus(typed, true), writing);
  assert.equal(plainStatus(typed, false), typed);
  for (const end of ["finished; reviewing the result…", "could not complete; continuing with available results…"]) {
    assert.equal(plainStatus(`${action} ${end}`, true), "Putting the answer in the chat…");
  }
  // Every other line is the same with and without a dream on its way.
  for (const other of ["Planning your request…", "Running Website Lookup Symbols…", "Website Save Journal Note finished; reviewing the result…", ""]) {
    assert.equal(plainStatus(other, true), plainStatus(other, false));
  }
  assert.equal(plainStatus("Running Website Lookup Symbols…"), "Looking up the symbol names…");
  assert.equal(plainActivity("Ran tool: website_ask_amaphupho_for_deeper_reading"), "Worked on your request for a deeper reading");
});

test("the runtime still marks a running turn, and writes its working lines, the way this page reads them", async (t) => {
  const file = new URL("../public/agentic/runtime/turn-status.js", import.meta.url);
  // The runtime is fetched, not kept in git.
  if (!existsSync(file)) return t.skip("the runtime is not on disk");
  const { statusTextForEvent } = await import(file.href);
  const line = (type) => statusTextForEvent({ type, tool: { name: "website_ask_amaphupho_for_deeper_reading" } });
  assert.equal(plainStatus(line("tool.started"), false), "Asking you first…");
  assert.match(plainStatus(line("tool.started"), true), /^amaphupho is writing your deeper reading\./);
  assert.match(plainStatus(line("turn.steering.received"), true), /^amaphupho is writing your deeper reading\./);
  for (const end of ["tool.completed", "tool.failed"]) assert.equal(plainStatus(line(end), true), "Putting the answer in the chat…", end);
  // The page reads this mark before it opens the box from a button, or types a request itself.
  const ui = readFileSync(new URL("../public/agentic/runtime/ui.js", import.meta.url), "utf8");
  assert.match(ui, /class="ns-inputbar" data-turn-active="false"/);
  assert.match(ui, /inputBar\.dataset\.turnActive = String\(active\);/);
  // How the page sees what became of its request: taken up, it is a new line in the chat. Refused,
  // there is a warning in the settings, each time the chat's check of the AI model says no.
  assert.match(ui, /if \(!await validateConfiguredModel\(\)\) return false;\s*input\.value = "";\s*addBubble\(msgs, "user", text\);/);
  assert.match(ui, /profileHintEl = root\.querySelector\("#ns-profile-hint"\);/);
  assert.match(ui, /profileHintEl\.className = cls \? `ns-hint \$\{cls\}` : "ns-hint";\s*profileHintEl\.textContent = text;/);
  const from = ui.indexOf("validateConfiguredModel = async (requireActiveKey");
  const check = ui.slice(from, ui.indexOf("\n  };", from));
  assert.equal(check.match(/return false;/g).length, 3);
  assert.equal(check.match(/setProfileHint\([^;]*"warn",?\s*\);/g).length, 3);
  assert.match(readFileSync(new URL("../public/agentic/site.js", import.meta.url), "utf8"), /"#agent-app \.ns-inputbar"\)\?\.dataset\.turnActive === "true"/);
});

test("the message after a sign-in names the right places in the settings", () => {
  // The runtime's own closing words. The runtime is fetched, not kept in git, so they are written
  // out here, and checked against its files when those are on disk.
  const RUNTIME_TAILS = [
    ["otari-connect.js", "Otari", "To see what it spends or revoke it, use Manage this key on Otari in \u2699 AI model settings."],
    ["openrouter-connect.js", "OpenRouter", "To see or revoke the key, use Manage this key on OpenRouter in \u2699 AI model settings."],
  ];
  for (const [file, provider, tail] of RUNTIME_TAILS) {
    const path = new URL(`../public/agentic/runtime/${file}`, import.meta.url);
    if (existsSync(path)) {
      const said = [...readFileSync(path, "utf8").matchAll(/"([^"\n]*)"/g)].map((m) => m[1]).join("");
      assert.ok(said.includes(tail), `${file} still ends its message the same way`);
    }
    const plain = plainConnectNote(`Connected to ${provider}. ${tail}`);
    assert.doesNotMatch(plain, /use Manage this key on/, file);
    assert.match(plain, new RegExp(`open AI model settings and press Manage this key on ${provider}\\.`), file);
    assert.match(plain, /To rename this setup, pick another model, or save or delete it, open Manage this setup in the same place\.$/);
    assert.doesNotMatch(plain, DASH);
    assert.equal(plainConnectNote(plain), plain, "its own output is left alone");
  }
  assert.equal(plainConnectNote("Saved setup."), "Saved setup.");
  assert.equal(SETUP_HEADING, "Manage this setup: name, model, save or delete");
});

test("the model drop-down lists only the models the runtime lists", () => {
  assert.equal(modelChoices([], "", false), null, "no list, no drop-down");
  assert.equal(modelChoices([], "some/model", false), null);
  const listed = ["made-up/one", "made-up/two", "made-up/one", " "];
  const none = modelChoices(listed, "", false);
  assert.deepEqual(none.options.map((o) => o.value), [MODEL_SITE, "made-up/one", "made-up/two", MODEL_OTHER]);
  assert.deepEqual(none.options.map((o) => o.label), ["This site's model", "made-up/one", "made-up/two", "Type another model name"]);
  assert.deepEqual([none.selected, none.showBox], [MODEL_SITE, false]);
  const picked = modelChoices(listed, "made-up/two", false);
  assert.deepEqual([picked.selected, picked.showBox], ["made-up/two", false]);
  const unlisted = modelChoices(listed, "made-up/three", false);
  assert.deepEqual([unlisted.selected, unlisted.showBox], [MODEL_OTHER, true], "a name that is not listed shows the box");
  const typing = modelChoices(listed, "", true);
  assert.deepEqual([typing.selected, typing.showBox], [MODEL_OTHER, true]);
  // The page script carries no model name of its own.
  const script = readFileSync(new URL("../public/agentic/site.js", import.meta.url), "utf8");
  assert.doesNotMatch(script, /qwen|gpt-|claude-|gemini|llama/i);
});

test("words that were typed and not sent go back in the box after the page's own request", () => {
  const request = "Please get me a deeper reading.";
  const typed = "Last night there was also a house";
  // The chat took the request up and emptied the box, or refused it and left it standing there.
  assert.equal(wordsToPutBack(typed, "", request), typed);
  assert.equal(wordsToPutBack(typed, request, request), typed);
  // Never over anything newer.
  assert.equal(wordsToPutBack(typed, "a new line", request), "");
  assert.equal(wordsToPutBack(typed, `${request} and more`, request), "");
  // Nothing was typed, or what stood there was the page's own request from a try that was refused.
  for (const nothing of ["", "  ", request]) assert.equal(wordsToPutBack(nothing, "", request), "", nothing);
});

test("the line above the chat names the one time a dream leaves the page, only when that is switched on", () => {
  const plain = "Nothing you type in the chat or journal leaves this browser, except symbol names after you agree on a card.";
  assert.equal(modeLine("normal", false), plain);
  assert.equal(modeLine("normal", true), `${plain} A deeper reading is the one time a dream leaves this page.`);
  for (const kind of ["key", "nokey", "site"]) assert.equal(modeLine(kind, true), modeLine(kind, false), kind);
  // The page's own privacy note is read in every mode, so it also says when this is not so.
  for (const page of ["../public/index.html", "../public/agentic/index.html"]) {
    assert.match(readFileSync(new URL(page, import.meta.url), "utf8"), /Unless you add your own AI key, a deeper reading is the one time a dream leaves this page\./);
  }
});

test("the box for a deeper reading opens with the words of the reading its button is under", () => {
  const short = { kind: "short", words: "a river by the house?" };
  assert.equal(wordsForBox(short, "an older dream", "the newest dream"), "a river by the house?");
  // A second try has no reading of its own: the words of the first try come back.
  assert.equal(wordsForBox(null, "the dream that did not come back", "the newest dream"), "the dream that did not come back");
  assert.equal(wordsForBox({ kind: "deeper", words: "other words" }, "", "the newest dream"), "the newest dream");
  assert.equal(wordsForBox(undefined, "", "the newest dream"), "the newest dream");
  assert.equal(wordsForBox({ kind: "short", words: "" }, "", ""), "");
  assert.equal(wordsForBox(null, "", undefined), "");
});

test("a second try shows the words as they were sent, for that dream only", () => {
  const told = "I dreamed of a river.";
  const changed = "I dreamed of a wide brown river.";
  const other = "I dreamed of cattle.";
  const waiting = (...words) => (sent) => words.includes(sent);
  const sendings = [{ sent: other, words: other }, { sent: changed, words: told }];
  // The answer for the changed words never came: they come back, whichever button was pressed.
  assert.equal(wordsToShow(told, sendings, waiting(changed)), changed);
  assert.equal(wordsToShow("i dreamed of  a river", sendings, waiting(changed)), changed, "the same dream, typed a little differently");
  // Its reading is on the page, or the words were forgotten: the dream as it was told.
  assert.equal(wordsToShow(told, sendings, waiting()), told);
  // Another dream never opens with these words.
  assert.equal(wordsToShow("I dreamed of a house.", sendings, waiting(changed, other)), "I dreamed of a house.");
  assert.equal(wordsToShow(other, sendings, waiting(changed)), other);
  assert.equal(wordsToShow("", sendings, waiting(changed, other)), "");
  // Only the last sending for a dream counts: a later one with other words did bring its reading.
  assert.equal(wordsToShow(told, [{ sent: "I dreamed of a river and a boat.", words: told }, ...sendings], waiting(changed)), told);
  assert.equal(wordsToShow(told, [], waiting(changed)), told);
});

test("a reply that was kept for the sign-in gets its record back only when it is that kind of reading", () => {
  const reading = `**River**: a made-up line.\n\n${FOR_REFLECTION}`;
  const short = `${reading}\n\n${SAVE_BUTTON}\n\n${DEEPER_NOTE}\n\n${DEEPER_BUTTON}`;
  const made = recordOfKept({ role: "assistant", text: short, kind: "short", words: "a river" });
  assert.deepEqual(made, { kind: "short", words: "a river", text: reading, full: short });
  const deeper = `${READING_HEADING}\n\nA made-up title\n\nWords[1].\n\nSources\n[1] One.\n\nCredits left on your amaphupho account: 2.`;
  const back = recordOfKept({ role: "assistant", text: deeper, kind: "deeper", words: "a river" });
  assert.equal(back.text, "A made-up title\n\nWords[1].\n\nSources\n[1] One.");
  assert.equal(back.credits, "Credits left on your amaphupho account: 2.");
  assert.deepEqual([back.kind, back.words, back.full], ["deeper", "a river", deeper]);
  // The kind must fit the text, and the words must be known.
  assert.equal(recordOfKept({ text: short, kind: "deeper", words: "a river" }), null);
  assert.equal(recordOfKept({ text: deeper, kind: "short", words: "a river" }), null);
  assert.equal(recordOfKept({ text: reading, kind: "short", words: "a river" }), null, "a reply without the Save link was never a reading with a button");
  assert.equal(recordOfKept({ text: `${reading} ${SAVE_BUTTON}`, kind: "short", words: "a river" }), null);
  for (const odd of [null, undefined, {}, { text: short }, { text: short, kind: "short" }, { text: short, kind: "short", words: "" }, { text: 5, kind: "short", words: "a" }, { text: short, kind: "other", words: "a" }]) {
    assert.equal(recordOfKept(odd), null);
  }
});
