// SPDX-License-Identifier: Apache-2.0
// The sign-up saver for the email updates box, run here without a host.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanEmail, handleSignup } from "../cloudflare/updates/src/signup.js";

const APP = "https://agentic.amaphupho.co.za";
const THANKS = `${APP}/thanks.html`;

/** A stand-in for the private store: get and put, and a record of what was written. */
function store(initial = {}) {
  const data = new Map(Object.entries(initial));
  const puts = [];
  return {
    data,
    puts,
    get: async (key) => (data.has(key) ? data.get(key) : null),
    put: async (key, value) => {
      puts.push(key);
      data.set(key, value);
    },
  };
}

function send(body, { origin = APP, type = "application/x-www-form-urlencoded", method = "POST", path = "/", signups = store() } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (type) headers["Content-Type"] = type;
  const request = new Request(`https://agentic-updates.amaphupho.co.za${path}`, {
    method,
    headers,
    body: method === "POST" ? body : undefined,
  });
  const env = { SIGNUPS: signups, ALLOWED_ORIGINS: APP, THANKS_URL: THANKS };
  return handleSignup(request, env).then((response) => ({ response, signups }));
}

test("a sign-up is saved once, in lower case, with the date, and the visitor goes to the thanks page", async () => {
  const { response, signups } = await send("bot-field=&email=%20Reader%40Example.ORG%20");
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), THANKS);
  assert.deepEqual(signups.puts, ["signup:reader@example.org"]);
  const saved = JSON.parse(signups.data.get("signup:reader@example.org"));
  assert.deepEqual(Object.keys(saved), ["email", "at"], "only the address and the date are kept");
  assert.equal(saved.email, "reader@example.org");
  assert.match(saved.at, /^\d{4}-\d{2}-\d{2}T/);
});

test("a second sign-up with the same address keeps the first date", async () => {
  const first = JSON.stringify({ email: "reader@example.org", at: "2026-12-22T10:00:00.000Z" });
  const { response, signups } = await send("email=reader%40example.org", { signups: store({ "signup:reader@example.org": first }) });
  assert.equal(response.status, 303);
  assert.deepEqual(signups.puts, []);
  assert.equal(signups.data.get("signup:reader@example.org"), first);
});

test("a filled trap field is a robot: it sees the thanks page and nothing is saved", async () => {
  const { response, signups } = await send("bot-field=hello&email=reader%40example.org");
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), THANKS);
  assert.deepEqual(signups.puts, []);
});

test("only the app page may send the form", async () => {
  for (const origin of ["https://example.org", "https://agentic.amaphupho.co.za.example.org", "null", ""]) {
    const { response, signups } = await send("email=reader%40example.org", { origin });
    assert.equal(response.status, 403, origin || "no origin");
    assert.deepEqual(signups.puts, []);
  }
});

test("anything that is not the form is turned away and nothing is saved", async () => {
  const cases = [
    [{ method: "GET" }, 405],
    [{ method: "PUT" }, 405],
    [{ path: "/list" }, 404],
    [{ type: "application/json" }, 415],
    [{ type: "multipart/form-data; boundary=x" }, 415],
  ];
  for (const [options, status] of cases) {
    const { response, signups } = await send("email=reader%40example.org", options);
    assert.equal(response.status, status, JSON.stringify(options));
    assert.deepEqual(signups.puts, []);
  }
  const long = await send(`email=${"a".repeat(3000)}%40example.org`);
  assert.equal(long.response.status, 413);
  assert.deepEqual(long.signups.puts, []);
  const get = await send("", { method: "GET" });
  assert.equal(get.response.headers.get("Allow"), "POST");
});

test("a value that is not an email address is refused", async () => {
  for (const email of ["", "reader", "reader@", "@example.org", "reader@example", "a b@example.org", "reader@exa mple.org", "<script>@example.org", "reader@example.org,other@example.org"]) {
    assert.equal(cleanEmail(email), "", email);
    const { response, signups } = await send(`email=${encodeURIComponent(email)}`);
    assert.equal(response.status, 400, email);
    assert.deepEqual(signups.puts, []);
  }
  assert.equal(cleanEmail(`${"a".repeat(250)}@example.org`), "", "too long");
  assert.equal(cleanEmail(" Name.Surname+news@Sub.Example.co.za "), "name.surname+news@sub.example.co.za");
});

test("no answer sets a cookie, can be framed or can be cached", async () => {
  const answers = [
    await send("email=reader%40example.org"),
    await send("email=nope"),
    await send("", { method: "GET" }),
    await send("email=reader%40example.org", { origin: "https://example.org" }),
  ];
  for (const { response } of answers) {
    assert.equal(response.headers.get("Set-Cookie"), null);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("X-Frame-Options"), "DENY");
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  }
});
