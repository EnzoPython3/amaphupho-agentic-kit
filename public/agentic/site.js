// SPDX-License-Identifier: Apache-2.0
// Boots the assistant on this page. Other sites load bridge/action-bridge.html.
// The runtime folder is copied by scripts/fetch-runtime.mjs and is not edited here.

import { MAX_DREAM, approveDream, currentPass, deeperReadingOpen, forgetPass, hasApprovedDream, readingShown, signInAddress, takeApprovedDream, takeReturn, waitsForReading } from "./amaphupho-account.js";
import { dropKeptChat, historyFrom, keepChat, takeKeptChat, visibleReply } from "./chat-keep.js";
import { DEEPER_REQUEST, READING_HEADING, SAVE_BUTTON, artRequest, installNormalMode, isArtRequest, lastDream, mayAskDictionary, readingOnly, rememberWords, savedLine, splitShownReading, takeShown, titleFor } from "./normal-mode.js";
import { drawReading, sameLetters } from "./reading-view.js";
import { hasSavedReading, readingUnderWay, sameWords, saveReadingNote, setReadingsSource, wordsSentFor } from "./site-actions.js";
import { addTips, dropTips } from "./waiting-tips.js";

const DEEPER_READING_ACTION = "ask_amaphupho_for_deeper_reading";
const CUT_OFF = "Your sign-in was cut off before it was finished. Nothing was sent and no credit was used. You can sign in again here.";

function line(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

/**
 * The one box for a deeper reading. It has two faces. Not signed in: it says what will happen
 * and offers the sign-in; the dream is not sent. Signed in: it shows the dream, which the
 * visitor may change, says it uses 1 credit, and sends only on "Send my dream".
 *
 * :param dream: The dream to show, as told in the chat.
 * :param pass: { credits } when this tab is signed in to amaphupho, or null.
 * :param news: Something to say first when the box offers the sign-in, or "".
 * :return: A promise of { choice, dream }. choice is "send", "signin", "signout" or "no"
 *     ("Not now", Escape or close). dream holds the words as they stand in the box.
 */
export function deeperReadingBox(dream, pass, news = "") {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog deeper-dialog";
    const heading = line("h2", pass ? "Send your dream to amaphupho for a deeper reading?" : "Get a deeper reading with your amaphupho account");
    heading.id = `confirm-title-${Date.now()}`;
    // Start on the heading, which Enter cannot press.
    heading.tabIndex = -1;
    heading.autofocus = true;
    dialog.setAttribute("aria-labelledby", heading.id);

    let done = false;
    let words = String(dream || "").slice(0, MAX_DREAM);
    const finish = (choice) => {
      if (done) return;
      done = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve({ choice, dream: words.trim() });
    };
    const no = line("button", "Not now", "btn secondary decline");
    no.type = "button";
    no.addEventListener("click", () => finish("no"));
    const row = document.createElement("div");
    row.className = "confirm-actions";

    if (pass) {
      const credits = Number.isInteger(pass.credits) ? ` Credits left: ${pass.credits}.` : "";
      const label = line("label", "Your dream", "deeper-label");
      const box = document.createElement("textarea");
      box.id = `deeper-dream-${Date.now()}`;
      box.className = "deeper-dream";
      box.rows = 6;
      box.maxLength = MAX_DREAM;
      box.value = words;
      box.placeholder = "Type your dream here";
      label.htmlFor = box.id;
      const send = line("button", "Send my dream", "btn");
      send.type = "button";
      send.disabled = !words.trim();
      box.addEventListener("input", () => {
        words = box.value;
        send.disabled = !words.trim();
      });
      send.addEventListener("click", () => finish("send"));
      const out = line("button", "Sign out of amaphupho on this page", "deeper-signout");
      out.type = "button";
      out.addEventListener("click", () => finish("signout"));
      row.append(send, no);
      dialog.append(
        heading,
        line("p", `You are signed in to amaphupho.${credits}`, "confirm-asked"),
        label,
        box,
        line("p", `You can fix it or add to it first. Up to ${MAX_DREAM} characters.`),
        line("p", "Pressing Send my dream sends these words to amaphupho.co.za under your account and uses 1 credit. Nothing else is sent: not your journal, not this chat."),
        line("p", "amaphupho writes the reading, and it is shown here in the chat."),
        row,
        out,
      );
    } else {
      const go = line("button", "Sign in with amaphupho", "btn");
      go.type = "button";
      go.addEventListener("click", () => finish("signin"));
      row.append(go, no);
      dialog.append(heading);
      if (news) {
        const told = line("p", news, "confirm-news");
        told.id = `confirm-news-${Date.now()}`;
        dialog.setAttribute("aria-describedby", told.id);
        dialog.append(told);
      }
      dialog.append(
        line("p", "A deeper reading is written by amaphupho, with your own amaphupho account and 1 of your credits.", "confirm-asked"),
        line("p", "You sign up or sign in on amaphupho.co.za and come straight back to this page."),
        line("p", "Your dream is not sent yet. It waits in this tab, and this page asks again before it is sent."),
        line("p", "Your recent chat is kept in this tab, so it can be put back when you come back. Notes in your journal stay as they are."),
        row,
      );
    }

    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish("no");
    });
    dialog.addEventListener("close", () => finish("no"));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** A small box with one line of news and an OK button, in the page's own look. */
function noticeBox(title, text) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";
    const ok = line("button", "OK", "btn");
    ok.type = "button";
    ok.addEventListener("click", () => dialog.close());
    const row = document.createElement("div");
    row.className = "confirm-actions";
    row.append(ok);
    dialog.append(line("h2", title), line("p", text), row);
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

let asking = false;

/**
 * Ask the visitor about one deeper reading, from the button, a typed request or the return
 * from the sign-in. A yes keeps the exact words for one sending. A sign-in leaves this page.
 *
 * :param dream: The dream to show in the box.
 * :param news: Something to say first when the box offers the sign-in, or "".
 * :return: A promise of true when the visitor pressed "Send my dream".
 */
