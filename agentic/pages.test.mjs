// SPDX-License-Identifier: Apache-2.0
// The two pages, read as text. No browser needed.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACCOUNT_BASE, RETURN_PATH } from "../public/agentic/amaphupho-account.js";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const home = read("public/index.html");
const assistantPage = read("public/agentic/index.html");
const appConfig = read("cloudflare.config.ts");
const saverConfig = read("cloudflare/updates/cloudflare.config.ts");
/** The sign-up saver's own address, the page it listens to and where it sends the visitor. */
const saver = {
  domain: saverConfig.match(/domains: \["([^"]+)"\]/)[1],
  origins: saverConfig.match(/ALLOWED_ORIGINS: bindings\.text\("([^"]+)"\)/)[1],
  thanks: saverConfig.match(/THANKS_URL: bindings\.text\("([^"]+)"\)/)[1],
};

/** The words a visitor can see: tags, scripts and attributes taken out. */
function visible(html) {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

/** One element's own markup, from its opening tag to the matching close of that tag name. */
function block(html, id, tag) {
  const start = html.indexOf(`id="${id}"`);
  assert.notEqual(start, -1, id);
  const open = html.lastIndexOf(`<${tag}`, start);
  let depth = 0;
  const pattern = new RegExp(`<${tag}\\b|</${tag}>`, "g");
  pattern.lastIndex = open;
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(open, match.index + match[0].length);
  }
  throw new Error(`${id} is not closed`);
}

test("the two pages are the same page, apart from their paths and one link", () => {
  const same = (html) => html
    .split("\n")
    .filter((line) => !/<link rel=|<script type="module"|<a href="\/">Home<\/a>/.test(line))
    .join("\n");
  assert.equal(same(home), same(assistantPage));
});

test("the assistant comes first and is the only main heading", () => {
  for (const html of [home, assistantPage]) {
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.match(html, /<h1 id="assistant-heading">Ask the amaphupho dream assistant<\/h1>/);
    const at = (id) => html.indexOf(`id="${id}"`);
    assert.equal(at("assistant") < at("journal") && at("journal") < at("privacy"), true);
    assert.match(html, /<a class="skip" href="#assistant">/);
    assert.match(html, /<a href="#assistant">Assistant<\/a>/);
  }
});

test("the chat, the key help and the settings sit together, and the key help holds no input", () => {
  for (const html of [home, assistantPage]) {
    const app = block(html, "agent-app", "div");
    for (const slot of ["header", "chat", "agents", "settings"]) {
      assert.equal(app.includes(`data-ns-slot="${slot}"`), true, slot);
    }
    // The runtime adopts a settings slot only when its <details> is inside the assistant.
    const drawer = block(app, "settings-details", "details");
    assert.match(drawer, /<summary>AI model settings \(optional\)<\/summary>/);
    assert.equal(drawer.includes('data-ns-slot="settings"'), true);
    assert.doesNotMatch(drawer, /<details[^>]*\bopen\b/);

    const help = block(app, "key-help", "div");
    assert.doesNotMatch(help, /<(input|textarea|select|form)\b/);
    assert.match(help, /saved in this browser only/);
    assert.match(help, /goes only to the AI provider you pick/);
    assert.match(help, /Connect with Otari/);
    assert.match(help, /id="key-state"/);
    assert.match(help, /id="open-settings"/);
  }
});

test("the journal is an open section under the assistant, with every part it had before", () => {
  for (const html of [home, assistantPage]) {
    const journal = block(html, "journal", "section");
    assert.doesNotMatch(journal, /<details\b|<summary\b/);
    assert.match(journal, /<h2 id="journal-heading">Your private journal \(optional\)<\/h2>/);
    assert.match(journal, /aria-labelledby="journal-heading"/);
    assert.doesNotMatch(visible(journal), /Open to read or add one/);
    for (const id of ["journal-count", "journal-form", "note-title", "note-text", "journal-status", "note-list", "pattern-list"]) {
      assert.equal(journal.includes(`id="${id}"`), true, id);
    }
    assert.match(html, /<a href="#assistant">Assistant<\/a>\s*<a href="#journal">Journal<\/a>\s*<a href="#privacy">Privacy<\/a>/);
  }
  assert.doesNotMatch(read("public/journal-ui.js"), /openForLinks|journal-details|Open to read or add one/);
  assert.doesNotMatch(read("public/site.css"), /journal-details/);
  for (const id of ["assistant-status", "mode-pill", "mode-line"]) assert.equal(home.includes(`id="${id}"`), true, id);
});

