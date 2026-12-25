// SPDX-License-Identifier: Apache-2.0
// The link to the visitor's amaphupho account, tested without a browser and without a network.
// amaphupho's side is acted out here; no real account, pass or reading is used.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import {
  ACCOUNT_BASE,
  MAX_DREAM,
  RETURN_PATH,
  approveDream,
  askDeeperReading,
  currentPass,
  deeperReadingOpen,
  finishSignIn,
  forgetPass,
  forgetReturn,
  hasApprovedDream,
  readingShown,
  returnPlace,
  signInAddress,
  takeApprovedDream,
  takeReturn,
  waitsForReading,
} from "../public/agentic/amaphupho-account.js";
import { RETURN_WORDS, WAITING, finishReturn } from "../public/agentic/amaphupho-return.js";
import { keptPath } from "../public/agentic/chat-keep.js";

const here = path.dirname(new URL(import.meta.url).pathname);
const source = fs.readFileSync(path.join(here, "../public/agentic/amaphupho-account.js"), "utf8");
const AMAPHUPHO = "https://www.amaphupho.co.za";
const SITE = "https://agentic.amaphupho.co.za";
const DREAM = "I stood in a river with my grandmother and the water was warm.";
const PASS = "made-up-pass-for-tests-0123456789";
const RETRY = "amaphupho.account.retry.v1";

/** A tab: its own storage, a clock that can be moved, and a made-up amaphupho that answers. */
function tab(answer = () => ({ status: 500, body: {} })) {
  const store = new Map();
  const sent = [];
  const clock = { now: 1_800_000_000_000 };
  const over = {
    base: AMAPHUPHO,
    origin: SITE,
    crypto: webcrypto,
    now: () => clock.now,
    storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) },
    fetch: async (url, options) => {
      const call = { url, options, body: JSON.parse(options.body) };
      sent.push(call);
      const reply = await answer(call, sent.length);
      if (reply === "network down") throw new TypeError("Failed to fetch");
      return { ok: reply.status >= 200 && reply.status < 300, status: reply.status, json: async () => reply.body };
    },
  };
  return { over, store, sent, clock };
}

/** Start a sign-in and come back from it, as amaphupho would send the visitor back. */
async function signIn(page, body = { access_token: PASS, expires_in: 1800, credits: 3 }, dream = DREAM, returnTo = "/") {
  const address = new URL(await signInAddress(dream, returnTo, page.over));
  const before = page.over.fetch;
  page.over.fetch = async (url, options) => ({ ok: true, status: 200, json: async () => body, url, options });
  const result = await finishSignIn(`?code=one-time-code&state=${address.searchParams.get("state")}`, page.over);
  page.over.fetch = before;
  return { address, result };
}

test("as shipped, a deeper reading points at amaphupho only, and an empty address switches it off", async () => {
  assert.equal(ACCOUNT_BASE, "https://www.amaphupho.co.za");
  assert.equal(deeperReadingOpen(), true);
  const page = tab();
  const off = { ...page.over, base: "" };
  assert.equal(await signInAddress(DREAM, "/", off), "");
  assert.deepEqual(await askDeeperReading(DREAM, off), { status: "not_open_yet", sent: false });
  assert.equal((await finishSignIn("?code=x&state=y", off)).reason, "off");
  assert.deepEqual(page.sent, []);
  assert.equal(page.store.size, 0);
});