async function askForDeeperReading(dream, news = "") {
  if (asking) return false;
  asking = true;
  try {
    // News that is still on screen makes room for the question.
    for (const box of document.querySelectorAll("dialog.confirm-dialog[open]")) box.close();
    const opened = String(dream || "").trim();
    if (opened) desk.lastAsked = opened;
    const answer = await deeperReadingBox(wordsToShow(opened, desk.sendings, waitsForReading), currentPass(), news);
    if (answer.choice === "send") {
      // The visitor may have changed the words in the box. The journal keeps the words of the dream
      // it was opened for. For a dream typed in an empty box, those are the words that were sent.
      desk.lastAsked = opened || answer.dream;
      desk.sendings.unshift({ sent: answer.dream, words: desk.lastAsked });
      desk.sendings.splice(MOST_SENDINGS);
      // The sign-in may have ended while the box was open: the action then says so, and nothing is sent.
      approveDream(answer.dream);
      // After a typed request the chat already has its working line. It stops asking now.
      tryStep("The working line", polishAssistantChrome);
      return hasApprovedDream();
    }
    if (answer.choice === "signout") {
      forgetPass();
      dropKept();
    }
    if (answer.choice === "signin") {
      const address = await signInAddress(answer.dream, window.location.pathname);
      if (address) {
        keepThisChat();
        window.location.assign(address);
      } else await noticeBox("The sign-in could not start", "This browser does not let this page keep anything for the tab, so the sign-in cannot start here. Nothing was sent.");
    }
    return false;
  } finally {
    asking = false;
  }
}

/**
 * Put this page's own question in front of the one action that asks first. Anything else
 * that asks keeps the runtime's own box.
 */
function installConfirmDialog() {
  const engine = window.__nsweb?.engine;
  if (!engine) return false;
  const runtimeBox = engine.onActionConfirm;
  engine.onActionConfirm = async (items) => {
    const list = Array.isArray(items) ? items : [];
    if (list.length === 1 && list[0]?.action === DEEPER_READING_ACTION) {
      // Switched off: there is nothing to agree to. The action sends nothing and says so.
      if (!deeperReadingOpen()) return true;
      // The visitor pressed "Send my dream" a moment ago. That yes covers this one sending.
      if (hasApprovedDream()) return true;
      return askForDeeperReading(list[0].arguments?.dream || lastDream());
    }
    return typeof runtimeBox === "function" ? runtimeBox(items) : false;
  };
  return true;
}

const aMoment = () => new Promise((resolve) => setTimeout(resolve, 100));
// How many of them the page waits for the chat: about a minute.
const MOMENTS = 600;

/** True while the chat works on a line. What is sent then is not a request of its own. */
function chatBusy() {
  return document.querySelector("#agent-app .ns-inputbar")?.dataset.turnActive === "true";
}

/**
 * Put words in the chat as if the visitor had typed and sent them. Waits while the chat is busy.
 * With an AI key the chat first asks the provider for its models, and that can take a while. Then
 * it takes the words up, and they show as a new line. Or it refuses them, with a warning in its
 * settings. What the visitor had typed and not sent yet goes back in the box afterwards.
 *
 * :param text: The words to send.
 * :return: A promise of true when the chat took the words up, or false when it did not.
 */
async function sendToChat(text) {
  const all = (what) => [...document.querySelectorAll(`#agent-app ${what}`)];
  const [warning] = all("#ns-profile-hint");
  let older = null;
  let refused = false;
  let typed = "";
  const watch = new MutationObserver(() => {
    refused = warning.classList.contains("warn");
  });
  try {
    for (let tries = 0; tries < MOMENTS && !refused; tries += 1) {
      const [input] = all("#ns-input");
      const [send] = all("#ns-send");
      if (older) {
        if (all("#ns-msgs .ns-msg.user").some((said) => !older.has(said) && said.textContent.trim() === text)) return true;
      } else if (input && send && !input.disabled && !send.disabled && !chatBusy()) {
        older = new Set(all("#ns-msgs .ns-msg.user"));
        if (warning) watch.observe(warning, { childList: true });
        typed = input.value;
        putInBox(input, text);
        send.click();
      }
      await aMoment();
    }
    return false;
  } finally {
    watch.disconnect();
    const [input] = all("#ns-input");
    const back = input ? wordsToPutBack(typed, input.value, text) : "";
    if (back) putInBox(input, back);
  }
}

/**
 * The words that go back in the chat's box after the page has sent a request of its own through it.
 *
 * :param typed: What stood in the box before that.
 * :param now: What stands in it now: nothing when the chat took the request up, the request itself
 *     when the chat refused it, or something newer.
 * :param request: The page's own words.
 * :return: The words to put back, or "" to leave the box as it is.
 */
export function wordsToPutBack(typed, now, request) {
  // A request that was refused before is still in the box. That is not something the visitor typed.
  if (!typed.trim() || typed === request) return "";
  return !now || now === request ? typed : "";
}

