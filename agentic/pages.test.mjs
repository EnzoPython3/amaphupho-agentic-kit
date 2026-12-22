// SPDX-License-Identifier: Apache-2.0
// The two pages, read as text. No browser needed.
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEEPER_READING_URL } from "../public/agentic/site-actions.js";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const home = read("public/index.html");
const assistantPage = read("public/agentic/index.html");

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
    .filter((line) => !/<link rel=|<script type="module"|<a href="\/">Home<\/a>|<a href="\/agentic\/">Assistant page<\/a>/.test(line))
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

test("the hero has two buttons, and the deeper reading is a plain link to the same address the chat uses", () => {
  for (const html of [home, assistantPage]) {
    const hero = block(html, "assistant", "section");
    assert.match(hero, /<a class="btn" id="cta-dream" href="#agent-app">Tell a dream<\/a>/);
    const link = hero.match(/<a [^>]*id="cta-deeper"[^>]*>Get a deeper reading<\/a>/);
    assert.ok(link, "the deeper reading link");
    assert.equal(link[0].match(/href="([^"]+)"/)[1], DEEPER_READING_URL);
    assert.match(link[0], /target="_blank"/);
    assert.match(link[0], /rel="noopener noreferrer"/);
    assert.match(visible(hero), /Opens amaphupho\.co\.za in a new tab\. Nothing is sent with it\./);
    assert.match(read("public/agentic/site.js"), /#cta-dream/);
    // The how-a-visit-works step names the button.
    assert.match(block(html, "privacy", "section"), /Get a deeper reading/);
  }
});

test("the copy rules hold on every page and in the page code", () => {
  const pages = ["public/index.html", "public/agentic/index.html", "public/404.html", "public/thanks.html", "agentic-peers/dream-symbol-lexicon/index.html"];
  const code = ["public/site.css", "public/journal-ui.js", "public/agentic/site.js", "public/agentic/site-actions.js", "public/agentic/normal-mode.js", "agentic-peers/dream-symbol-lexicon/site.js"];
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

test("the updates form is a plain Netlify form that the assistant cannot reach", () => {
  for (const html of [home, assistantPage]) {
    const contact = block(html, "contact", "section");
    assert.match(contact, /href="mailto:support@amaphupho\.co\.za"/);
    assert.match(contact, /href="https:\/\/github\.com\/EnzoPython3\/amaphupho-agentic-kit\/issues"/);
    const form = block(contact, "updates-form-card", "article");
    assert.match(form, /^<article[^>]*\bdata-nsdeploy-ignore\b/);
    const tag = form.match(/<form\b[^>]*>/)[0];
    for (const part of ['name="updates"', 'method="POST"', 'action="/thanks.html"', 'data-netlify="true"']) assert.equal(tag.includes(part), true, part);
    assert.match(form, /<input type="hidden" name="form-name" value="updates">/);
    assert.match(tag, /netlify-honeypot="bot-field"/);
    assert.match(form, /name="bot-field"/);
    assert.match(form, /<input id="updates-email" name="email" type="email" required/);
    assert.match(form, /<label for="updates-email">/);
    assert.doesNotMatch(contact, /<script\b/);
    assert.equal((html.match(/<form\b/g) || []).length, 2, "only the journal form and the updates form");
    assert.match(visible(contact), /Get news about amaphupho by email\. We use your address only for that\. To stop, email support@amaphupho\.co\.za\. Your address goes to Netlify, which hosts this site\. It is separate from the chat and the journal\./);
    assert.match(html, /<a href="#contact">Contact<\/a>/);
  }
  assert.match(read("public/agentic/site.js"), /Nothing you type in the chat or journal leaves this browser, except symbol names after you agree on a card\./);
});

test("no cookies: the privacy line is on both pages and nothing in the code can set one", () => {
  for (const html of [home, assistantPage]) {
    assert.match(visible(block(html, "privacy", "section")), /No cookies and no tracking\. Your notes, and a key if you add one, are kept in this browser's own storage\./);
  }
  const code = ["public/site.css", "public/journal-ui.js", "public/agentic/site.js", "public/agentic/site-actions.js", "public/agentic/normal-mode.js", "agentic-peers/dream-symbol-lexicon/site.js"];
  for (const file of code) assert.doesNotMatch(read(file), /document\.cookie/, `${file} touches document.cookie`);
  for (const file of ["netlify.toml", "agentic-peers/dream-symbol-lexicon/netlify.toml"]) {
    assert.doesNotMatch(read(file), /set-cookie/i, `${file} sets a cookie`);
  }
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
    for (const want of ["https://www.amaphupho.co.za/glossary", "https://enzosnyman.com", "https://github.com/EnzoPython3/amaphupho-agentic-kit"]) {
      assert.equal(links.includes(want), true, `${file} links to ${want}`);
    }
    assert.doesNotMatch(read(file).match(/<footer[\s\S]*?<\/footer>/)[0], /rel="[^"]*nofollow|<script/);
  }
  const dictionary = footerLinks(pages[4]);
  for (const want of ["https://agentic.amaphupho.co.za/", "https://enzosnyman.com", "https://github.com/EnzoPython3/amaphupho-agentic-kit"]) {
    assert.equal(dictionary.includes(want), true, `the dictionary page links to ${want}`);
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
  assert.match(css, /\[data-ns-slot="chat"\] > \.ns-chat \{ background: #fff;[^}]*box-shadow: var\(--shadow\)/, "the chat is a white card");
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
    for (const piece of ['id="assistant-heading"', 'id="cta-dream"', 'id="cta-deeper"']) assert.ok(inCard.includes(piece), `${piece} sits in the hero card`);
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
