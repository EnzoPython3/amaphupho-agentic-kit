// SPDX-License-Identifier: Apache-2.0
// The Worker. All the work is in signup.js, which is plain JavaScript so the
// repo's own tests can run it without a build.
import { handleSignup } from "./signup.js";

interface Env {
	SIGNUPS: KVNamespace;
	ALLOWED_ORIGINS: string;
	THANKS_URL: string;
}

export default {
	fetch(request: Request, env: Env) {
		return handleSignup(request, env);
	},
} satisfies ExportedHandler<Env>;