/** Put words in the chat's own box, as if they were typed there. */
function putInBox(input, words) {
  input.value = words;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Ask, and on a yes let the assistant fetch the reading, so it arrives as a normal chat reply.
 * A yes is for this one request. When the chat refuses the request, or is done with it and did not
 * use the yes, the yes is dropped, so nothing is sent later without a new one.
 */
async function startDeeperReading(dream, news = "") {
  if (!deeperReadingOpen()) return;
  if (!(await askForDeeperReading(dream, news))) return;
  if (await sendToChat(DEEPER_REQUEST)) while (chatBusy() && hasApprovedDream()) await aMoment();
  takeApprovedDream();
}

// What this page knows about the readings in the chat: which words each one belongs to. It is
// kept in memory only and forgotten on New chat. When the page cannot tell which words a reading
// belongs to, the reading gets no Save button: never a note with the wrong reading in it.
const desk = {
  // Readings that were written and have not shown in the chat yet, oldest first.
  waiting: [],
  // Every reply on screen, in the order they came: bubble -> { text, record, button, status }.
  replies: new Map(),
  // What was sent for a deeper reading, newest first: { sent, words }.
  sendings: [],
  // The words the box for a deeper reading last opened with.
  lastAsked: "",
};
const MOST_SENDINGS = 8;
const SAVE_LINKS = 'a[href$="#save-to-journal"]';

// The chat's own markdown drawer, so a reading looks the same wherever this page draws it.
let drawMarkdown = null;
let drawings = 0;

async function loadDrawer() {
  try {
    const { renderMarkdown } = await import("./runtime/cruse-render.js");
    if (typeof renderMarkdown === "function") drawMarkdown = renderMarkdown;
  } catch (error) {
    // Without it a reading stays as the chat drew it, and a chat is not put back.
    console.error("The reading drawer could not load", error);
  }
}

/** A step the chat can do without. When it fails, the chat goes on as it was. */
function tryStep(name, step) {
  try {
    step();
  } catch (error) {
    console.error(`${name} did not work`, error);
  }
}

/** The newest reading of one kind on screen for these words, or null. */
function readingFor(kind, words) {
  const held = [...desk.replies.values()].map((reply) => reply.record);
  return held.filter((record) => record?.kind === kind && sameWords(record.words, words)).pop() || null;
}

/** The dream a deeper reading belongs to: the words the box opened with. "" when it is not known. */
function wordsBehind(reading) {
  const sent = wordsSentFor(reading);
  return desk.sendings.find((one) => sameWords(one.sent, sent))?.words || sent;
}

/** Say on a Save button whether its reading is in the journal. */
function showSaved(reply) {
  if (!reply.button) return;
  const { words, kind, text } = reply.record;
  const kept = hasSavedReading(words, kind, text);
  setText(reply.button, kept ? "Saved in your journal" : "Save to my journal");
  reply.button.classList.toggle("is-saved", kept);
}

/** Take a link out of a reply, with its paragraph when nothing else is in it. */
function takeOut(link) {
  const row = link.parentElement;
  link.remove();
  if (row?.tagName === "P" && !row.textContent.trim()) row.remove();
}

/**
 * Put a real Save button under a reading: in a short one where the chat drew the page's Save
 * link, under a deeper one at the end. A reply whose words are not known gets none, and a Save
 * link in it is taken out. The words of a deeper reading are left as they are.
 */
function putSaveButton(bubble, reply) {
  const { words, kind } = reply.record || {};
  const links = kind === "deeper" ? [] : [...bubble.querySelectorAll(SAVE_LINKS)];
  const spot = words ? links.pop() : null;
  links.forEach(takeOut);
  if (!words) return;
  const button = line("button", "Save to my journal", "reading-save");
  button.type = "button";
  const status = line("span", "", "reading-status");
  status.setAttribute("role", "status");
  if (spot) {
    spot.closest("p")?.classList.add("reading-actions");
    spot.replaceWith(button, status);
  } else {
    const row = line("p", "", "reading-actions");
    row.append(button, status);
    bubble.append(row);
  }
  Object.assign(reply, { button, status });
  showSaved(reply);
}

/**
 * Draw a deeper reading again with its sources as a list and its marks and addresses as links.
 * It is built away from the page and put in at once, so a failure leaves the chat's own drawing.
 */
function layOutDeeper(bubble, record) {
  if (!drawMarkdown) return;
  const part = (text) => {
    const box = document.createElement("div");
    drawMarkdown(box, text);
    return [...box.childNodes];
  };
  drawings += 1;
  bubble.replaceChildren(
    ...part(READING_HEADING),
    ...drawReading(record.text, { render: drawMarkdown, prefix: `chat-reading-${drawings}-source-` }),
    ...part(record.credits),
  );
}

/** Under the answer from amaphupho: what became of a line the visitor typed while waiting for it. */
function noteTyped(bubble) {
  bubble.append(line("p", "What you typed while you waited was not sent to amaphupho and has no answer yet. If you want one, send it again.", "reading-typed"));
}

/** Give a reply on screen its record, its layout and its Save button. */
function settle(bubble, record) {
  const reply = { text: bubble.textContent, record, button: null, status: null };
  desk.replies.set(bubble, reply);
  bubble.dataset.reading = record?.kind || "none";
  if (record?.kind === "deeper") tryStep("Laying out the sources", () => layOutDeeper(bubble, record));
  tryStep("The Save button", () => putSaveButton(bubble, reply));
  if (record?.typedMeanwhile) tryStep("The note on a typed line", () => noteTyped(bubble));
}

/** True when the chat drew this text from this reply. */
function sameReply(reply, shown) {
  return sameLetters(visibleReply(reply), shown);
}

/** The newest waiting record of the reply just drawn. It and every older one stop waiting. */
function takeRecord(shown) {
  let at = desk.waiting.length - 1;
  while (at >= 0 && !sameReply(desk.waiting[at].full, shown)) at -= 1;
  if (at < 0) return null;
  const record = desk.waiting.splice(0, at + 1).pop();
  if (record.kind !== "deeper") return record;
  // The reading is on the page. Sending the same words after this is a new request.
  readingShown(wordsSentFor(record.text));
  return { ...record, words: wordsBehind(record.text) };
}

/**
 * Look at what is new in the chat. A new line from the visitor means that a reading still
 * waiting never showed, so it is forgotten. A new reply is tied to its record. Each line and
 * each reply is looked at once: it is marked first, so a failure is not repeated.
 */
function watchReadings(root) {
  const box = root.querySelector("#ns-msgs");
  if (!box) return;
  for (const said of box.querySelectorAll(".ns-msg.user:not([data-seen])")) {
    said.dataset.seen = "true";
    desk.waiting = [];
    // A new dream: an older one must not come back in the box. What is typed while a reading is
    // on its way is no new dream: a second try still opens with the words of the first.
    if (said.textContent.trim() !== DEEPER_REQUEST && !isArtRequest(said.textContent) && !readingUnderWay()) desk.lastAsked = "";
  }
  desk.waiting.push(...takeShown());
  for (const bubble of box.querySelectorAll(".ns-msg.bot.ns-rich:not([data-reading])")) {
    bubble.dataset.reading = "none";
    // The cards that ask first and the private notes are no replies.
    if (bubble.matches(".ns-consent, .ns-linker, .ns-private-note, .ns-turn-status")) continue;
    tryStep("Looking at a reply", () => settle(bubble, takeRecord(bubble.textContent)));
  }
}

/** Keep a reading in the journal with its dream, and the dream's other reading when it is on screen. */
function keepReading(button) {
  const reply = desk.replies.get(button.closest(".ns-msg"));
  const record = reply?.record;
  if (!record) return;
  const other = record.kind === "short" ? "deeper" : "short";
  let data = null;
  tryStep("Saving the note", () => {
    data = saveReadingNote({
      words: record.words,
      title: titleFor(record.words),
      [record.kind]: record.text,
      [other]: readingFor(other, record.words)?.text,
    });
  });
  const most = MAX_DREAM.toLocaleString("en-GB");
  const cut = data?.cut ? ` Your dream was longer than ${most} characters, so the note keeps the first ${most}.` : "";
  setText(reply.status, `${savedLine(data)}${cut}`);
  showSaved(reply);
}

/**
 * The words the box for a deeper reading opens with. Under a short reading they are that
 * reading's own words. Anywhere else they are those of the last try, or the last dream told.
 *
 * :param record: The record of the reply the button is in, or nothing.
 * :param lastAsked: The words the box last opened with, or "" after a newer line from the visitor.
 * :param lastTold: The last dream told in the chat.
 * :return: The words, or "" when there are none.
 */
export function wordsForBox(record, lastAsked, lastTold) {
  return (record?.kind === "short" && record.words) || lastAsked || lastTold || "";
}

/**
 * The words the box shows. When the last sending for this dream brought no reading, they are the
 * words as they were sent, also when the visitor had changed them in the box. The same words are
 * the same request, so a second try does not take a second credit.
 *
 * :param opened: The words of the dream the box is opened for.
 * :param sendings: What was sent for a deeper reading, newest first: { sent, words }.
 * :param waits: Says of words that were sent whether their reading has not shown yet.
 * :return: The words to show.
 */
export function wordsToShow(opened, sendings, waits) {
  const last = sendings.find((one) => sameWords(one.words, opened));
  return last && waits(last.sent) ? last.sent : opened;
}

/** Ask the assistant for artworks with a reading's symbols. The card still asks before a name is sent. */
function showArt(link) {
  const words = artRequest(link.getAttribute("href"));
  if (!words) return;
  if (chatBusy() || hasApprovedDream()) {
    noticeBox("The chat is still busy", "It is working on your last request. When the answer is there, press the art button again. Nothing new was sent.");
    return;
  }
  sendToChat(words);
}

/**
 * The buttons under a reading. Get a deeper reading is a link the chat draws: its press is caught
 * here, so no new tab opens and the page's own box is shown.
 */
function bindReadingButtons(root) {
  root.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const save = event.target.closest(".reading-save");
    if (save) {
      keepReading(save);
      return;
    }
    if (event.target.closest(SAVE_LINKS)) {
      // A Save link that did not become a button: its press opens no new tab.
      event.preventDefault();
      return;
    }
    const art = event.target.closest('a[href*="#see-in-art"]');
    if (art) {
      event.preventDefault();
      showArt(art);
      return;
    }
    const link = event.target.closest('a[href$="#deeper-reading"]');
    if (!link || !root.contains(link)) return;
    event.preventDefault();
    // One request at a time: a yes given now would have no request of its own.
    if (chatBusy() || hasApprovedDream()) {
      noticeBox("The chat is still busy", "It is working on your last request. When the answer is there, press Get a deeper reading again. Nothing new was sent.");
      return;
    }
    startDeeperReading(wordsForBox(desk.replies.get(link.closest(".ns-msg"))?.record, desk.lastAsked, lastDream()));
  });
}