test("the notes stand in a box of their own that scrolls inside, with the symbols in a card beside it", () => {
  for (const html of [home, assistantPage]) {
    const journal = block(html, "journal", "section");
    // The box can take the focus, so the keyboard can scroll it, and it is named by its title.
    const box = /<div class="journal-card notes-card" role="region" aria-labelledby="notes-heading" tabindex="0">([\s\S]*?)<\/div>/.exec(journal)?.[1] || "";
    assert.match(box, /<h3 id="notes-heading">Your notes<\/h3>\s*<ul class="note-list" id="note-list"><\/ul>/);
    assert.doesNotMatch(box, /pattern-list/);
    assert.match(journal, /<div class="journal-card">\s*<h3>Symbols that come back<\/h3>\s*<ul class="patterns" id="pattern-list"><\/ul>/);
  }
  const css = read("public/site.css");
  const rule = /\n\.notes-card \{([^}]*)\}/.exec(css)?.[1] || "";
  assert.match(rule, /position: sticky;\s*top: 1rem;/);
  assert.match(rule, /max-height: max\(18rem, 70vh\);\s*max-height: max\(18rem, 70svh\);/);
  assert.match(rule, /overflow-y: auto;/);
  assert.match(css, /\.notes-card:focus-visible \{ outline: 3px solid var\(--clay\)/);
  assert.match(css, /\.notes-card > h3 \{ position: sticky; top: 0;/, "the title stays while the notes scroll");
  // The form is not stretched to the height of the notes.
  assert.match(css, /\.journal-layout \{[^}]*align-items: start;/);
  // In one column a box that stayed at the top would lie over the symbols.
  const narrow = css.slice(css.lastIndexOf("@media (max-width: 860px) {")).split("\n}")[0];
  assert.match(narrow, /\.notes-card \{ grid-column: auto; grid-row: auto; position: static; \}/);
  assert.match(css, /@media print \{\s*\.notes-card \{ position: static; max-height: none; overflow: visible; \}/, "a printed journal is whole");
  // A new note goes on top, and the box scrolls back to show it.
  assert.match(read("public/journal-ui.js"), /if \(notes\[0\]\?\.id !== topNote\) list\.parentElement\.scrollTop = 0;/);
});

test("the hero has one button, and a deeper reading is offered under a reading, not in the hero", () => {
  const css = read("public/site.css");
  for (const html of [home, assistantPage]) {
    const hero = block(html, "assistant", "section");
    assert.match(hero, /<a class="btn" id="cta-dream" href="#agent-app">Tell a dream<\/a>/);
    // A deeper reading is not offered before a dream has been told.
    assert.doesNotMatch(hero, /cta-deeper|deeper reading|amaphupho\.co\.za|hero-note/i);
    const card = hero.slice(hero.indexOf('<div class="hero-card">'), hero.indexOf('id="assistant-status"'));
    assert.equal((card.match(/class="btn/g) || []).length, 1);
    // Switched on: the page says plainly when a dream leaves it, and the policy lets it reach amaphupho only.
    assert.equal(ACCOUNT_BASE, "https://www.amaphupho.co.za");
    const words = visible(html.slice(html.indexOf("<main"), html.indexOf("</main>")));
    assert.match(words, /Unless you add your own AI key, a deeper reading is the one time a dream leaves this page\. It goes to amaphupho\.co\.za under your own amaphupho account, and only after you press Send my dream\./);
    assert.match(words, /press Get a deeper reading under a reading in the chat\. You sign in with your amaphupho account and come straight back here\./);
    for (const file of ["public/_headers", "netlify.toml"]) {
      assert.match(read(file), /connect-src 'self' [^;]*https:\/\/www\.amaphupho\.co\.za;/, file);
    }
    // amaphupho.co.za is linked from the footer only.
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    assert.doesNotMatch(main, /href="https:\/\/www\.amaphupho\.co\.za/);
  }
  assert.match(read("public/agentic/site.js"), /#cta-dream/);
  // The chat's deeper reading link is drawn as a button, thumb-sized on a phone. The page catches its press.
  assert.match(css, /#agent-app \.ns-msg\.bot a\[href\$="#deeper-reading"\] \{[^}]*border-radius: 999px;[^}]*background: var\(--leaf\);/);
  assert.match(css, /#agent-app \.ns-msg\.bot a\[href\$="#deeper-reading"\] \{ min-height: 44px; \}/);
  assert.match(css, /a\[href\$="#deeper-reading"\]:focus-visible \{ outline: 3px solid var\(--clay\)/);
  assert.doesNotMatch(css, /a\[href="https:\/\/www\.amaphupho\.co\.za\/"\]/);
  const site = read("public/agentic/site.js");
  // Save to my journal is a real button, quieter than the deeper reading, and thumb-sized on a phone.
  assert.match(css, /#agent-app \.ns-msg\.bot \.reading-save \{[^}]*border: 1px solid var\(--leaf\);[^}]*border-radius: 999px;[^}]*background: transparent;/);
  assert.match(css, /#agent-app \.ns-msg\.bot \.reading-save \{ min-height: 44px; \}/);
  assert.match(css, /\.reading-save:focus-visible \{ outline: 3px solid var\(--clay\)/);
  assert.match(site, /closest\('a\[href\$="#deeper-reading"\]'\)/);
  // While the chat is busy the press opens no box: a yes given then would have no request of its own.
  assert.match(site, /event\.preventDefault\(\);\s*(?:\/\/[^\n]*\s*)?if \(chatBusy\(\) \|\| hasApprovedDream\(\)\) \{\s*noticeBox\([^;]*\);\s*return;\s*\}\s*startDeeperReading\(/);
  // A yes is for one request: whatever came of that request, no yes is left for a later line.
  assert.match(site, /if \(await sendToChat\(DEEPER_REQUEST\)\) while \(chatBusy\(\) && hasApprovedDream\(\)\) await aMoment\(\);\s*takeApprovedDream\(\);\s*\}/);
});

test("the pages say that a note keeps the reading too, and that the chat waits in the tab during the sign-in", () => {
  for (const html of [home, assistantPage]) {
    const words = visible(html);
    assert.match(words, /Read the short notes that come back\. Press Save to my journal under them to keep your words and the reading in your private journal\./);
    assert.doesNotMatch(words, /Say save it/);
    assert.match(visible(block(html, "deeper-note", "p")), /While you sign in, your recent chat is kept in this tab, so it can be put back when you come back\. $/);
  }
  const site = read("public/agentic/site.js");
  assert.match(site, /Your recent chat is kept in this tab, so it can be put back when you come back\. Notes in your journal stay as they are\./);
  assert.doesNotMatch(site, /chat starts fresh when you come back/);
});

test("a reading is drawn from text only, and the kept chat stays in the tab under one name", () => {
  const drawn = ["public/agentic/reading-view.js", "public/agentic/chat-keep.js", "public/agentic/waiting-tips.js", "public/journal-ui.js", "public/agentic/site.js"];
  for (const file of drawn) assert.doesNotMatch(read(file), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/, file);
  for (const file of drawn.slice(0, 3)) {
    const code = read(file);
    assert.doesNotMatch(code, /localStorage|indexedDB|document\.cookie|\bfetch\(|XMLHttpRequest|sendBeacon/, file);
    assert.doesNotMatch(code, /^import\b/m, `${file} imports nothing`);
  }
  const names = read("public/agentic/chat-keep.js").match(/"amaphupho\.[\w.]+"/g);
  assert.deepEqual(names, ['"amaphupho.chat.kept.v1"']);
  // The page hands it the tab's storage, never the browser's own.
  const site = read("public/agentic/site.js");
  assert.match(site, /keepChat\(window\.sessionStorage,/);
  assert.match(site, /takeKeptChat\(window\.sessionStorage,/);
  assert.doesNotMatch(site, /localStorage/);
});

test("the tips while a deeper reading is written share one place, and nothing moves for who asked for less motion", () => {
  const css = read("public/site.css");
  // One place for all of them: the line keeps its size when the next tip comes.
  assert.match(css, /#agent-app \.waiting-tips \{[^}]*display: grid;/);
  assert.match(css, /#agent-app \.waiting-tip \{[^}]*grid-area: 1 \/ 1;/);
  assert.match(css, /#agent-app \.waiting-tip \{[^}]*visibility: hidden;/);
  assert.match(css, /#agent-app \.waiting-tip\.is-on \{[^}]*visibility: visible;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*#agent-app \.waiting-tip,\s*#agent-app \.waiting-tip\.is-on \{ transition: none; \}/);
  // On a phone the line above the tips is wider than the chat: it wraps, it is not cut off.
  assert.match(css, /#agent-app \.ns-turn-status\.with-tips \.ns-turn-status-text \{[^}]*white-space: normal;/);
  // The old words, from before the reading stayed on this page.
  assert.doesNotMatch(read("public/agentic/site.js"), /amaphupho\.co\.za open/);
});

test("the top menu has no link to the assistant page", () => {
  for (const file of ["public/index.html", "public/thanks.html", "public/404.html", "public/agentic/index.html"]) {
    const html = read(file);
    const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
    assert.doesNotMatch(nav, /Assistant page|href="\/agentic\/"/, file);
  }
  // Someone on the assistant page can still get back to the main page.
  assert.match(assistantPage.slice(assistantPage.indexOf("<nav"), assistantPage.indexOf("</nav>")), /<a href="\/">Home<\/a>/);
});

test("the copy rules hold on every page and in the page code", () => {
  const pages = ["public/index.html", "public/agentic/index.html", "public/404.html", "public/thanks.html", "agentic-peers/dream-symbol-lexicon/index.html"];
  const code = ["public/site.css", "public/journal-ui.js", "public/agentic/site.js", "public/agentic/site-actions.js", "public/agentic/normal-mode.js", "public/agentic/reading-view.js", "public/agentic/chat-keep.js", "public/agentic/waiting-tips.js", "agentic-peers/dream-symbol-lexicon/site.js"];
  for (const file of [...pages, ...code]) {
    const text = read(file);
    assert.doesNotMatch(text, /[\u2013\u2014]/, `${file} has an em or en dash`);
    assert.doesNotMatch(text, /Amaphupho/, `${file} writes amaphupho with a capital`);
    assert.doesNotMatch(text, /limited mode/i, `${file} says limited mode`);
  }
  for (const file of pages) {
    const words = visible(read(file));
    assert.doesNotMatch(words, /lexicon/i, `${file} shows the word lexicon`);
    assert.doesNotMatch(words, /\bpeer\b/i, `${file} shows the word peer`);
  }
});

test("the 404 page points at the assistant", () => {
  const missing = read("public/404.html");
  assert.match(missing, /href="\/#assistant"/);
  assert.equal((missing.match(/<h1\b/g) || []).length, 1);
});

test("the thanks page has one heading and a way back to the assistant", () => {
  const thanks = read("public/thanks.html");
  assert.equal((thanks.match(/<h1\b/g) || []).length, 1);
  assert.match(thanks, /href="\/#assistant"/);
  assert.match(thanks, /<footer class="site-footer">/);
});

test("the updates form is a plain form to the sign-up saver that the assistant cannot reach", () => {
  for (const html of [home, assistantPage]) {
    const contact = block(html, "contact", "section");
    assert.match(contact, /href="mailto:support@amaphupho\.co\.za"/);
    assert.match(contact, /href="https:\/\/github\.com\/EnzoPython3\/amaphupho-agentic-kit\/issues"/);
    const form = block(contact, "updates-form-card", "article");
    assert.match(form, /^<article[^>]*\bdata-nsdeploy-ignore\b/);
    const tag = form.match(/<form\b[^>]*>/)[0];
    for (const part of ['name="updates"', 'method="POST"', `action="https://${saver.domain}/"`]) assert.equal(tag.includes(part), true, part);
    assert.doesNotMatch(form, /netlify/i);
    assert.match(form, /<p class="trap" hidden>.*name="bot-field"/);
    assert.match(form, /<input id="updates-email" name="email" type="email" required/);
    assert.match(form, /<label for="updates-email">/);
    assert.doesNotMatch(contact, /<script\b/);
    assert.equal((html.match(/<form\b/g) || []).length, 2, "only the journal form and the updates form");
    assert.match(visible(contact), /Get news about amaphupho by email\. Unsubscribe any time\. Your address is stored with Cloudflare, which hosts this site\./);
    assert.doesNotMatch(visible(contact), /To stop, email/);
    assert.match(html, /<a href="#contact">Contact<\/a>/);
  }
  assert.match(read("public/agentic/site.js"), /Nothing you type in the chat or journal leaves this browser, except symbol names after you agree on a card\./);
  // The saver takes the form only from the app's own address, and sends the visitor back to it.
  assert.equal(saver.origins, "https://agentic.amaphupho.co.za");
  assert.equal(saver.thanks, "https://agentic.amaphupho.co.za/thanks.html");
  assert.equal(appConfig.includes('domains: ["agentic.amaphupho.co.za"]'), true);
});

test("no cookies: the privacy line is on both pages and nothing in the code can set one", () => {
  for (const html of [home, assistantPage]) {
    assert.match(visible(block(html, "privacy", "section")), /No cookies and no tracking\. Your notes, and a key if you add one, are kept in this browser's own storage\./);
  }
  const code = ["public/site.css", "public/journal-ui.js", "public/agentic/site.js", "public/agentic/site-actions.js", "public/agentic/normal-mode.js", "public/agentic/reading-view.js", "public/agentic/chat-keep.js", "public/agentic/waiting-tips.js", "agentic-peers/dream-symbol-lexicon/site.js"];
  for (const file of code) assert.doesNotMatch(read(file), /document\.cookie/, `${file} touches document.cookie`);
  const hosting = ["netlify.toml", "agentic-peers/dream-symbol-lexicon/netlify.toml", "public/_headers", "agentic-peers/dream-symbol-lexicon/_headers", "cloudflare/updates/src/signup.js", "cloudflare/updates/src/index.ts"];
  for (const file of hosting) {
    assert.doesNotMatch(read(file), /set-cookie/i, `${file} sets a cookie`);
  }
});

// Cloudflare reads _headers. It must give the same result as netlify.toml.
function headerRules(file) {
  const rules = new Map();
  let current = null;
  for (const line of read(file).split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      current = [];
      assert.equal(rules.has(line.trim()), false, `${file}: ${line.trim()} is listed twice`);
      rules.set(line.trim(), current);
    } else {
      current.push(line.trim());
    }
  }
  return rules;
}

function netlifyHeader(file, path, name) {
  const section = read(file).split("[[headers]]").find((part) => part.includes(`for = "${path}"`));
  return section.match(new RegExp(`${name} = "([^"]*)"`))[1];
}

test("Cloudflare headers: same policy as Netlify, pages are never changed, only the bridge may be framed", () => {
  const sites = [
    { headers: "public/_headers", netlify: "netlify.toml", base: "/agentic/" },
    { headers: "agentic-peers/dream-symbol-lexicon/_headers", netlify: "agentic-peers/dream-symbol-lexicon/netlify.toml", base: "/" },
  ];
  for (const site of sites) {
    const rules = headerRules(site.headers);
    const all = rules.get("/*");
    const csp = (name) => netlifyHeader(site.netlify, name, "Content-Security-Policy");
    assert.equal(all.includes(`Content-Security-Policy: ${csp("/*")}`), true, `${site.headers}: the site policy matches netlify.toml`);
    for (const line of ["X-Frame-Options: DENY", "X-Content-Type-Options: nosniff", "Referrer-Policy: strict-origin-when-cross-origin", "Cache-Control: public, max-age=0, must-revalidate, no-transform"]) {
      assert.equal(all.includes(line), true, `${site.headers}: ${line}`);
    }
    // A header set by two matching rules is sent twice, so the special paths drop it first.
    const bridge = rules.get(`${site.base}bridge/*`);
    assert.deepEqual(bridge, ["! X-Frame-Options", "! Content-Security-Policy", `Content-Security-Policy: ${csp(`${site.base}bridge/*`)}`]);
    assert.match(bridge[2], /frame-ancestors \*$/);
    const sandbox = rules.get(`${site.base}runtime/sandbox-worker.js`);
    assert.deepEqual(sandbox, ["! Content-Security-Policy", `Content-Security-Policy: ${csp(`${site.base}runtime/sandbox-worker.js`)}`]);
    // Nothing else may be framed.
    for (const [path, lines] of rules) {
      if (path === `${site.base}bridge/*`) continue;
      assert.equal(lines.some((line) => /^! X-Frame-Options|frame-ancestors \*/.test(line)), false, `${site.headers}: ${path} must not be framed`);
    }
    // CORS is set once for any path, never twice.
    const cors = [...rules].filter(([, lines]) => lines.includes("Access-Control-Allow-Origin: *")).map(([path]) => path);
    assert.deepEqual(cors, site.base === "/" ? ["/*"] : ["/", "/.well-known/*", "/well-known/*", "/agentic/*"]);
  }
  const origin = JSON.parse(read("peer-origin.json")).origin;
  assert.equal(headerRules("public/_headers").get("/*").find((line) => line.startsWith("Content-Security-Policy")).split(origin).length, 3, "the app policy names the dictionary twice");
  assert.match(read("scripts/set-peer-origin.mjs"), /"public\/_headers"/);
});

test("Cloudflare serves each file at its own path and maps the pages by hand", () => {
  const lines = (file) => read(file).split("\n").filter((line) => line && !line.startsWith("#"));
  assert.deepEqual(lines("public/_redirects"), ["/ /index.html 200", "/agentic/ /agentic/index.html 200", "/agentic /agentic/ 301"]);
  assert.deepEqual(lines("agentic-peers/dream-symbol-lexicon/_redirects"), ["/ /index.html 200", "/dream_symbol_lexicon /index.html 200", "/dream_symbol_lexicon/ /index.html 200"]);
  for (const file of ["cloudflare.config.ts", "agentic-peers/dream-symbol-lexicon/cloudflare.config.ts"]) {
    const config = read(file);
    assert.match(config, /htmlHandling: "none"/, file);
    assert.match(config, /notFoundHandling: "404-page"/, file);
    assert.match(config, /observability: \{ enabled: false \}/, file);
    assert.doesNotMatch(config, /^import /m, `${file} needs no package`);
  }
  // Files that are not part of the dictionary site stay off the host.
  const ignored = lines("agentic-peers/dream-symbol-lexicon/.assetsignore");
  for (const name of ["cloudflare.config.ts", "fetch-runtime.mjs", "lexicon.test.mjs", "netlify", "netlify.toml"]) assert.equal(ignored.includes(name), true, name);
  // A Netlify build must not read the Cloudflare files as well.
  assert.match(read("netlify.toml"), /rm -f public\/_headers public\/_redirects"/);
  assert.match(read("agentic-peers/dream-symbol-lexicon/netlify.toml"), /rm -f _headers _redirects /);
});

test("outside links are https, not nofollow, and safe in a new tab; the dictionary link follows peer-origin.json", () => {
  const pages = ["public/index.html", "public/agentic/index.html", "public/404.html", "public/thanks.html", "agentic-peers/dream-symbol-lexicon/index.html"];
  const origin = JSON.parse(read("peer-origin.json")).origin;
  for (const file of pages) {
    const html = read(file);
    for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
      const href = (tag.match(/href="([^"]*)"/) || [])[1] || "";
      if (/^https?:/.test(href)) assert.match(href, /^https:/, `${file}: ${href} is not https`);
      assert.doesNotMatch(tag, /nofollow/i, `${file}: ${tag}`);
      if (/target="_blank"/.test(tag)) assert.match(tag, /rel="[^"]*\bnoopener\b/, `${file}: ${tag}`);
    }
  }
  const footerLinks = (file) => [...(read(file).match(/<footer[\s\S]*?<\/footer>/)[0]).matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  for (const file of pages.slice(0, 4)) {
    const links = footerLinks(file);
    assert.equal(links.includes(`${origin}/`), true, `${file} links to the dictionary at the peer origin`);
    for (const want of ["https://www.amaphupho.co.za/glossary", "https://enzosnyman.com"]) {
      assert.equal(links.includes(want), true, `${file} links to ${want}`);
    }
    assert.doesNotMatch(read(file).match(/<footer[\s\S]*?<\/footer>/)[0], /rel="[^"]*nofollow|<script/);
  }
  const dictionary = footerLinks(pages[4]);
  for (const want of ["https://agentic.amaphupho.co.za/", "https://enzosnyman.com"]) {
    assert.equal(dictionary.includes(want), true, `the dictionary page links to ${want}`);
  }
  // The code on GitHub is a button in the top of every page: the GitHub mark drawn in the page, and the word Code.
  for (const file of pages) {
    const header = read(file).match(/<header[\s\S]*?<\/header>/)[0];
    const code = header.match(/<a class="nav-code" href="https:\/\/github\.com\/EnzoPython3\/amaphupho-agentic-kit" target="_blank" rel="noopener" aria-label="Code on GitHub, opens in a new tab">(<svg aria-hidden="true"[\s\S]*?<\/svg>)Code<\/a>/);
    assert.ok(code, `${file} has the Code button in its header`);
    assert.doesNotMatch(code[1], /href|<image|<use|url\(/, "the mark loads nothing from outside");
    assert.doesNotMatch(read(file).match(/<footer[\s\S]*?<\/footer>/)[0], /github\.com/, `${file}: the code link moved out of the footer`);
  }
  // The links are in the HTML itself, not built by script.
  for (const file of ["public/journal-ui.js", "public/agentic/site.js", "agentic-peers/dream-symbol-lexicon/site.js"]) {
    assert.doesNotMatch(read(file), /enzosnyman\.com|footer-links/, file);
  }
  assert.match(read("scripts/set-peer-origin.mjs"), /"public\/index\.html"/);
});

test("Tell a dream moves the page to the chat and rings the message box, and the box has a strong edge", () => {
  const js = read("public/agentic/site.js");
  assert.match(js, /scrollIntoView\(\{ block: "start", behavior: calm \? "auto" : "smooth" \}\)/, "the page moves to the chat");
  assert.match(js, /focus\(\{ preventScroll: true \}\)/, "the cursor lands in the message box without a second scroll");
  assert.match(js, /classList\.add\("is-called"\)/, "the message box is rung");
  assert.match(js, /addEventListener\("scrollend", ring, \{ once: true \}\)/, "the ring waits until the page has arrived");
  const css = read("public/site.css");
  assert.match(css, /#agent-app \{ scroll-margin-top: [\d.]+rem; \}/);
  assert.match(css, /\.chat-card \{[^}]*background: #fff;[^}]*box-shadow: var\(--shadow\)/, "the chat is a white card");
  const box = css.match(/#agent-app \.ns-inputbar input \{([^}]*)\}/);
  assert.ok(box, "the message box has its own rule");
  assert.match(box[1], /border: 2px solid var\(--leaf\)/);
  assert.match(box[1], /background: #fff/);
  const size = box[1].match(/font-size: ([\d.]+)rem/);
  assert.ok(size && Number(size[1]) >= 1, "16px or more, so a phone does not zoom in when the box is tapped");
  assert.match(css, /#agent-app \.ns-inputbar input:focus \{ outline: 3px solid var\(--clay\)/);
  assert.match(css, /#agent-app \.ns-inputbar\.is-called input \{ animation: box-called/);
  const calm = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/);
  assert.ok(calm, "there is a rule for visitors who ask for less motion");
  assert.match(calm[1], /scroll-behavior: auto/);
  assert.match(calm[1], /animation: none/);
});

test("the hero is a card of its own that fills most of the first screen, and the chat below it fits the window after the jump", () => {
  for (const html of [home, assistantPage]) {
    const hero = block(html, "assistant", "section");
    const card = hero.indexOf('<div class="hero-card">');
    const app = hero.indexOf('<div id="agent-app">');
    assert.ok(card >= 0 && app > card, "the hero card comes before the chat");
    const inCard = hero.slice(card, hero.indexOf('<p class="mode-row"'));
    for (const piece of ['id="assistant-heading"', 'id="cta-dream"']) assert.ok(inCard.includes(piece), `${piece} sits in the hero card`);
    assert.ok(!inCard.includes('id="agent-app"'), "the chat is not inside the hero card");
  }
  const css = read("public/site.css");
  const tall = css.match(/\.hero-card \{[^}]*min-height: clamp\([\d.]+rem, (\d+)svh, [\d.]+rem\)/);
  assert.ok(tall && Number(tall[1]) >= 60, "the hero card takes 60% of the window height or more");
  const desk = css.match(/\[data-ns-slot="chat"\] \{ min-height: 15rem; height: clamp\(15rem, calc\(100vh - ([\d.]+)rem\)/);
  assert.ok(desk && Number(desk[1]) >= 6, "on a desktop the chat leaves 6rem for its own header, measured at 1512x860");
  const phone = css.match(/\[data-ns-slot="chat"\] \{ height: clamp\(15rem, calc\(100vh - ([\d.]+)rem\)/);
  assert.ok(phone && Number(phone[1]) >= 9, "on a phone the chat leaves 9rem for its own header, measured at 390x844 and 360x640");
});

test("the chat is one card with a green top bar, and both sites share the same look", () => {
  const dictionaryPage = read("agentic-peers/dream-symbol-lexicon/index.html");
  for (const html of [home, assistantPage, dictionaryPage]) {
    const app = html.slice(html.indexOf('<div id="agent-app">'));
    const card = app.match(/<div class="chat-card">([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/);
    assert.ok(card, "the chat card sits inside the assistant");
    for (const slot of ["header", "chat", "agents"]) assert.ok(card[1].includes(`data-ns-slot="${slot}"`), `the ${slot} part is in the card`);
    assert.ok(!card[1].includes('data-ns-slot="settings"'), "the settings stay outside the card");
  }
  const appCss = read("public/site.css");
  const dictionaryCss = read("agentic-peers/dream-symbol-lexicon/assistant.css");
  const shared = (css) => css.match(/\/\* chat-card:start[\s\S]*?\/\* chat-card:end \*\//)?.[0];
  assert.ok(shared(appCss), "the app stylesheet has the chat card block");
  assert.equal(shared(dictionaryCss), shared(appCss), "the dictionary has the same chat card lines as the app");
  const block = shared(appCss);
  // The green bar goes through the colour hooks the widget offers, so the runtime is never edited.
  assert.match(block, /--ns-header-bg: var\(--green\);/);
  assert.match(block, /--ns-header-fg: #fffaf6;/);
  assert.match(block, /\.chat-card \{[^}]*overflow: hidden;[^}]*border-radius: var\(--round\)/);
  for (const part of [".ns-header", ".ns-title", ".ns-devtoggle", ".ns-msg", ".ns-consent", ".ns-inputbar input", ".ns-inputbar button", ".ns-agents", ".ns-aname"]) {
    assert.ok(block.includes(`#agent-app ${part}`) || block.includes(`.ns-anode ${part}`), `the block styles ${part}`);
  }
  assert.match(block, /\.ns-aname \{[^}]*white-space: normal/, "agent names wrap instead of being cut off");
  assert.match(block, /\.ns-header button:focus-visible \{ outline: 3px solid #f0cdb8/, "buttons on the green bar show a clear ring");
  // Both sites use the same colours, corners and green.
  const tokens = (css) => Object.fromEntries([...css.match(/:root \{([\s\S]*?)\n\}/)[1].matchAll(/(--[a-z-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
  const appTokens = tokens(appCss);
  const dictionaryTokens = tokens(read("agentic-peers/dream-symbol-lexicon/site.css"));
  for (const name of ["--paper", "--paper-deep", "--ink", "--muted", "--leaf", "--clay", "--card", "--line", "--shadow", "--green", "--round", "--round-small", "--serif", "--sans"]) {
    assert.ok(appTokens[name], `the app sets ${name}`);
    assert.equal(dictionaryTokens[name], appTokens[name], `${name} is the same on both sites`);
  }
  for (const css of [appCss, read("agentic-peers/dream-symbol-lexicon/site.css")]) {
    assert.match(css, /\.site-footer \{[^}]*background: var\(--green\)/, "the footer is the same green as the top");
  }
  // No file is loaded from outside for the look.
  for (const css of [appCss, dictionaryCss, read("agentic-peers/dream-symbol-lexicon/site.css")]) assert.doesNotMatch(css, /@import|url\(/);
});

test("the return page from the amaphupho sign-in has no chat and hides the one-time code", () => {
  assert.equal(RETURN_PATH, "/agentic/amaphupho-return.html");
  const page = read("public/agentic/amaphupho-return.html");
  const script = read("public/agentic/amaphupho-return.js");
  assert.match(page, /<meta name="referrer" content="no-referrer">/);
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /<script type="module" src="\.\/amaphupho-return\.js"><\/script>/);
  assert.equal((page.match(/<script/g) || []).length, 1);
  assert.doesNotMatch(page, /id="agent-app"|runtime\/|site\.js|journal-ui/);
  // Leaving the page while it waits cuts the sign-in off, so its button is hidden from the start.
  assert.match(page, /<p id="return-way" hidden><a class="btn" id="return-link" href="\/#agent-app">Back to the chat<\/a><\/p>/);
  // The page's own words must stay true when its script never loads. The script puts its own in their place.
  assert.match(page, /id="return-note" role="status">Finishing your sign-in\. If this page is still here after a minute, press Home above and start again from the chat\.</);
  assert.equal(script.includes("Finishing your sign-in. This can take a few seconds. Please wait here: the chat opens by itself."), true);
  for (const bar of ['<header class="site-header">', '<footer class="site-footer">']) assert.equal(page.includes(bar), true, bar);
  // The code is taken out of the address before anything else happens.
  assert.equal(script.includes("finishSignIn(search, over)"), true);
  assert.equal(script.indexOf("history.replaceState") < script.indexOf("finishSignIn(search, over)"), true);
  assert.deepEqual(script.match(/from ['"][^'"]+['"]/g), ['from "./amaphupho-account.js"']);
  assert.doesNotMatch(script, /innerHTML|localStorage|document\.cookie/);
  for (const text of [page, script]) assert.doesNotMatch(text, /[\u2013\u2014]|Amaphupho|lexicon/);
});

test("the box asks before a dream is sent, and says what it costs", () => {
  const site = read("public/agentic/site.js");
  for (const words of [
    "Send your dream to amaphupho for a deeper reading?",
    "Send my dream",
    "Not now",
    "Sign in with amaphupho",
    "sends these words to amaphupho.co.za under your account and uses 1 credit",
    "Nothing else is sent: not your journal, not this chat.",
    "Your dream is not sent yet.",
    "Sign out of amaphupho on this page",
    "Your sign-in was cut off before it was finished. Nothing was sent and no credit was used. You can sign in again here.",
  ]) assert.equal(site.includes(words), true, words);
  assert.match(site, /startDeeperReading\(back\.dream, back\.cutOff \? CUT_OFF : ""\)/);
  // Also when the browser brings the chat page back whole with Back.
  assert.match(site, /if \(!event\.persisted\) return;\s+dropKept\(\);\s+resumeDeeperReading\(\);/);
  // Switched off, the page's question is skipped because nothing is sent.
  assert.match(site, /if \(!deeperReadingOpen\(\)\) return true;/);
  // The sign-in stays in this tab: no new window is opened for it.
  assert.doesNotMatch(site, /window\.open\(/);
});