test("only a plain https address counts as amaphupho", () => {
  for (const base of ["https://www.amaphupho.co.za", "https://pretend.example.workers.dev", "https://localhost:8443"]) {
    assert.equal(deeperReadingOpen({ base }), true, base);
  }
  for (const base of ["", "http://www.amaphupho.co.za", "https://www.amaphupho.co.za/", "https://www.amaphupho.co.za/path", "https://user@evil.example", "javascript:alert(1)", "//evil.example", "https://evil.example?x=https://www.amaphupho.co.za"]) {
    assert.equal(deeperReadingOpen({ base }), false, base);
  }
  // The address is fixed in the file: nothing reads it from the page's address, a setting or a message.
  assert.doesNotMatch(source, /location\.(search|hash|href)|searchParams\.get\(["'](?:base|server|account|amaphupho)|addEventListener\(["']message|localStorage|document\.cookie|window\.name/);
});

test("starting a sign-in keeps the dream in the tab and puts only one-time values in the address", async () => {
  const page = tab();
  const address = new URL(await signInAddress(`  ${DREAM}  `, "/agentic/", page.over));
  assert.equal(address.origin, AMAPHUPHO);
  assert.equal(address.pathname, "/connect/agentic");
  const params = Object.fromEntries(address.searchParams);
  assert.deepEqual(Object.keys(params).sort(), ["client_id", "code_challenge", "code_challenge_method", "redirect_uri", "response_type", "scope", "state"]);
  assert.equal(params.client_id, SITE);
  assert.equal(params.redirect_uri, `${SITE}${RETURN_PATH}`);
  assert.equal(params.response_type, "code");
  assert.equal(params.scope, "deeper_reading");
  assert.equal(params.code_challenge_method, "S256");
  // The dream is not in the address. It waits in this tab.
  assert.equal(address.href.includes("river"), false);
  assert.equal(address.href.includes("grandmother"), false);
  const kept = JSON.parse(page.store.get("amaphupho.account.pending.v1"));
  assert.equal(kept.dream, DREAM);
  assert.equal(kept.returnTo, "/agentic/");
  assert.equal(kept.state, params.state);
  // The secret stays here; only its SHA-256 goes in the address.
  assert.equal(address.href.includes(kept.verifier), false);
  assert.equal(params.code_challenge, createHash("sha256").update(kept.verifier).digest("base64url"));
  assert.equal(kept.verifier.length >= 43, true);
  assert.deepEqual(page.sent, [], "starting a sign-in sends nothing itself");

  // Every sign-in gets fresh values.
  const again = new URL(await signInAddress(DREAM, "/", page.over));
  assert.notEqual(again.searchParams.get("state"), params.state);
  assert.notEqual(again.searchParams.get("code_challenge"), params.code_challenge);
  // Only this site's two chat pages are places to come back to.
  for (const odd of ["https://evil.example/", "//evil.example", "/thanks.html", "/agentic/../x", undefined]) {
    await signInAddress(DREAM, odd, page.over);
    assert.equal(JSON.parse(page.store.get("amaphupho.account.pending.v1")).returnTo, "/", String(odd));
  }
  // A long dream is cut to what amaphupho takes.
  await signInAddress("word ".repeat(1000), "/", page.over);
  assert.equal(JSON.parse(page.store.get("amaphupho.account.pending.v1")).dream.length <= MAX_DREAM, true);
  // No tab storage: the sign-in cannot be checked on return, so it does not start.
  assert.equal(await signInAddress(DREAM, "/", { ...page.over, storage: null }), "");
});

test("coming back finishes the sign-in once, and keeps the pass in this tab only", async () => {
  const page = tab();
  const address = new URL(await signInAddress(DREAM, "/agentic/", page.over));
  const kept = JSON.parse(page.store.get("amaphupho.account.pending.v1"));
  const calls = [];
  page.over.fetch = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ access_token: PASS, expires_in: 1800, credits: 3, name: "not used", email: "not used" }) };
  };
  const search = `?code=one-time-code&state=${address.searchParams.get("state")}`;
  const result = await finishSignIn(search, page.over);
  assert.deepEqual(result, { ok: true, returnTo: "/agentic/", reason: "" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${AMAPHUPHO}/.netlify/functions/agenticToken`);
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.referrerPolicy, "no-referrer");
  assert.deepEqual(calls[0].body, { grant_type: "authorization_code", code: "one-time-code", code_verifier: kept.verifier, client_id: SITE, redirect_uri: `${SITE}${RETURN_PATH}` });
  // The dream is not sent with the sign-in.
  assert.equal(JSON.stringify(calls[0].body).includes("river"), false);

  assert.deepEqual(currentPass(page.over), { credits: 3 });
  assert.equal(JSON.stringify(currentPass(page.over)).includes(PASS), false, "the pass itself is never handed out");
  // Only the pass, its end time and the credit count are kept. No name, no email.
  assert.deepEqual(Object.keys(JSON.parse(page.store.get("amaphupho.account.pass.v1"))).sort(), ["credits", "expiresAt", "token"]);
  assert.equal(page.store.has("amaphupho.account.pending.v1"), false);

  // The chat page gets the dream back, once.
  assert.deepEqual(takeReturn(page.over), { dream: DREAM });
  assert.equal(takeReturn(page.over), null);

  // The same return used again does nothing: the one-time values are gone.
  const replay = await finishSignIn(search, page.over);
  assert.deepEqual(replay, { ok: false, returnTo: "/", reason: "no_sign_in" });
  assert.equal(calls.length, 1);
});

test("a return that does not match, was refused, or came too late is not used", async () => {
  const start = async () => {
    const page = tab();
    const address = new URL(await signInAddress(DREAM, "/", page.over));
    return { page, state: address.searchParams.get("state") };
  };
  // Not from this tab's sign-in: nothing is sent to amaphupho at all.
  for (const search of ["?code=stolen&state=someone-elses", "?code=stolen", "", "?state="]) {
    const { page } = await start();
    assert.equal((await finishSignIn(search, page.over)).reason, "state", search);
    assert.deepEqual(page.sent, []);
    assert.equal(currentPass(page.over), null);
    assert.equal(page.store.has("amaphupho.account.pending.v1"), false, "a failed return also uses up the sign-in");
  }
  {
    const { page, state } = await start();
    assert.equal((await finishSignIn(`?error=access_denied&state=${state}`, page.over)).reason, "cancelled");
    assert.deepEqual(page.sent, []);
  }
  {
    const { page, state } = await start();
    assert.equal((await finishSignIn(`?error=server_error&state=${state}`, page.over)).reason, "failed");
  }
  {
    const { page, state } = await start();
    page.clock.now += 16 * 60 * 1000;
    assert.equal((await finishSignIn(`?code=c&state=${state}`, page.over)).reason, "late");
    assert.deepEqual(page.sent, []);
  }
  assert.equal((await finishSignIn("?code=c&state=s", tab().over)).reason, "no_sign_in");

  // amaphupho answers badly: no pass is kept.
  const bad = [
    { status: 400, body: { error: "invalid_grant" } },
    { status: 200, body: {} },
    { status: 200, body: { access_token: "short", expires_in: 1800 } },
    { status: 200, body: { access_token: PASS } },
    { status: 200, body: { access_token: PASS, expires_in: -5 } },
    { status: 200, body: { access_token: 42, expires_in: 1800 } },
    "network down",
  ];
  for (const reply of bad) {
    const page = tab(() => reply);
    const address = new URL(await signInAddress(DREAM, "/", page.over));
    const result = await finishSignIn(`?code=c&state=${address.searchParams.get("state")}`, page.over);
    assert.deepEqual(result, { ok: false, returnTo: "/", reason: "failed" }, JSON.stringify(reply));
    assert.equal(currentPass(page.over), null);
    // No answer at all may be a visitor who is leaving the page, so then the dream still waits.
    assert.deepEqual(takeReturn(page.over), reply === "network down" ? { dream: DREAM, cutOff: true } : null, JSON.stringify(reply));
  }
});

/** A sign-in that is waiting for amaphupho on the return page. answer() ends the wait. */
async function waiting(returnTo = "/") {
  let answer;
  const page = tab(() => new Promise((resolve) => { answer = resolve; }));
  const address = new URL(await signInAddress(DREAM, returnTo, page.over));
  const search = `?code=one-time-code&state=${address.searchParams.get("state")}`;
  const result = finishSignIn(search, page.over);
  await new Promise(setImmediate);
  assert.equal(page.sent.length, 1, "the code is on its way");
  return { page, search, result, answer: (reply) => answer(reply) };
}

test("a sign-in that is cut off is told to the chat page once, with the dream", async () => {
  // The visitor leaves the return page while it waits for amaphupho. The dream waits, not the code.
  const { page, search } = await waiting("/agentic/");
  assert.deepEqual([...page.store.keys()], ["amaphupho.account.back.v1"]);
  assert.deepEqual(JSON.parse(page.store.get("amaphupho.account.back.v1")), { dream: DREAM, returnTo: "/agentic/", at: page.clock.now });
  // Back on the return page, with a reload or with Allow pressed again: nothing more is sent.
  for (const again of ["", search, search.replace("one-time", "second")]) {
    assert.deepEqual(await finishSignIn(again, page.over), { ok: false, returnTo: "/agentic/", reason: "cut_off" }, again);
  }
  assert.equal(page.sent.length, 1);
  assert.deepEqual(takeReturn(page.over), { dream: DREAM, cutOff: true });
  assert.equal(takeReturn(page.over), null, "once");
  assert.equal((await finishSignIn("", page.over)).reason, "no_sign_in");
  assert.equal(page.store.size, 0);

  // It is news for as long as a sign-in may take.
  const late = (await waiting()).page;
  late.clock.now += 15 * 60 * 1000;
  assert.deepEqual(takeReturn(late.over), { dream: DREAM, cutOff: true });

  // Old news, a sign-out, words read on the return page and a new sign-in each end it.
  const ends = {
    "a quarter of an hour": (tabNow) => { tabNow.clock.now += 15 * 60 * 1000 + 1; },
    "signing out": (tabNow) => forgetPass(tabNow.over),
    "read on the return page": (tabNow) => forgetReturn(tabNow.over),
    "a new sign-in": (tabNow) => signInAddress("Another dream.", "/", tabNow.over),
  };
  for (const [what, end] of Object.entries(ends)) {
    const cut = (await waiting()).page;
    await end(cut);
    assert.equal(takeReturn(cut.over), null, what);
  }
});

test("a sign-in that is finished after all is not called cut off", async () => {
  const { page, result, answer } = await waiting("/agentic/");
  answer({ status: 200, body: { access_token: PASS, expires_in: 1800, credits: 3 } });
  assert.deepEqual(await result, { ok: true, returnTo: "/agentic/", reason: "" });
  assert.equal((await finishSignIn("", page.over)).reason, "no_sign_in");
  assert.deepEqual(takeReturn(page.over), { dream: DREAM });
});

/** The return page, as far as its script needs it. As the page is written, its button is hidden. */
function returnPage(search) {
  const bars = [{ inert: false }, { inert: false }];
  const note = { textContent: "as written" };
  const way = { hidden: true };
  const link = { href: "" };
  const seen = { address: "", went: [], timers: new Map(), onPress: [] };
  const win = {
    document: {
      addEventListener: (kind, run) => seen.onPress.push([kind, run]),
      querySelector: (name) => ({ "#return-note": note, "#return-way": way, "#return-link": link }[name] || null),
      querySelectorAll: (names) => (names === ".site-header, .site-footer" ? bars : []),
    },
    history: { replaceState: (_state, _title, path) => { seen.address = path; } },
    location: { search, pathname: RETURN_PATH, replace: (to) => seen.went.push(to) },
    setTimeout: (run, ms) => { seen.timers.set(7, { run, ms }); return 7; },
    clearTimeout: (id) => seen.timers.delete(id),
  };
  return { win, note, way, link, seen, pressable: () => !way.hidden && bars.every((bar) => !bar.inert), held: () => way.hidden && bars.every((bar) => bar.inert) };
}

/** Come back to the return page and stand still while it waits for amaphupho. */
async function arrive(returnTo = "/") {
  let answer;
  const page = tab(() => new Promise((resolve) => { answer = resolve; }));
  const address = new URL(await signInAddress(DREAM, returnTo, page.over));
  const shown = returnPage(`?code=one-time-code&state=${address.searchParams.get("state")}`);
  const done = finishReturn(shown.win, page.over);
  await new Promise(setImmediate);
  return { page, shown, done, answer: (reply) => answer(reply) };
}

test("nothing on the return page can be pressed while the sign-in is being finished", async () => {
  const { page, shown, done, answer } = await arrive("/agentic/");
  assert.equal(shown.seen.address, RETURN_PATH, "the one-time code is out of the address");
  assert.equal(shown.held(), true);
  assert.equal(shown.note.textContent, WAITING);
  answer({ status: 200, body: { access_token: PASS, expires_in: 1800, credits: 3 } });
  await done;
  // It goes on by itself, and still cannot be pressed on the way.
  assert.deepEqual(shown.seen.went, ["/agentic/#agent-app"]);
  assert.equal(shown.held(), true);
  assert.equal(shown.seen.timers.size, 0);
  assert.deepEqual(takeReturn(page.over), { dream: DREAM });
});

test("when finishing takes too long the return page says so and shows the way back", async () => {
  const { page, shown, done, answer } = await arrive("/agentic/");
  const timer = shown.seen.timers.get(7);
  assert.equal(timer.ms, 10000);
  timer.run();
  assert.equal(shown.note.textContent, RETURN_WORDS.slow);
  assert.equal(shown.pressable(), true);
  assert.equal(shown.link.href, "/agentic/#agent-app", "back to the page the visitor came from");
  assert.deepEqual(shown.seen.onPress, [], "leaving now cuts the sign-in off, and the chat says so");
  // An answer that still comes is used.
  answer({ status: 200, body: { access_token: PASS, expires_in: 1800, credits: 3 } });
  await done;
  assert.deepEqual(shown.seen.went, ["/agentic/#agent-app"]);
  assert.deepEqual(takeReturn(page.over), { dream: DREAM });
});

test("a sign-in that failed is told on the return page, and not again in the chat", async () => {
  for (const reply of [{ status: 400, body: { error: "invalid_grant" } }, "network down"]) {
    const { page, shown, done, answer } = await arrive();
    answer(reply);
    await done;
    assert.equal(shown.note.textContent, RETURN_WORDS.failed);
    assert.equal(shown.pressable(), true);
    assert.equal(shown.link.href, "/#agent-app");
    assert.deepEqual(shown.seen.went, []);
    // Any press on the page now, the menu's links too.
    for (const [kind, run] of shown.seen.onPress) if (kind === "click") run();
    assert.equal(takeReturn(page.over), null);
  }
  const other = returnPage("");
  await finishReturn(other.win, tab().over);
  assert.equal(other.note.textContent, RETURN_WORDS.no_sign_in);
  assert.equal(other.pressable(), true);
  // Whatever went wrong, the words say that nothing was sent.
  for (const [reason, words] of Object.entries(RETURN_WORDS)) assert.match(words, /Nothing was sent/, reason);
});

test("back on the return page after leaving it too early, the visitor goes straight on to the chat", async () => {
  const { page } = await waiting("/agentic/");
  const shown = returnPage("");
  await finishReturn(shown.win, page.over);
  assert.deepEqual(shown.seen.went, ["/agentic/#agent-app"]);
  assert.equal(shown.held(), true);
  assert.deepEqual(takeReturn(page.over), { dream: DREAM, cutOff: true });
});

test("the return page knows the way back before the sign-in is finished", async () => {
  const page = tab();
  assert.equal(returnPlace(page.over), "/");
  await signInAddress(DREAM, "/agentic/", page.over);
  assert.equal(returnPlace(page.over), "/agentic/");
  page.store.set("amaphupho.account.pending.v1", JSON.stringify({ returnTo: "https://evil.example/" }));
  assert.equal(returnPlace(page.over), "/");
});

test("the pass ends when amaphupho says, and never lasts more than an hour here", async () => {
  const page = tab();
  await signIn(page, { access_token: PASS, expires_in: 600, credits: 1 });
  page.clock.now += 9 * 60 * 1000;
  assert.deepEqual(currentPass(page.over), { credits: 1 });
  page.clock.now += 61 * 1000;
  assert.equal(currentPass(page.over), null);
  assert.equal(page.store.has("amaphupho.account.pass.v1"), false, "an ended pass is thrown away");
  assert.deepEqual(await askDeeperReading(DREAM, page.over), { status: "needs_sign_in", sent: false });

  const long = tab();
  await signIn(long, { access_token: PASS, expires_in: 30 * 24 * 3600, credits: null });
  assert.deepEqual(currentPass(long.over), { credits: null });
  long.clock.now += 61 * 60 * 1000;
  assert.equal(currentPass(long.over), null);

  const out = tab();
  await signIn(out);
  forgetPass(out.over);
  assert.equal(currentPass(out.over), null);
  assert.equal(out.store.size, 0, "signing out leaves nothing in the tab");
});

test("a dream is sent once, under the pass, and the reading comes back as written", async () => {
  const reading = "The river may be about a change that is already moving.\n\n- Notice who stood beside you.";
  const page = tab(() => ({ status: 200, body: { reading: `  ${reading}\n`, credits_left: 2 } }));
  await signIn(page);
  const result = await askDeeperReading(`  ${DREAM}\n`, page.over);
  assert.deepEqual(result, { status: "shown", sent: true, reading, creditsLeft: 2 });
  assert.equal(page.sent.length, 1);
  const { url, options, body } = page.sent[0];
  assert.equal(url, `${AMAPHUPHO}/.netlify/functions/agenticReading`);
  assert.equal(options.method, "POST");
  assert.equal(options.headers.Authorization, `Bearer ${PASS}`);
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.deepEqual(Object.keys(body), ["dream", "request_id"]);
  assert.equal(body.dream, DREAM);
  assert.match(body.request_id, /^[\w-]{16,}$/);
  // The credit count follows what amaphupho said.
  assert.deepEqual(currentPass(page.over), { credits: 2 });
  // The request is remembered until the page says that the reading is on it.
  assert.equal(waitsForReading(DREAM, page.over), true);
  readingShown(DREAM, page.over);
  assert.equal(waitsForReading(DREAM, page.over), false);
  assert.equal(page.store.has(RETRY), false);

  // Nothing is sent without a dream, with too long a dream, or without a sign-in.
  assert.deepEqual(await askDeeperReading("   ", page.over), { status: "no_dream", sent: false });
  assert.deepEqual(await askDeeperReading("x".repeat(MAX_DREAM + 1), page.over), { status: "too_long", sent: false });
  assert.deepEqual(await askDeeperReading(DREAM, tab().over), { status: "needs_sign_in", sent: false });
  assert.equal(page.sent.length, 1);
});

test("each answer from amaphupho becomes one plain outcome", async () => {
  const outcome = async (reply) => {
    const page = tab(() => reply);
    await signIn(page);
    return { result: await askDeeperReading(DREAM, page.over), page };
  };
  const ended = await outcome({ status: 401, body: { error: "expired" } });
  assert.deepEqual(ended.result, { status: "expired", sent: true });
  assert.equal(currentPass(ended.page.over), null, "an ended pass is dropped");
  assert.deepEqual((await outcome({ status: 403, body: {} })).result, { status: "expired", sent: true });

  const broke = await outcome({ status: 402, body: { error: "no_credits" } });
  assert.deepEqual(broke.result, { status: "no_credits", sent: true, creditsLeft: 0 });
  assert.deepEqual(currentPass(broke.page.over), { credits: 0 });

  assert.deepEqual((await outcome({ status: 413, body: {} })).result, { status: "too_long", sent: true });
  assert.deepEqual((await outcome({ status: 429, body: {} })).result, { status: "busy", sent: true });
  for (const reply of [{ status: 500, body: {} }, { status: 200, body: {} }, { status: 200, body: { reading: "   " } }, { status: 200, body: { reading: 7 } }, { status: 200, body: { reading: "x".repeat(20001) } }, { status: 200, body: null }, "network down"]) {
    assert.deepEqual((await outcome(reply)).result, { status: "failed", sent: true }, JSON.stringify(reply).slice(0, 60));
  }
  // A failure after amaphupho began to write comes as 200, with the status of it inside.
  const inside = (httpStatus, more = {}) => outcome({ status: 200, body: { error: "made up", httpStatus, ...more } });
  for (const code of [401, 403]) {
    const { result, page } = await inside(code);
    assert.deepEqual(result, { status: "expired", sent: true }, String(code));
    assert.equal(currentPass(page.over), null, String(code));
  }
  const spent = await inside(402);
  assert.deepEqual(spent.result, { status: "no_credits", sent: true, creditsLeft: 0 });
  assert.deepEqual(currentPass(spent.page.over), { credits: 0 });
  assert.equal((await inside(413)).result.status, "too_long");
  assert.equal((await inside(429)).result.status, "busy");
  for (const code of [200, 409, 500, 502, 504, "401", 401.5, null, [401]]) {
    const { result, page } = await inside(code);
    assert.deepEqual(result, { status: "failed", sent: true }, JSON.stringify(code));
    assert.deepEqual(currentPass(page.over), { credits: 3 }, "the sign-in stays");
  }
  // A reading that came is a reading, whatever else the answer holds. A real error is not read twice.
  assert.equal((await inside(401, { reading: "A reading.", credits_left: 1 })).result.status, "shown");
  assert.equal((await outcome({ status: 500, body: { httpStatus: 401 } })).result.status, "failed");
  // An odd credit count is left out, not shown.
  const odd = await outcome({ status: 200, body: { reading: "A reading.", credits_left: "lots" } });
  assert.deepEqual(odd.result, { status: "shown", sent: true, reading: "A reading.", creditsLeft: null });
});

test("a dream that did not come back is asked for again as the same request", async () => {
  let fail = true;
  const page = tab(() => (fail ? "network down" : { status: 200, body: { reading: "A reading.", credits_left: 2 } }));
  await signIn(page);
  assert.equal((await askDeeperReading(DREAM, page.over)).status, "failed");
  assert.equal((await askDeeperReading(DREAM, page.over)).status, "failed");
  fail = false;
  assert.equal((await askDeeperReading(DREAM, page.over)).status, "shown");
  const ids = page.sent.map((call) => call.body.request_id);
  assert.equal(new Set(ids).size, 1, "three tries, one request id, so one credit at most");

  // It came, but it could not be shown: a page that waited too long, for example. Still the same request.
  await askDeeperReading(DREAM, page.over);
  assert.equal(page.sent[3].body.request_id, ids[0]);
  // Once it is on the page, the next sending is a new request, even with the same words.
  readingShown(DREAM, page.over);
  await askDeeperReading(DREAM, page.over);
  assert.notEqual(page.sent[4].body.request_id, ids[0]);
  // Other words are another request.
  fail = true;
  await askDeeperReading(`${DREAM} And a snake.`, page.over);
  assert.notEqual(page.sent[5].body.request_id, page.sent[4].body.request_id);
});

/** Send the dream, get this answer, and send it once more, after a new sign-in where one is needed. */
async function twice(first) {
  const page = tab((call, nth) => (nth === 1 ? "network down" : nth === 2 ? first : { status: 200, body: { reading: "A reading.", credits_left: 2 } }));
  await signIn(page);
  await askDeeperReading(DREAM, page.over);
  await askDeeperReading(DREAM, page.over);
  if (!currentPass(page.over)) await signIn(page);
  assert.equal((await askDeeperReading(DREAM, page.over)).status, "shown");
  return page.sent.map((call) => call.body.request_id);
}

test("only a request that amaphupho cannot take is made anew", async () => {
  const says = (status) => [{ status, body: { error: "made up" } }, { status: 200, body: { error: "made up", httpStatus: status } }];
  // The first try was lost. Its reading may be written and paid, so whatever comes next, it stays the same request.
  const same = [401, 402, 403, 429, 500, 502, 503, 504].flatMap(says);
  for (const answer of [...same, "network down", { status: 200, body: null }, { status: 200, body: {} }]) {
    const ids = await twice(answer);
    assert.equal(new Set(ids).size, 1, JSON.stringify(answer));
  }
  // A request that is refused for what it holds would be refused for ever.
  for (const answer of [400, 409, 413].flatMap(says)) {
    const ids = await twice(answer);
    assert.equal(ids[0], ids[1], JSON.stringify(answer));
    assert.notEqual(ids[1], ids[2], JSON.stringify(answer));
  }
});

test("a dream without its reading is remembered beside the others, in this tab only", async () => {
  const page = tab(() => "network down");
  await signIn(page);
  const first = "I dreamed of a river.";
  const others = ["I dreamed of a house.", "I dreamed of cattle.", "I dreamed of a snake.", "I dreamed of rain."];
  for (const dream of [first, ...others]) await askDeeperReading(dream, page.over);
  await askDeeperReading(first, page.over);
  const ids = page.sent.map((call) => call.body.request_id);
  assert.equal(new Set(ids).size, 5, "five dreams, five requests");
  assert.equal(ids[5], ids[0], "the first one is still the same request");
  for (const dream of [first, ...others]) assert.equal(waitsForReading(dream, page.over), true, dream);
  // One reading shows: only its own request is done.
  readingShown(others[0], page.over);
  assert.deepEqual([first, ...others].map((dream) => waitsForReading(dream, page.over)), [true, false, true, true, true]);
  // Only the exact words that were sent count, because amaphupho compares them too.
  for (const other of ["i dreamed of a river.", "I dreamed of a river", "I dreamed", "", null, undefined]) assert.equal(waitsForReading(other, page.over), false, String(other));
  readingShown("", page.over);
  readingShown(undefined, page.over);
  assert.equal(waitsForReading(first, page.over), true);

  // The list is short: the one that was sent the longest ago goes first.
  for (const dream of ["one", "two", "three"]) await askDeeperReading(dream, page.over);
  assert.deepEqual(JSON.parse(page.store.get(RETRY)).map((one) => one.dream), ["three", "two", "one", first, others[3]]);
  // Signing out leaves none of the words behind.
  forgetPass(page.over);
  assert.equal(waitsForReading(first, page.over), false);
  assert.equal(page.store.size, 0);
});

test("a dream that is tried again and again stands in the list once", async () => {
  const page = tab(() => "network down");
  await signIn(page);
  const first = "I dreamed of a river.";
  await askDeeperReading(first, page.over);
  for (let nth = 0; nth < 5; nth += 1) await askDeeperReading(DREAM, page.over);
  assert.deepEqual(JSON.parse(page.store.get(RETRY)).map((one) => one.dream), [DREAM, first]);
  // So it did not push the other one out.
  await askDeeperReading(first, page.over);
  assert.equal(page.sent[6].body.request_id, page.sent[0].body.request_id);
});

test("what the tab holds for a second try is used only when it is whole", async () => {
  for (const odd of ["not json", "5", "null", JSON.stringify("text"), JSON.stringify({ dream: DREAM, id: "an-older-shape-0123" }), JSON.stringify([null, 5, "text", { dream: DREAM }, { id: "no-dream-0123456789" }, { dream: DREAM, id: 7 }])]) {
    const page = tab(() => ({ status: 200, body: { reading: "A reading.", credits_left: 2 } }));
    await signIn(page);
    page.store.set(RETRY, odd);
    assert.equal(waitsForReading(DREAM, page.over), false, odd);
    assert.equal((await askDeeperReading(DREAM, page.over)).status, "shown", odd);
    assert.match(page.sent[0].body.request_id, /^[0-9a-f-]{36}$/, odd);
    readingShown(DREAM, page.over);
    assert.equal(page.store.has(RETRY), false, odd);
  }
  // A browser that blocks storage: the dream can still be sent, and nothing breaks.
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.equal(waitsForReading(DREAM, { storage: blocked }), false);
  assert.equal(waitsForReading(DREAM, { storage: null }), false);
  readingShown(DREAM, { storage: blocked });
  readingShown(DREAM, { storage: null });
});

test("the page stops waiting while the chat can still show what became of the dream", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = tab();
  await signIn(page);
  page.over.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError")));
  });
  let result = null;
  const asked = askDeeperReading(DREAM, page.over).then((answer) => {
    result = answer;
  });
  const settled = () => new Promise((resolve) => setImmediate(resolve));
  // It waits for 60 seconds. The chat gives a whole message 90.
  t.mock.timers.tick(60 * 1000 - 1);
  await settled();
  assert.equal(result, null, "a slow reading is waited for");
  t.mock.timers.tick(1);
  await settled();
  assert.deepEqual(result, { status: "failed", sent: true });
  await asked;
  assert.equal(waitsForReading(DREAM, page.over), true);
});

test("one yes sends one dream", () => {
  assert.equal(hasApprovedDream(), false);
  assert.equal(takeApprovedDream(), null);
  approveDream(`  ${DREAM}  `);
  assert.equal(hasApprovedDream(), true);
  assert.equal(takeApprovedDream(), DREAM);
  assert.equal(hasApprovedDream(), false);
  assert.equal(takeApprovedDream(), null);
  // An empty box is not a yes.
  approveDream("   ");
  assert.equal(hasApprovedDream(), false);
  approveDream("x".repeat(MAX_DREAM + 50));
  assert.equal(takeApprovedDream().length, MAX_DREAM);
});

test("the file follows the copy rules and keeps to the tab", () => {
  assert.match(source, /SPDX-License-Identifier: Apache-2\.0/);
  assert.doesNotMatch(source, /[\u2013\u2014]|Amaphupho|lexicon/);
  assert.doesNotMatch(source, /from ['"]/, "it stands alone");
  assert.match(source, /sessionStorage/);
  assert.equal((source.match(/credentials: "omit"/g) || []).length, 2);
});

test("the chat is kept for the very page the sign-in comes back to", async () => {
  const page = tab();
  for (const from of ["/", "/agentic/", "/agentic", "/agentic/index.html", "/index.html", "/thanks.html", "//evil.example", "", undefined]) {
    await signInAddress(DREAM, from, page.over);
    const back = JSON.parse(page.store.get("amaphupho.account.pending.v1")).returnTo;
    assert.equal(keptPath(from), back, String(from));
  }
});