/** Forget the dream and the readings: a new chat, or a chat that could not be put back. */
function forgetReadings() {
  takeShown();
  rememberWords("");
  desk.waiting = [];
  desk.replies.clear();
  desk.sendings = [];
  desk.lastAsked = "";
}

/** Drop a chat that was kept for the sign-in. */
function dropKept() {
  tryStep("Dropping the kept chat", () => dropKeptChat(window.sessionStorage));
}

/** Keep the recent chat in this tab, just before the page leaves for the sign-in. */
function keepThisChat() {
  tryStep("Keeping the chat", () => {
    const bubbles = [...desk.replies.values()].map(({ text, record }) => (record?.words ? { text, kind: record.kind, words: record.words.slice(0, MAX_DREAM) } : { text }));
    keepChat(window.sessionStorage, {
      history: window.__nsweb?.engine?.history,
      told: lastDream(),
      pathname: window.location.pathname,
      bubbles,
      same: sameReply,
      now: Date.now(),
    });
  });
}

/**
 * The record of a reply that was kept across the sign-in, made again from its own text.
 *
 * :param turn: { text, kind, words } as it was kept.
 * :return: The record, or null when the text is not that kind of reading.
 */
export function recordOfKept(turn) {
  const { text, kind, words } = turn || {};
  if (typeof text !== "string" || typeof words !== "string" || !words) return null;
  if (kind === "deeper") {
    const parts = splitShownReading(text);
    return parts ? { kind, words, text: parts.reading, credits: parts.credits, full: text } : null;
  }
  if (kind !== "short" || !text.split("\n\n").includes(SAVE_BUTTON)) return null;
  return { kind, words, text: readingOnly(text), full: text };
}

/**
 * Back from the sign-in: put the recent chat back, once, with its buttons. Only the visitor's
 * lines and the replies come back. When anything fails, the chat starts fresh, as on a first visit.
 */
function putChatBack(root) {
  const engine = window.__nsweb?.engine;
  const box = root.querySelector("#ns-msgs");
  if (!engine || !box) return;
  const kept = takeKeptChat(window.sessionStorage, {
    pathname: window.location.pathname,
    now: Date.now(),
    fresh: Array.isArray(engine.history) && engine.history.length === 0,
    canDraw: Boolean(drawMarkdown),
    fits: (turn) => Boolean(recordOfKept(turn)),
  });
  if (!kept) return;
  const made = [];
  try {
    for (const turn of kept.turns) {
      if (turn.role === "user") {
        const said = line("div", turn.text, "ns-msg user");
        said.dataset.seen = "true";
        made.push(said);
        continue;
      }
      const shown = visibleReply(turn.text);
      if (!shown) continue;
      const bubble = line("div", "", "ns-msg bot");
      drawMarkdown(bubble, shown);
      settle(bubble, recordOfKept(turn));
      made.push(bubble);
    }
    engine.history = historyFrom(kept.turns);
    rememberWords(kept.told);
    box.append(...made);
    box.scrollTop = box.scrollHeight;
  } catch (error) {
    for (const bubble of made) bubble.remove();
    engine.history = [];
    forgetReadings();
    throw error;
  }
}

/** The steps the readings need. The chat works without them, so each one may fail alone. */
function startReadings(root) {
  // The chat's own handler for New chat runs first and clears the chat.
  tryStep("New chat", () => root.querySelector("#ns-newchat").addEventListener("click", forgetReadings));
  tryStep("Saving a typed note with its reading", () => {
    setReadingsSource((words) => ({ short: readingFor("short", words)?.text, deeper: readingFor("deeper", words)?.text }));
  });
  window.addEventListener("amaphupho:journal", () => desk.replies.forEach(showSaved));
  // The browser brought the whole page back with Back: the chat is still here.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    dropKept();
    resumeDeeperReading();
  });
  tryStep("Putting the chat back", () => putChatBack(root));
}

/**
 * Back from the sign-in: show the dream again, so one press sends it. When the visitor left the
 * return page too early, say so and offer the sign-in again, with the same dream.
 */
