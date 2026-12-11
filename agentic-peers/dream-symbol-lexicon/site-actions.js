// SPDX-License-Identifier: Apache-2.0
// The lexicon page's own read. The bridge module registers the same action for other sites.
import { lookupSymbols } from "./lexicon.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.lookupAction());
  }

  static lookupAction() {
    return {
      name: "lookup_symbols",
      description: "Look up a short example reading for symbol ids. Pass a comma-separated list such as example-symbol, example-second. Do not pass a dream. Returns the reading and the attribution, or ok false when an id is not in the example file.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["symbols"],
        properties: {
          symbols: {
            type: "string",
            maxLength: 80,
            description: "Comma-separated symbol ids from the example file. Not a dream.",
          },
        },
      },
      execute: (args) => lookupSymbols(args?.symbols),
    };
  }
}

export const registerActions = SiteActions.registerActions;
