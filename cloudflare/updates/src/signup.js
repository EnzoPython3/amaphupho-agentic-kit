// SPDX-License-Identifier: Apache-2.0
// The sign-up saver. It takes the email updates form from the app page,
// saves the address in a private key-value store, and sends the visitor to
// the thanks page. It sets no cookie and keeps no log. It never sees the
// chat, the journal or a dream.

const MAX_BODY_BYTES = 2048;
const MAX_EMAIL_LENGTH = 254;
const EMAIL = /^[^\s@<>()"',;:\\]+@[^\s@<>()"',;:\\]+\.[a-z]{2,}$/i;

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

function text(status, message, extra = {}) {
  return new Response(`${message}\n`, {
    status,
    headers: { ...BASE_HEADERS, "Content-Type": "text/plain; charset=utf-8", ...extra },
  });
}

function thanks(env) {
  return new Response(null, { status: 303, headers: { ...BASE_HEADERS, Location: env.THANKS_URL } });
}

/** A tidy lower-case address, or "" when the value is not one. */
export function cleanEmail(value) {
  const email = String(value ?? "").trim().toLowerCase();
  if (!email || email.length > MAX_EMAIL_LENGTH) return "";
  return EMAIL.test(email) ? email : "";
}

export function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export async function handleSignup(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== "/") return text(404, "Nothing here.");
  if (request.method !== "POST") {
    return text(405, "This address only takes the email updates form.", { Allow: "POST" });
  }

  // A browser names the page a form was sent from. Only the app page may send.
  const origin = request.headers.get("Origin") ?? "";
  if (!allowedOrigins(env).includes(origin)) return text(403, "This form can only be sent from the amaphupho page.");

  const type = (request.headers.get("Content-Type") ?? "").toLowerCase();
  if (!type.startsWith("application/x-www-form-urlencoded")) return text(415, "Send the form as it is on the page.");

  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY_BYTES) return text(413, "That is too long.");
  const body = await request.text();
  if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) return text(413, "That is too long.");

  const form = new URLSearchParams(body);

  // The hidden trap field. A person never fills it in, so this is a robot:
  // show it the thanks page and save nothing.
  if ((form.get("bot-field") ?? "") !== "") return thanks(env);

  const email = cleanEmail(form.get("email"));
  if (!email) return text(400, "That does not look like an email address. Go back and try again.");

  // One entry per address. A second sign-up keeps the first date.
  const key = `signup:${email}`;
  if ((await env.SIGNUPS.get(key)) === null) {
    await env.SIGNUPS.put(key, JSON.stringify({ email, at: new Date().toISOString() }));
  }
  return thanks(env);
}
