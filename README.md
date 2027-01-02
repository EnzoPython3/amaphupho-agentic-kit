# amaphupho-agentic-kit

Open agentic web pieces from amaphupho's entry in Cognizant's [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

This repo holds the shareable agent files: the app agent, the browser bridge, a dream-symbol dictionary peer, and a small privacy check that allows symbol names only, after the visitor agrees. The commercial amaphupho app is a separate product. This repo does not contain that app, its accounts, or its hosted journal.

[amaphupho](https://www.amaphupho.co.za) is a South African dream journal with AI-assisted dream reflection and a sourced dream-symbol glossary. It was built by [Enzo Snyman](https://enzosnyman.com).

The browser runtime is published upstream, under Apache-2.0, at [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## What a visitor sees

The app site opens on the dream assistant. The visitor types a dream, or a few symbols, and gets a short sourced reading.

- An explicit consent card appears before the assistant contacts the dream symbol dictionary or the art collection. Both are separate sites. The card appears every time: the page does not keep an earlier yes, and it hides the runtime's "Always allow" button.
- Only symbol names, never the raw dream, go to either of them. The page checks this in code before the card appears.
- Under a reading of snakes, water, ancestors, cattle or river, a button shows artworks with those symbols. They come from the Chicago Open Collection, the "Collection Node: Art Institute of Chicago (unofficial)" in the Open Docent entry by Aleksandar Dimitrov. Another team runs that site. The reply gives titles, artists, dates and links to the museum's own pages, and says that artworks are not meanings.
- The private journal is optional. It is an open section directly below the assistant. It stays in the visitor's browser (`localStorage`). Saving a note asks for nothing and sends nothing. A Save to my journal button under a reading keeps the visitor's words and that reading in one note, and a deeper reading of the same dream is added to the same note. A reading that is kept is never replaced: a second, different one gets a note of its own. The assistant's journal actions never return a kept reading, so an AI model that is connected with a key does not get it from the journal.
- The page also has an optional email box for news, in the Support and updates section. It is a plain form (`public/index.html`, `public/agentic/index.html`) with no script. It posts to a small sign-up saver (`cloudflare/updates/`), which keeps the address and the date in a private store in the site owner's Cloudflare account and sends the visitor to the thanks page. The saver sets no cookie and keeps no log. It sits inside `data-nsdeploy-ignore`, so the assistant is given no tool for it, and it is separate from the chat and the journal. Nothing typed in the chat or journal goes with it.
- A deeper reading uses the visitor's own amaphupho account and credits, and stays on this site. Each symbol reading in the chat ends with a Get a deeper reading button. The visitor signs up or signs in on amaphupho.co.za and comes straight back. If they leave the return page before the sign-in is finished, the chat says so and offers it again. Signed in, the page shows the dream, says it uses 1 credit, and sends it only on Send my dream. While amaphupho writes, short tips take turns in the chat (`public/agentic/waiting-tips.js`); they are the same for everyone. Something typed in that time is not sent to amaphupho: the reading still comes, and a line under it says that the typed words have no answer yet. The reading is written by amaphupho and shown in this chat word for word; the visitor's AI model does not rewrite it. The page only lays it out (`public/agentic/reading-view.js`): the sources become a list, a mark such as [1] becomes a small raised link to its source, and `https` addresses become links that open in a new tab. Two things are left as the chat's own drawing code has them: `[1](2004)` is read as a link, and an address with two `*` in it is cut. Unless the visitor adds their own AI key, a deeper reading is the one time a dream leaves the page. The recent chat is kept in the tab while the visitor signs in, and put back once when they return.
- **Normal mode** works with no API key. AI model settings stay available if a visitor wants to connect Otari or another provider.

The dictionary peer is a second origin. It answers with sourced readings for six verified symbols: snakes, water, ancestors, cattle, house and river. Language names are included only when the public [amaphupho dream-meaning pages](https://www.amaphupho.co.za/glossary) list them.

## The two agents

`public/agentic/amaphupho.hocon` declares two agents. The runtime gives each agent only the tools it lists, and `agentic/network.test.mjs` checks the lists.

| Agent | Talks to | Tools |
| --- | --- | --- |
| `amaphupho_assistant` (front agent) | the visitor | `journal_keeper`, the dictionary peer, the art collection peer, and `website_ask_amaphupho_for_deeper_reading` |
| `journal_keeper` | the assistant only | `website_list_journal_entries`, `website_save_journal_note`, `website_dream_patterns` |

- The assistant has no journal tool. It asks `journal_keeper`, and `journal_keeper` cannot call another site.
- The assistant sends the dictionary or the art collection a comma-separated list of symbol names, at most eight. `public/agentic/site.js` refuses any other request before the consent card, so nothing is sent.
- Private context (`sly_data`) is shared with nobody: the allow list is empty.
- `ask_amaphupho_for_deeper_reading` is the only action marked `irreversible`. The page shows its own box before it runs, and one yes covers one sending of the exact words shown. `public/agentic/amaphupho-account.js` holds the account link: a sign-in redirect with a one-time secret pair (PKCE), a short-lived pass kept in `sessionStorage` only, and no cookies. A dream that was sent is remembered there too, with the id of its request, until its reading is on the page: trying again with the same words is then the same request, also after a new sign-in, and takes no second credit. At most five dreams are remembered, also after New chat. They are dropped on sign-out and when the tab closes, and one that amaphupho cannot take (400, 409 or 413) is dropped at once. `public/agentic/chat-keep.js` keeps the recent chat in `sessionStorage` for that trip only: what the visitor typed and the replies, for 30 minutes at most. It is dropped when it is put back, on sign-out and when the tab closes. `ACCOUNT_BASE` is the one switch: empty means off, and the action then sends nothing.

## Normal mode

With no key, the starter kit's runtime answers with a demo that calls every tool once and passes the whole message to each. `public/agentic/normal-mode.js` takes its place for this site's agents. It wraps one method of the runtime's model client from outside, so the runtime files stay unchanged.

- It reads the visitor's last message and picks at most one tool.
- It finds the symbol names in the message and gives the dictionary those names only.
- It answers for the art collection's own agent too, which runs in this page: it searches for the symbol names only, treats what comes back as data, and shows a link only when it is a page on `www.artic.edu/artworks/`.
- It saves a note only when asked, and asks for a deeper reading only when asked. A request must open a sentence the way a request does, such as "save this: ..." or "can I have a deeper reading?". A dream that only holds words such as "save it" or "deeper" is read as a dream. `agentic/normal-mode.test.mjs` lists the sentences that are checked.
- It writes a plain reply. No AI model is used, so nothing typed goes to an AI provider.

With a key, the visitor's AI model writes the replies, and what the visitor types goes to that provider. One step still runs here: a request to the dictionary or the art collection is cut down to the symbol names in it. The key is saved in the visitor's browser and goes only to the AI provider they pick.

## How the pieces fit

**Agent file.** `public/agentic/amaphupho.hocon` is the source for the assistant network. `amaphupho.network.json` is the published JSON. `agent-manifest.json` names the network, the bridge, and the one peer origin the assistant may call. Discovery files sit beside that network and at the site root.

**Bridge.** `public/agentic/bridge/` is the page another agent site loads in a hidden frame. `bridge-actions.js` registers no actions, so a caller does not receive the private journal. `public/agentic/site-actions.js` is the page-local module. It lists, saves and counts the browser journal, and holds the deeper-reading action.

**Page code.** `public/agentic/site.js` starts the assistant, installs Normal mode, the names-only check and the confirmation dialog, and shows whether a key is in use. It reads that from the runtime's own "In use" line and never looks at the key.

**Dictionary peer.** `agentic-peers/dream-symbol-lexicon/` is a second site. The assistant may call it only after the visitor agrees. The peer receives only the text of that request.

**Symbol-names gate.** `public/agentic/symbol-names-gate/` is a one-file check you can copy on its own. Pass the names you allow. It accepts a short comma-separated list of those names and refuses a sentence.

## Runtime

The runtime is not committed. Fetch one pinned commit of the starter kit and copy it, unchanged, into both folders:

```shell
node scripts/fetch-runtime.mjs
```

The pin is `02f289a73da34ddc8531c405af547fb9a9dff85c` in `scripts/fetch-runtime.mjs`. Do not edit the copied files.

## Hosting the two sites

The two sites are hosted on Cloudflare as static files. No code of ours runs on the host for either site. Publish the two sites together. This version uses a newer runtime, in which the dictionary's reader agent must list its lookup tool. An app on this version that asks a dictionary site still on the old version gets no reading, and tells the visitor to try again later.

The live sites are:

- App: `https://agentic.amaphupho.co.za`
- Dictionary peer: `https://agentic-dictionary.amaphupho.co.za`
- Sign-up saver for the email updates box: `https://agentic-updates.amaphupho.co.za`

Publishing uses the Cloudflare CLI, `cf` (`npm install --global cf`, then `cf auth login`). Each site has a `cloudflare.config.ts` that names it and its address.

**App site.** Root `cloudflare.config.ts` publishes `public/`:

```shell
node scripts/fetch-runtime.mjs
cf deploy ./public
```

`public/_headers` holds the headers. CORS `Access-Control-Allow-Origin: *` is set on `/`, `/agentic/*`, `/.well-known/*` and `/well-known/*`. Every page sends `X-Frame-Options: DENY` except the bridge under `/agentic/bridge/*`, which is the only path another site may frame. `Cache-Control` carries `no-transform`, so the host never changes a page and adds no script. `public/_redirects` maps `/` and `/agentic/` to their `index.html`; every other file is served at exactly its own path.

**Dictionary peer.** A second site, published from its own folder:

```shell
cd agentic-peers/dream-symbol-lexicon
node fetch-runtime.mjs
cf deploy .
```

That folder has its own `cloudflare.config.ts`, `_headers` and `_redirects`. `.assetsignore` keeps the files that are not part of the site off the host.

**Sign-up saver.** A small Worker in `cloudflare/updates/`:

```shell
cd cloudflare/updates
npm ci
cf deploy
```

It takes the form only from the app's own address, checks the address looks like an email address, and saves `{ email, at }` under the key `signup:<email>` in a Workers KV store that is made on the first publish. To read the list, find the store with `cf kv namespaces list`, then run `cf kv keys list --namespace-id <id>`. Its tests are `agentic/updates-signup.test.mjs` (run by `npm test`) and `cloudflare/updates/test/` (run in the Workers runtime with `npm test` in that folder).

**A test copy.** Add `--mode test` to any of the three `cf deploy` commands. That publishes a separate copy at a `workers.dev` address and leaves the live site alone.

**Netlify.** The sites ran on Netlify before, and the two `netlify.toml` files and bridge edge functions are kept so that still works: the app site publishes `public/` with the build command in the root `netlify.toml`, and the dictionary is a second Netlify site with base directory `agentic-peers/dream-symbol-lexicon`. A Netlify build removes the Cloudflare `_headers` and `_redirects` files, because Netlify would read them as well. The email updates box needs the sign-up saver on either host.

**Peer origin.** The app currently allows `https://agentic-dictionary.amaphupho.co.za`. If the peer URL changes, put that origin in `peer-origin.json` and run:

```shell
node scripts/set-peer-origin.mjs https://agentic-dictionary.amaphupho.co.za
npm run runtime:fetch
npm run agentic:build
```

To serve the same headers on this machine:

```shell
npm run runtime:fetch
npm run serve:public
npm run serve:peer
```

The app is `http://127.0.0.1:8080/` and `http://127.0.0.1:8080/agentic/`. The peer is `http://127.0.0.1:8081/`.

`npm run serve:public` serves the files as published, so the page asks the live dictionary. To try both sites on one machine, start the app with `npm run serve:local` in its place. It serves the page as if the dictionary lived at `http://localhost:8081`. No file on disk changes.

## Check the networks with the starter kit

You need Node.js 22 or newer, and a checkout of [the starter kit](https://github.com/cognizant-ai-labs/agentic-web). From that checkout, with `KIT` set to this repo:

```shell
node skills/agentify-website/scripts/build_network.mjs "$KIT/public/agentic/amaphupho.hocon" \
  --manifest "$KIT/public/agentic/agent-manifest.json" \
  --runtime skills/agentify-website/runtime \
  --check

node skills/agentify-website/scripts/build_network.mjs "$KIT/agentic-peers/dream-symbol-lexicon/dream_symbol_lexicon.hocon" \
  --manifest "$KIT/agentic-peers/dream-symbol-lexicon/agent-manifest.json" \
  --runtime skills/agentify-website/runtime \
  --check
```

On the app agent, `--check` prints two warnings and still exits 0. The partner rules are plain language for this assistant, so they differ from the starter kit's sample network.

Stage 1 conformance:

```shell
node conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
node conformance/check_site.mjs http://127.0.0.1:8080/agentic/ --local-site
node conformance/check_site.mjs http://127.0.0.1:8081/ --local-site
```

## Dictionary data

`agentic-peers/dream-symbol-lexicon/lexicon-data.js` holds the six verified entries. Each key is a symbol id. Each value has `reading`, `related`, `curatedReading`, and optional `names`.

## Tests

```shell
npm test
```

## Licence

Apache-2.0. See `LICENSE` and `NOTICE`.

Challenge: <https://cognizant-agenticweb.devpost.com/>

Starter kit: <https://github.com/cognizant-ai-labs/agentic-web>
