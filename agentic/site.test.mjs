// SPDX-License-Identifier: Apache-2.0
// The model label and the pill, as pure functions. No browser needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  plainBadge,
  pillFor,
  plainActivity,
  plainLogLine,
  plainConsentLine,
  plainConnectNote,
  modelChoices,
  SETUP_HEADING,
  MODEL_SITE,
  MODEL_OTHER,
} from "../public/agentic/site.js";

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
