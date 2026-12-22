// SPDX-License-Identifier: Apache-2.0
// The dictionary peer on Cloudflare: its own site, a second origin.
// Static files only, served from this folder. No code of ours runs on the host.
//
// Publish from this folder, after the runtime is fetched:
//   node fetch-runtime.mjs
//   cf deploy .              the live site, at the address in `domains`
//   cf deploy . --mode test  a test copy, at a workers.dev address
//
// Headers come from _headers and the page rewrites from _redirects.
// .assetsignore keeps the files that are not part of the site off the host.
//
// This is a plain export, so the repo needs no extra package to read it.

export default ({ mode }: { mode?: string }) => {
  const test = mode === "test";
  return {
    worker: {
      name: test ? "amaphupho-dictionary-kit-test" : "amaphupho-dictionary-kit",
      compatibilityDate: "2026-12-01",
      // The live site has one address. Only the test copy uses workers.dev.
      workersDev: test,
      previewUrls: false,
      ...(test ? {} : { domains: ["agentic-dictionary.amaphupho.co.za"] }),
      // No request logs.
      observability: { enabled: false },
      assets: {
        // A file is served at exactly its own path, so the bridge page is
        // never redirected. _redirects maps / and /dream_symbol_lexicon.
        htmlHandling: "none",
        notFoundHandling: "404-page",
      },
    },
  };
};
