// SPDX-License-Identifier: Apache-2.0
// The two-agent network, read from the files the page serves. No runtime needed.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const network = JSON.parse(read("public/agentic/amaphupho.network.json"));
const manifest = JSON.parse(read("public/agentic/agent-manifest.json"));
const hocon = read("public/agentic/amaphupho.hocon");

const DICTIONARY = "https://agentic-dictionary.amaphupho.co.za/dream_symbol_lexicon";
const COLLECTION = "https://open-docent-aic.open-docent.workers.dev/aic_collection";
const JOURNAL_TOOLS = ["website_list_journal_entries", "website_save_journal_note", "website_dream_patterns"];
const HANDOFF = "website_ask_amaphupho_for_deeper_reading";

/** The agents the kit wrote, without the toolbox agents the build adds for page actions. */
function ownAgents() {
  return network.tools.filter((agent) => !agent.toolbox);
}

function agent(name) {
  return network.tools.find((entry) => entry.name === name);
}

test("two agents, with the assistant first", () => {
  assert.deepEqual(ownAgents().map((entry) => entry.name), ["amaphupho_assistant", "journal_keeper"]);
  assert.equal(network.tools[0].name, "amaphupho_assistant");
});

test("the assistant talks to the visitor, the keeper, the dictionary and the art collection, and holds no journal tool", () => {
  const front = agent("amaphupho_assistant");
  assert.deepEqual(front.tools, ["journal_keeper", HANDOFF, DICTIONARY, COLLECTION]);
  for (const tool of JOURNAL_TOOLS) assert.equal(front.tools.includes(tool), false, tool);
});

test("the journal keeper holds the three journal tools and nothing that leaves the page", () => {
  const keeper = agent("journal_keeper");
  assert.deepEqual(keeper.tools, JOURNAL_TOOLS);
  assert.equal(keeper.tools.some((tool) => /^https?:/.test(tool)), false);
  assert.equal(keeper.tools.includes(HANDOFF), false);
  assert.equal(keeper.tools.includes("amaphupho_assistant"), false);
});

test("private context is shared with nobody downstream", () => {
  for (const entry of ownAgents()) {
    const allowed = entry.allow?.to_downstream?.sly_data;
    assert.equal(allowed === undefined || (Array.isArray(allowed) && allowed.length === 0), true, entry.name);
    assert.equal(entry.allow?.to_upstream?.sly_data === undefined || entry.allow.to_upstream.sly_data.length === 0, true, entry.name);
  }
  assert.deepEqual(agent("amaphupho_assistant").allow.to_downstream.sly_data, []);
});

test("the dictionary is asked with symbol names only", () => {
  const front = agent("amaphupho_assistant").instructions;
  assert.match(front, /names only|only the names|symbol names/i);
  assert.match(front, /never/i);
  assert.match(front, /deeper reading/i);
});

test("the page may call the two partners and no other site", () => {
  const origins = [DICTIONARY, COLLECTION].map((url) => new URL(url).origin);
  assert.deepEqual(manifest.allowed_peers, origins);
  assert.equal(manifest.peer_policy.mode, "closed");
  for (const file of ["public/_headers", "netlify.toml", "scripts/serve-public.mjs"]) {
    const frames = /frame-src ([^;]+);/.exec(read(file))[1].split(" ");
    assert.deepEqual(frames, ["'self'", ...origins], file);
    const connects = /connect-src ([^;]+);/.exec(read(file))[1].split(" ");
    for (const origin of origins) assert.equal(connects.includes(origin), true, file);
  }
});

test("the manifest and the network agree", () => {
  assert.deepEqual([...manifest.actions.agentTools].sort(), [
    "ask_amaphupho_for_deeper_reading",
    "dream_patterns",
    "list_journal_entries",
    "save_journal_note",
  ]);
  const listed = manifest.networks[0];
  assert.deepEqual(listed.sample_queries, network.metadata.sample_queries);
  assert.equal(listed.description, network.metadata.description);
  // A deeper reading is switched on, so it is offered as a thing to try.
  assert.equal(listed.sample_queries.includes("I would like a deeper reading."), true);
  assert.match(listed.description, /deeper reading with your own amaphupho account/);
});

test("the copy rules hold in the network's own words", () => {
  for (const text of [hocon, JSON.stringify(manifest)]) {
    assert.doesNotMatch(text, /[\u2013\u2014]/);
    assert.doesNotMatch(text, /Amaphupho/);
    assert.doesNotMatch(text, /limited mode/i);
  }
});
