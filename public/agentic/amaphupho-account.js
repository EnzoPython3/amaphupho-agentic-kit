// SPDX-License-Identifier: Apache-2.0
// The link between this page and the visitor's own amaphupho account, for a deeper reading.
//
// A deeper reading is written by amaphupho, on amaphupho's own server, for a visitor who has
// signed in there. This file does three things and nothing else:
//   1. sends the visitor to amaphupho.co.za to sign up or sign in, and checks they come back
//      from the same sign-in this tab started;
//   2. keeps the short-lived pass amaphupho hands back, in this tab only;
//   3. sends one dream, which the visitor has just agreed to send, and brings back the reading.
//
// Nothing is sent from here until the visitor presses a button that says so. The pass is kept
// in sessionStorage: this tab only, gone when it closes, never a cookie, never long-term storage.

/**
 * Where the visitor's amaphupho account lives. Empty means a deeper reading is switched off on
 * this site: nothing in this file then sends anything. It is a fixed value in this file; no
 * address, setting or message can point the page at another server.
 */
export const ACCOUNT_BASE = "https://www.amaphupho.co.za";

/** The page amaphupho sends the visitor back to. amaphupho lists this address exactly. */
export const RETURN_PATH = "/agentic/amaphupho-return.html";
/** The longest dream this page sends in one go. */
export const MAX_DREAM = 2000;

const CONNECT_PATH = "/connect/agentic";
const TOKEN_PATH = "/.netlify/functions/agenticToken";
const READING_PATH = "/.netlify/functions/agenticReading";
const SCOPE = "deeper_reading";
const KEYS = {
  pending: "amaphupho.account.pending.v1",
  pass: "amaphupho.account.pass.v1",
  back: "amaphupho.account.back.v1",
  retry: "amaphupho.account.retry.v1",
};
// A sign-in that takes longer than this is started again.
const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;
// However long amaphupho says a pass lasts, this page drops it after an hour.
const LONGEST_PASS_MS = 60 * 60 * 1000;
// amaphupho gives up sooner than this. The chat gives a whole message 90 seconds, and a reading
// that comes after them is not shown.
const READING_WAIT_MS = 60 * 1000;
const LONGEST_READING = 20000;
// How many dreams without an answer this tab remembers.
const MOST_TRIES = 5;

function tabStorage() {
  try {
    if (typeof sessionStorage !== "undefined") return sessionStorage;
  } catch {
    // A browser that blocks storage: the sign-in cannot be kept, and the page says so.
  }
  return null;
}

/** The outside world this file uses. Tests pass their own. */
function world(over = {}) {
  return {
    base: ACCOUNT_BASE,
    storage: tabStorage(),
    fetch: typeof fetch === "function" ? (...args) => fetch(...args) : null,
    crypto: globalThis.crypto,
    now: () => Date.now(),
    origin: globalThis.location?.origin || "",
    ...over,
  };
}

