// SPDX-License-Identifier: Apache-2.0
// The app site on Cloudflare: static files only, served from public/.
// No code of ours runs on the host.
//
// Publish, after the runtime is fetched:
//   node scripts/fetch-runtime.mjs
//   cf deploy ./public              the live site, at the address in `domains`
//   cf deploy ./public --mode test  a test copy, at a workers.dev address
//
// Headers come from public/_headers and the two page rewrites from
// public/_redirects. The dictionary peer has its own cloudflare.config.ts.
//
// This is a plain export, so the repo needs no extra package to read it.

export default ({ mode }: { mode?: string }) => {
  const test = mode === "test";
  return {
    worker: {
      name: test ? "amaphupho-agentic-kit-test" : "amaphupho-agentic-kit",
      compatibilityDate: "2026-12-01",
      // The live site has one address. Only the test copy uses workers.dev.
      workersDev: test,
      previewUrls: false,
      ...(test ? {} : { domains: ["agentic.amaphupho.co.za"] }),
      // No request logs.
      observability: { enabled: false },
      assets: {
        // A file is served at exactly its own path, so thanks.html and the
        // bridge page are never redirected. _redirects maps / and /agentic/.
        htmlHandling: "none",
        // A missing page gets a real 404 status and public/404.html.
        notFoundHandling: "404-page",
      },
    },
  };
};