function resumeDeeperReading() {
  const back = takeReturn();
  if (!back) return;
  document.querySelector("#agent-app")?.scrollIntoView({ block: "start" });
  startDeeperReading(back.dream, back.cutOff ? CUT_OFF : "");
}

/**
 * Let only symbol names go to the dream symbol dictionary and the art collection, with a key or without one. A
 * request that is anything else is stopped before the card, so nothing is sent. The card is
 * shown every time: an earlier "yes" is not kept, so the page's promise that a card asks
 * first stays true for the whole visit.
 *
 * :return: true when the guard is in place.
 */
function installDictionaryGuard() {
  const engine = window.__nsweb?.engine;
  if (!engine || typeof engine.requestConsent !== "function") return false;
  if (engine.requestConsent.namesOnly) return true;
  const ask = engine.requestConsent.bind(engine);
  const guarded = async (info, composition) => {
    if (info?.kind === "network") {
      if (!mayAskDictionary(info.requestText).ok) {
        throw new Error("Only symbol names, separated by commas, may go to another website. Nothing was sent.");
      }
      engine.consent?.delete?.(info.peerOrigin);
    }
    return ask(info, composition);
  };
  guarded.namesOnly = true;
  engine.requestConsent = guarded;
  return true;
}

/** Stop the chat when its safety checks could not be put in place. */
function lockChat() {
  for (const el of document.querySelectorAll("#agent-app #ns-input, #agent-app #ns-send")) {
    el.disabled = true;
  }
  document.querySelector('#agent-app [data-ns-slot="chat"]')?.setAttribute("inert", "");
  const pill = document.querySelector("#mode-pill");
  if (pill) {
    pill.textContent = "The assistant could not load";
    pill.classList.add("problem");
  }
  setText(document.querySelector("#mode-line"), "Reload the page to try again. The private journal on this page still works.");
}

const HELLO_NORMAL = "Tell me a dream, or a few symbols such as snakes, water. I ask the dream symbol dictionary about the symbols it knows. Only their names are sent, and only after you agree.";
const HELLO_KEY = "Tell me a dream, or a few symbols such as snakes, water. Your AI model writes the replies. Only symbol names go to the dream symbol dictionary or the art collection, and only after you agree.";
const MODES = {
  normal: {
    pill: "Normal mode: no key needed",
    line: "Nothing you type in the chat or journal leaves this browser, except symbol names after you agree on a card.",
    state: "No key is set. Normal mode needs none.",
  },
  key: {
    line: "What you type here, and journal notes the assistant reads, go to your AI provider. Only symbol names go to the dream symbol dictionary or the art collection, after you agree.",
  },
  site: {
    pill: "An AI model is on",
    line: "What you type here, and journal notes the assistant reads, go to an AI provider. Only symbol names go to the dream symbol dictionary or the art collection, after you agree.",
    state: "This site pays for the AI model. No key is needed.",
  },
  nokey: {
    pill: "No key yet",
    line: "An AI provider is picked but it has no key. Open AI model settings below to add one.",
    state: "No key is set yet for the AI provider you picked.",
  },
};

// The runtime writes its small "working" lines from tool names, which gives words such as
// "Lexicon" and a capital A in amaphupho. These are the same lines in this site's own words.
const STATUS_WORDS = [
  [/Planning your trip…/, "Planning your request…"],
  [/Done \u2014 see your answer on the left\./, "Done. Your answer is in the chat."],
  [/Running Website Lookup Symbols…/, "Looking up the symbol names…"],
  [/Website Lookup Symbols finished/, "The symbol names were looked up"],
  [/Running Website List Journal Entries…/, "Reading your journal in this browser…"],
  [/Website List Journal Entries finished/, "Your journal was read"],
  [/Running Website Save Journal Note…/, "Saving the note in this browser…"],
  [/Website Save Journal Note finished/, "The note was saved"],
  [/Running Website Dream Patterns…/, "Counting the symbols in your journal…"],
  [/Website Dream Patterns finished/, "The symbols were counted"],
  [/Running Render Cruse…/, "Laying out the reply…"],
  [/Render Cruse finished/, "The reply was laid out"],
  [/Running Website Search Collection…/, "Looking for artworks…"],
  [/Website Search Collection finished/, "The artworks were looked up"],
  [/[Aa]maphupho Assistant/, "The assistant"],
  [/Dictionary Reader/, "The dictionary"],
  [/^Journal Keeper/, "The journal keeper"],
  [/Journal Keeper/, "the journal keeper"],
  [/^Dream Symbol Lexicon/, "The dream symbol dictionary"],
  [/Dream Symbol Lexicon/, "the dream symbol dictionary"],
  [/^Aic (?:Collection|Curator)/, "The art collection"],
  [/Aic (?:Collection|Curator)/, "the art collection"],
];
const ROLE_WORDS = {
  "your concierge": "your dream assistant",
  "partner network": "a separate website",
  "linked partner network": "a separate website",
  "hosted MCP server": "a tool on another website",
};

// The working line of a deeper reading. It asks until the visitor pressed "Send my dream", and
// from then on says that amaphupho is writing.
const ASKING_FIRST = "Asking you first…";
const WRITING = "amaphupho is writing your deeper reading. It can take up to a minute.";

/**
 * A runtime status line in this site's words. A line it does not know is left as it is.
 *
 * :param text: The runtime's line, or this site's own words for it.
 * :param onItsWay: True when the visitor agreed to send a dream and it has no answer yet.
 * :return: The line in this site's words.
 */
export function plainStatus(text, onItsWay = false) {
  let out = String(text || "");
  if (/^Running Website Ask [Aa]maphupho For Deeper Reading…$/.test(out) || out === ASKING_FIRST) return onItsWay ? WRITING : ASKING_FIRST;
  if (/^Website Ask [Aa]maphupho For Deeper Reading /.test(out)) return "Putting the answer in the chat…";
  // The visitor typed something in the meantime. amaphupho goes on writing, and no plan changes.
  if (onItsWay && out === "Update received; adjusting the plan…") return WRITING;
  for (const [from, to] of STATUS_WORDS) out = out.replace(from, to);
  return out;
}

const BADGE_WORDS = {
  normal: {
    text: "Normal mode",
    title: "Works without a key. Open AI model settings to connect Otari or another provider.",
  },
  untested: {
    text: "Key saved. It is checked on your first message.",
    title: "The key is checked when you send your first message.",
  },
  working: {
    text: "Your AI model is answering",
    title: "The AI model answered your last message, so the key works.",
  },
  nokey: {
    text: "No key yet",
    title: "Open AI model settings to add a key, or to connect Otari or OpenRouter.",
  },
  failed: {
    text: "The AI model did not answer",
    title: "Your last message did not get an answer. Check the key in AI model settings.",
  },
};

