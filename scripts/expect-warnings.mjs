// SPDX-License-Identifier: Apache-2.0
// Run a command and allow only the two known partner-rule warnings.

import { spawn } from "node:child_process";

const ALLOWED = new Set([
  "WARNING: partner_rules differs from templates/network.hocon. Copy it unchanged, with website_<read_action> replaced by the read action that gives the partner's link.",
  "WARNING: amaphupho_assistant: calls a partner, but its instructions lack {partner_rules}. Keep the template's partner rules.",
]);

const separator = process.argv.indexOf("--");
const command = separator === -1 ? [] : process.argv.slice(separator + 1);
if (!command.length) {
  console.error("Usage: node scripts/expect-warnings.mjs -- <command> [args]");
  process.exit(2);
}

const child = spawn(command[0], command.slice(1), { stdio: ["inherit", "pipe", "pipe"] });
let output = "";
function collect(chunk) {
  const text = String(chunk);
  output += text;
  process.stdout.write(text);
}
child.stdout.on("data", collect);
child.stderr.on("data", (chunk) => {
  const text = String(chunk);
  output += text;
  process.stderr.write(text);
});

child.on("close", (code) => {
  const unexpected = [];
  for (const line of output.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("WARNING:")) continue;
    if (!ALLOWED.has(trimmed)) unexpected.push(trimmed);
  }
  if (unexpected.length) {
    console.error("Unexpected warnings:");
    for (const line of unexpected) console.error(line);
    process.exit(1);
  }
  process.exit(code === null ? 1 : code);
});
