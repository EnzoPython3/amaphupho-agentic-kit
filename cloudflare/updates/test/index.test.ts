// SPDX-License-Identifier: Apache-2.0
// One pass through the real Workers runtime with a real (local) store.
// The full set of cases is in agentic/updates-signup.test.mjs at the repo root.
import { env, SELF } from "cloudflare:test";
import { expect, it } from "vite-plus/test";

it("saves a sign-up and sends the visitor to the thanks page", async () => {
	const response = await SELF.fetch("https://updates.example/", {
		method: "POST",
		redirect: "manual",
		headers: {
			Origin: "https://agentic.amaphupho.co.za",
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: "form-name=updates&bot-field=&email=Reader%40Example.org",
	});
	expect(response.status).toBe(303);
	expect(response.headers.get("Location")).toBe("https://agentic.amaphupho.co.za/thanks.html");
	expect(response.headers.get("Set-Cookie")).toBeNull();
	const saved = JSON.parse((await env.SIGNUPS.get("signup:reader@example.org")) ?? "null");
	expect(saved.email).toBe("reader@example.org");
});
