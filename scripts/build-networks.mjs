// SPDX-License-Identifier: Apache-2.0
// Rebuild both published networks from HOCON, using a starter-kit checkout.

import { cp, mkdir } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const kit = process.env.AGENTIC_WEB || path.join(root, ".cache", "agentic-web");
const builder = path.join(kit, "skills/agentify-website/scripts/build_network.mjs");

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", args, { cwd: root, stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`build_network failed (${code})`));
    });
  });
}

async function copyWellKnown(site) {
  const from = path.join(site, ".well-known");
  const to = path.join(site, "well-known");
  await mkdir(to, { recursive: true });
  await cp(from, to, { recursive: true });
}

await run([
  builder,
  "public/agentic/amaphupho.hocon",
  "--manifest",
  "public/agentic/agent-manifest.json",
  "--runtime",
  "public/agentic/runtime",
]);
await copyWellKnown("public/agentic");

await run([
  builder,
  "agentic-peers/dream-symbol-lexicon/dream_symbol_lexicon.hocon",
  "--manifest",
  "agentic-peers/dream-symbol-lexicon/agent-manifest.json",
  "--runtime",
  "agentic-peers/dream-symbol-lexicon/runtime",
]);
await copyWellKnown("agentic-peers/dream-symbol-lexicon");
console.log("Rebuilt both networks.");
