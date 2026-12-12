// SPDX-License-Identifier: Apache-2.0
// Boots the assistant on this page. Other sites load bridge/action-bridge.html.
// The runtime folder is copied by scripts/fetch-runtime.mjs and is not edited here.

export async function start() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    if (status) {
      status.textContent = "Assistant connected. The journal on this page is a sample. Nothing is saved.";
    }
  } catch (error) {
    if (status) {
      status.textContent = "The assistant could not load. Fetch the runtime, then reload. The page is still here.";
    }
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  await start();
}
