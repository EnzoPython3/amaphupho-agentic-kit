// SPDX-License-Identifier: Apache-2.0
// Dictionary readings shared with other agent sites. The text is public,
// so every caller may use the read. The raw request is not echoed.
import { lookupSymbols } from "../lexicon.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register(BridgeActions.lookupAction());
  }

  static lookupAction() {
    return {
      name: "lookup_symbols",
      description: "Look up a short reading for symbol names. Pass a comma-separated list such as snakes, water. Do not pass a dream. Returns the reading and the attribution, or ok false when a name is not in this dictionary.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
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

export const registerActions = BridgeActions.registerActions;
