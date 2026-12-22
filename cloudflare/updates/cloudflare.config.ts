// SPDX-License-Identifier: Apache-2.0
// The sign-up saver: a small Worker for the email updates box on the app page.
// It saves each address in a private key-value store in the site owner's
// Cloudflare account. The store is made on the first publish.
//
// Publish from this folder:
//   npm ci
//   cf deploy              the live Worker, at the address in `domains`
//   cf deploy --mode test  a test copy, at a workers.dev address, with its own store
//
// Read the list: see "Hosting the two sites" in the README.
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => {
	const test = mode === "test";
	return {
		worker: {
			name: test ? "amaphupho-updates-kit-test" : "amaphupho-updates-kit",
			compatibilityDate: "2026-11-27",
			entrypoint,
			// The live Worker has one address. Only the test copy uses workers.dev.
			workersDev: test,
			previewUrls: false,
			...(test ? {} : { domains: ["agentic-updates.amaphupho.co.za"] }),
			// No request logs, so no address is ever written to a log.
			observability: { enabled: false },
			env: {
				SIGNUPS: bindings.kv(),
				// The only page that may send the form, and where the visitor goes after.
				ALLOWED_ORIGINS: bindings.text("https://agentic.amaphupho.co.za"),
				THANKS_URL: bindings.text("https://agentic.amaphupho.co.za/thanks.html"),
			},
		},
	};
});
