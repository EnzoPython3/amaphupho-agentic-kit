// SPDX-License-Identifier: Apache-2.0
// Boots the lexicon assistant on this page. Other sites do not load this file;
// they load bridge/action-bridge.html.
// The runtime folder is not in this kit. Copy it from
// https://github.com/cognizant-ai-labs/agentic-web
// at skills/agentify-website/runtime/ into ./runtime/ before this page can connect.

export async function start() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    if (status) status.textContent = "Assistant connected to this page.";
  } catch (error) {
    if (status) status.textContent = "The assistant could not load. The symbol list above still works.";
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  await start();
}