function read(env, key) {
  try {
    const value = JSON.parse(env.storage?.getItem(key) || "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function write(env, key, value) {
  try {
    env.storage?.setItem(key, JSON.stringify(value));
    return Boolean(env.storage);
  } catch {
    return false;
  }
}

function drop(env, key) {
  try {
    env.storage?.removeItem(key);
  } catch {
    // Nothing to remove.
  }
}

/**
 * Say whether a deeper reading is switched on for this site.
 *
 * :param over: For tests: other values for the outside world.
 * :return: true when an amaphupho address is set and it is a plain https address.
 */
export function deeperReadingOpen(over) {
  return /^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(world(over).base);
}

function base64url(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomText(env, size) {
  return base64url(env.crypto.getRandomValues(new Uint8Array(size)));
}

async function challengeFor(env, verifier) {
  const digest = await env.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** Only this site's two chat pages are places to come back to. */
function safeReturn(path) {
  return path === "/agentic/" ? "/agentic/" : "/";
}

function tidyDream(dream) {
  return String(dream ?? "").trim().slice(0, MAX_DREAM);
}

/**
 * Start a sign-in. Makes the one-time values that prove the visitor comes back from the sign-in
 * this tab started, keeps them and the dream in this tab, and gives the address to go to.
 * Nothing is sent by this function; the dream stays in this tab.
 *
 * :param dream: The dream to bring back up after the sign-in. Not sent.
 * :param returnTo: The path of the page the visitor is on, "/" or "/agentic/".
 * :param over: For tests: other values for the outside world.
 * :return: A promise of the address on amaphupho.co.za, or "" when a sign-in cannot start.
 */
export async function signInAddress(dream, returnTo, over) {
  const env = world(over);
  if (!deeperReadingOpen(env) || !env.storage || !env.crypto?.subtle || !env.origin) return "";
  const state = randomText(env, 16);
  const verifier = randomText(env, 32);
  const kept = write(env, KEYS.pending, { state, verifier, dream: tidyDream(dream), returnTo: safeReturn(returnTo), at: env.now() });
  if (!kept) return "";
  // A new sign-in: nothing is left of an older one that was cut off.
  drop(env, KEYS.back);
  const address = new URL(CONNECT_PATH, env.base);
  address.search = new URLSearchParams({
    client_id: env.origin,
    redirect_uri: `${env.origin}${RETURN_PATH}`,
    response_type: "code",
    scope: SCOPE,
    state,
    code_challenge: await challengeFor(env, verifier),
    code_challenge_method: "S256",
  }).toString();
  return address.href;
}

/**
 * The page the visitor goes back to. The return page asks before the sign-in is finished.
 *
 * :param over: For tests: other values for the outside world.
 * :return: "/" or "/agentic/".
 */
export function returnPlace(over) {
  return safeReturn(read(world(over), KEYS.pending)?.returnTo);
}

/**
 * A dream that waits while there is no pass: the visitor left the return page before the
 * sign-in was finished. One that is as old as a sign-in may take is no longer news.
 */
function readCutOff(env) {
  const back = read(env, KEYS.back);
  if (!back || readPass(env)) return null;
  return env.now() - Number(back.at) <= SIGN_IN_WINDOW_MS ? back : null;
}

/**
 * Finish a sign-in on the return page. Checks the visitor comes back from the sign-in this tab
 * started, swaps the one-time code for a short-lived pass, and keeps the pass in this tab.
 *
 * :param search: The return page's query string, such as "?code=...&state=...".
 * :param over: For tests: other values for the outside world.
 * :return: A promise of { ok, returnTo, reason }. reason is "cancelled", "state", "late",
 *     "no_sign_in", "cut_off", "off" or "failed" when ok is false.
 */
export async function finishSignIn(search, over) {
  const env = world(over);
  const pending = read(env, KEYS.pending);
  // One sign-in, one return: the kept values are used once.
  drop(env, KEYS.pending);
  const returnTo = safeReturn(pending?.returnTo);
  if (!deeperReadingOpen(env)) return { ok: false, returnTo, reason: "off" };
  if (!pending || typeof pending.state !== "string" || typeof pending.verifier !== "string") {
    // Back on this page after leaving it too early, with a reload for example. The code is spent.
    const cut = readCutOff(env);
    return cut ? { ok: false, returnTo: safeReturn(cut.returnTo), reason: "cut_off" } : { ok: false, returnTo, reason: "no_sign_in" };
  }
  const params = new URLSearchParams(String(search || ""));
  if (params.get("state") !== pending.state) return { ok: false, returnTo, reason: "state" };
  if (params.get("error")) return { ok: false, returnTo, reason: params.get("error") === "access_denied" ? "cancelled" : "failed" };
  if (env.now() - Number(pending.at) > SIGN_IN_WINDOW_MS) return { ok: false, returnTo, reason: "late" };
  const code = params.get("code");
  if (!code || !env.fetch) return { ok: false, returnTo, reason: "failed" };
  // From here the page waits for amaphupho, and leaving it cuts the sign-in off. The dream waits
  // for the chat page already, so that page can tell: a dream and no pass means cut off.
  write(env, KEYS.back, { dream: tidyDream(pending.dream), returnTo, at: env.now() });
  let data;
  try {
    const response = await env.fetch(new URL(TOKEN_PATH, env.base).href, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ grant_type: "authorization_code", code, code_verifier: pending.verifier, client_id: env.origin, redirect_uri: `${env.origin}${RETURN_PATH}` }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    data = response.ok ? await response.json() : null;
  } catch {
    // No answer. Some browsers stop the request a moment before they leave the page, so this may
    // be a visitor who is leaving: the dream stays, and the chat page says what happened.
    return { ok: false, returnTo, reason: "failed" };
  }
  const token = typeof data?.access_token === "string" ? data.access_token : "";
  const lasts = Number(data?.expires_in);
  const fits = token.length >= 16 && token.length <= 4096 && lasts > 0;
  const kept = fits && write(env, KEYS.pass, {
    token,
    expiresAt: env.now() + Math.min(lasts * 1000, LONGEST_PASS_MS),
    credits: Number.isInteger(data.credits) && data.credits >= 0 ? data.credits : null,
  });
  if (!kept) {
    drop(env, KEYS.back);
    return { ok: false, returnTo, reason: "failed" };
  }
  // The chat page shows the dream again, so the visitor can send it with one press.
  return { ok: true, returnTo, reason: "" };
}

/** Forget a sign-in that did not finish, once the visitor has read so on the return page. */
export function forgetReturn(over) {
  drop(world(over), KEYS.back);
}

function readPass(env) {
  const pass = read(env, KEYS.pass);
  if (!pass || typeof pass.token !== "string" || !(Number(pass.expiresAt) - env.now() > 5000)) {
    if (pass) drop(env, KEYS.pass);
    return null;
  }
  return pass;
}

/**
 * Say whether this tab is signed in to amaphupho. The pass itself is never given out.
 *
 * :param over: For tests: other values for the outside world.
 * :return: { credits } with the credits left (null when not known), or null when not signed in.
 */
export function currentPass(over) {
  const pass = readPass(world(over));
  return pass ? { credits: Number.isInteger(pass.credits) ? pass.credits : null } : null;
}

/** Sign out on this page: forget the pass and every dream kept for a second try. */
export function forgetPass(over) {
  const env = world(over);
  drop(env, KEYS.pass);
  drop(env, KEYS.retry);
  drop(env, KEYS.back);
}

/**
 * The dream kept across the sign-in, once. The chat page asks for it when it loads.
 *
 * :param over: For tests: other values for the outside world.
 * :return: { dream } when the visitor has just come back signed in, { dream, cutOff: true } when
 *     they left the return page before the sign-in was finished, or null.
 */
export function takeReturn(over) {
  const env = world(over);
  const back = read(env, KEYS.back);
  const cutOff = Boolean(readCutOff(env));
  drop(env, KEYS.back);
  if (!back) return null;
  if (cutOff) return { dream: tidyDream(back.dream), cutOff };
  return readPass(env) ? { dream: tidyDream(back.dream) } : null;
}

// The words the visitor has just agreed to send, for one sending. Kept in memory only.
let approved = null;

/** Keep the exact words the visitor pressed "Send my dream" on. They are used once. */
export function approveDream(dream) {
  approved = tidyDream(dream) || null;
}

export function hasApprovedDream() {
  return approved !== null;
}

/** Take the agreed words. A second call gives null, so one yes sends one dream. */
export function takeApprovedDream() {
  const words = approved;
  approved = null;
  return words;
}

function newId(env) {
  return typeof env.crypto?.randomUUID === "function" ? env.crypto.randomUUID() : randomText(env, 16);
}

/** The dreams that were sent and whose reading has not shown on the page, newest first. */
function readTries(env) {
  const tries = read(env, KEYS.retry);
  return Array.isArray(tries) ? tries.filter((one) => typeof one?.dream === "string" && typeof one.id === "string") : [];
}

/** Forget one of them, by the words that were sent. Sending these words is then a new request. */
function dropTry(env, words) {
  const tries = readTries(env).filter((one) => one.dream !== words);
  if (tries.length) write(env, KEYS.retry, tries);
  else drop(env, KEYS.retry);
}

/**
 * Say whether a dream was sent from this tab and its reading has not shown on the page. Sending
 * exactly these words again is then the same request.
 *
 * :param words: The words as they were sent.
 * :param over: For tests: other values for the outside world.
 * :return: true when the request still waits for its reading.
 */
export function waitsForReading(words, over) {
  return readTries(world(over)).some((one) => one.dream === words);
}

/**
 * The page calls this when a reading is on the page, not when it arrives: a reading that came
 * and could not be shown is asked for again as the same request.
 *
 * :param words: The words that were sent for it.
 * :param over: For tests: other values for the outside world.
 */
export function readingShown(words, over) {
  dropTry(world(over), words);
}

/**
 * Send one dream to amaphupho under the visitor's account and bring back the reading. Call it
 * only with words the visitor has just agreed to send.
 *
 * Until its reading is on the page, the same dream is sent again under the same request id, also
 * after a new sign-in or another dream in between. So amaphupho can tell that it is the same
 * request and does not take a second credit.
 *
 * :param dream: The words to send.
 * :param over: For tests: other values for the outside world, and { signal } to stop early.
 * :return: A promise of { status, sent, reading, creditsLeft }. status is "shown",
 *     "not_open_yet", "no_dream", "too_long", "needs_sign_in", "expired", "no_credits", "busy"
 *     or "failed". sent says whether anything left this page.
 */
export async function askDeeperReading(dream, over) {
  const env = world(over);
  if (!deeperReadingOpen(env)) return { status: "not_open_yet", sent: false };
  const words = String(dream ?? "").trim();
  if (!words) return { status: "no_dream", sent: false };
  if (words.length > MAX_DREAM) return { status: "too_long", sent: false };
  const pass = readPass(env);
  if (!pass || !env.fetch) return { status: "needs_sign_in", sent: false };

  const tries = readTries(env);
  const requestId = tries.find((one) => one.dream === words)?.id || newId(env);
  write(env, KEYS.retry, [{ dream: words, id: requestId }, ...tries.filter((one) => one.dream !== words)].slice(0, MOST_TRIES));

  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), READING_WAIT_MS);
  env.signal?.addEventListener?.("abort", () => stop.abort(), { once: true });
  let response;
  let data = null;
  try {
    response = await env.fetch(new URL(READING_PATH, env.base).href, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${pass.token}` },
      body: JSON.stringify({ dream: words, request_id: requestId }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: stop.signal,
    });
    data = await response.json().catch(() => null);
  } catch {
    // The dream may have arrived. The request id is kept, so a retry is the same request.
    return { status: "failed", sent: true };
  } finally {
    clearTimeout(timer);
  }

  const reading = typeof data?.reading === "string" ? data.reading.trim() : "";
  // Once amaphupho has begun to write it always answers 200. Without a reading, the answer then
  // holds the status of what went wrong.
  const status = response.ok && !reading && Number.isInteger(data?.httpStatus) ? data.httpStatus : response.status;
  // This request itself cannot be taken, now or later: another try needs a new one. After any other
  // answer it stays the same request, because an earlier try may have been written and paid.
  if (status === 400 || status === 409 || status === 413) dropTry(env, words);
  if (status === 401 || status === 403) {
    drop(env, KEYS.pass);
    return { status: "expired", sent: true };
  }
  if (status === 402) {
    write(env, KEYS.pass, { ...pass, credits: 0 });
    return { status: "no_credits", sent: true, creditsLeft: 0 };
  }
  if (status === 413) return { status: "too_long", sent: true };
  if (status === 429) return { status: "busy", sent: true };
  if (!response.ok || !reading || reading.length > LONGEST_READING) return { status: "failed", sent: true };

  const creditsLeft = Number.isInteger(data.credits_left) && data.credits_left >= 0 ? data.credits_left : null;
  write(env, KEYS.pass, { ...pass, credits: creditsLeft });
  return { status: "shown", sent: true, reading, creditsLeft };
}
