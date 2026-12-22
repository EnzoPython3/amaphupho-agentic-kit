// SPDX-License-Identifier: Apache-2.0
// Point the app site at the dictionary peer origin in peer-origin.json.
// Run this after you deploy the peer to its own address.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const originFile = path.join(root, "peer-origin.json");

function usage() {
  console.error("Usage: node scripts/set-peer-origin.mjs [https://your-peer.example]");
}

function normalize(origin) {
  const url = new URL(origin);
  if (url.protocol !== "https:" && url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("Use an https origin, or a local http origin while testing.");
  }
  return url.origin;
}

async function replaceIn(file, from, to) {
  const current = await readFile(file, "utf8");
  if (!current.includes(from) && !current.includes(to)) {
    throw new Error(`${file} does not name the previous peer origin.`);
  }
  const next = current.split(from).join(to);
  if (next !== current) await writeFile(file, next);
}

const requested = process.argv[2];
const stored = JSON.parse(await readFile(originFile, "utf8"));
const nextOrigin = normalize(requested || stored.origin);
const previous = stored.origin;

if (requested) {
  stored.origin = nextOrigin;
  await writeFile(originFile, `${JSON.stringify(stored, null, 2)}\n`);
}

const files = [
  "netlify.toml",
  "public/_headers",
  "scripts/serve-public.mjs",
  "public/agentic/agent-manifest.json",
  "public/agentic/amaphupho.hocon",
  "public/agentic/amaphupho.network.json",
  "public/index.html",
  "public/agentic/index.html",
  "public/404.html",
  "public/thanks.html",
];

if (previous && previous !== nextOrigin) {
  for (const relative of files) {
    await replaceIn(path.join(root, relative), previous, nextOrigin);
  }
} else {
  for (const relative of files) {
    const text = await readFile(path.join(root, relative), "utf8");
    if (!text.includes(nextOrigin)) {
      throw new Error(`${relative} does not name ${nextOrigin}. Pass the new origin as an argument.`);
    }
  }
}

console.log(`Dictionary peer origin: ${nextOrigin}`);
if (!requested) usage();
