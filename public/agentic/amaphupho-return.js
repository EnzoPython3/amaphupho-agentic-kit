// SPDX-License-Identifier: Apache-2.0
// The page amaphupho sends a visitor back to after they sign up or sign in. It has no chat.
// It finishes the sign-in and goes straight on to the page the visitor came from.
//
// Finishing takes a few seconds, and leaving the page in that time cuts the sign-in off. So
// nothing on it can be pressed until the sign-in has failed or takes too long.

import { finishSignIn, forgetReturn, returnPlace } from "./amaphupho-account.js";

/** After this long without an answer the page says so and lets the visitor go. */
export const LONG_WAIT_MS = 10 * 1000;

/** While the sign-in is being finished. The page's own first words are for when this file never loads. */
export const WAITING = "Finishing your sign-in. This can take a few seconds. Please wait here: the chat opens by itself.";

/** What to say when the sign-in did not finish. In every case nothing was sent and no credit was used. */
export const RETURN_WORDS = {
  cancelled: "You chose not to connect your amaphupho account. Nothing was sent and no credit was used.",
  state: "This return did not match a sign-in started in this tab, so it was not used. Nothing was sent. Go back to the chat and press Get a deeper reading again.",
  late: "The sign-in took too long, so it was not used. Nothing was sent. Go back to the chat and press Get a deeper reading again.",
  no_sign_in: "No sign-in was waiting in this tab. Nothing was sent. Go back to the chat and press Get a deeper reading.",
  off: "A deeper reading with your amaphupho account is not open on this site yet. Nothing was sent.",
  failed: "The sign-in could not be finished just now. Nothing was sent and no credit was used. Go back to the chat and try again.",
  slow: "This is taking longer than it should. You can wait a little more, or go back to the chat and sign in again there. Nothing was sent and no credit was used.",
};

/**
 * Finish the sign-in and go on to the chat. When it fails, say so here and show the way back.
 *
 * :param win: The page's window. Tests pass their own.
 * :param over: For tests: other values for the outside world of the sign-in.
 */
export async function finishReturn(win, over) {
  const doc = win.document;
  const search = win.location.search;
  // The one-time code leaves the address bar and the history at once.
  win.history.replaceState(null, "", win.location.pathname);
  const link = doc.querySelector("#return-link");
  const letGo = (free) => {
    for (const part of doc.querySelectorAll(".site-header, .site-footer")) part.inert = !free;
    doc.querySelector("#return-way").hidden = !free;
  };
  const say = (words) => { doc.querySelector("#return-note").textContent = words; };
  const stop = (words) => {
    say(words);
    letGo(true);
  };

  link.href = `${returnPlace(over)}#agent-app`;
  letGo(false);
  say(WAITING);
  const slow = win.setTimeout(() => stop(RETURN_WORDS.slow), LONG_WAIT_MS);
  const result = await finishSignIn(search, over);
  win.clearTimeout(slow);

  // The chat page tells about a sign-in that was cut off, and offers it again.
  if (result.ok || result.reason === "cut_off") {
    win.location.replace(`${result.returnTo}#agent-app`);
    return;
  }
  // Whichever link the visitor presses now, they have read it here: the chat does not tell it again.
  doc.addEventListener("click", () => forgetReturn(over));
  stop(RETURN_WORDS[result.reason] || RETURN_WORDS.failed);
}

if (typeof window !== "undefined") {
  await finishReturn(window);
}
