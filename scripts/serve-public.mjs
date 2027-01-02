// SPDX-License-Identifier: Apache-2.0
// Serve the public/ folder with the same header result as netlify.toml
// and public/_headers.
// On Netlify, a /* header stays on the bridge, so the edge function drops
// X-Frame-Options there. This server sends that finished result directly.
//
// For testing both sites on one computer, add --peer-origin http://localhost:8081. The
// page is then served as if the dictionary lived there. No file on disk is changed.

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
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".hocon": "text/plain; charset=utf-8",
};

const PAGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://agentic-dictionary.amaphupho.co.za https://open-docent-aic.open-docent.workers.dev https://api.otari.ai https://eu.api.otari.ai https://otari.ai https://openrouter.ai https://www.amaphupho.co.za; frame-src 'self' https://agentic-dictionary.amaphupho.co.za https://open-docent-aic.open-docent.workers.dev; base-uri 'self'; frame-ancestors 'none'";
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
  if (urlPath.startsWith("/.well-known/")) {
    return `/well-known/${urlPath.slice("/.well-known/".length)}`;
  }
  if (urlPath.startsWith("/agentic/.well-known/")) {
    return `/agentic/well-known/${urlPath.slice("/agentic/.well-known/".length)}`;
  }
  return urlPath;
}

function headersFor(urlPath, filePath) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": PAGE_CSP,
    "Cache-Control": "no-store",
  };
  const type = TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  headers["Content-Type"] = type;
  if (
    urlPath.startsWith("/.well-known/")
    || urlPath.startsWith("/well-known/")
    || urlPath.startsWith("/agentic/.well-known/")
    || urlPath.startsWith("/agentic/well-known/")
  ) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    headers["Access-Control-Allow-Origin"] = "*";
    headers["Cross-Origin-Resource-Policy"] = "cross-origin";
  }
  if (urlPath === "/" || urlPath === "/index.html" || urlPath === "/agentic" || urlPath.startsWith("/agentic/")) {
    headers["Access-Control-Allow-Origin"] = "*";
    headers["Cross-Origin-Resource-Policy"] = "cross-origin";
  }
  if (urlPath === "/agentic/runtime/sandbox-worker.js") {
    headers["Content-Security-Policy"] = WORKER_CSP;
  }
  if (urlPath === "/agentic/bridge" || urlPath.startsWith("/agentic/bridge/")) {
    delete headers["X-Frame-Options"];
    headers["Content-Security-Policy"] = BRIDGE_CSP;
  }
  return headers;
}

async function fileFor(root, urlPath) {
  let decoded = urlPath;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  // The host reads these two files and never serves them.
  if (/(^|\/)_(headers|redirects)$/.test(decoded)) return null;
  const rewritten = rewrite(decoded);
  const candidates = [rewritten];
  if (rewritten === "/" || rewritten.endsWith("/")) {
    candidates.push(`${rewritten.replace(/\/$/, "")}/index.html`);
  } else {
    candidates.push(`${rewritten}/index.html`);
  }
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

const SWAPPED = new Set([".html", ".js", ".json", ".hocon"]);

/**
 * Start the server.
 *
 * :param root: The folder to serve.
 * :param port: The port to listen on.
 * :param swap: For local testing only: { from, to }, the dictionary's published origin
 *     and the local one to serve in its place. Leave out to serve the files as they are.
 * :return: A promise of the listening server.
 */
export function startServer(root, port, swap = null) {
  const swapped = (text) => (swap ? text.split(swap.from).join(swap.to) : text);
  const server = createServer(async (request, response) => {
    const urlPath = new URL(request.url || "/", "http://127.0.0.1").pathname;
    const file = await fileFor(root, urlPath);
    if (!file) {
      const fallback = await fileFor(root, "/404.html");
      const headers = headersFor(urlPath, fallback || ".txt");
      headers["Content-Security-Policy"] = swapped(headers["Content-Security-Policy"]);
      response.writeHead(404, headers);
      if (request.method === "HEAD") {
        response.end("");
        return;
      }
      response.end(fallback ? await readFile(fallback) : "Not found");
      return;
    }
    let body = await readFile(file);
    if (swap && SWAPPED.has(path.extname(file).toLowerCase())) {
      body = Buffer.from(swapped(body.toString("utf8")));
    }
    const headers = headersFor(urlPath, file);
    headers["Content-Security-Policy"] = swapped(headers["Content-Security-Policy"]);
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
  const root = path.resolve(option(argv, "--root", "public"));
  const port = Number(option(argv, "--port", "8080"));
  const local = option(argv, "--peer-origin", "");
  let swap = null;
  if (local) {
    const published = JSON.parse(await readFile(path.resolve("peer-origin.json"), "utf8")).origin;
    swap = { from: published, to: new URL(local).origin };
  }
  const server = await startServer(root, port, swap);
  const address = server.address();
  console.log(`Serving ${root} at http://127.0.0.1:${address.port}/`);
  if (swap) console.log(`Local test: the dictionary is read from ${swap.to} in place of ${swap.from}.`);
}