/**
 * The runtime's small model label, in this site's words. It must give the same answer for its
 * own output, because the page watcher runs again after every rewrite. The text is read first,
 * then the class, since the runtime writes both together on each model reply.
 *
 * :param className: The label's class list as text.
 * :param text: The label's text.
 * :return: { text, title, state } where state is normal, untested, working, nokey or failed.
 */
export function plainBadge(className, text) {
  const said = String(text || "").trim();
  const own = Object.keys(BADGE_WORDS).find((state) => BADGE_WORDS[state].text === said);
  let state = own;
  if (!state) {
    if (/^API key required/i.test(said)) state = "nokey";
    else if (/LLM (ROUTING )?ERROR/i.test(said)) state = "failed";
    else if (/awaiting verification/i.test(said)) state = "untested";
    else if (/real LLM|LLM active/i.test(said)) state = "working";
    else if (/MOCK LLM/i.test(said)) state = "normal";
  }
  if (!state) {
    const classes = String(className || "").split(/\s+/);
    if (classes.includes("error")) state = "failed";
    else if (classes.includes("real")) state = "working";
    else if (classes.includes("pending")) state = "untested";
    else state = "normal";
  }
  return { ...BADGE_WORDS[state], state };
}

/**
 * What the pill and the key help line say, given the mode and how the model label reads.
 *
 * :param modeKind: "normal", "key", "nokey" or "site".
 * :param badgeState: The state from plainBadge, or empty when there is no label yet.
 * :return: { pill, note, problem } for a saved key, or null for any other mode.
 */
export function pillFor(modeKind, badgeState) {
  if (modeKind !== "key") return null;
  if (badgeState === "working") return { pill: "Your key is on", note: "", problem: false };
  if (badgeState === "failed") {
    return { pill: "Your key did not work", note: "Check it in AI model settings.", problem: true };
  }
  return { pill: "Your key is saved", note: "It is checked when you send your first message.", problem: false };
}

/**
 * The line above the chat that says what leaves the browser.
 *
 * :param modeKind: "normal", "key", "nokey" or "site".
 * :param deeper: true when a deeper reading is switched on.
 * :return: The line. In Normal mode with a deeper reading switched on it names that one case too.
 */
export function modeLine(modeKind, deeper) {
  const words = MODES[modeKind].line;
  return modeKind === "normal" && deeper ? `${words} A deeper reading is the one time a dream leaves this page.` : words;
}

function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

