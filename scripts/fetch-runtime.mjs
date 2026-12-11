// SPDX-License-Identifier: Apache-2.0
// Copy the starter kit runtime at one commit. The files are copied as they are.
// This script does not change them.

import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

export const UPSTREAM = "https://github.com/cognizant-ai-labs/agentic-web.git";
export const PIN = "845c2806f84c86d7d653c50ed577fda670ce138f";
export const RUNTIME_REL = "skills/agentify-website/runtime";

const DESTINATIONS = [
  "public/agentic/runtime",
  "agentic-peers/dream-symbol-lexicon/runtime",
];

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} failed (${code}): ${stderr.trim()}`));
    });
  });
}

function keepDir(argv) {
  const index = argv.indexOf("--keep");
  if (index === -1) return null;
  const value = argv[index + 1];
  if (!value) throw new Error("Pass a folder after --keep.");
  return path.resolve(value);
}

async function cloneAt(pin, dest) {
  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  await run("git", ["init"], dest);
  await run("git", ["remote", "add", "origin", UPSTREAM], dest);
  await run("git", ["fetch", "--depth", "1", "origin", pin], dest);
  await run("git", ["checkout", "--detach", "FETCH_HEAD"], dest);
}

export async function fetchRuntime(options = {}) {
  const root = options.root || process.cwd();
  const pin = options.pin || PIN;
  const kit = options.keep || path.join(root, ".cache", "agentic-web");
  await cloneAt(pin, kit);
  const source = path.join(kit, RUNTIME_REL);
  for (const relative of DESTINATIONS) {
    const dest = path.join(root, relative);
    await rm(dest, { recursive: true, force: true });
    await cp(source, dest, { recursive: true });
  }
  return { pin, kit, destinations: DESTINATIONS };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const keep = keepDir(process.argv.slice(2));
  const result = await fetchRuntime({ keep: keep || undefined });
  console.log(`Fetched runtime ${result.pin}`);
  for (const relative of result.destinations) {
    console.log(`  ${relative}`);
  }
  if (keep) console.log(`Starter kit checkout: ${result.kit}`);
}
