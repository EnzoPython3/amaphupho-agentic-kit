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
      description: "Look up a short reading for symbol names. Pass a comma-separated list such as snakes, water. Do not pass a dream. Returns the reading and the attribution, or ok false when a name is not in this dictionary.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["symbols"],
        properties: {
          symbols: {
            type: "string",
            maxLength: 80,
            description: "Comma-separated symbol names from this dictionary. Not a dream.",
          },
        },
      },
      execute: (args) => lookupSymbols(args?.symbols),
    };
  }
}

export const registerActions = SiteActions.registerActions;
