// SPDX-License-Identifier: Apache-2.0
// The page amaphupho sends a visitor back to after they sign up or sign in. It has no chat.
// It finishes the sign-in and goes straight on to the page the visitor came from.

import { finishSignIn } from "./amaphupho-account.js";

/** What to say when the sign-in did not finish. In every case nothing was sent and no credit was used. */
export const RETURN_WORDS = {
  cancelled: "You chose not to connect your amaphupho account. Nothing was sent and no credit was used.",
  state: "This return did not match a sign-in started in this tab, so it was not used. Nothing was sent. Go back to the chat and press Get a deeper reading again.",
  late: "The sign-in took too long, so it was not used. Nothing was sent. Go back to the chat and press Get a deeper reading again.",
  no_sign_in: "No sign-in was waiting in this tab. Nothing was sent. Go back to the chat and press Get a deeper reading.",
  off: "A deeper reading with your amaphupho account is not open on this site yet. Nothing was sent.",
  failed: "The sign-in could not be finished just now. Nothing was sent and no credit was used. Go back to the chat and try again.",
};

async function finish() {
  const search = window.location.search;
  // The one-time code leaves the address bar and the history at once.
  window.history.replaceState(null, "", window.location.pathname);
  const result = await finishSignIn(search);
  const back = `${result.returnTo}#agent-app`;
  const link = document.querySelector("#return-link");
  if (link) link.setAttribute("href", back);
  if (result.ok) {
    window.location.replace(back);
    return;
  }
  const note = document.querySelector("#return-note");
  if (note) note.textContent = RETURN_WORDS[result.reason] || RETURN_WORDS.failed;
}

if (typeof window !== "undefined") {
  await finish();
}
