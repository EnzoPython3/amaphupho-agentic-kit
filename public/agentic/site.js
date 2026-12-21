// SPDX-License-Identifier: Apache-2.0
// Boots the assistant on this page. Other sites load bridge/action-bridge.html.
// The runtime folder is copied by scripts/fetch-runtime.mjs and is not edited here.

import { DEEPER_READING_URL } from "./site-actions.js";
import { installNormalMode, mayAskDictionary } from "./normal-mode.js";

const DEEPER_READING_ACTION = "ask_amaphupho_for_deeper_reading";

function line(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

/**
 * Ask the visitor before amaphupho.co.za opens. The main control is a plain link, so the
 * visitor's own press opens the new tab; this page sends nothing with it.
 *
 * :param visitorWords: The visitor's own request, shown back to them in full.
 * :return: A promise of true when they pressed the link, false for "Not now", Escape or close.
 */
export function confirmDeeperReading(visitorWords) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";
    const heading = line("h2", "Open amaphupho.co.za for a deeper reading?");
    heading.id = `confirm-title-${Date.now()}`;
    // Start on the heading, which Enter cannot press.
    heading.tabIndex = -1;
    heading.autofocus = true;
    dialog.setAttribute("aria-labelledby", heading.id);

    // With a key, the AI model writes these words, so they are not called the visitor's own.
    const asked = line("p", "Your request, as the assistant understood it: ", "confirm-asked");
    asked.append(line("span", String(visitorWords || "a deeper reading"), "confirm-words"));

    const open = line("a", "Open amaphupho.co.za", "btn");
    open.href = DEEPER_READING_URL;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    const no = line("button", "Not now", "btn secondary decline");
    no.type = "button";
    const row = document.createElement("div");
    row.className = "confirm-actions";
    row.append(open, no);

    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };
    // The link's own default opens the tab. Wait a moment so the press is not lost.
    open.addEventListener("click", () => setTimeout(() => finish(true), 0));
    // A middle click opens the tab too, and sends no "click".
    open.addEventListener("auxclick", (event) => {
      if (event.button === 1) setTimeout(() => finish(true), 0);
    });
    no.addEventListener("click", () => finish(false));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(false);
    });
    dialog.addEventListener("close", () => finish(false));

    dialog.append(
      heading,
      asked,
      line("p", "This opens amaphupho.co.za in a new tab. It is a separate website."),
      line("p", "Your words, your journal and this chat are not sent with it. amaphupho.co.za will see that someone opened its page, as any website does."),
      line("p", "You sign in on amaphupho.co.za and tell your dream there."),
      row,
    );
    document.body.append(dialog);
    dialog.showModal();
  });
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
      return confirmDeeperReading(list[0].arguments?.visitorWords);
    }
    return typeof runtimeBox === "function" ? runtimeBox(items) : false;
  };
  return true;
}

/**
 * Let only symbol names go to the dream symbol dictionary, with a key or without one. A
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
        throw new Error("Only symbol names, separated by commas, may go to the dream symbol dictionary. Nothing was sent.");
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
const HELLO_KEY = "Tell me a dream, or a few symbols such as snakes, water. Your AI model writes the replies. Only symbol names go to the dream symbol dictionary, and only after you agree.";
const MODES = {
  normal: {
    pill: "Normal mode: no key needed",
    line: "Nothing you type leaves this browser, except symbol names after you agree on a card.",
    state: "No key is set. Normal mode needs none.",
  },
  key: {
    line: "What you type here, and journal notes the assistant reads, go to your AI provider. Only symbol names go to the dream symbol dictionary, after you agree.",
  },
  site: {
    pill: "An AI model is on",
    line: "What you type here, and journal notes the assistant reads, go to an AI provider. Only symbol names go to the dream symbol dictionary, after you agree.",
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
  [/Running Website Ask [Aa]maphupho For Deeper Reading…/, "Asking you before amaphupho.co.za opens…"],
  [/Website Ask [Aa]maphupho For Deeper Reading finished/, "You answered"],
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
  [/[Aa]maphupho Assistant/, "The assistant"],
  [/Dictionary Reader/, "The dictionary"],
  [/^Journal Keeper/, "The journal keeper"],
  [/Journal Keeper/, "the journal keeper"],
  [/^Dream Symbol Lexicon/, "The dream symbol dictionary"],
  [/Dream Symbol Lexicon/, "the dream symbol dictionary"],
];
const ROLE_WORDS = {
  "your concierge": "your dream assistant",
  "partner network": "a separate website",
  "linked partner network": "a separate website",
  "hosted MCP server": "a tool on another website",
};

/** A runtime status line in this site's words. A line it does not know is left as it is. */
export function plainStatus(text) {
  let out = String(text || "");
  for (const [from, to] of STATUS_WORDS) out = out.replace(from, to);
  return out;
}

function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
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
function showMode(root) {
  const mode = currentMode(root);
  const words = MODES[mode.kind];
  const pill = document.querySelector("#mode-pill");
  setText(pill, mode.kind === "key" ? "Your key is on" : words.pill);
  if (pill) {
    pill.classList.toggle("key-on", mode.kind === "key");
    pill.classList.toggle("problem", mode.kind === "nokey");
  }
  setText(document.querySelector("#mode-line"), words.line);
  const row = document.querySelector("#assistant-status");
  if (row && row.dataset.mode !== mode.kind) row.dataset.mode = mode.kind;
  setText(document.querySelector("#key-state"), mode.kind === "key" ? `Your key is on: ${mode.detail}.` : words.state);
  return mode;
}

function polishAssistantChrome() {
  const root = document.querySelector("#agent-app");
  if (!root) return;
  const inUse = root.querySelector("#ns-in-use");
  if (inUse && inUse.textContent === "In use: the demo mock, no real model") {
    inUse.textContent = "In use: Normal mode, no key needed";
  }
  const mode = showMode(root);
  const badge = root.querySelector(".ns-llmbadge.mock");
  if (badge && badge.textContent !== "Normal mode") {
    badge.textContent = "Normal mode";
    badge.title = "Works without a key. Open AI model settings to connect Otari or another provider.";
    badge.classList.add("normal");
  }
  const first = root.querySelector(".ns-msg.bot");
  if (first && /web of agents in action/i.test(first.textContent || "")) {
    first.textContent = mode.kind === "key" ? HELLO_KEY : HELLO_NORMAL;
  }
  for (const el of root.querySelectorAll(".ns-turn-status-text, #ns-status-text")) {
    setText(el, plainStatus(el.textContent));
  }
  for (const el of root.querySelectorAll(".ns-arole")) {
    if (ROLE_WORDS[el.textContent]) el.textContent = ROLE_WORDS[el.textContent];
  }
  // The runtime prints the other website's full address, which ends in a tool name. The
  // site's own name is enough for a visitor.
  for (const el of root.querySelectorAll(".ns-aaddr")) {
    const text = el.textContent || "";
    if (text.includes("/")) el.textContent = text.split("/")[0];
  }
  const input = root.querySelector("#ns-input");
  if (input && !input.getAttribute("placeholder")?.includes("snakes")) {
    input.setAttribute("placeholder", "Type a dream, or a few symbols such as snakes, water");
  }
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

export async function start() {
  const siteBase = new URL("./", import.meta.url).href;
  try {
    // Normal mode goes in before the assistant starts, so the first reply is already clean.
    const { LlmClient } = await import("./runtime/llm.js");
    installNormalMode(LlmClient);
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
  } catch (error) {
    // Never leave a chat that works without its checks.
    lockChat();
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  await start();
}
