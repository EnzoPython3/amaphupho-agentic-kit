# amaphupho-agentic-kit

Open agentic web pieces from amaphupho's entry in Cognizant's [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

This repo holds the shareable agent files: the app agent, the browser bridge, a dream-symbol dictionary peer, and a small privacy check that allows symbol names only, after the visitor agrees. The commercial amaphupho app is a separate product. This repo does not contain that app, its accounts, or its hosted journal.

[amaphupho](https://www.amaphupho.co.za) is a South African dream journal with AI-assisted dream reflection and a sourced dream-symbol glossary. It was built by [Enzo Snyman](https://enzosnyman.com).

The browser runtime is published upstream, under Apache-2.0, at [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## What a visitor sees

The app site opens on the dream assistant. The visitor types a dream, or a few symbols, and gets a short sourced reading.

- An explicit consent card appears before the assistant contacts the dream symbol dictionary, which is a second site. The card appears every time: the page does not keep an earlier yes, and it hides the runtime's "Always allow" button.
- Only symbol names, never the raw dream, are sent across origins. The page checks this in code before the card appears.
- The private journal is optional. It is an open section directly below the assistant. It stays in the visitor's browser (`localStorage`). Saving a note asks for nothing and sends nothing.
- The page also has an optional email box for news, in the Support and updates section. It is a plain Netlify form (`public/index.html`, `public/agentic/index.html`) that posts to this site's own host, with no script. It sits inside `data-nsdeploy-ignore`, so the assistant is given no tool for it, and it is separate from the chat and the journal. Nothing typed in the chat or journal goes with it.
- A deeper reading happens on amaphupho.co.za. The Get a deeper reading button at the top of the page, and the link in the chat replies, are plain links that open amaphupho.co.za in a new tab with no referrer, so they need no card. When the visitor types the request in the chat instead, the page asks first with a card. Nothing from the page is sent with it.
- **Normal mode** works with no API key. AI model settings stay available if a visitor wants to connect Otari or another provider.

The dictionary peer is a second origin. It answers with sourced readings for six verified symbols: snakes, water, ancestors, cattle, house and river. Language names are included only when the public [amaphupho dream-meaning pages](https://www.amaphupho.co.za/glossary) list them.

## The two agents

`public/agentic/amaphupho.hocon` declares two agents. The runtime gives each agent only the tools it lists, and `agentic/network.test.mjs` checks the lists.

| Agent | Talks to | Tools |
| --- | --- | --- |
| `amaphupho_assistant` (front agent) | the visitor | `journal_keeper`, the dictionary peer, and `website_ask_amaphupho_for_deeper_reading` |
| `journal_keeper` | the assistant only | `website_list_journal_entries`, `website_save_journal_note`, `website_dream_patterns` |

- The assistant has no journal tool. It asks `journal_keeper`, and `journal_keeper` cannot call another site.
- The assistant sends the dictionary a comma-separated list of symbol names, at most eight. `public/agentic/site.js` refuses any other request before the consent card, so nothing is sent.
- Private context (`sly_data`) is shared with nobody: the allow list is empty.
- `ask_amaphupho_for_deeper_reading` is the only action marked `irreversible`. The page shows its own confirmation dialog. The main control is a plain link to `https://www.amaphupho.co.za/`, with no query string, so the visitor's own press opens the tab. The action itself sends nothing.

## Normal mode

With no key, the starter kit's runtime answers with a demo that calls every tool once and passes the whole message to each. `public/agentic/normal-mode.js` takes its place for this site's agents. It wraps one method of the runtime's model client from outside, so the runtime files stay unchanged.

- It reads the visitor's last message and picks at most one tool.
- It finds the symbol names in the message and gives the dictionary those names only.
- It saves a note only when asked, and opens the deeper reading only when asked. A request must open a sentence the way a request does, such as "save this: ..." or "can I have a deeper reading?". A dream that only holds words such as "save it" or "deeper" is read as a dream. `agentic/normal-mode.test.mjs` lists the sentences that are checked.
- It writes a plain reply. No AI model is used, so nothing typed goes to an AI provider.

With a key, the visitor's AI model writes the replies, and what the visitor types goes to that provider. One step still runs here: a request to the dictionary is cut down to the symbol names in it. The key is saved in the visitor's browser and goes only to the AI provider they pick.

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

## Hosting the two Netlify sites

Deploy the two sites together. This version uses a newer runtime, in which the dictionary's reader agent must list its lookup tool. An app on this version that asks a dictionary site still on the old version gets no reading, and tells the visitor to try again later.

The live sites are:

- App: `https://agentic.amaphupho.co.za`
- Dictionary peer: `https://agentic-dictionary.amaphupho.co.za`

**App site.** Root `netlify.toml` publishes `public/`. The build fetches the runtime. Discovery JSON is also stored without the leading dot, and `/.well-known/*` and `/agentic/.well-known/*` rewrite to those copies. CORS `Access-Control-Allow-Origin: *` is set on `/`, `/agentic/*`, `/.well-known/*` and `/well-known/*`. Other pages send `X-Frame-Options: DENY`. The bridge does not: `netlify/edge-functions/bridge-framing.js` opens framing on `/agentic/bridge/*`.

**Dictionary peer.** Create a second Netlify site with:

- Base directory: `agentic-peers/dream-symbol-lexicon`
- Publish directory: `.`
- Build command: `node fetch-runtime.mjs`

That folder has its own `netlify.toml` and bridge edge function.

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
