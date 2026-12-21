// SPDX-License-Identifier: Apache-2.0
// Boots the dictionary assistant on this page. Other sites load bridge/action-bridge.html.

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
    first.textContent = "Normal mode is ready. Ask with symbol names such as snakes, water. Do not paste a dream.";
  }
}

export async function start() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    polishAssistantChrome();
    const root = document.querySelector("#agent-app");
    if (root) {
      const observer = new MutationObserver(() => polishAssistantChrome());
      observer.observe(root, { childList: true, subtree: true, characterData: true });
    }
    if (status) status.textContent = "Assistant connected in Normal mode. This dictionary answers names only.";
  } catch (error) {
    if (status) status.textContent = "The assistant could not load. The symbol list above still works.";
    console.error("Assistant startup failed", error);
  }
}

if (typeof window !== "undefined") {
  await start();
}
