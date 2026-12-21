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

    const asked = line("p", "You asked: ", "confirm-asked");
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
  if (!engine) return;
  const runtimeBox = engine.onActionConfirm;
  engine.onActionConfirm = async (items) => {
    const list = Array.isArray(items) ? items : [];
    if (list.length === 1 && list[0]?.action === DEEPER_READING_ACTION) {
      return confirmDeeperReading(list[0].arguments?.visitorWords);
    }
    return typeof runtimeBox === "function" ? runtimeBox(items) : false;
  };
}

/**
 * Let only symbol names go to the dream symbol dictionary, with a key or without one. A
 * request that is anything else is stopped before the card, so nothing is sent.
 */
function installDictionaryGuard() {
  const engine = window.__nsweb?.engine;
  if (!engine || engine.requestConsent?.namesOnly) return;
  const ask = engine.requestConsent.bind(engine);
  const guarded = async (info, composition) => {
    if (info?.kind === "network" && !mayAskDictionary(info.requestText).ok) {
      throw new Error("Only symbol names, separated by commas, may go to the dream symbol dictionary. Nothing was sent.");
    }
    return ask(info, composition);
  };
  guarded.namesOnly = true;
  engine.requestConsent = guarded;
}

function polishAssistantChrome() {
  const root = document.querySelector("#agent-app");
  if (!root) return;
  const badge = root.querySelector(".ns-llmbadge.mock");
  if (badge && badge.textContent !== "Normal mode") {
    badge.textContent = "Normal mode";
    badge.title = "Works without a key. Open AI model settings to connect Otari or another provider.";
    badge.classList.add("normal");
  }
  const first = root.querySelector(".ns-msg.bot");
  if (first && /web of agents in action/i.test(first.textContent || "")) {
    first.textContent = "Normal mode is ready. Ask what you have written, save a note, count symbols that return, or ask for a reading with names such as snakes, water.";
  }
  const inUse = root.querySelector("#ns-in-use");
  if (inUse && inUse.textContent === "In use: the demo mock, no real model") {
    inUse.textContent = "In use: Normal mode, no key needed";
  }
  const input = root.querySelector("#ns-input");
  if (input && !input.getAttribute("placeholder")?.includes("snakes")) {
    input.setAttribute("placeholder", "Ask about your journal, or name symbols such as snakes, water");
  }
}

export async function start() {
  const status = document.querySelector("#assistant-status");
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
    installConfirmDialog();
    installDictionaryGuard();
    polishAssistantChrome();
    const root = document.querySelector("#agent-app");
    if (root) {
      const observer = new MutationObserver(() => polishAssistantChrome());
      observer.observe(root, { childList: true, subtree: true, characterData: true });
    }
    if (status) {
      status.textContent = "Assistant connected in Normal mode. The journal stays in this browser.";
    }
  } catch (error) {
    if (status) {
      status.textContent = "The assistant could not load. The journal on this page still works.";
    }
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  await start();
}
