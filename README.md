# amaphupho-agentic-kit

Open agentic web pieces from amaphupho's entry in Cognizant's [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

This repo holds the shareable agent files: the app agent, the browser bridge, a dream-symbol dictionary peer, and a small privacy check that allows symbol names only, after the visitor agrees. The commercial amaphupho app is a separate product. This repo does not contain that app, its accounts, or its hosted journal.

[amaphupho](https://www.amaphupho.co.za) is a South African dream journal with AI-assisted dream reflection and a sourced dream-symbol glossary. It was built by [Enzo Snyman](https://enzosnyman.com).

The browser runtime is published upstream, under Apache-2.0, at [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## What a visitor sees

The app site is a privacy-first dream reflection and journaling assistant:

- The journal stays in the visitor's browser (`localStorage`).
- An explicit consent card appears before the assistant contacts the dictionary peer.
- Only symbol names, never the raw dream, are sent across origins.
- **Normal mode** works with no API key. AI model settings stay available if a visitor wants to connect Otari or another provider.

The dictionary peer is a second origin. It answers with sourced readings for six verified symbols: snakes, water, ancestors, cattle, house and river. Language names are included only when the public [amaphupho dream-meaning pages](https://www.amaphupho.co.za/glossary) list them.

## How the pieces fit

**Agent file.** `public/agentic/amaphupho.hocon` is the source for the assistant network. `amaphupho.network.json` is the published JSON. `agent-manifest.json` names the network, the bridge, and the one peer origin the assistant may call. Discovery files sit beside that network and at the site root.

**Bridge.** `public/agentic/bridge/` is the page another agent site loads in a hidden frame. `bridge-actions.js` registers no actions, so a caller does not receive the private journal. `public/agentic/site-actions.js` is the page-local module. It lists, saves and counts the browser journal.

**Dictionary peer.** `agentic-peers/dream-symbol-lexicon/` is a second site. The assistant may call it only after the visitor agrees. The peer receives only the text of that request. A page that has to be sure runs the symbol-names gate on the text before it is sent.

**Symbol-names gate.** `agentic/symbol-names-gate/` is a one-file check you can copy on its own. Pass the names you allow. It accepts a short comma-separated list of those names and refuses a sentence.

## Runtime

The runtime is not committed. Fetch one pinned commit of the starter kit and copy it, unchanged, into both folders:

```shell
node scripts/fetch-runtime.mjs
```

The pin is `02f289a73da34ddc8531c405af547fb9a9dff85c` in `scripts/fetch-runtime.mjs`. Do not edit the copied files.

## Hosting the two Netlify sites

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