function setAttr(el, name, value) {
  if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/**
 * Say which mode the chat is in, from the runtime's own "In use" line. Nothing is read from
 * storage, and the key itself is never looked at.
 *
 * :param root: The assistant's root element.
 * :return: { kind: "normal" | "key" | "nokey" | "site", detail }.
 */
function currentMode(root) {
  const text = root.querySelector("#ns-in-use")?.textContent || "";
  if (!text || /demo mock|Normal mode/.test(text)) return { kind: "normal", detail: "" };
  if (/no key yet/.test(text)) return { kind: "nokey", detail: "" };
  if (/paid for by this site/.test(text)) return { kind: "site", detail: "" };
  return { kind: "key", detail: text.replace(/^In use:\s*/, "") };
}

/** Show the mode above the chat and beside the key help. */
function showMode(root, badgeState) {
  const mode = currentMode(root);
  const words = MODES[mode.kind];
  const keyed = pillFor(mode.kind, badgeState);
  const pill = document.querySelector("#mode-pill");
  setText(pill, keyed ? keyed.pill : words.pill);
  if (pill) {
    pill.classList.toggle("key-on", mode.kind === "key");
    pill.classList.toggle("problem", mode.kind === "nokey" || Boolean(keyed?.problem));
  }
  setText(document.querySelector("#mode-line"), modeLine(mode.kind, deeperReadingOpen()));
  const row = document.querySelector("#assistant-status");
  if (row && row.dataset.mode !== mode.kind) row.dataset.mode = mode.kind;
  const keyState = keyed
    ? `${keyed.pill}: ${mode.detail}.${keyed.note ? ` ${keyed.note}` : ""}`
    : words.state;
  setText(document.querySelector("#key-state"), keyState);
  return mode;
}

/**
 * One line of the pop-up's "What it did this session" list, in plain words. A line it does not
 * know is left as it is, so a person's own words are never changed.
 *
 * :param text: The runtime's line.
 * :return: The same line in this site's words.
 */
export function plainActivity(text) {
  const said = String(text || "");
  if (/^LLM call \(/.test(said)) {
    return /\[mock\]/.test(said) ? "Normal mode wrote a reply" : "The AI model wrote a reply";
  }
  const tool = said.match(/^Ran tool: (\S+)/);
  if (tool) {
    const name = tool[1];
    if (/deeper_reading/.test(name)) return "Worked on your request for a deeper reading";
    if (/lookup_symbols|lexicon/.test(name)) return "Looked up the symbol names";
    if (/search_collection|aic_/.test(name)) return "Looked for artworks";
    if (/list_journal/.test(name)) return "Read your journal in this browser";
    if (/save_journal/.test(name)) return "Saved a note in this browser";
    if (/dream_patterns/.test(name)) return "Counted the symbols in your journal";
    if (/render_cruse/.test(name)) return "Laid out the reply";
    return "Used a tool";
  }
  if (/^\u2190 Replied: /.test(said)) {
    // The dictionary's reply is markdown; show it without the marks.
    return said.replace(/\*\*/g, "").replace(/^(\u2190 Replied:)\s*-\s+/, "$1 ");
  }
  if (/^Agent .* started$/.test(said)) return "Started work";
  if (/^MCP /.test(said)) return "Asked the other website for a tool";
  if (/^Backend call: /.test(said)) return "Contacted another website";
  return said;
}

/**
 * The pop-up that opens from an agent card. The runtime fills it with the agent's instructions
 * and technical names; here the instructions are removed and the rest is put in plain words.
 * Every write compares first, so the page watcher settles.
 *
 * :param root: The assistant's root element.
 */
function polishModal(root) {
  const card = root.querySelector("#ns-modal-card");
  if (!card) return;
  for (const heading of card.querySelectorAll("h5")) {
    if (heading.textContent.trim() !== "Instructions") continue;
    const next = heading.nextElementSibling;
    if (next && (next.tagName === "PRE" || next.classList.contains("ns-mrole"))) next.remove();
    heading.remove();
  }
  const role = card.querySelector(".ns-mrole");
  if (role) {
    const [kind, ...rest] = role.textContent.split(" \u00b7 ");
    const plainKind = ROLE_WORDS[kind.trim()] || kind.trim();
    const address = rest.join(" \u00b7 ").split("/")[0].trim();
    setText(role, address ? `${plainKind} \u00b7 ${address}` : plainKind);
  }
  for (const row of card.querySelectorAll(".ns-mact")) setText(row, plainActivity(row.textContent));
}

/**
 * The Developer button says what it does and which way it is turned. It is the one way back
 * to the simple view. Every write compares first, so the page watcher settles.
 *
 * :param root: The assistant's root element.
 */
function polishDev(root) {
  const button = root.querySelector("#ns-devtoggle");
  if (!button) return;
  const on = root.dataset.dev === "true";
  setText(button, on ? "Back to the simple view" : "Show technical details");
  setAttr(button, "aria-pressed", on ? "true" : "false");
  setAttr(
    button,
    "title",
    on ? "Hide the technical details and go back to the simple view" : "Show how the assistants work, step by step",
  );
}

/** Once the technical view is off, a reload should stay simple, so ?dev=1 leaves the address. */
function dropDevFromAddress(root) {
  if (root.dataset.dev === "true") return;
  const url = new URL(location.href);
  if (url.searchParams.get("dev") !== "1") return;
  url.searchParams.delete("dev");
  history.replaceState(history.state, "", url);
}

/**
 * The runtime's technical log, with the dashes and the "mock" label in this site's words. A line
 * with neither is left alone, so the page watcher settles.
 *
 * :param text: One log line.
 * :return: The same line without dashes or the mock label.
 */
export function plainLogLine(text) {
  return String(text || "")
    .replace(/\[MOCK \u2014 not a real LLM\]/g, "[Normal mode]")
    .replace(/ \u2014 /g, " - ")
    .replace(/[\u2013\u2014]/g, "-");
}

/**
 * The runtime's consent card names the tokens and a mock price. A visitor needs the other
 * website's name only. The first line of the card already names it.
 *
 * :param text: The card's small line, such as "localhost:8081 \u00b7 est. ~156 tokens (~$0.00 (mock))".
 * :return: The host and a short note, or the same text when it has no estimate.
 */
export function plainConsentLine(text) {
  const said = String(text || "");
  const at = said.indexOf(" \u00b7 est.");
  return at < 0 ? said : `${said.slice(0, at)} (a separate website)`;
}

/** The settings heading that holds the setup name, the model and the save and delete buttons. */
export const SETUP_HEADING = "Manage this setup: name, model, save or delete";

/**
 * The runtime's message after a sign-in says the key is managed "in AI model settings", but the
 * setup name, the model and the save and delete buttons sit one step further in. This gives the
 * same message with the right places named. Its own output is left alone, so the page watcher
 * settles.
 *
 * :param text: The message, or any other text.
 * :return: The message with the right places named.
 */
export function plainConnectNote(text) {
  return String(text || "").replace(
    /use Manage this key on (Otari|OpenRouter) in (?:\u2699\ufe0f? ?)?AI model settings\./,
    (_, provider) =>
      `open AI model settings and press Manage this key on ${provider}. To rename this setup, pick another model, or save or delete it, open Manage this setup in the same place.`,
  );
}

/** The drop-down's two fixed choices. Every other choice is a model the runtime itself lists. */
export const MODEL_SITE = "";
export const MODEL_OTHER = "\u0000other";

/**
 * What the model drop-down shows. It never names a model of its own: the list is the runtime's.
 *
 * :param listed: The model names the runtime lists for this key. May be empty.
 * :param current: What the runtime's own model box holds now.
 * :param typing: True when the visitor chose to type a name.
 * :return: null when there is no list to pick from, or { options, selected, showBox }.
 */
export function modelChoices(listed, current, typing) {
  const names = [...new Set((listed || []).map((name) => String(name || "").trim()).filter(Boolean))];
  if (!names.length) return null;
  const now = String(current || "").trim();
  const options = [
    { value: MODEL_SITE, label: "This site's model" },
    ...names.map((name) => ({ value: name, label: name })),
    { value: MODEL_OTHER, label: "Type another model name" },
  ];
  if (typing || (now && !names.includes(now))) return { options, selected: MODEL_OTHER, showBox: true };
  return { options, selected: now, showBox: false };
}

/**
 * The settings in this site's words, with the model as a drop-down. The runtime's own model box
 * stays in the page and stays the one the runtime reads: a pick is written into it and its own
 * "input" event is fired, as if the visitor had typed the name.
 *
 * :param root: The assistant's root element.
 */
function polishSettings(root) {
  setText(root.querySelector(".ns-settings-advanced > summary"), SETUP_HEADING);
  for (const el of root.querySelectorAll("#ns-profile-hint, .ns-msg.bot")) {
    if (!(el.textContent || "").includes("Manage this key on")) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const plain = plainConnectNote(node.nodeValue);
      if (plain !== node.nodeValue) node.nodeValue = plain;
    }
  }
  const box = root.querySelector("#ns-model");
  const list = root.querySelector("#ns-model-options");
  if (!box || !list) return;
  let pick = root.querySelector("#model-pick");
  const choices = modelChoices(
    [...list.options].map((option) => option.value),
    box.value,
    pick?.dataset.typing === "true",
  );
  if (!choices) {
    // No list yet: the runtime's own box is the only way to name a model.
    pick?.remove();
    if (box.style.display) box.style.display = "";
    return;
  }
  if (!pick) {
    pick = document.createElement("select");
    pick.id = "model-pick";
    pick.addEventListener("change", () => {
      const typing = pick.value === MODEL_OTHER;
      pick.dataset.typing = typing ? "true" : "false";
      if (!typing) {
        box.value = pick.value;
        box.dispatchEvent(new Event("input", { bubbles: true }));
      }
      polishSettings(root);
      if (typing) box.focus();
    });
    box.before(pick);
    setAttr(box, "aria-label", "Model name");
  }
  const want = choices.options.map((option) => option.value).join("\n");
  if ([...pick.options].map((option) => option.value).join("\n") !== want) {
    pick.replaceChildren(
      ...choices.options.map((option) => {
        const el = document.createElement("option");
        el.value = option.value;
        el.textContent = option.label;
        return el;
      }),
    );
  }
  if (pick.value !== choices.selected) pick.value = choices.selected;
  const display = choices.showBox ? "" : "none";
  if (box.style.display !== display) box.style.display = display;
}

/** Tips under the chat's working line, for as long as it says that amaphupho is writing. */
export function showTips(root) {
  const list = root.querySelector("#ns-msgs");
  const row = list?.querySelector(".ns-turn-status");
  if (!row) return;
  if (row.querySelector(".ns-turn-status-text")?.textContent !== WRITING) dropTips(row);
  // The chat moved to its end before the tips made the line taller, so it moves on to the new
  // end. With very large letters the line is taller than the chat: then its first words show.
  else if (addTips(row)) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top;
}

function polishAssistantChrome() {
  const root = document.querySelector("#agent-app");
  if (!root) return;
  const inUse = root.querySelector("#ns-in-use");
  if (inUse && inUse.textContent === "In use: the demo mock, no real model") {
    inUse.textContent = "In use: Normal mode, no key needed";
  }
  const badge = root.querySelector(".ns-llmbadge");
  // Read the runtime's words before they are rewritten, so the pill agrees with the label.
  const plain = badge ? plainBadge(badge.className, badge.textContent) : null;
  const mode = showMode(root, plain?.state);
  if (badge && plain) {
    setText(badge, plain.text);
    if (badge.title !== plain.title) badge.title = plain.title;
    if (badge.dataset.state !== plain.state) badge.dataset.state = plain.state;
    if (plain.state === "normal" && !badge.classList.contains("normal")) badge.classList.add("normal");
  }
  const first = root.querySelector(".ns-msg.bot");
  if (first && /web of agents in action/i.test(first.textContent || "")) {
    first.textContent = mode.kind === "key" ? HELLO_KEY : HELLO_NORMAL;
  }
  const onItsWay = hasApprovedDream() || readingUnderWay();
  for (const el of root.querySelectorAll(".ns-turn-status-text, #ns-status-text")) {
    setText(el, plainStatus(el.textContent, onItsWay));
  }
  tryStep("The tips", () => showTips(root));
  for (const el of root.querySelectorAll(".ns-arole")) {
    if (ROLE_WORDS[el.textContent]) el.textContent = ROLE_WORDS[el.textContent];
  }
  // The runtime prints the other website's full address, which ends in a tool name. The
  // site's own name is enough for a visitor.
  for (const el of root.querySelectorAll(".ns-aaddr")) {
    const text = el.textContent || "";
    if (text.includes("/")) el.textContent = text.split("/")[0];
  }
  for (const el of root.querySelectorAll(".ns-consent-sub")) setText(el, plainConsentLine(el.textContent));
  for (const el of root.querySelectorAll(".ns-log *")) {
    if (el.children.length === 0) setText(el, plainLogLine(el.textContent));
  }
  polishModal(root);
  polishDev(root);
  polishSettings(root);
  const input = root.querySelector("#ns-input");
  if (input) setAttr(input, "aria-label", "Your dream or symbols");
  if (input && !input.getAttribute("placeholder")?.includes("snakes")) {
    input.setAttribute("placeholder", "Type a dream, or a few symbols such as snakes, water");
  }
  tryStep("Watching the readings", () => watchReadings(root));
}

/** The help button opens the settings and puts the cursor in the key box. It saves nothing. */
function bindSettingsButton() {
  const button = document.querySelector("#open-settings");
  const drawer = document.querySelector("#settings-details");
  if (!button || !drawer) return;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    drawer.open = true;
    drawer.scrollIntoView({ block: "nearest" });
    drawer.querySelector("#ns-key")?.focus();
  });
}

