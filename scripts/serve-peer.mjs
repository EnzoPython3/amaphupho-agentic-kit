// SPDX-License-Identifier: Apache-2.0
// Serve the dictionary peer with CORS, well-known rewrites, and open bridge framing.

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".hocon": "text/plain; charset=utf-8",
};

const PAGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.otari.ai https://eu.api.otari.ai https://otari.ai https://openrouter.ai; frame-ancestors 'none'; base-uri 'self'";
const BRIDGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors *";
const WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

function option(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (!value) throw new Error(`Pass a value after ${name}.`);
  return value;
}

function rewrite(urlPath) {
  if (urlPath === "/dream_symbol_lexicon" || urlPath === "/dream_symbol_lexicon/") return "/index.html";
  if (urlPath.startsWith("/.well-known/")) return `/well-known/${urlPath.slice("/.well-known/".length)}`;
  return urlPath;
}

function headersFor(urlPath, filePath) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": PAGE_CSP,
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store",
    "Content-Type": TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
  };
  if (urlPath.startsWith("/.well-known/") || urlPath.startsWith("/well-known/")) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    headers["Cross-Origin-Resource-Policy"] = "cross-origin";
  }
  if (urlPath === "/runtime/sandbox-worker.js") headers["Content-Security-Policy"] = WORKER_CSP;
  if (urlPath === "/bridge" || urlPath.startsWith("/bridge/")) {
    delete headers["X-Frame-Options"];
    headers["Content-Security-Policy"] = BRIDGE_CSP;
  }
  return headers;
}

async function fileFor(root, urlPath) {
  const rewritten = rewrite(urlPath);
  const candidates = [rewritten];
  if (rewritten === "/" || rewritten.endsWith("/")) candidates.push(`${rewritten.replace(/\/$/, "")}/index.html`);
  else candidates.push(`${rewritten}/index.html`);
  for (const candidate of candidates) {
    const target = path.resolve(root, `.${candidate}`);
    if (target !== root && !target.startsWith(`${root}${path.sep}`)) continue;
    try {
      const info = await stat(target);
      if (info.isFile()) return target;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

export function startServer(root, port) {
  const server = createServer(async (request, response) => {
    const urlPath = new URL(request.url || "/", "http://127.0.0.1").pathname;
    const file = await fileFor(root, urlPath);
    if (!file) {
      const headers = headersFor(urlPath, ".txt");
      response.writeHead(404, headers);
      response.end(request.method === "HEAD" ? "" : "Not found");
      return;
    }
    const body = await readFile(file);
    const headers = headersFor(urlPath, file);
    headers["Content-Length"] = Buffer.byteLength(body);
    response.writeHead(200, headers);
    response.end(request.method === "HEAD" ? "" : body);
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const argv = process.argv.slice(2);
  const root = path.resolve(option(argv, "--root", "agentic-peers/dream-symbol-lexicon"));
  const port = Number(option(argv, "--port", "8081"));
  const server = await startServer(root, port);
  const address = server.address();
  console.log(`Serving ${root} at http://127.0.0.1:${address.port}/`);
}
