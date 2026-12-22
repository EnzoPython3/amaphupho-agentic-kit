// SPDX-License-Identifier: Apache-2.0
// The model label and the pill, as pure functions. No browser needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { plainBadge, pillFor, plainActivity, plainLogLine, plainConsentLine } from "../public/agentic/site.js";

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
