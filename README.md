# amaphupho-agentic-kit

Open agentic web pieces from Amaphupho's entry in Cognizant's [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

This repo holds the shareable agent files: the app agent, the browser bridge, an example dream-symbol dictionary peer, and a small privacy check that allows symbol names only, after the visitor agrees. The Amaphupho app is a separate commercial product. This repo does not contain that app, its accounts, its journal, or its glossary.

[Amaphupho](https://www.amaphupho.co.za) is a South African dream journal with AI-assisted dream reflection and a sourced dream-symbol glossary. It was built by [Enzo Snyman](https://enzosnyman.com).

The browser runtime is published upstream, under Apache-2.0, at [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## How the pieces fit

**Agent file.** `public/agentic/amaphupho.hocon` is the source for the assistant network. `amaphupho.network.json` is the published JSON, with the substitutions already filled in. `agent-manifest.json` names the network, the bridge, and the one peer origin the assistant may call. `public/agentic/.well-known/nsdeploy.json` and `public/agentic/.well-known/nsdeploy-agent.json` are the discovery files beside that network. `public/.well-known/nsdeploy.json` is the site-root discovery file. It points at `/agentic/amaphupho`.

**Bridge.** `public/agentic/bridge/` is the page another agent site loads in a hidden frame before it runs this network. `bridge-actions.js` registers no actions, so a caller does not receive the sample journal. `public/agentic/site-actions.js` is the page-local module the manifest names. It holds two example notes in the browser. A save does not keep anything.

**Dictionary peer.** `agentic-peers/dream-symbol-lexicon/` is a second site. The assistant may call it only after the visitor agrees on a consent card. The card shows the first 140 characters of the request, so the request should be symbol names, separated by commas. The peer receives only the text of that request, not the chat or the journal. Keeping the request to names is up to the assistant's partner rules, which are instructions to the model, and the runtime sends the whole request as written. A page that has to be sure runs the symbol-names gate below on the text before it is sent. The data file in that folder is example data. It is labelled as such. It is not a glossary.

**Symbol-names gate.** `agentic/symbol-names-gate/` is a one-file check you can copy on its own. You pass the names you allow. It accepts a short comma-separated list of those names and refuses a sentence. It does not import an app and it does not carry a name list. Run it before you send text to the dictionary. The consent card is the visitor's agreement. The gate is the check that the text is names only.

## Runtime

The runtime is not committed. Fetch one pinned commit of the starter kit and copy it, unchanged, into both folders:

```shell
node scripts/fetch-runtime.mjs
```

The pin is `845c2806f84c86d7d653c50ed577fda670ce138f` in `scripts/fetch-runtime.mjs`. The script writes:

- `public/agentic/runtime/`
- `agentic-peers/dream-symbol-lexicon/runtime/`

Both folders are gitignored. Do not edit the copied files. The bridge page loads `../runtime/action-bridge.js` from that copy. A Netlify build of this repo runs the same script, because the publish folder is `public/`.

## Hosting the app side

`netlify.toml` publishes `public/`. Discovery JSON is also stored without the leading dot, and `/.well-known/*` and `/agentic/.well-known/*` rewrite to those copies with a JSON content type. Files under `/agentic/` send `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`. Other paths send `X-Frame-Options: DENY`. The bridge does not. Netlify keeps a header from `/*` on a more specific path, so `netlify/edge-functions/bridge-framing.js` removes `X-Frame-Options` on `/agentic/bridge/*`.

To serve the same headers on this machine:

```shell
npm run serve:public
```

That listens on `http://127.0.0.1:8080/`. The assistant page is `http://127.0.0.1:8080/agentic/`.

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

`--check` reads the files. It does not write them. It tells you when the published JSON is behind the HOCON. Without `--check`, the same command writes the network JSON, the `.well-known` files, `agent-mcp.json`, and the bridge page.

On the app agent, `--check` prints two warnings and still exits 0. The partner rules are plain language for this assistant, so they differ from the starter kit's sample network. The dictionary peer has no such warning.

To see the files the way another site would, fetch the runtime first. Serve `public/` with this repo's server, and serve the dictionary peer with the starter kit:

```shell
node scripts/serve-public.mjs --root public --port 8080
node "$KIT/skills/agentify-website/scripts/serve_site.mjs" "$PWD/agentic-peers/dream-symbol-lexicon" --port 8081 --open-as localhost
```

In a third terminal, from the starter kit:

```shell
node skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8080/agentic/amaphupho --origin http://localhost:8081
node skills/agentify-website/scripts/check_partner.mjs http://localhost:8081/dream_symbol_lexicon --origin http://127.0.0.1:8080
```

Leave out `--origin` to check a site as any other site would see it. `build_network --check` may print two warnings about the app agent's partner rules. Those two are expected. Any other warning is a fault. GitHub Actions runs the tests, the fetch, both checks, and both partner checks.

## Example dictionary data

`agentic-peers/dream-symbol-lexicon/example-lexicon.js` holds three made-up entries: `example-symbol`, `example-second` and `example-third`. Replace that file with your own entries. The page, the peer's name check and the lookup all read it.

Each key is a symbol id. Use lowercase letters. Hyphens are allowed, as in `example-symbol`. Each value is an object:

| Field | Required | What it holds |
| --- | --- | --- |
| `reading` | yes | A short sentence you wrote. |
| `related` | yes | Other ids in this same file. Use `[]` when there are none. |
| `curatedReading` | yes | A longer text a person has checked. Leave it as `""` until then. |
| `names` | no | A label mapped to a word, such as `{ "example-language": "example-word" }`. Omit it when you have no name. |

The drop-in gate in `agentic/symbol-names-gate/` is a separate check. As published, it allows only words of the letters a to z, separated by commas. A hyphen, as in `example-symbol`, does not pass that gate. The peer's own check reads the example file and allows the ids in it. Pass your own `allowed` list into `checkSymbolNames`. The README in the gate folder shows the call.

## Tests

From this repo:

```shell
npm test
```

That runs the gate's tests with Node's test runner. No extra packages.

## Licence

Apache-2.0. See `LICENSE` and `NOTICE`.

Challenge: <https://cognizant-agenticweb.devpost.com/>

Starter kit: <https://github.com/cognizant-ai-labs/agentic-web>