/**
 * The "Tell a dream" button jumps from the hero down to the chat, puts the cursor in the message
 * box and rings the box once the page has arrived, so the visitor sees where to type. If the
 * chat did not load, it still takes the visitor to the assistant instead of doing nothing.
 */
function bindHeroButton() {
  const button = document.querySelector("#cta-dream");
  if (!button) return;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.querySelector("#agent-app")?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    const input = document.querySelector("#ns-input");
    if (!input) return;
    // The page is already moving to the chat, so the focus must not start a second scroll.
    input.focus({ preventScroll: true });
    const bar = input.closest(".ns-inputbar");
    if (!bar) return;
    let rung = false;
    const ring = () => {
      if (rung) return;
      rung = true;
      bar.classList.remove("is-called");
      void bar.offsetWidth; // a second press starts the ring again
      bar.classList.add("is-called");
      setTimeout(() => bar.classList.remove("is-called"), 3200);
    };
    if (calm) return ring();
    // Ring when the page has stopped moving; the timer covers browsers with no "scrollend".
    window.addEventListener("scrollend", ring, { once: true });
    setTimeout(ring, 900);
  });
}

export async function start() {
  bindHeroButton();
  const siteBase = new URL("./", import.meta.url).href;
  try {
    // Normal mode goes in before the assistant starts, so the first reply is already clean.
    const { LlmClient } = await import("./runtime/llm.js");
    installNormalMode(LlmClient);
    await loadDrawer();
    const { boot } = await import("./runtime/index.js");
    await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    const asksFirst = installConfirmDialog();
    const namesOnly = installDictionaryGuard();
    if (!asksFirst || !namesOnly) throw new Error("The assistant's checks could not be put in place.");
    polishAssistantChrome();
    const root = document.querySelector("#agent-app");
    if (root) {
      const observer = new MutationObserver(() => polishAssistantChrome());
      observer.observe(root, { childList: true, subtree: true, characterData: true });
    }
    bindSettingsButton();
    if (root) bindReadingButtons(root);
    if (root) startReadings(root);
    resumeDeeperReading();
    // The runtime changes its model box without changing the page (a saved setup, a pasted key),
    // so the drop-down is brought in line after any click, pick or typing in the settings.
    const settings = root?.querySelector(".ns-settings-body");
    for (const kind of ["click", "change", "input"]) {
      settings?.addEventListener(kind, () => setTimeout(() => polishSettings(root), 0));
    }
    // Escape closes the agent pop-up, as the x button does.
    document.addEventListener("keydown", (event) => {
      const modal = document.querySelector("#ns-modal");
      if (event.key === "Escape" && modal && !modal.hidden) modal.hidden = true;
    });
    // The runtime's own click handler runs first, so the new state is already set here.
    root?.querySelector("#ns-devtoggle")?.addEventListener("click", () => {
      polishDev(root);
      dropDevFromAddress(root);
    });
  } catch (error) {
    // Never leave a chat that works without its checks.
    lockChat();
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  await start();
}
