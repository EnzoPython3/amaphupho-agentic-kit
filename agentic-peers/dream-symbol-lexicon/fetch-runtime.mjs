// SPDX-License-Identifier: Apache-2.0
// Copy the pinned starter-kit runtime into this peer folder.
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const UPSTREAM = "https://github.com/cognizant-ai-labs/agentic-web.git";
const PIN = "845c2806f84c86d7d653c50ed577fda670ce138f";
const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.join(here, ".cache", "agentic-web");
const dest = path.join(here, "runtime");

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

await rm(kit, { recursive: true, force: true });
await mkdir(kit, { recursive: true });
await run("git", ["init"], kit);
await run("git", ["remote", "add", "origin", UPSTREAM], kit);
await run("git", ["fetch", "--depth", "1", "origin", PIN], kit);
await run("git", ["checkout", "--detach", "FETCH_HEAD"], kit);
await rm(dest, { recursive: true, force: true });
await cp(path.join(kit, "skills/agentify-website/runtime"), dest, { recursive: true });
console.log(`Fetched peer runtime ${PIN}`);
